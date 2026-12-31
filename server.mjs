// FIVE. Walking Arena — local server
// Serves index.html and a small JSON API backed by a local MySQL database.
// Listens on 127.0.0.1 only. Configuration comes from .env (see setup-db.sh).
import http from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { startCloud, syncCloud } from './cloud.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
try { process.loadEnvFile(path.join(DIR, '.env')); } catch { /* env may come from the shell */ }
const PORT = Number(process.env.PORT || 8765);

const pool = mysql.createPool({
  // the local Unix socket counts as a secure transport, so MySQL's default auth works without TLS
  ...(process.env.DB_SOCKET ? { socketPath: process.env.DB_SOCKET } : { host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306) }),
  user: process.env.DB_USER || 'five',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'five_arena',
  connectionLimit: 4,
  dateStrings: true,
});

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS profile (
     id TINYINT PRIMARY KEY,
     xp INT NOT NULL DEFAULT 0,
     badges JSON NULL,
     best JSON NULL,
     settings JSON NULL,
     current_workout JSON NULL,
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
   )`,
  `CREATE TABLE IF NOT EXISTS workouts (
     id INT AUTO_INCREMENT PRIMARY KEY,
     started_at DATETIME(3) NOT NULL,
     day DATE NOT NULL,
     distance_m INT NOT NULL DEFAULT 0,
     kcal INT NOT NULL DEFAULT 0,
     active_kcal INT NOT NULL DEFAULT 0,
     active_s INT NOT NULL DEFAULT 0,
     paused_s INT NOT NULL DEFAULT 0,
     sprints INT NOT NULL DEFAULT 0,
     max_mph DECIMAL(3,1) NOT NULL DEFAULT 0,
     xp INT NOT NULL DEFAULT 0,
     goal_time_s INT NULL,
     goal_hit TINYINT(1) NOT NULL DEFAULT 0,
     kcal_hit TINYINT(1) NOT NULL DEFAULT 0,
     mile_times JSON NULL,
     details JSON NULL,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     UNIQUE KEY uq_started (started_at),
     KEY ix_day (day)
   )`,
];

// columns added after the first release (MySQL has no ADD COLUMN IF NOT EXISTS)
const MIGRATIONS = [
  ['profile', 'extra', 'ALTER TABLE profile ADD COLUMN extra JSON NULL'],
  // Firebase upload state (see cloud.mjs): cloud_rev < rev means the row still has to be uploaded
  ['workouts', 'rev', 'ALTER TABLE workouts ADD COLUMN rev INT NOT NULL DEFAULT 1'],
  ['workouts', 'cloud_rev', 'ALTER TABLE workouts ADD COLUMN cloud_rev INT NOT NULL DEFAULT 0'],
  ['workouts', 'ended', 'ALTER TABLE workouts ADD COLUMN ended TINYINT(1) NOT NULL DEFAULT 1'],
  ['workouts', 'touched_at', 'ALTER TABLE workouts ADD COLUMN touched_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP'],
];
async function migrate() {
  for (const [table, col, sql] of MIGRATIONS) {
    const [rows] = await pool.query('SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [table, col]);
    if (!rows.length) await pool.query(sql);
  }
}

const j = v => (v == null ? null : JSON.stringify(v));
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

async function getState() {
  const [[prof]] = await pool.query('SELECT xp, badges, best, settings, current_workout, extra FROM profile WHERE id = 1');
  const [rows] = await pool.query(`SELECT UNIX_TIMESTAMP(started_at) * 1000 AS startedAt, DATE_FORMAT(day, '%Y-%m-%d') AS day, distance_m, kcal, active_kcal,
      active_s, paused_s, sprints, max_mph, xp, goal_time_s, goal_hit, kcal_hit, mile_times FROM workouts ORDER BY started_at`);
  const [[agg]] = await pool.query('SELECT COUNT(*) AS workouts, COALESCE(SUM(distance_m),0) AS distanceM, COALESCE(SUM(kcal),0) AS kcal, COALESCE(SUM(sprints),0) AS sprints, COALESCE(SUM(active_s),0) AS activeS FROM workouts');
  const parse = v => (typeof v === 'string' ? JSON.parse(v) : v);
  return {
    profile: prof ? { xp: prof.xp, badges: parse(prof.badges) || {}, best: parse(prof.best), settings: parse(prof.settings) || {}, current: parse(prof.current_workout), extra: parse(prof.extra) || {} } : null,
    history: rows.map(r => ({
      day: r.day, startedAt: Math.round(+r.startedAt), distanceM: r.distance_m, kcal: r.kcal, activeKcal: r.active_kcal, activeS: r.active_s,
      pausedS: r.paused_s, sprints: r.sprints, maxMph: +r.max_mph, xp: r.xp, goalTimeS: r.goal_time_s, goalHit: !!r.goal_hit, kcalHit: !!r.kcal_hit,
      mileTimes: parse(r.mile_times) || [],
    })),
    lifetime: { workouts: +agg.workouts, distanceM: +agg.distanceM, kcal: +agg.kcal, sprints: +agg.sprints, activeS: +agg.activeS },
  };
}

async function putProfile(p, conn = pool) {
  await conn.query(
    `INSERT INTO profile (id, xp, badges, best, settings, current_workout, extra) VALUES (1, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE xp = VALUES(xp), badges = VALUES(badges), best = VALUES(best), settings = VALUES(settings), current_workout = VALUES(current_workout), extra = VALUES(extra)`,
    [Math.round(num(p.xp)), j(p.badges || {}), j(p.best), j(p.settings || {}), j(p.current), j(p.extra || {})]);
}

async function addWorkout(w, conn = pool) {
  if (!w || !w.startedAt || !w.day) throw Object.assign(new Error('startedAt and day are required'), { status: 400 });
  const ended = !w.replace || w.done ? 1 : 0;   // a Focus Walk block is re-sent while it grows; its last copy says done
  const [res] = await conn.query(
    `INSERT IGNORE INTO workouts (started_at, day, distance_m, kcal, active_kcal, active_s, paused_s, sprints, max_mph, xp, goal_time_s, goal_hit, kcal_hit, mile_times, details, ended)
     VALUES (FROM_UNIXTIME(? / 1000), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [num(w.startedAt), w.day, Math.round(num(w.distanceM)), Math.round(num(w.kcal)), Math.round(num(w.activeKcal)), Math.round(num(w.activeS)),
     Math.round(num(w.pausedS)), Math.round(num(w.sprints)), Math.min(99.9, num(w.maxMph)), Math.round(num(w.xp)),
     w.goalTimeS == null ? null : Math.round(num(w.goalTimeS)), w.goalHit ? 1 : 0, w.kcalHit ? 1 : 0, j(w.mileTimes || []), j(w.details || null), ended]);
  if (w.replace && res.affectedRows === 0) {
    // Focus Walk re-sends its open block as it grows: update the copy saved earlier
    await conn.query('UPDATE workouts SET distance_m = ?, kcal = ?, active_kcal = ?, active_s = ?, max_mph = ?, details = ?, ended = GREATEST(ended, ?), rev = rev + 1, touched_at = NOW() WHERE started_at = FROM_UNIXTIME(? / 1000)',
      [Math.round(num(w.distanceM)), Math.round(num(w.kcal)), Math.round(num(w.activeKcal)), Math.round(num(w.activeS)), Math.min(99.9, num(w.maxMph)), j(w.details || null), ended, num(w.startedAt)]);
  }
  return res.affectedRows === 1;
}

