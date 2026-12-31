// Copies finished sessions from MySQL to Firebase (Cloud Firestore), where the phone page in web/ reads them.
// MySQL is the queue: a row whose cloud_rev is behind its rev still has to be uploaded, so sessions that end
// offline (or before Firebase was set up) go up later. Document ids are start times: uploading twice is harmless.
import fs from 'node:fs/promises';
import path from 'node:path';

const RETRY_MS = 60_000;
const BATCH = 200;
// A Focus Walk block whose tab was closed never says it ended: after this long without an update, it has.
const STALE_MIN = 10;

let pool = null, db = null, running = false, again = false, lastError = '';

export async function startCloud(mysqlPool, dir) {
  const file = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!file) { console.log('Firebase: off (set FIREBASE_SERVICE_ACCOUNT in .env to upload sessions)'); return; }
  try {
    const key = JSON.parse(await fs.readFile(path.resolve(dir, file), 'utf8'));
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    db = getFirestore(initializeApp({ credential: cert(key), projectId: key.project_id }));
    pool = mysqlPool;
    console.log(`Firebase: uploading finished sessions to project ${key.project_id}`);
  } catch (e) { console.error(`Firebase: off, setup failed (${e.message})`); return; }
  setInterval(syncCloud, RETRY_MS).unref();
  syncCloud();
}

// Only what the page shows is uploaded: the page is public, so no body profile and no per-second samples.
function toDoc(r) {
  const doc = {
    day: r.day, startedAt: new Date(Math.round(+r.startedAt)), distanceM: r.distance_m, kcal: r.kcal,
    activeKcal: r.active_kcal, activeS: r.active_s, sprints: r.sprints, maxMph: +r.max_mph,
  };
  const d = typeof r.details === 'string' ? JSON.parse(r.details) : r.details;
  if (d) {   // rows restored from a JSON backup have no details: leave what the cloud already knows
    doc.source = d.source === 'focus' ? 'focus' : 'arena';
    if (+d.goalMi > 0) doc.goalMi = +d.goalMi;
    if (+d.kcalGoal > 0) doc.kcalGoal = +d.kcalGoal;
  }
  return doc;
}

export async function syncCloud() {
  if (!db) return;
  if (running) { again = true; return; }
  running = true;
  try {
    do {
      again = false;
      const [rows] = await pool.query(
        `SELECT id, rev, UNIX_TIMESTAMP(started_at) * 1000 AS startedAt, DATE_FORMAT(day, '%Y-%m-%d') AS day, distance_m, kcal, active_kcal,
           active_s, sprints, max_mph, details FROM workouts
         WHERE cloud_rev < rev AND (ended = 1 OR touched_at < NOW() - INTERVAL ${STALE_MIN} MINUTE) ORDER BY started_at LIMIT ${BATCH}`);
      if (!rows.length) continue;
      const batch = db.batch();
      for (const r of rows) { const doc = toDoc(r); batch.set(db.collection('sessions').doc(String(doc.startedAt.getTime())), doc, { merge: true }); }
      await batch.commit();
      // record the revision that was sent: a row that changed meanwhile stays behind and goes up again
      for (const r of rows) await pool.query('UPDATE workouts SET cloud_rev = ? WHERE id = ?', [r.rev, r.id]);
      console.log(`Firebase: ${rows.length} session${rows.length === 1 ? '' : 's'} uploaded`);
      if (rows.length === BATCH) again = true;
    } while (again);
    lastError = '';
  } catch (e) {
    if (e.message !== lastError) console.error(`Firebase: upload failed, will keep retrying (${e.message})`);
    lastError = e.message;
  } finally { running = false; }
}