async function importAll(body) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM workouts');
    await conn.query('DELETE FROM profile');
    await putProfile(body.profile || {}, conn);
    for (const w of body.history || []) await addWorkout(w, conn);
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('invalid JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}

const send = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/health') return send(res, 200, { ok: true, db: (await pool.query('SELECT 1'), 'mysql') });
    if (url.pathname === '/api/state' && req.method === 'GET') return send(res, 200, await getState());
    if (url.pathname === '/api/profile' && req.method === 'PUT') { await putProfile(await readBody(req)); return send(res, 200, { ok: true }); }
    if (url.pathname === '/api/workouts' && req.method === 'POST') { const inserted = await addWorkout(await readBody(req)); syncCloud(); return send(res, 200, { ok: true, inserted }); }
    if (url.pathname === '/api/import' && req.method === 'POST') { await importAll(await readBody(req)); syncCloud(); return send(res, 200, { ok: true }); }
    if (url.pathname === '/api/log' && req.method === 'POST') {
      const { events = [] } = await readBody(req, 1024 * 1024);
      await fs.mkdir(path.join(DIR, 'logs'), { recursive: true });
      const day = new Date().toISOString().slice(0, 10);
      await fs.appendFile(path.join(DIR, 'logs', `diag-${day}.jsonl`), events.map(e => JSON.stringify(e)).join('\n') + (events.length ? '\n' : ''));
      return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/all' && req.method === 'DELETE') { await pool.query('DELETE FROM workouts'); await pool.query('DELETE FROM profile'); return send(res, 200, { ok: true }); }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not found' });
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const html = await fs.readFile(path.join(DIR, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(html);
    }
    if (req.method === 'GET' && (url.pathname === '/focus' || url.pathname === '/focus.html')) {
      const html = await fs.readFile(path.join(DIR, 'focus.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(html);
    }
    // static scripts: hype.js and the Three.js build (allow-listed names only)
    const STATIC = { '/hype.js': path.join(DIR, 'hype.js') };
    const m = url.pathname.match(/^\/vendor\/three\/([a-z0-9.]+\.js)$/);
    const file = STATIC[url.pathname] || (m && path.join(DIR, 'node_modules', 'three', 'build', m[1]));
    if (req.method === 'GET' && file) {
      const body = await fs.readFile(file).catch(() => null);
      if (body) { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': url.pathname === '/hype.js' ? 'no-store' : 'max-age=86400' }); return res.end(body); }
    }
    res.writeHead(404); res.end();
  } catch (e) {
    console.error(req.method, url.pathname, e.message);
    send(res, e.status || 500, { error: e.message });
  }
});

// At login MySQL may still be starting: wait for it instead of crashing.
for (let attempt = 1; ; attempt++) {
  try { for (const sql of SCHEMA) await pool.query(sql); await migrate(); break; }
  catch (e) {
    if (attempt === 1 || attempt % 15 === 0) console.log(`Waiting for MySQL (${e.code || e.message})…`);
    await new Promise(r => setTimeout(r, 2000));
  }
}
startCloud(pool, DIR);
server.listen(PORT, '127.0.0.1', () => console.log(`FIVE arena on http://localhost:${PORT}  (MySQL: ${process.env.DB_NAME || 'five_arena'})`));
