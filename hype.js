// =====================================================================
//  FIVE. HYPE ENGINE — 25 Three.js hype animations tied to the workout,
//  plus the 10-strong Kaiju Squad that smashes quitting, laziness and fear
//  A transparent WebGL layer over the app (pointer-events: none), so the
//  speed readout and the STOP button always stay visible and clickable.
//  Safety: no strobing (full-screen flashes are rate-limited to ≤2/s and
//  faint), nothing plays over a speed-change countdown, all opt-out-able.
// =====================================================================
import * as THREE from 'three';

const host = () => window.HYPE_HOST;
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const E = {
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inCubic: t => t * t * t,
  inOut: t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  outBack: t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ADD = THREE.AdditiveBlending;

// ------------------------------------------------------------------ stage
const S = { renderer: null, canvas: null, cam: null, active: null, queue: [], lastEnd: 0, raf: 0, last: 0, shake: 0, lastFlash: 0 };

const css = document.createElement('style');
css.textContent = `
#hype3d{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:45;opacity:0;transition:opacity .25s}
#hypeText{position:fixed;left:0;right:0;top:8%;z-index:46;pointer-events:none;display:none;text-align:center}
#hypeText.show{display:block}
#hypeText .wrap{display:inline-flex;flex-direction:column;align-items:center;transform:skewX(-8deg);animation:brIn .55s cubic-bezier(.2,1.45,.35,1)}
#hypeText .chip{padding:6px 18px 5px;margin-bottom:8px;background:#160a26;border:3px solid var(--rc);color:var(--rc);font:400 clamp(14px,1.5vw,22px)/1 'Lilita One',Impact,sans-serif;letter-spacing:.14em;box-shadow:0 0 26px var(--rc)}
#hypeText .t{padding:.05em .4em .12em;background:linear-gradient(180deg,var(--rc) 0%,var(--rc2) 100%);border:4px solid rgba(255,255,255,.35);
  font:400 clamp(52px,8.4vw,148px)/1 'Lilita One',Impact,sans-serif;color:#fff;-webkit-text-stroke:.07em #160a26;paint-order:stroke fill;text-shadow:0 .08em 0 #160a26;
  box-shadow:0 10px 0 #160a26,0 0 70px var(--rc);white-space:nowrap}
#hypeText .t span{display:inline-block;animation:brPop .42s cubic-bezier(.2,1.9,.4,1) both}
#hypeText .s{margin-top:12px;padding:8px 18px;background:rgba(22,10,38,.92);border-left:7px solid var(--rc);color:#fff;font:400 clamp(13px,1.35vw,20px)/1.2 'Lilita One',Impact,sans-serif;letter-spacing:.08em}
#hypeText.wobble .t{animation:brWob .5s ease-in-out infinite alternate .6s}
#hypeText.glitch .t{animation:hyGlitch .18s steps(2) infinite .6s}
#hypeText.out .wrap{animation:brOut .45s cubic-bezier(.6,0,.8,.4) forwards}
@keyframes brIn{from{transform:skewX(-8deg) translateX(-120vw)}}
@keyframes brOut{to{transform:skewX(-8deg) translateX(120vw)}}
@keyframes brPop{from{transform:scale(2.6) translateY(-.2em);opacity:0}}
@keyframes brWob{from{transform:rotate(-2deg)}to{transform:rotate(2deg) scale(1.04)}}
@keyframes hyGlitch{0%{text-shadow:-6px 0 #ff2bd6,6px 0 #00f0ff,0 .08em 0 #160a26;transform:translate(2px,-1px)}100%{text-shadow:6px 0 #ff2bd6,-6px 0 #00f0ff,0 .08em 0 #160a26;transform:translate(-2px,1px)}}
#hypeFlash{position:fixed;inset:0;z-index:44;pointer-events:none;opacity:0;transition:opacity .35s ease-out}
.hy-num{position:fixed;z-index:47;pointer-events:none;font:400 var(--fs,44px)/1 'Lilita One',Impact,sans-serif;color:var(--nc,#ffe14d);-webkit-text-stroke:.12em #160a26;paint-order:stroke fill;text-shadow:0 .1em 0 #160a26;
  animation:hyNum 1.4s cubic-bezier(.2,1.4,.4,1) var(--d,0s) both}
@keyframes hyNum{0%{transform:translate(0,0) scale(.2);opacity:0}14%{transform:translate(var(--dx),-28px) scale(1.3);opacity:1}70%{opacity:1}100%{transform:translate(calc(var(--dx) * 1.7),-130px) scale(.85);opacity:0}}
#hyFeed{position:fixed;top:86px;right:24px;z-index:47;pointer-events:none;display:flex;flex-direction:column;gap:6px;align-items:flex-end}
#hyFeed div{padding:8px 14px;background:rgba(22,10,38,.9);border-right:6px solid var(--rc,#ffc23d);color:#fff;font:400 18px/1 'Lilita One',Impact,sans-serif;letter-spacing:.05em;animation:feedIn .35s cubic-bezier(.2,1.4,.4,1)}
#hyFeed b{color:var(--rc,#ffc23d);font-weight:400}
@keyframes feedIn{from{transform:translateX(120%)}}
`;
document.head.appendChild(css);
const fontLink = document.createElement('link'); fontLink.rel = 'stylesheet'; fontLink.href = 'https://fonts.googleapis.com/css2?family=Lilita+One&display=swap'; document.head.appendChild(fontLink);
const textEl = document.createElement('div'); textEl.id = 'hypeText'; textEl.innerHTML = '<div class="wrap"><div class="chip"></div><div class="t"></div><div class="s"></div></div>'; document.body.appendChild(textEl);
const feedEl = document.createElement('div'); feedEl.id = 'hyFeed'; document.body.appendChild(feedEl);
// loot-rarity ladder used by every banner, beam and loot colour
export const RARITY = {
  common: { label: 'COMMON', c: '#c3ccd6', c2: '#6b7682' }, uncommon: { label: 'UNCOMMON', c: '#6fe36a', c2: '#2a8a2a' },
  rare: { label: 'RARE', c: '#4fb6ff', c2: '#1a5bb5' }, epic: { label: 'EPIC', c: '#c26bff', c2: '#6420b5' },
  legendary: { label: 'LEGENDARY', c: '#ffc23d', c2: '#d9640f' }, mythic: { label: 'MYTHIC', c: '#ff6a4d', c2: '#b0174f' },
};
const TIERS = Object.keys(RARITY);
const rar = r => RARITY[r] || RARITY.rare;
function feed(html, color) { const d = document.createElement('div'); d.style.setProperty('--rc', color); d.innerHTML = html; feedEl.prepend(d); setTimeout(() => d.remove(), 4500); }
// floating damage-style numbers bursting out of an element (e.g. the calorie card)
function numbers(target, texts, color) {
  const el = document.querySelector(target); if (!el) return; const r = el.getBoundingClientRect();
  texts.forEach((txt, i) => {
    const n = document.createElement('div'); n.className = 'hy-num'; n.textContent = txt;
    n.style.left = (r.left + r.width * rand(.25, .75)) + 'px'; n.style.top = (r.top + r.height * rand(.2, .6)) + 'px';
    n.style.setProperty('--dx', rand(-60, 60) + 'px'); n.style.setProperty('--d', (i * .12) + 's');
    n.style.setProperty('--nc', i === 0 ? color : '#ffe14d'); n.style.setProperty('--fs', (i === 0 ? 64 : rand(34, 48)) + 'px');
    document.body.appendChild(n); setTimeout(() => n.remove(), 1800 + i * 120);
  });
}
const flashEl = document.createElement('div'); flashEl.id = 'hypeFlash'; document.body.appendChild(flashEl);

function ensureStage() {
  if (S.renderer) return;
  S.canvas = document.createElement('canvas'); S.canvas.id = 'hype3d'; document.body.appendChild(S.canvas);
  S.renderer = new THREE.WebGLRenderer({ canvas: S.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  S.renderer.setClearColor(0x000000, 0);
  S.cam = new THREE.PerspectiveCamera(60, 1, .1, 2000);
  const fit = () => { S.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1)); S.renderer.setSize(innerWidth, innerHeight, false); S.cam.aspect = innerWidth / innerHeight; S.cam.updateProjectionMatrix(); };
  fit(); addEventListener('resize', fit);
}
// faint, rate-limited flash (never a strobe)
function flash(color = '#fff', alpha = .14) {
  if (REDUCED) return; const now = performance.now(); if (now - S.lastFlash < 500) return; S.lastFlash = now;
  flashEl.style.transition = 'none'; flashEl.style.background = color; flashEl.style.opacity = Math.min(.18, alpha);
  requestAnimationFrame(() => { flashEl.style.transition = 'opacity .45s ease-out'; flashEl.style.opacity = 0; });
}
function setText(title, sub, rarity, style) {
  const r = rar(rarity); textEl.className = 'show ' + (style || 'slam');
  textEl.style.setProperty('--rc', r.c); textEl.style.setProperty('--rc2', r.c2);
  const [chip, t, s] = textEl.firstChild.children;
  chip.textContent = '★ ' + r.label; s.textContent = sub || ''; s.style.display = sub ? '' : 'none';
  t.innerHTML = [...title].map((ch, i) => `<span style="animation-delay:${(.18 + i * .035).toFixed(3)}s">${ch === ' ' ? '&nbsp;' : ch.replace(/[<>&]/g, '')}</span>`).join('');
  textEl.firstChild.style.animation = 'none'; void textEl.offsetWidth; textEl.firstChild.style.animation = '';
}

// ------------------------------------------------------------------ sound
let NOISE = null;
function sfx(kind, p) {
  const h = host(); const A = h && h.AU; if (!A || !A.ctx || !h.P.settings.sound) return;
  const c = A.ctx, now = c.currentTime;
  if (!NOISE) { NOISE = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const out = c.destination;
  const noise = (dur, type, f0, f1, vol, q = 1, when = 0) => {
    const s = c.createBufferSource(); s.buffer = NOISE; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, now + when); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + when + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, now + when); g.gain.linearRampToValueAtTime(vol, now + when + .04); g.gain.exponentialRampToValueAtTime(.0001, now + when + dur);
    s.connect(f).connect(g).connect(out); s.start(now + when); s.stop(now + when + dur + .05);
  };
  const osc = (type, f0, f1, dur, vol, when = 0) => {
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, now + when); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + when + dur);
    g.gain.setValueAtTime(0, now + when); g.gain.linearRampToValueAtTime(vol, now + when + .02); g.gain.exponentialRampToValueAtTime(.0001, now + when + dur);
    o.connect(g).connect(out); o.start(now + when); o.stop(now + when + dur + .05);
  };
  switch (kind) {
    case 'whoosh': noise(1.6, 'bandpass', 300, 5000, .25, 1.5); osc('sawtooth', 80, 900, 1.6, .03); break;
    case 'boom': osc('sine', 140, 30, 1.2, .35); noise(1.4, 'lowpass', 900, 60, .3); break;
    case 'bigboom': osc('sine', 120, 22, 2.2, .45); noise(2.4, 'lowpass', 1400, 40, .4); osc('square', 60, 25, .8, .05); break;
    case 'shatter': noise(.9, 'highpass', 3000, 9000, .3, .7); for (let i = 0; i < 9; i++) osc('triangle', rand(2500, 5200), rand(1800, 4000), .25, .03, rand(.02, .6)); break;
    case 'zap': for (let i = 0; i < 4; i++) osc('sawtooth', rand(1200, 2200), 120, .22, .04, i * .28); break;
    case 'thunder': noise(2.2, 'lowpass', 700, 40, .35); osc('sine', 70, 30, 1.5, .2, .05); break;
    case 'riser': osc('sawtooth', 110, 1400, 2.2, .05); noise(2.2, 'bandpass', 400, 6000, .12, 2); break;
    case 'drone': osc('sine', 55, 32, 4.5, .25); osc('sawtooth', 110, 55, 4.5, .03); noise(4, 'lowpass', 300, 40, .12); break;
    case 'disco': for (let i = 0; i < 8; i++) { osc('sine', 130, 45, .25, .3, i * .48); noise(.06, 'highpass', 7000, 9000, .08, 1, i * .48 + .24); }
      [523, 659, 784, 988, 784, 659].forEach((f, i) => osc('square', f, f, .2, .03, .2 + i * .24)); break;
    case 'roar': osc('sawtooth', 90, 45, 2.2, .09); noise(2.2, 'bandpass', 500, 160, .25, 3); break;
    case 'rumble': noise(4.5, 'lowpass', 300, 60, .3); osc('sine', 48, 38, 4.5, .2); break;
    case 'synth': [220, 277, 330, 440, 330, 277, 220, 330].forEach((f, i) => { osc('sawtooth', f, f, .22, .05, i * .2); osc('sawtooth', f * 1.005, f * 1.005, .22, .04, i * .2); }); osc('sine', 55, 55, 1.8, .2); break;
    case 'chomp': for (let i = 0; i < 6; i++) { osc('square', 160, 60, .12, .08, .7 + i * .32); noise(.08, 'bandpass', 1500, 600, .12, 4, .7 + i * .32); } break;
    case 'coins': for (let i = 0; i < 26; i++) osc('triangle', rand(1900, 3200), rand(1700, 3000), .12, .03, rand(0, 3)); break;
    case 'wind': noise(5, 'bandpass', 400, 900, .25, .8); osc('sawtooth', 180, 110, .7, .05, 1.2); break; // + one moo
    case 'chime': [1318, 1568, 1976, 2637, 1976, 2349].forEach((f, i) => osc('triangle', f, f, .6, .05, i * .14)); break;
    case 'horn': osc('sawtooth', 55, 52, 2.5, .09); osc('sawtooth', 82, 78, 2.5, .07); noise(1.5, 'lowpass', 1200, 200, .18, 1, .3); break;
    case 'heart': for (let i = 0; i < 7; i++) { osc('sine', 70, 40, .18, .35, i * .78); osc('sine', 60, 35, .2, .25, i * .78 + .2); } break;
    case 'launch': noise(3.5, 'lowpass', 200, 1500, .3); osc('sawtooth', 60, 300, 3.5, .04); break;
    case 'ghost': osc('sine', 900, 300, 1.4, .06); osc('sine', 1350, 450, 1.4, .04); noise(.5, 'highpass', 2000, 6000, .15, 1, 2.3); break;
    case 'laser': for (let i = 0; i < 10; i++) osc('square', rand(800, 1600), rand(200, 500), .15, .025, rand(0, 3.5)); break;
    case 'drop': osc('sine', 1400, 500, 2.2, .05); noise(2.4, 'bandpass', 600, 1800, .14, 1.2); break;
    case 'loot': [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => { osc('triangle', f, f, .45, .06, i * .07); osc('sine', f * 2, f * 2, .3, .02, i * .07 + .03); }); noise(.6, 'highpass', 5000, 9000, .08, 1, .1); break;
    case 'storm': osc('sine', 46, 40, 6, .22); osc('sawtooth', 92, 80, 6, .025); noise(6, 'bandpass', 300, 700, .16, .7); break;
    case 'thunderLite': noise(.9, 'lowpass', 900, 60, .14); break;
    case 'hit': noise(.12, 'bandpass', p ? 3200 : 2200, 900, p ? .35 : .22, 2); osc('square', p ? 520 : 340, 120, p ? .22 : .12, p ? .08 : .05); if (p) osc('triangle', 1760, 1760, .3, .05, .05); break;
    case 'ding': osc('triangle', p || 880, p || 880, .5, .07); osc('sine', (p || 880) * 2, (p || 880) * 2, .3, .03); break;
    case 'squeak': osc('triangle', rand(1500, 2300), rand(1100, 1400), .12, .05); break;
    default: break;
  }
}

// ------------------------------------------------------------------ helpers
// 3-step cel ramp + inverted-hull ink outlines (added automatically to every toon mesh)
const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
function toonMat(p = {}) { const { metalness, roughness, flatShading, ...rest } = p; const m = new THREE.MeshToonMaterial({ gradientMap: GRAD, ...rest }); m.userData.toon = true; return m; }
function inkMat(th) {
  const m = new THREE.MeshBasicMaterial({ color: 0x160a26, side: THREE.BackSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${th.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'ink' + th.toFixed(4); return m;
}
function outlineAll(scene) {
  const todo = [];
  scene.traverse(o => { if (o.isMesh && o.material && o.material.userData && o.material.userData.toon && !o.userData.ink && !o.userData.noOutline) todo.push(o); });
  for (const o of todo) {
    const g = o.geometry; if (!g.attributes.normal) continue; if (!g.boundingSphere) g.computeBoundingSphere();
    const th = clamp(g.boundingSphere.radius * .055, .012, .12);
    let twin;
    if (o.isInstancedMesh) {
      twin = new THREE.InstancedMesh(g, inkMat(th), o.count); twin.instanceMatrix = o.instanceMatrix; twin.frustumCulled = false;
      twin.position.copy(o.position); twin.rotation.copy(o.rotation); twin.scale.copy(o.scale); o.parent.add(twin);
    } else { twin = new THREE.Mesh(g, inkMat(th)); o.add(twin); }
    twin.userData.ink = true;
  }
}
function textSprite(text, color = '#ffe14d', size = 1) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 110, font = fs + 'px "Lilita One", Impact, sans-serif';
  g.font = font; const w = Math.ceil(g.measureText(text).width) + 50; c.width = w; c.height = fs + 50;
  g.font = font; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 18; g.strokeStyle = '#160a26';
  g.strokeText(text, 25, c.height / 2 + 8); g.strokeText(text, 25, c.height / 2); g.fillStyle = color; g.fillText(text, 25, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(size * w / c.height, size, 1); return s;
}
const GLOW = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function particles(n, o = {}) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3).fill(9999), col = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({ size: o.size || .25, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: ADD, sizeAttenuation: true });
  const obj = new THREE.Points(g, m); obj.frustumCulled = false;
  const vel = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n), base = new Float32Array(n * 3), drag = new Float32Array(n);
  let next = 0; const gravity = o.gravity || 0;
  return {
    obj,
    emit(x, y, z, vx, vy, vz, l, color, dr = 0) {
      const i = next; next = (next + 1) % n; const j = i * 3;
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz; life[i] = max[i] = l; drag[i] = dr;
      base[j] = color.r; base[j + 1] = color.g; base[j + 2] = color.b;
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        if (life[i] <= 0) { col[j] = col[j + 1] = col[j + 2] = 0; continue; }
        life[i] -= dt; const d = drag[i] ? Math.exp(-drag[i] * dt) : 1;
        vel[j] *= d; vel[j + 1] = vel[j + 1] * d - gravity * dt; vel[j + 2] *= d;
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        const a = Math.max(0, life[i] / max[i]); col[j] = base[j] * a; col[j + 1] = base[j + 1] * a; col[j + 2] = base[j + 2] * a;
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    },
  };
}
function lights(scene, a = 0xffffff, b = 0x6fe2ff, power = 1) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 1.6 * power));
  const d = new THREE.DirectionalLight(a, 2.4 * power); d.position.set(3, 6, 8); scene.add(d);
  const p = new THREE.PointLight(b, 30 * power, 0, 1.4); p.position.set(-6, -2, 6); scene.add(p);
  return { d, p };
}
const glowSprite = (color, scale) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, blending: ADD, transparent: true, depthWrite: false })); s.scale.setScalar(scale); return s; };
const C = (hex) => new THREE.Color(hex);
const HOT = [C(0xffffff), C(0xffe066), C(0xff9a1f), C(0xff4d1f)];
const PARTY = [C(0xc6ff2e), C(0xff5a1f), C(0x6fe2ff), C(0xffc53d), C(0xff2bd6), C(0xffffff)];
const tmpO = new THREE.Object3D(), tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();

// ------------------------------------------------------------------ the 25 hypes
// build(api) returns update(t, dt, k) where k = t / dur
export const HYPES = {
  warp: {
    name: 'Warp Drive', rarity: 'uncommon', dur: 5, color: '#ffffff', style: 'zoom', sfx: 'whoosh',
    title: 'WARP SPEED', sub: 'PACE UP · REALITY BENDING', hint: 'Speed up by 0.4+ mph',
    lines: ['Warp speed engaged.', 'Punch it.', 'Light speed, baby.'],
    build({ scene, cam }) {
      const N = 1500, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), col = new Float32Array(N * 6);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const st = Array.from({ length: N }, () => { const a = rand(0, TAU), r = rand(2.4, 18); return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(-230, 8), hue: Math.random() }; });
      const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: ADD, depthWrite: false })); lines.frustumCulled = false; scene.add(lines);
      const core = glowSprite(0x9fd8ff, 6); core.position.z = -60; scene.add(core);
      return (t, dt, k) => {
        const v = 20 + 360 * Math.pow(Math.min(1, k * 1.7), 2) * (k > .85 ? 1 - (k - .85) / .15 : 1);
        cam.rotation.z += dt * (.3 + k * 1.4);
        core.scale.setScalar(6 + v * .06);
        for (let i = 0; i < N; i++) {
          const s = st[i]; s.z += v * dt; if (s.z > 9) s.z -= 239;
          const len = .3 + v * .04, j = i * 6;
          pos[j] = pos[j + 3] = s.x; pos[j + 1] = pos[j + 4] = s.y; pos[j + 2] = s.z; pos[j + 5] = s.z - len;
          tmpC.setHSL((.55 + s.hue * .15 - k * .5 + 1) % 1, .9, .55 + .3 * (1 - k));
          col[j] = tmpC.r; col[j + 1] = tmpC.g; col[j + 2] = tmpC.b; col[j + 3] = col[j + 4] = col[j + 5] = 0;
        }
        g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
      };
    },
  },

  meteor: {
    name: 'Meteor Shower', rarity: 'rare', dur: 5.5, color: '#ff8a3d', style: 'slam', sfx: 'whoosh',
    title: 'MAX BLAST', sub: 'INCOMING · DO NOT LOOK UP', hint: 'Start a Max Blast',
    lines: ['Incoming!', 'Meteors. Run faster.', 'The sky is falling and so is your resting heart rate.'],
    build({ scene, w, h, shake }) {
      const trail = particles(4000, { size: .5 }), boom = particles(3000, { size: .35, gravity: 9 }); scene.add(trail.obj, boom.obj);
      const ms = Array.from({ length: 22 }, (_, i) => ({ at: i * .16 + rand(0, .3), x: rand(-w * .2, w * .7), y: h / 2 + rand(1, 4), z: rand(-6, 1), vx: -rand(4, 8), vy: -rand(10, 15), on: false, done: false, spr: null }));
      let booms = 0;
      return (t, dt) => {
        for (const m of ms) {
          if (m.done || t < m.at) continue;
          if (!m.on) { m.on = true; m.spr = glowSprite(0xffc080, 1.8); scene.add(m.spr); }
          m.x += m.vx * dt; m.y += m.vy * dt; m.spr.position.set(m.x, m.y, m.z);
          for (let i = 0; i < 4; i++) trail.emit(m.x + rand(-.1, .1), m.y + rand(-.1, .1), m.z, rand(-.6, .6), rand(-.6, .6), 0, rand(.3, .7), pick(HOT));
          if (m.y < -h / 2 + .4) {
            m.done = true; scene.remove(m.spr); booms++;
            for (let i = 0; i < 110; i++) boom.emit(m.x, m.y, m.z, rand(-6, 6), rand(2, 10), rand(-3, 3), rand(.6, 1.4), pick(HOT));
            shake(.3); if (booms <= 3) { flash('#ff7a2e', .1); sfx('boom'); }
          }
        }
        trail.update(dt); boom.update(dt);
      };
    },
  },

  neonTunnel: {
    name: 'Neon Tunnel', rarity: 'epic', dur: 5.5, color: '#ff2bd6', style: 'glitch', sfx: 'synth',
    title: 'FLOW STATE', sub: 'LOCKED IN · DO NOT DISTURB', hint: 'Hold above cruise speed for 5 minutes',
    lines: ['Flow state. You are the belt now.', 'Locked in.'],
    build({ scene, cam }) {
      const rings = [];
      for (let i = 0; i < 34; i++) {
        const sides = i % 2 ? 6 : 48;
        const m = new THREE.Mesh(new THREE.TorusGeometry(6.5, .07, 6, sides), new THREE.MeshBasicMaterial({ transparent: true, blending: ADD, depthWrite: false }));
        m.position.z = -i * 6; scene.add(m); rings.push(m);
      }
      return (t, dt, k) => {
        const v = 22 + 45 * k;
        cam.rotation.z = Math.sin(t * .9) * .5;
        rings.forEach((r, i) => {
          r.position.z += v * dt; if (r.position.z > 10) r.position.z -= 204;
          r.rotation.z += dt * (i % 2 ? 1.2 : -.8);
          r.material.color.setHSL((i * .05 + t * .35) % 1, 1, .55);
          r.material.opacity = clamp((r.position.z + 200) / 60, 0, 1);
        });
      };
    },
  },

  shatter: {
    name: 'Pane Shatter', rarity: 'uncommon', dur: 4.5, color: '#c6ff2e', style: 'glitch', sfx: null,
    title: 'SPRINT LANDED', sub: 'YOU BROKE THE SCREEN', hint: 'Land a sprint event',
    lines: ['Smashed it.', 'You broke the screen. Worth it.', 'Glass everywhere. Keep walking.'],
    build({ scene, w, h, shake }) {
      const cols = 14, rows = 9, P = [];
      for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
        const edge = x === 0 || y === 0 || x === cols || y === rows;
        P.push([(x / cols - .5) * w + (edge ? 0 : rand(-.3, .3) * w / cols), (y / rows - .5) * h + (edge ? 0 : rand(-.3, .3) * h / rows)]);
      }
      const at = (x, y) => P[y * (cols + 1) + x], shards = [];
      const glass = new THREE.MeshBasicMaterial({ color: 0xc6ff2e, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: ADD, depthWrite: false });
      const edgeM = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: ADD });
      const tri = (a, b, c) => {
        const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3, g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a[0] - cx, a[1] - cy, 0, b[0] - cx, b[1] - cy, 0, c[0] - cx, c[1] - cy, 0]), 3));
        const m = new THREE.Mesh(g, glass); m.position.set(cx, cy, 0); m.add(new THREE.LineLoop(g, edgeM));
        const d = Math.hypot(cx, cy) + .6; m.userData = { v: new THREE.Vector3(cx / d * rand(3, 9) / d * 3, cy / d * rand(3, 9) / d * 3 + rand(1, 4), rand(3, 12)), w: new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6)) };
        scene.add(m); shards.push(m);
      };
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { tri(at(x, y), at(x + 1, y), at(x + 1, y + 1)); tri(at(x, y), at(x + 1, y + 1), at(x, y + 1)); }
      // cracks radiating from the impact
      const cg = new THREE.BufferGeometry(), cp = [];
      for (let r = 0; r < 12; r++) { let x = 0, y = 0, a = r / 12 * TAU + rand(-.2, .2); for (let s = 0; s < 9; s++) { const L = rand(.4, 1.1) * Math.max(w, h) / 14; const nx = x + Math.cos(a) * L, ny = y + Math.sin(a) * L; cp.push(x, y, .01, nx, ny, .01); x = nx; y = ny; a += rand(-.5, .5); } }
      cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); const cracks = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: ADD })); scene.add(cracks);
      let broken = false;
      return (t, dt, k) => {
        if (t < .5) { glass.opacity = .14; edgeM.opacity = 0; cg.setDrawRange(0, Math.floor(cp.length / 3 * (t / .5))); return; }
        if (!broken) { broken = true; shake(.6); flash('#ffffff', .15); sfx('shatter'); scene.remove(cracks); edgeM.opacity = .7; }
        for (const s of shards) { const u = s.userData; s.position.addScaledVector(u.v, dt); u.v.y -= 11 * dt; s.rotation.x += u.w.x * dt; s.rotation.y += u.w.y * dt; s.rotation.z += u.w.z * dt; }
        glass.opacity = .16 * (1 - k); edgeM.opacity = .7 * (1 - k);
      };
    },
  },

  confetti: {
    name: 'Confetti Cannons', rarity: 'rare', dur: 5, color: '#ffc53d', style: 'slam', sfx: 'boom',
    title: 'MILE DOWN', sub: 'THE CANNONS HAVE SPOKEN', hint: 'Finish a mile',
    lines: ['Mile down. Fire the cannons.', 'Another mile. The crowd goes feral.'],
    build({ scene, w, h, shake, opts }) {
      if (opts && opts.mile) this.title = `MILE ${opts.mile}`;
      const N = 1100, mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.17, .3), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
      mesh.frustumCulled = false; scene.add(mesh);
      const st = Array.from({ length: N }, (_, i) => ({ on: false, side: i % 2 ? 1 : -1, at: Math.floor(i / (N / 3)) * .55 + rand(0, .12), p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(rand(0, 6), rand(0, 6), 0), w: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)) }));
      st.forEach((s, i) => mesh.setColorAt(i, pick(PARTY)));
      const cannons = [-1, 1].map(side => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.5, .7, 2.2, 20), toonMat({ color: 0x1a222c, metalness: .6, roughness: .3, emissive: 0x223300 })); c.position.set(side * (w / 2 - 1), -h / 2 + .6, 0); c.rotation.z = side * .55; scene.add(c); return c; });
      lights(scene, 0xffffff, 0xc6ff2e);
      let volley = -1;
      return (t, dt) => {
        const vol = Math.floor(t / .55); if (vol !== volley && vol < 3) { volley = vol; shake(.25); if (vol > 0) sfx('boom'); cannons.forEach(c => c.scale.set(1, .8, 1)); }
        cannons.forEach(c => c.scale.y = lerp(c.scale.y, 1, dt * 8));
        st.forEach((s, i) => {
          if (!s.on) {
            if (t < s.at) { tmpO.position.set(0, -999, 0); tmpO.scale.setScalar(0); tmpO.updateMatrix(); mesh.setMatrixAt(i, tmpO.matrix); return; }
            s.on = true; s.p.set(s.side * (w / 2 - 1.3), -h / 2 + 1.4, rand(-1, 1));
            const a = Math.PI / 2 + s.side * rand(.25, .7), sp = rand(10, 17); s.v.set(Math.cos(a) * sp, Math.sin(a) * sp, rand(-2, 2));
          }
          s.v.y -= 7 * dt; s.v.multiplyScalar(Math.exp(-1.1 * dt)); s.v.x += Math.sin(t * 6 + i) * dt * 2; s.p.addScaledVector(s.v, dt);
          s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
          tmpO.position.copy(s.p); tmpO.rotation.copy(s.r); tmpO.scale.setScalar(1); tmpO.updateMatrix(); mesh.setMatrixAt(i, tmpO.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      };
    },
  },

  dragon: {
    name: 'Golden Dragon', rarity: 'legendary', dur: 6.5, color: '#ffc53d', style: 'wobble', sfx: 'roar',
    title: 'GOLDEN MILE', sub: 'A DRAGON HAS ENTERED THE GYM · 2× XP', hint: 'Enter the Golden Mile',
    lines: ['Golden mile. The dragon is awake.', 'Double X P. The dragon demands speed.'],
    build({ scene, w, h }) {
      lights(scene, 0xfff1c0, 0xff5a1f, 1.2);
      const SEG = 72, body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), toonMat({ roughness: .35, metalness: .55 }), SEG);
      for (let i = 0; i < SEG; i++) body.setColorAt(i, tmpC.setHSL(lerp(.13, .0, i / SEG), 1, lerp(.55, .4, i / SEG)));
      body.frustumCulled = false; scene.add(body);
      const head = new THREE.Group(), gold = toonMat({ color: 0xffc53d, metalness: .7, roughness: .3, emissive: 0x442200 });
      const skull = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 14), gold); skull.scale.set(1.5, 1, 1); head.add(skull);
      for (const s of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(.22, 1.6, 10), gold); horn.position.set(-.6, .9, s * .5); horn.rotation.set(s * .3, 0, .9); head.add(horn);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2b2b })); eye.position.set(.9, .35, s * .55); head.add(eye);
      }
      scene.add(head);
      const fire = particles(3000, { size: .7 }); scene.add(fire.obj);
      const path = tt => new THREE.Vector3(-w / 2 - 6 + (w + 12) * (tt / 6.2), Math.sin(tt * 2.1) * h * .24 + Math.sin(tt * 5.3) * .5, Math.sin(tt * 1.3) * 2.5);
      const dir = new THREE.Vector3();
      return (t, dt) => {
        for (let i = 0; i < SEG; i++) {
          const p = path(t - i * .05), sc = lerp(.95, .18, i / SEG) * (1 + .12 * Math.sin(t * 9 - i * .5));
          tmpO.position.copy(p); tmpO.rotation.set(0, 0, 0); tmpO.scale.setScalar(sc); tmpO.updateMatrix(); body.setMatrixAt(i, tmpO.matrix);
        }
        body.instanceMatrix.needsUpdate = true;
        const hp = path(t + .05); head.position.copy(hp); dir.copy(path(t + .1)).sub(hp).normalize();
        head.rotation.z = Math.atan2(dir.y, dir.x); head.rotation.y = -Math.atan2(dir.z, Math.hypot(dir.x, dir.y));
        if (Math.sin(t * 1.7) > -.2) for (let i = 0; i < 10; i++) fire.emit(hp.x + dir.x * 1.6, hp.y + dir.y * 1.6, hp.z, dir.x * rand(8, 13) + rand(-1.5, 1.5), dir.y * rand(8, 13) + rand(-1.5, 1.5), rand(-1, 1), rand(.4, .8), pick(HOT), 1.5);
        fire.update(dt);
      };
    },
  },

  kaiju: {
    name: 'Kaiju Stomp', rarity: 'epic', dur: 5, color: '#9dff5a', style: 'slam', sfx: null,
    title: 'NEGATIVE SPLIT', sub: 'FASTER THAN YOUR LAST MILE · STOMP', hint: 'Run a mile faster than the one before',
    lines: ['Negative split. Stomp.', 'Faster than last mile. The kaiju approves.'],
    build({ scene, w, h, shake }) {
      lights(scene, 0xffffff, 0x9dff5a);
      const skin = toonMat({ color: 0x2f5a2a, roughness: .8, flatShading: true, emissive: 0x0a1a05 });
      const claw = toonMat({ color: 0xf2efe4, roughness: .4 });
      const foot = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.6, 12, 9), skin); leg.position.y = 6.8; foot.add(leg);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(6, 1.6, 3.6, 3, 1, 2), skin); sole.position.y = .8; foot.add(sole);
      for (let i = 0; i < 4; i++) {
        const toe = new THREE.Mesh(new THREE.SphereGeometry(.85, 10, 8), skin); toe.position.set(-2.2 + i * 1.45, .7, 1.9); foot.add(toe);
        const c = new THREE.Mesh(new THREE.ConeGeometry(.28, 1.1, 8), claw); c.position.set(-2.2 + i * 1.45, .4, 2.7); c.rotation.x = Math.PI / 2.4; foot.add(c);
      }
      scene.add(foot);
      const dust = particles(2400, { size: .7, gravity: 2 }); scene.add(dust.obj);
      const ground = -h / 2 + .2, stomps = [{ at: 1.0, x: -w * .22 }, { at: 2.6, x: w * .22 }];
      let fired = 0;
      return (t, dt, k) => {
        const s = stomps[t < 1.85 ? 0 : 1], ph = t - (s.at - 1);
        let y;
        if (ph < .75) y = lerp(h + 2, ground + 4, E.outCubic(ph / .75)) + Math.sin(t * 30) * .05;
        else if (ph < 1) y = lerp(ground + 4, ground, E.inCubic((ph - .75) / .25));
        else y = ground + (k > .85 ? (k - .85) * 80 : 0);
        foot.position.set(s.x, y, -2); foot.rotation.y = .25;
        if (fired < stomps.length && t >= stomps[fired].at) {
          const sx = stomps[fired].x; fired++; shake(1.1); flash('#c6ff2e', .1); sfx('bigboom');
          for (let i = 0; i < 500; i++) { const a = rand(0, TAU), sp = rand(3, 14); dust.emit(sx + Math.cos(a) * 2.5, ground + .3, -2 + Math.sin(a) * 2, Math.cos(a) * sp, rand(.5, 4), Math.sin(a) * sp * .6, rand(.8, 1.8), pick([C(0x9d8a6a), C(0x6e6050), C(0xc6ff2e)]), 1.2); }
        }
        dust.update(dt);
      };
    },
  },

  blackHole: {
    name: 'The Void', rarity: 'uncommon', dur: 5.5, color: '#b388ff', style: 'zoom', sfx: 'drone',
    title: 'THE VOID HUNGERS', sub: 'PACE DOWN · STARE INTO THE ABYSS · THEN COME BACK', hint: 'Drop speed by 0.4+ mph',
    lines: ['The void is hungry. Feed it miles.', 'Slower. The abyss stares back.'],
    build({ scene, cam, w, h }) {
      const N = 8000, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), st = [];
      for (let i = 0; i < N; i++) { const r = 1.2 + Math.pow(Math.random(), 1.6) * 8.5; st.push({ r, a: rand(0, TAU), y: rand(-1, 1) * .12 * r / 3 }); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const disk = new THREE.Points(g, new THREE.PointsMaterial({ size: .09, map: GLOW, vertexColors: true, transparent: true, blending: ADD, depthWrite: false }));
      const rig = new THREE.Group(); rig.position.set(-w * .27, -h * .06, 0); rig.scale.setScalar(.72); scene.add(rig);   // keep the speed readout clear
      const grp = new THREE.Group(); grp.add(disk); grp.rotation.x = 1.18; rig.add(grp);
      const hole = new THREE.Mesh(new THREE.SphereGeometry(1.05, 32, 24), new THREE.MeshBasicMaterial({ color: 0x000000 })); rig.add(hole);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, .06, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffc58a, blending: ADD, transparent: true })); rig.add(ring);
      const halo = glowSprite(0xff7a3d, 6); halo.position.z = -.5; rig.add(halo);
      return (t, dt, k) => {
        rig.scale.setScalar(.72 + .25 * E.inOut(k)); rig.rotation.z = t * .08;
        const col0 = k > .88 ? 1 - (k - .88) / .12 : 1;
        for (let i = 0; i < N; i++) {
          const s = st[i]; s.a += dt * 2.4 / Math.pow(s.r, 1.5) * (1 + k * 2.5); s.r -= dt * .35 * (1 + k * 3) / s.r;
          if (s.r < 1.08) { s.r = rand(7.5, 9.7); s.a = rand(0, TAU); }
          const j = i * 3; pos[j] = Math.cos(s.a) * s.r; pos[j + 1] = s.y; pos[j + 2] = Math.sin(s.a) * s.r;
          const f = (s.r - 1.1) / 8.6; tmpC.setHSL(lerp(.09, .78, f), 1, lerp(.85, .45, f));
          col[j] = tmpC.r * col0; col[j + 1] = tmpC.g * col0; col[j + 2] = tmpC.b * col0;
        }
        g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
        ring.scale.setScalar(1 + .05 * Math.sin(t * 7)); halo.material.opacity = .7 + .3 * Math.sin(t * 3);
      };
    },
  },

  lightning: {
    name: 'Lightning Storm', rarity: 'rare', dur: 5, color: '#9fd8ff', style: 'glitch', sfx: null,
    title: 'STROBE', sub: 'THUNDER INTERVALS · 20 FAST / 10 EASY', hint: 'Start a Strobe event',
    lines: ['Storm incoming. Ride the lightning.', 'Thunder intervals. Go.'],
    build({ scene, w, h, shake }) {
      const rainN = 700, rg = new THREE.BufferGeometry(), rp = new Float32Array(rainN * 6), drops = Array.from({ length: rainN }, () => ({ x: rand(-w / 2 - 3, w / 2 + 3), y: rand(-h / 2, h / 2), z: rand(-5, 3), v: rand(18, 28) }));
      rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
      const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9fb8d8, transparent: true, opacity: .35, blending: ADD })); rain.frustumCulled = false; scene.add(rain);
      const bolt = () => {
        let pts = [[rand(-w * .45, w * .45), h / 2 + 1], [rand(-w * .45, w * .45), -h / 2 - 1]];
        for (let lvl = 0, d = w * .14; lvl < 7; lvl++, d *= .55) { const n = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; n.push([(a[0] + b[0]) / 2 + rand(-d, d), (a[1] + b[1]) / 2 + rand(-d * .3, d * .3)], b); } pts = n; }
        const segs = []; for (let i = 1; i < pts.length; i++) segs.push(pts[i - 1][0], pts[i - 1][1], 0, pts[i][0], pts[i][1], 0);
        for (let b = 0; b < 3; b++) { let [x, y] = pick(pts.slice(10, -10)); const dir = Math.random() < .5 ? -1 : 1; for (let s = 0; s < 14; s++) { const nx = x + dir * rand(.1, .5), ny = y - rand(.2, .6); segs.push(x, y, 0, nx, ny, 0); x = nx; y = ny; } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
        const grp = new THREE.Group();
        grp.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: ADD })));
        for (const o of [-.05, .05, -.11, .11]) { const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x6fa8ff, transparent: true, opacity: .45, blending: ADD })); l.position.x = o; grp.add(l); }
        return grp;
      };
      const strikes = [.25, 1.1, 1.85, 2.6, 3.35, 4.1].map(at => ({ at, obj: null, done: false }));
      return (t, dt) => {
        drops.forEach((d, i) => { d.y -= d.v * dt; d.x -= d.v * .25 * dt; if (d.y < -h / 2 - 1) { d.y = h / 2 + 1; d.x = rand(-w / 2 - 3, w / 2 + 3); } const j = i * 6; rp[j] = d.x; rp[j + 1] = d.y; rp[j + 2] = d.z; rp[j + 3] = d.x + .2; rp[j + 4] = d.y + .8; rp[j + 5] = d.z; });
        rg.attributes.position.needsUpdate = true;
        for (const s of strikes) {
          if (!s.obj && !s.done && t >= s.at) { s.obj = bolt(); scene.add(s.obj); shake(.35); flash('#cfe4ff', .12); sfx('thunder'); }
          if (s.obj) { const a = t - s.at; const o = a < .4 ? (a < .08 || a > .16 ? 1 : .35) * (1 - a / .4) : 0; s.obj.children.forEach((l, i) => l.material.opacity = o * (i ? .45 : 1)); if (a > .4) { scene.remove(s.obj); s.obj = null; s.done = true; } }
        }
      };
    },
  },

  disco: {
    name: 'Disco Inferno', rarity: 'epic', dur: 6, color: '#ff2bd6', style: 'wobble', sfx: 'disco',
    title: 'HAT TRICK', sub: '3 SPRINTS IN A ROW · THE CLUB IS OPEN', hint: 'Land 3 sprints in a row',
    lines: ['Hat trick. The club is open.', 'Three in a row. Disco mode.'],
    build({ scene, w, h }) {
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 3), toonMat({ color: 0xe8e8f0, metalness: .4, roughness: .15, flatShading: true })); scene.add(ball);
      const str = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 20, 0)]), new THREE.LineBasicMaterial({ color: 0x888888 })); ball.add(str);
      const cols = [0xff2bd6, 0x6fe2ff, 0xc6ff2e, 0xffc53d], pl = cols.map(c => { const l = new THREE.PointLight(c, 60, 0, 1.2); scene.add(l); return l; });
      scene.add(new THREE.AmbientLight(0x404050, 1));
      const beams = [];
      for (let i = 0; i < 10; i++) {
        const geo = new THREE.ConeGeometry(1.3, 16, 20, 1, true); geo.translate(0, -8, 0);
        const b = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cols[i % 4], transparent: true, opacity: .13, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
        b.userData = { a: i / 10 * TAU, s: rand(.6, 1.4) * (i % 2 ? 1 : -1) }; ball.add(b); beams.push(b);
      }
      const spots = Array.from({ length: 26 }, (_, i) => { const s = glowSprite(cols[i % 4], rand(1, 2.4)); s.userData = { a: rand(0, TAU), r: rand(2, w / 2), sp: rand(-1, 1) }; scene.add(s); return s; });
      return (t, dt, k) => {
        ball.position.y = lerp(h / 2 + 3, h * .2, E.outBack(clamp(t / 1.1, 0, 1)));
        ball.rotation.y += dt * 1.6;
        pl.forEach((l, i) => { const a = t * 2 + i * TAU / 4; l.position.set(Math.cos(a) * 4, ball.position.y + Math.sin(a * 1.3) * 2, 4); });
        beams.forEach(b => { b.rotation.z = Math.sin(t * b.userData.s + b.userData.a) * 1.1; b.rotation.x = Math.cos(t * .7 * b.userData.s + b.userData.a) * .6; });
        spots.forEach(s => { s.userData.a += dt * s.userData.sp * 2; s.position.set(Math.cos(s.userData.a) * s.userData.r, -h * .25 + Math.sin(s.userData.a * 2) * h * .2, -1); s.material.opacity = .5 + .5 * Math.sin(t * 6 + s.userData.r); });
      };
    },
  },

  ducks: {
    name: 'Rubber Duck Apocalypse', rarity: 'epic', dur: 6, color: '#ffd23f', style: 'wobble', sfx: null,
    title: 'MYSTERY BOX', sub: 'YOU OPENED IT · THE DUCKS ARE OUT', hint: 'Open a Mystery Box',
    lines: ['Mystery box. Oh no. Ducks.', 'It was ducks. It was always ducks.'],
    build({ scene, w, h, shake }) {
      lights(scene, 0xffffff, 0xffc53d, 1.1);
      const N = 170, yellow = toonMat({ color: 0xffd23f, roughness: .35 }), orange = toonMat({ color: 0xff7a1f, roughness: .4 }), black = new THREE.MeshBasicMaterial({ color: 0x111111 });
      const bodyG = new THREE.SphereGeometry(1, 14, 10); bodyG.scale(1.25, .85, 1);
      const headG = new THREE.SphereGeometry(.62, 12, 10); headG.translate(.75, .8, 0);
      const beakG = new THREE.ConeGeometry(.24, .55, 10); beakG.rotateZ(-Math.PI / 2); beakG.translate(1.45, .72, 0);
      const eyeG = new THREE.SphereGeometry(.09, 8, 6); eyeG.translate(1.12, 1.0, .3);
      const parts = [new THREE.InstancedMesh(bodyG, yellow, N), new THREE.InstancedMesh(headG, yellow, N), new THREE.InstancedMesh(beakG, orange, N), new THREE.InstancedMesh(eyeG, black, N)];
      parts.forEach(p => { p.frustumCulled = false; scene.add(p); });
      const floor = -h / 2 + .7, st = Array.from({ length: N }, () => ({ at: rand(0, 2.6), p: new THREE.Vector3(rand(-w / 2, w / 2), h / 2 + rand(1, 3), rand(-4, 2)), v: new THREE.Vector3(0, 0, 0), r: rand(0, TAU), wr: rand(-4, 4), s: rand(.3, .7), b: 0 }));
      let squeaks = 0;
      return (t, dt) => {
        st.forEach((d, i) => {
          if (t > d.at) {
            d.v.y -= 15 * dt; d.p.addScaledVector(d.v, dt); d.r += d.wr * dt;
            if (d.p.y < floor + d.s * .8 && d.v.y < 0) { d.p.y = floor + d.s * .8; d.v.y *= -.55; d.v.x = rand(-3, 3); d.wr = rand(-6, 6); d.b++; if (d.b === 1 && squeaks++ < 14) sfx('squeak'); if (d.b === 1 && Math.random() < .08) shake(.15); }
          }
          tmpO.position.copy(d.p); tmpO.rotation.set(Math.sin(t * 5 + i) * .2, d.r, Math.sin(t * 3 + i) * .25); tmpO.scale.setScalar(t > d.at ? d.s : 0); tmpO.updateMatrix();
          parts.forEach(p => p.setMatrixAt(i, tmpO.matrix));
        });
        parts.forEach(p => p.instanceMatrix.needsUpdate = true);
      };
    },
  },

  rocket: {
    name: 'Liftoff', rarity: 'rare', dur: 5.5, color: '#ffffff', style: 'slam', sfx: 'launch',
    title: 'LIFTOFF', sub: 'WARM-UP DONE · CRUISE ALTITUDE AHEAD', hint: 'Finish the warm-up',
    lines: ['Warm up done. Liftoff.', 'Ignition. We have liftoff.'],
    build({ scene, h, shake }) {
      lights(scene, 0xffffff, 0xff9a1f);
      const r = new THREE.Group(), white = toonMat({ color: 0xf4f6f8, roughness: .3, metalness: .2 }), red = toonMat({ color: 0xff3b2e, roughness: .4 });
      r.add(new THREE.Mesh(new THREE.CylinderGeometry(.7, .75, 4, 28), white));
      const nose = new THREE.Mesh(new THREE.ConeGeometry(.7, 1.7, 28), red); nose.position.y = 2.85; r.add(nose);
      for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.1, 1.3, 1), red); const a = i / 3 * TAU; f.position.set(Math.cos(a) * .8, -1.5, Math.sin(a) * .8); f.rotation.y = -a; r.add(f); }
      const win = new THREE.Mesh(new THREE.CircleGeometry(.3, 24), new THREE.MeshBasicMaterial({ color: 0x6fe2ff })); win.position.set(0, .8, .72); r.add(win);
      const flameG = new THREE.ConeGeometry(.55, 2.6, 18, 1, true); flameG.rotateX(Math.PI); flameG.translate(0, -3.3, 0);
      const flame = new THREE.Mesh(flameG, new THREE.MeshBasicMaterial({ color: 0xff9a1f, transparent: true, opacity: .9, blending: ADD, depthWrite: false })); r.add(flame);
      const core = glowSprite(0xffe9a0, 2.4); core.position.y = -2.4; r.add(core);
      scene.add(r);
      const smoke = particles(2500, { size: 1.1, gravity: -.6 }); scene.add(smoke.obj);
      const grey = [C(0x1e1e24), C(0x2a2a30), C(0x34302c)];
      let y = -h / 2 + 2.2, v = 0;
      return (t, dt) => {
        if (t > 1.3) { v += 9 * dt * (1 + t * .5); y += v * dt; }
        r.position.set(Math.sin(t * 40) * (t < 1.3 ? .06 : .02), y, 0); r.rotation.z = Math.sin(t * 2) * .04;
        flame.scale.set(1 + .2 * Math.sin(t * 50), 1 + .4 * Math.random() + (t > 1.3 ? .8 : 0), 1); core.scale.setScalar(2.2 + Math.random());
        shake(t < 1.3 ? .12 : Math.max(0, .35 - (t - 1.3) * .12));
        const base = y - 3.4;
        for (let i = 0; i < (t < 1.3 ? 6 : 7); i++) {
          const side = Math.random() < .5 ? -1 : 1;
          if (base < -h / 2 + 1.5) smoke.emit(rand(-.4, .4), -h / 2 + .6, rand(-.5, .5), side * rand(2, 9), rand(0, 1.2), rand(-1, 1), rand(1, 2.2), pick(grey), 1);
          else smoke.emit(rand(-.3, .3), base, 0, rand(-.8, .8), -rand(1, 4), rand(-.5, .5), rand(.8, 1.6), pick(grey), 1);
        }
        smoke.update(dt);
      };
    },
  },

  volcano: {
    name: 'Volcanic Burn', rarity: 'legendary', dur: 6, color: '#ff4d1f', style: 'slam', sfx: 'rumble',
    title: 'ERUPTION', sub: 'CALORIE GOAL · YOU ARE NOW MOLTEN', hint: 'Hit your calorie goal',
    lines: ['Calorie goal. Eruption.', 'You are molten. Five hundred gone.'],
    build({ scene, h, shake, opts }) {
      if (opts && opts.kcal) this.sub = `${opts.kcal} KCAL BURNED · YOU ARE NOW MOLTEN`;
      lights(scene, 0xffb080, 0xff4d1f, 1.1);
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(5.2, 4.2, 9, 3), toonMat({ color: 0x2a1a14, roughness: .95, flatShading: true, emissive: 0x220500 }));
      const top = -h / 2 + 3.6; mtn.position.y = top - 2.1; scene.add(mtn);
      const crater = glowSprite(0xff7a1f, 4); crater.position.set(0, top, .5); scene.add(crater);
      const lava = particles(5000, { size: .42, gravity: 9 }); scene.add(lava.obj);
      const bombs = particles(400, { size: 1.1, gravity: 7 }); scene.add(bombs.obj);
      const bursts = [.2, 1.4, 2.6, 3.6]; let bi = 0;
      return (t, dt) => {
        shake(.08 + .05 * Math.sin(t * 13));
        if (bi < bursts.length && t >= bursts[bi]) { bi++; shake(.6); sfx('boom'); flash('#ff5a1f', .08); for (let i = 0; i < 24; i++) bombs.emit(rand(-.4, .4), top, 0, rand(-6, 6), rand(9, 16), rand(-2, 2), rand(1.5, 2.6), pick(HOT)); }
        const rate = 40 + 60 * Math.max(0, Math.sin(t * 2.2));
        for (let i = 0; i < rate * dt * 30; i++) lava.emit(rand(-.5, .5), top, rand(-.3, .3), rand(-4, 4), rand(7, 15), rand(-2, 2), rand(1, 2.2), pick(HOT));
        crater.scale.setScalar(4 + Math.sin(t * 9) * .6);
        lava.update(dt); bombs.update(dt);
      };
    },
  },

  fireworks: {
    name: 'Grand Finale', rarity: 'mythic', dur: 7, color: '#c6ff2e', style: 'zoom', sfx: null,
    title: 'FIVE MILES', sub: 'DAILY GOAL · LEGENDARY · THE SKY IS ON FIRE', hint: 'Complete the distance you picked',
    lines: ['Five miles. The sky is yours.', 'Goal complete. Light it up.'],
    build({ scene, w, h, shake, opts }) {
      if (opts && opts.goalMi) { const g = +opts.goalMi; this.title = `${g % 1 ? g.toFixed(1) : g} MILES`; this.sub = 'DISTANCE GOAL · LEGENDARY · THE SKY IS ON FIRE'; }
      const P = particles(9000, { size: .32, gravity: 2.6 }); scene.add(P.obj);
      const shells = Array.from({ length: 11 }, (_, i) => ({ at: i * .5 + rand(0, .25), x: rand(-w * .4, w * .4), apex: rand(.5, h / 2 - .8), y: -h / 2 - .5, done: false, kind: pick(['peony', 'ring', 'willow', 'double']), c1: pick(PARTY), c2: pick(PARTY) }));
      return (t, dt) => {
        for (const s of shells) {
          if (s.done || t < s.at) continue;
          s.y += 16 * dt; P.emit(s.x + rand(-.05, .05), s.y, 0, rand(-.3, .3), -rand(1, 2), 0, .4, C(0xffd9a0));
          if (s.y >= s.apex) {
            s.done = true; shake(.2); sfx('boom');
            const n = 380;
            for (let i = 0; i < n; i++) {
              let vx, vy, vz; const sp = s.kind === 'willow' ? rand(3, 5) : rand(4.5, 7);
              if (s.kind === 'ring') { const a = i / n * TAU; vx = Math.cos(a) * sp; vy = Math.sin(a) * sp; vz = rand(-.3, .3); }
              else { const u = rand(-1, 1), a = rand(0, TAU), q = Math.sqrt(1 - u * u); vx = q * Math.cos(a) * sp; vy = u * sp; vz = q * Math.sin(a) * sp; }
              const c = s.kind === 'willow' ? C(0xffc53d) : (s.kind === 'double' && i % 2 ? s.c2 : s.c1);
              P.emit(s.x, s.y, 0, vx, vy, vz, s.kind === 'willow' ? rand(2.2, 3) : rand(1.2, 2), c, s.kind === 'willow' ? 1.6 : .6);
            }
          }
        }
        if (Math.random() < .5) P.emit(rand(-w / 2, w / 2), rand(-h / 4, h / 2), rand(-2, 2), 0, 0, 0, .15, C(0xffffff));
        P.update(dt);
      };
    },
  },

  galaxy: {
    name: 'Galaxy Brain', rarity: 'legendary', dur: 6.5, color: '#b388ff', style: 'zoom', sfx: 'riser',
    title: 'LEVEL UP', sub: 'A NEW GALAXY HAS FORMED IN YOUR LEGS', hint: 'Level up',
    lines: ['Level up. Galaxy brain unlocked.', 'New level. You contain multitudes.'],
    build({ scene, cam, opts }) {
      if (opts && opts.level) this.title = `LEVEL ${opts.level}`;
      const N = 11000, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), home = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const arm = i % 4, r = Math.pow(Math.random(), .55) * 9, a = arm / 4 * TAU + r * .85 + rand(-.35, .35) * (1.2 - r / 9), j = i * 3;
        home[j] = Math.cos(a) * r + rand(-.25, .25); home[j + 1] = rand(-1, 1) * .35 * (1 - r / 10); home[j + 2] = Math.sin(a) * r + rand(-.25, .25);
        tmpC.setHSL(r < 1.6 ? .12 : lerp(.6, .9, r / 9), r < 1.6 ? .6 : .9, r < 1.6 ? .85 : .6); col[j] = tmpC.r; col[j + 1] = tmpC.g; col[j + 2] = tmpC.b;
      }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const gal = new THREE.Points(g, new THREE.PointsMaterial({ size: .1, map: GLOW, vertexColors: true, transparent: true, blending: ADD, depthWrite: false }));
      const grp = new THREE.Group(); grp.add(gal); scene.add(grp);
      const core = glowSprite(0xfff1c0, 3); scene.add(core);
      let boomed = false;
      return (t, dt, k) => {
        grp.rotation.x = lerp(1.35, .55, E.inOut(Math.min(1, k * 1.4))); grp.rotation.y += dt * (.5 + k);
        cam.position.z = lerp(14, 9, E.inOut(Math.min(1, k * 1.3)));
        let f = 1;
        if (k > .68 && k < .8) f = 1 - E.inCubic((k - .68) / .12) * .97;
        else if (k >= .8) { f = .03 + E.outCubic((k - .8) / .2) * 4; if (!boomed) { boomed = true; flash('#ffffff', .16); sfx('bigboom'); } }
        for (let i = 0; i < N * 3; i++) pos[i] = home[i] * f;
        g.attributes.position.needsUpdate = true;
        core.scale.setScalar(k > .68 && k < .8 ? 3 + (k - .68) * 60 : 3); gal.material.opacity = k > .85 ? 1 - (k - .85) / .15 : 1;
      };
    },
  },

  outrun: {
    name: 'Outrun', rarity: 'epic', dur: 6, color: '#ff2bd6', style: 'glitch', sfx: 'synth',
    title: 'NEW TOP SPEED', sub: 'FASTEST YOU HAVE GONE TODAY · DRIVE', hint: 'Set a new top speed for the session',
    lines: ['New top speed. Drive.', 'Fastest yet. Synthwave approves.'],
    build({ scene, cam, opts }) {
      if (opts && opts.mph) this.sub = `${opts.mph.toFixed(1)} MPH · FASTEST YOU HAVE GONE TODAY`;
      cam.position.set(0, 1.2, 10); cam.lookAt(0, .6, -40);
      const grid = new THREE.GridHelper(240, 60, 0xff2bd6, 0xff2bd6); grid.position.y = -2.6; grid.material.transparent = true; grid.material.opacity = .7; grid.material.blending = ADD; scene.add(grid);
      const sc = document.createElement('canvas'); sc.width = sc.height = 256; const x = sc.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ffe14d'); gr.addColorStop(.5, '#ff7a3d'); gr.addColorStop(1, '#ff2bd6');
      x.fillStyle = gr; x.beginPath(); x.arc(128, 128, 126, 0, TAU); x.fill(); x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 8; i++) x.fillRect(0, 140 + i * 15, 256, 3 + i * 1.4);
      const sunT = new THREE.CanvasTexture(sc); sunT.colorSpace = THREE.SRGBColorSpace;
      const sun = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: sunT, transparent: true, blending: ADD, depthWrite: false })); sun.position.set(0, 6, -90); scene.add(sun);
      const glow = glowSprite(0xff2bd6, 60); glow.position.set(0, 4, -100); glow.material.opacity = .5; scene.add(glow);
      const ridge = []; for (let i = 0; i <= 40; i++) { const xx = -80 + i * 4, yy = -2.6 + (i % 2 ? rand(4, 12) : rand(0, 3)); ridge.push(new THREE.Vector3(xx, yy, -70)); }
      const mtn = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ridge), new THREE.LineBasicMaterial({ color: 0x6fe2ff, transparent: true, blending: ADD })); scene.add(mtn);
      return (t, dt, k) => { grid.position.z = (t * (12 + 40 * k)) % 4; sun.position.y = 6 + Math.sin(t) * .3; cam.position.x = Math.sin(t * .8) * .8; cam.lookAt(0, .6, -40); };
    },
  },

  skull: {
    name: 'Voxel Reaper', rarity: 'rare', dur: 5, color: '#ff3b3b', style: 'glitch', sfx: 'chomp',
    title: 'COMBO BROKEN', sub: 'THE BELT REMEMBERS · RUN IT BACK', hint: 'Miss a sprint event',
    lines: ['Combo broken. The reaper laughs.', 'Missed. Run it back.', 'Pain is temporary. Missed sprints are forever. Kidding. Go again.'],
    build({ scene, shake, w }) {
      lights(scene, 0xffffff, 0xff2b2b, 1.2);
      const map = ['....#######....', '..###########..', '.#############.', '###############', '###...###...###', '###...###...###', '###############', '.######.######.', '..###.....###..', '..###########..'], jawMap = ['..#.#.#.#.#.#..', '..###########..', '...#########...'];
      const cube = new THREE.BoxGeometry(.4, .4, .4), bone = toonMat({ color: 0xe9e2cf, roughness: .5, flatShading: true });
      const mk = (rows, y0) => { const out = []; rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') for (let z = 0; z < 2; z++) out.push(new THREE.Vector3((x - 7) * .42, (y0 - y) * .42, -z * .42)); })); return out; };
      const top = mk(map, 6), jaw = mk(jawMap, -4.3);
      const mkMesh = pts => { const m = new THREE.InstancedMesh(cube, bone, pts.length); m.frustumCulled = false; scene.add(m); return { m, pts, from: pts.map(() => new THREE.Vector3(rand(-14, 14), rand(-9, 9), rand(-8, 6))), d: pts.map(() => rand(0, .25)) }; };
      const A = mkMesh(top), B = mkMesh(jaw), grp = [A, B], OX = 3.6 * (w / 18);
      const eyes = [-2.1, 2.1].map(x => { const s = glowSprite(0xff2020, 1.8); s.position.set(x, 1.05, .4); scene.add(s); return s; });
      let blown = false;
      return (t, dt, k) => {
        const jawOpen = k > .3 && k < .8 ? Math.abs(Math.sin((t - 1.5) * 10)) * .7 : 0;
        const wob = Math.sin(t * 3) * .35;
        if (k > .82 && !blown) { blown = true; shake(.6); sfx('boom'); grp.forEach(g => g.from = g.pts.map(p => p.clone().multiplyScalar(rand(2.5, 5)).add(new THREE.Vector3(0, 0, rand(2, 8))))); }
        grp.forEach((g, gi) => g.pts.forEach((p, i) => {
          let f = blown ? 1 - E.outCubic(clamp((k - .82) / .18, 0, 1)) : E.outBack(clamp((k - g.d[i]) / .3, 0, 1));
          tmpO.position.lerpVectors(g.from[i], p, f); if (gi === 1) tmpO.position.y -= jawOpen;
          tmpO.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), wob); tmpO.position.x = tmpO.position.x * .8 + OX; tmpO.position.y *= .8;
          tmpO.rotation.set((1 - f) * 6, (1 - f) * 4, 0); tmpO.scale.setScalar(.8); tmpO.updateMatrix(); g.m.setMatrixAt(i, tmpO.matrix);
        }) || (g.m.instanceMatrix.needsUpdate = true));
        eyes.forEach((e, i) => { e.position.x = (i ? 2.1 : -2.1) * Math.cos(wob) * .8 + OX; e.position.y = 1.05 * .8; e.material.opacity = k > .3 && !blown ? .6 + .4 * Math.sin(t * 12) : 0; });
      };
    },
  },

  money: {
    name: 'Make It Rain', rarity: 'legendary', dur: 6, color: '#ffc53d', style: 'wobble', sfx: 'coins',
    title: 'JACKPOT', sub: '500 XP · IT IS RAINING · DO NOT SLIP', hint: 'Hit the jackpot in a Mystery Box',
    lines: ['Jackpot! Make it rain!', 'Five hundred X P. It is raining money.'],
    build({ scene, w, h }) {
      lights(scene, 0xfff1c0, 0xffc53d, 1.3);
      const NC = 520, coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(.42, .42, .07, 24), toonMat({ color: 0xffc53d, metalness: .85, roughness: .25, emissive: 0x3a2400 }), NC);
      const NB = 130, bills = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.25, .58), toonMat({ color: 0x4fbf6a, side: THREE.DoubleSide, roughness: .7, emissive: 0x0a2a10 }), NB);
      coins.frustumCulled = bills.frustumCulled = false; scene.add(coins, bills);
      const mk = n => Array.from({ length: n }, () => ({ at: rand(0, 3.2), p: new THREE.Vector3(rand(-w / 2, w / 2), h / 2 + rand(.5, 3), rand(-5, 3)), vy: -rand(2, 5), r: new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)), w: rand(4, 12), ph: rand(0, 6) }));
      const cs = mk(NC), bs = mk(NB);
      return (t, dt) => {
        cs.forEach((c, i) => { if (t > c.at) { c.vy = Math.max(c.vy - 12 * dt, -16); c.p.y += c.vy * dt; c.r.x += c.w * dt; c.r.y += c.w * .4 * dt; } tmpO.position.copy(c.p); tmpO.rotation.copy(c.r); tmpO.scale.setScalar(t > c.at ? 1 : 0); tmpO.updateMatrix(); coins.setMatrixAt(i, tmpO.matrix); });
        bs.forEach((b, i) => { if (t > b.at) { b.p.y -= 2.4 * dt; b.p.x += Math.sin(t * 2 + b.ph) * 1.5 * dt; } tmpO.position.copy(b.p); tmpO.rotation.set(Math.sin(t * 3 + b.ph) * .9, t + b.ph, Math.cos(t * 2 + b.ph) * .5); tmpO.scale.setScalar(t > b.at ? 1 : 0); tmpO.updateMatrix(); bills.setMatrixAt(i, tmpO.matrix); });
        coins.instanceMatrix.needsUpdate = bills.instanceMatrix.needsUpdate = true;
      };
    },
  },

  tornado: {
    name: 'Cow Tornado', rarity: 'epic', dur: 6.5, color: '#c6ff2e', style: 'wobble', sfx: 'wind',
    title: '×5 COMBO', sub: 'CHAOS TORNADO · COWS HAVE BEEN DETECTED', hint: 'Land 5 sprints in a row',
    lines: ['Five combo. There are cows in the tornado.', 'Chaos tornado. Moo.'],
    build({ scene, h }) {
      lights(scene, 0xffffff, 0xc6ff2e);
      const N = 5000, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
      const st = Array.from({ length: N }, () => ({ hh: Math.random(), a: rand(0, TAU), o: rand(-.4, .4), s: rand(.15, .35) }));
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const dust = new THREE.Points(g, new THREE.PointsMaterial({ size: .16, map: GLOW, vertexColors: true, transparent: true, blending: ADD, depthWrite: false })); scene.add(dust);
      const white = toonMat({ color: 0xffffff, roughness: .6 }), blk = toonMat({ color: 0x151515, roughness: .6 }), pink = toonMat({ color: 0xff9fb4 });
      const cow = () => {
        const c = new THREE.Group(); c.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, .8, .75), white));
        const head = new THREE.Mesh(new THREE.BoxGeometry(.55, .55, .55), white); head.position.set(.95, .3, 0); c.add(head);
        const snout = new THREE.Mesh(new THREE.BoxGeometry(.2, .3, .45), pink); snout.position.set(1.3, .2, 0); c.add(snout);
        for (const [x, z] of [[-.5, -.25], [-.5, .25], [.5, -.25], [.5, .25]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.16, .55, .16), blk); l.position.set(x, -.65, z); c.add(l); }
        for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.4, .3, .77), blk); sp.position.set(rand(-.5, .4), rand(-.1, .25), 0); c.add(sp); }
        c.scale.setScalar(.55); scene.add(c); return { c, hh: rand(.35, .7), a: rand(0, TAU), sp: rand(.1, .18) };
      };
      const cows = [cow(), cow(), cow(), cow()];
      const funnel = (hh, a, t) => { const r = .3 + hh * 4.6, sway = Math.sin(hh * 3 + t * 2) * .9 * hh; return [Math.cos(a) * r + sway, -h / 2 + hh * (h + 2), Math.sin(a) * r]; };
      return (t, dt, k) => {
        const grow = E.outCubic(Math.min(1, k * 3));
        st.forEach((p, i) => {
          p.a += dt * (2.5 + 3 * (1 - p.hh)); p.hh += dt * p.s * .3; if (p.hh > 1) p.hh = 0;
          const [x, y, z] = funnel(p.hh * grow, p.a, t), j = i * 3; pos[j] = x + p.o; pos[j + 1] = y; pos[j + 2] = z;
          const v = .35 + .4 * p.hh; col[j] = v * .8; col[j + 1] = v * .78; col[j + 2] = v * .7;
        });
        g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
        cows.forEach(c => { c.a += dt * 2.6; c.hh = Math.min(.95, c.hh + dt * c.sp); const [x, y, z] = funnel(c.hh * grow, c.a, t); c.c.position.set(x, y, z + 1); c.c.rotation.x += dt * 3; c.c.rotation.z += dt * 4; });
      };
    },
  },

  laserGrid: {
    name: 'Laser Grid', rarity: 'rare', dur: 5, color: '#ff3b3b', style: 'glitch', sfx: 'laser',
    title: 'PEAK MODE', sub: 'TOP OF THE PYRAMID · LASERS ARMED', hint: 'Reach the top of a Pyramid (or start a Bounty)',
    lines: ['Peak of the pyramid. Lasers armed.', 'Laser grid active. Stay in the zone.'],
    build({ scene, w, h, opts }) {
      if (opts && opts.bounty) { this.title = 'BOUNTY'; this.sub = 'TARGET ACQUIRED · HOLD THE LINE · 90 SECONDS'; }
      const beams = [];
      const origins = [[-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [0, -h / 2 - .5], [-w / 2, 0], [w / 2, 0]];
      for (let i = 0; i < 16; i++) {
        const o = origins[i % origins.length], grp = new THREE.Group(); grp.position.set(o[0], o[1], -1);
        const c = i % 3 ? 0xff2b2b : 0x3dff6a;
        const core = new THREE.Mesh(new THREE.BoxGeometry(60, .045, .045), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: ADD })); core.position.x = 30;
        const glow = new THREE.Mesh(new THREE.BoxGeometry(60, .22, .05), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .35, blending: ADD, depthWrite: false })); glow.position.x = 30;
        grp.add(core, glow); grp.userData = { base: Math.atan2(-o[1], -o[0]), sp: rand(.6, 1.6), amp: rand(.3, .9), ph: rand(0, 6) }; scene.add(grp); beams.push(grp);
      }
      const scan = new THREE.Mesh(new THREE.PlaneGeometry(w + 4, .12), new THREE.MeshBasicMaterial({ color: 0xff2b2b, transparent: true, opacity: .6, blending: ADD })); scene.add(scan);
      const sparks = particles(800, { size: .5 }); scene.add(sparks.obj);
      return (t, dt, k) => {
        beams.forEach(b => { const u = b.userData; b.rotation.z = u.base + Math.sin(t * u.sp + u.ph) * u.amp; b.scale.x = E.outCubic(Math.min(1, t * 1.5)); });
        scan.position.y = Math.sin(t * 2.2) * h * .45;
        for (let i = 0; i < 4; i++) sparks.emit(rand(-w / 2, w / 2), scan.position.y, 0, rand(-1, 1), rand(-1, 1), 0, .4, Math.random() < .5 ? C(0xff4040) : C(0xffffff));
        sparks.update(dt);
      };
    },
  },

  ghost: {
    name: 'Ghost Buster', rarity: 'epic', dur: 5, color: '#6fe2ff', style: 'slam', sfx: 'ghost',
    title: 'GHOST DOWN', sub: 'YOU JUST PASSED YOUR PB GHOST', hint: 'Overtake your ghost',
    lines: ['Ghost down. You passed yourself.', 'You just overtook your own ghost. Spooky.'],
    build({ scene, w, shake }) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x6fe2ff, transparent: true, opacity: .55, blending: ADD, depthWrite: false });
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(1.5, 28, 16, 0, TAU, 0, Math.PI / 2), mat));
      const skirtG = new THREE.CylinderGeometry(1.5, 1.5, 1.8, 28, 1, true); skirtG.translate(0, -.9, 0); const skirt = new THREE.Mesh(skirtG, mat); g.add(skirt);
      const base = skirtG.attributes.position.array.slice();
      for (const x of [-.55, .55]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.3, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); e.position.set(x, .2, 1.3); g.add(e); const pu = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0x0a2a5a })); pu.position.set(x + .08, .18, 1.58); g.add(pu); }
      scene.add(g);
      const you = particles(3000, { size: .6 }), wisps = particles(2500, { size: .5, gravity: -1.2 }); scene.add(you.obj, wisps.obj);
      let yx = -w / 2 - 4, popped = false;
      return (t, dt) => {
        const arr = skirtG.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) if (base[i + 1] < -1.7) arr[i + 1] = base[i + 1] + Math.sin(Math.atan2(base[i + 2], base[i]) * 6 + t * 9) * .25;
        skirtG.attributes.position.needsUpdate = true;
        if (!popped) { g.position.set(lerp(w / 2 + 3, 1.5, E.outCubic(Math.min(1, t / 1.5))), Math.sin(t * 3) * .4, 0); g.rotation.y = Math.sin(t * 2) * .3; }
        if (t > 1.6) { yx += 26 * dt; for (let i = 0; i < 30; i++) you.emit(yx + rand(-.3, .3), rand(-.35, .35), 0, -rand(2, 8), rand(-.5, .5), 0, rand(.3, .7), Math.random() < .3 ? C(0xffffff) : C(0xc6ff2e)); }
        if (!popped && yx > g.position.x) { popped = true; shake(.5); flash('#6fe2ff', .1); g.visible = false; for (let i = 0; i < 900; i++) { const u = rand(-1, 1), a = rand(0, TAU), q = Math.sqrt(1 - u * u), sp = rand(2, 7); wisps.emit(g.position.x, g.position.y, 0, q * Math.cos(a) * sp, u * sp, q * Math.sin(a) * sp, rand(.8, 1.8), Math.random() < .5 ? C(0x6fe2ff) : C(0xffffff), 1.5); } }
        you.update(dt); wisps.update(dt);
      };
    },
  },

  crystal: {
    name: 'Crystal Bloom', rarity: 'rare', dur: 5, color: '#6fe2ff', style: 'zoom', sfx: 'chime',
    title: 'UNBREAKABLE', sub: 'BACK ON THE BELT · THE CRYSTALS GROW', hint: 'Resume after a pause',
    lines: ['Back on the belt. Unbreakable.', 'Resumed. Crystals do not quit.'],
    build({ scene, cam, w, h }) {
      scene.add(new THREE.AmbientLight(0x406080, 1.2));
      const pl = [0x6fe2ff, 0xffffff, 0xc6ff2e].map(c => { const l = new THREE.PointLight(c, 50, 0, 1.3); scene.add(l); return l; });
      const mat = toonMat({ color: 0x9feaff, emissive: 0x0c4a66, metalness: .3, roughness: .08, flatShading: true, transparent: true, opacity: .88 });
      const cr = [];
      for (let i = 0; i < 46; i++) {
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat), side = i % 4;
        const along = rand(-.5, .5), L = rand(1.4, 4.2);
        if (side === 0) m.position.set(along * w, -h / 2 - .3, rand(-2, 1)); else if (side === 1) m.position.set(along * w, h / 2 + .3, rand(-2, 1));
        else if (side === 2) m.position.set(-w / 2 - .3, along * h, rand(-2, 1)); else m.position.set(w / 2 + .3, along * h, rand(-2, 1));
        m.rotation.z = (side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? -Math.PI / 2 : Math.PI / 2) + rand(-.5, .5);
        m.userData = { L, d: rand(0, .5), wd: rand(.25, .5) }; m.scale.set(0, 0, 0); scene.add(m); cr.push(m);
      }
      const tw = particles(600, { size: .35 }); scene.add(tw.obj);
      return (t, dt, k) => {
        cr.forEach(m => { const f = E.outBack(clamp((t - m.userData.d) / 1.1, 0, 1)) * (k > .85 ? 1 - (k - .85) / .15 : 1); m.scale.set(m.userData.wd * f, m.userData.L * f, m.userData.wd * f); });
        pl.forEach((l, i) => { const a = t * 1.5 + i * 2.1; l.position.set(Math.cos(a) * w * .35, Math.sin(a * 1.3) * h * .35, 5); });
        if (Math.random() < .8) tw.emit(rand(-w / 2, w / 2), rand(-h / 2, h / 2), rand(-1, 2), 0, 0, 0, rand(.3, .8), C(0xe8fbff));
        tw.update(dt); cam.rotation.z = Math.sin(t * .6) * .05;
      };
    },
  },

  asteroids: {
    name: 'Asteroid Smash', rarity: 'uncommon', dur: 4.5, color: '#ff8a3d', style: 'slam', sfx: null,
    title: 'SURGE', sub: '+0.6 MPH · SMASH THROUGH EVERYTHING', hint: 'Start a Surge event',
    lines: ['Surge! Smash through it.', 'Incoming. Speed up and break it.'],
    build({ scene, w, h, shake, opts }) {
      lights(scene, 0xffe0c0, 0xff7a3d);
      const rock = r => {
        const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, seen = new Map();
        for (let i = 0; i < p.count; i++) { const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!seen.has(key)) seen.set(key, rand(.75, 1.2)); const s = seen.get(key); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); }
        g.computeVertexNormals(); return new THREE.Mesh(g, toonMat({ color: 0x77706a, roughness: .95, flatShading: true }));
      };
      const rocks = Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU + rand(-.2, .2), m = rock(rand(.5, 1.2)); const R = Math.max(w, h) * .65; m.userData = { from: new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, rand(-3, 2)), spin: new THREE.Vector3(rand(-3, 3), rand(-3, 3), rand(-3, 3)) }; scene.add(m); return m; });
      const NF = 260, frag = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(.22), toonMat({ color: 0x8a8078, flatShading: true }), NF); frag.frustumCulled = false; scene.add(frag);
      const fs = Array.from({ length: NF }, () => { const u = rand(-1, 1), a = rand(0, TAU), q = Math.sqrt(1 - u * u), sp = rand(4, 13); return { v: new THREE.Vector3(q * Math.cos(a) * sp, u * sp, q * Math.sin(a) * sp), p: new THREE.Vector3(), r: new THREE.Euler() }; });
      const fire = particles(3000, { size: .55, gravity: 1 }); scene.add(fire.obj);
      const ringM = new THREE.MeshBasicMaterial({ color: 0xffc58a, transparent: true, blending: ADD, side: THREE.DoubleSide }), ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64), ringM); scene.add(ring); ring.visible = false;
      const hit = 1.5; let boomed = false;
      return (t, dt) => {
        if (t < hit) rocks.forEach(m => { m.position.lerpVectors(m.userData.from, new THREE.Vector3(), E.inCubic(t / hit)); m.rotation.x += m.userData.spin.x * dt; m.rotation.y += m.userData.spin.y * dt; });
        else {
          if (!boomed) { boomed = true; rocks.forEach(m => m.visible = false); shake(.9); flash('#ffb070', .15); sfx('bigboom'); ring.visible = true; for (let i = 0; i < 900; i++) { const u = rand(-1, 1), a = rand(0, TAU), q = Math.sqrt(1 - u * u), sp = rand(2, 9); fire.emit(0, 0, 0, q * Math.cos(a) * sp, u * sp, q * Math.sin(a) * sp, rand(.5, 1.4), pick(HOT), .8); } }
          const a = t - hit; ring.scale.setScalar(1 + a * 14); ringM.opacity = Math.max(0, 1 - a);
          fs.forEach((f, i) => { f.v.y -= 4 * dt; f.p.addScaledVector(f.v, dt); f.r.x += 5 * dt; f.r.y += 4 * dt; tmpO.position.copy(f.p); tmpO.rotation.copy(f.r); tmpO.scale.setScalar(1); tmpO.updateMatrix(); frag.setMatrixAt(i, tmpO.matrix); });
        }
        if (t < hit) fs.forEach((f, i) => { tmpO.position.set(0, 0, 0); tmpO.scale.setScalar(0); tmpO.updateMatrix(); frag.setMatrixAt(i, tmpO.matrix); });
        frag.instanceMatrix.needsUpdate = true; fire.update(dt);
      };
    },
  },

  heartbeat: {
    name: 'Heart of the Belt', rarity: 'uncommon', dur: 6, color: '#ff3b5c', style: 'zoom', sfx: 'heart',
    title: 'BREATHER', sub: 'HEART RATE COMING DOWN · RELOAD FOR THE NEXT ONE', hint: 'Start a Breather',
    lines: ['Breather. Let the heart settle.', 'Recover. The next one is coming.'],
    build({ scene, w, h }) {
      lights(scene, 0xffffff, 0xff3b5c, 1.2);
      const s = new THREE.Shape(); s.moveTo(25, 25); s.bezierCurveTo(25, 25, 20, 0, 0, 0); s.bezierCurveTo(-30, 0, -30, 35, -30, 35); s.bezierCurveTo(-30, 55, -10, 77, 25, 95); s.bezierCurveTo(60, 77, 80, 55, 80, 35); s.bezierCurveTo(80, 35, 80, 0, 50, 0); s.bezierCurveTo(35, 0, 25, 25, 25, 25);
      const g = new THREE.ExtrudeGeometry(s, { depth: 14, bevelEnabled: true, bevelThickness: 6, bevelSize: 6, bevelSegments: 6, curveSegments: 24 }); g.center(); g.rotateZ(Math.PI); g.scale(.035, .035, .035);
      const heart = new THREE.Mesh(g, toonMat({ color: 0xe8203f, roughness: .25, metalness: .2, emissive: 0x3a0010 })); heart.position.set(-w * .3, h * .05, 0); scene.add(heart);
      const NP = 400, lg = new THREE.BufferGeometry(), lp = new Float32Array(NP * 3); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
      const ecg = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xc6ff2e, transparent: true, blending: ADD })); ecg.frustumCulled = false; scene.add(ecg);
      const beatAt = [0, .78, 1.6, 2.5, 3.5, 4.6, 5.8];
      const env = x => { let v = 0; for (const b of beatAt) { const d = x - b; if (d >= 0 && d < .35) v = Math.max(v, Math.exp(-d * 22) + .6 * Math.exp(-Math.pow((d - .2) * 18, 2))); } return v; };
      const wave = x => { for (const b of beatAt) { const d = x - b; if (d > -.05 && d < .25) return d < 0 ? -d * 6 : d < .04 ? d * 60 : d < .08 ? 2.4 - (d - .04) * 90 : d < .14 ? -1.2 + (d - .08) * 20 : 0; } return Math.sin(x * 3) * .03; };
      return (t, dt) => {
        heart.scale.setScalar(1 + .22 * env(t)); heart.rotation.y = Math.sin(t * .8) * .5;
        for (let i = 0; i < NP; i++) { const x = -w / 2 + w * i / NP, tt = t - (1 - i / NP) * 2.2; lp[i * 3] = x; lp[i * 3 + 1] = -h * .3 + (tt > 0 ? wave(tt) * .8 : 0); lp[i * 3 + 2] = 0; }
        lg.attributes.position.needsUpdate = true;
      };
    },
  },

  kraken: {
    name: 'Release the Kraken', rarity: 'legendary', dur: 7, color: '#b06bff', style: 'wobble', sfx: 'horn',
    title: 'HALFWAY', sub: 'THE KRAKEN HAS BEEN RELEASED · KEEP WALKING', hint: 'Reach the halfway point',
    lines: ['Halfway. Release the kraken!', 'Halfway there. The kraken rises.'],
    build({ scene, w, h, shake }) {
      lights(scene, 0xd0f0ff, 0xb06bff, 1.2);
      const T = 8, SEG = 46, mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), toonMat({ roughness: .35, metalness: .2, emissive: 0x1a0630 }), T * SEG);
      for (let i = 0; i < T * SEG; i++) mesh.setColorAt(i, tmpC.setHSL(lerp(.78, .9, (i % SEG) / SEG), .7, lerp(.35, .6, (i % SEG) / SEG)));
      mesh.frustumCulled = false; scene.add(mesh);
      const tent = Array.from({ length: T }, (_, i) => ({ x: lerp(-w * .46, w * .46, i / (T - 1)) + rand(-.5, .5), z: rand(-3, 1), ph: rand(0, 6), len: rand(.75, 1.05) * h * 1.05, lean: (i / (T - 1) - .5) * -1.4 }));
      const splash = particles(3000, { size: .4, gravity: 9 }); scene.add(splash.obj);
      let splashed = false;
      return (t, dt, k) => {
        const rise = E.outBack(clamp(t / 1.4, 0, 1)) * (k > .85 ? 1 - E.inCubic((k - .85) / .15) : 1);
        if (!splashed && t > .3) { splashed = true; shake(.5); sfx('boom'); }
        tent.forEach((tn, ti) => {
          for (let s = 0; s < SEG; s++) {
            const u = s / (SEG - 1), L = tn.len * rise;
            const x = tn.x + tn.lean * u * u * 3 + Math.sin(t * 2.2 + tn.ph + u * 5) * 1.2 * u * u, y = -h / 2 - 1 + u * L, z = tn.z + Math.cos(t * 1.7 + tn.ph + u * 4) * u;
            tmpO.position.set(x, y, z); tmpO.rotation.set(0, 0, 0); tmpO.scale.setScalar(lerp(.75, .08, u) * (rise > .01 ? 1 : 0)); tmpO.updateMatrix(); mesh.setMatrixAt(ti * SEG + s, tmpO.matrix);
          }
          if (t < 2.5 && Math.random() < .6) for (let i = 0; i < 6; i++) splash.emit(tn.x + rand(-1, 1), -h / 2, tn.z, rand(-3, 3), rand(4, 10), rand(-1, 1), rand(.6, 1.2), Math.random() < .5 ? C(0x9fdcff) : C(0xffffff));
        });
        mesh.instanceMatrix.needsUpdate = true; splash.update(dt);
      };
    },
  },
  // ================================================================ 50-KCAL LOOT SERIES
  // One plays at every 50 kcal. opts.tier climbs the rarity ladder as you burn more.
  skydive: {
    name: 'Drop In', rarity: 'common', dur: 6, style: 'slam', sfx: 'whoosh', kcal: true,
    title: 'DROP IN', sub: 'FIRST 50 KCAL · THE DROP HAS STARTED', hint: 'Burn your first 50 kcal',
    lines: ['Fifty calories. Drop in.', 'Jumping in. Fifty down.'],
    build({ scene, w, h, opts }) {
      if (opts.kcal) this.sub = `${opts.kcal} KCAL · THE DROP HAS STARTED`;
      lights(scene, 0xffffff, 0x9fd8ff, 1.1);
      const NP = 46, PER = 4, cloud = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), toonMat({ color: 0xffffff }), NP * PER); cloud.frustumCulled = false; scene.add(cloud);
      const puffs = Array.from({ length: NP }, () => { const a = rand(0, TAU), r = rand(3.5, 14); return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: rand(-140, -10), s: rand(.7, 1.3), parts: Array.from({ length: PER }, () => [rand(-1.6, 1.6), rand(-.4, .4), rand(-.6, .6), rand(.8, 1.5)]) }; });
      const island = new THREE.Group();
      const sand = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 1, 40), toonMat({ color: 0xf2d38a })); sand.rotation.x = Math.PI / 2; island.add(sand);
      const grass = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 8, 1.4, 40), toonMat({ color: 0x5fc24a })); grass.rotation.x = Math.PI / 2; grass.position.z = .3; island.add(grass);
      for (let i = 0; i < 14; i++) { const tr = new THREE.Mesh(new THREE.ConeGeometry(.6, 1.8, 8), toonMat({ color: 0x2f8a3a })); const a = rand(0, TAU), r = rand(1, 6.5); tr.position.set(Math.cos(a) * r, Math.sin(a) * r, 1.6); tr.rotation.x = Math.PI / 2; island.add(tr); }
      island.position.set(-w * .3, -h * .1, -260); scene.add(island);
      const wind = particles(1500, { size: .25 }); scene.add(wind.obj);
      return (t, dt, k) => {
        const v = t < 3.8 ? 70 : lerp(70, 6, E.outCubic(Math.min(1, (t - 3.8) / 1)));
        puffs.forEach((p, i) => { p.z += v * dt * p.s; if (p.z > 12) p.z -= 150;
          p.parts.forEach(([ox, oy, oz, r], j) => { tmpO.position.set(p.x + ox, p.y + oy, p.z + oz); tmpO.rotation.set(0, 0, 0); tmpO.scale.setScalar(r); tmpO.updateMatrix(); cloud.setMatrixAt(i * PER + j, tmpO.matrix); }); });
        cloud.instanceMatrix.needsUpdate = true;
        island.position.z = Math.min(-55, island.position.z + v * dt * .9); island.rotation.z += dt * .15;
        for (let i = 0; i < 12; i++) { const a = rand(0, TAU), r = rand(4, 16); wind.emit(Math.cos(a) * r, Math.sin(a) * r, -40, 0, 0, v * 1.2, .5, C(0xffffff)); }
        wind.update(dt);
      };
    },
  },

  supplyDrop: {
    name: 'Supply Drop', rarity: 'rare', dur: 6.5, style: 'slam', sfx: 'drop', kcal: true,
    title: 'SUPPLY DROP', sub: '', hint: 'Burn 100 kcal (the loot rotates every 50)',
    lines: ['Supply drop incoming!', 'Loot is falling from the sky.'],
    build({ scene, w, h, shake, opts }) {
      const R = rar(opts.tier || 'rare'), col = C(R.c);
      if (opts.kcal) this.sub = `${opts.kcal} KCAL BURNED · ${R.label} LOOT`;
      lights(scene, 0xffffff, R.c, 1.2);
      const X = w * .27, G = -h * .16, crate = new THREE.Group();
      const wood = toonMat({ color: 0x9a6430 }), metal = toonMat({ color: 0x3a3f4a }), glow = toonMat({ color: col, emissive: col.clone().multiplyScalar(.45) });
      crate.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 2), wood));
      for (const y of [-.55, .55]) { const band = new THREE.Mesh(new THREE.BoxGeometry(2.08, .22, 2.08), metal); band.position.y = y; crate.add(band); }
      const emb = new THREE.Mesh(new THREE.BoxGeometry(.9, .9, .1), glow); emb.position.z = 1.05; crate.add(emb);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(2.15, .3, 2.15), wood); lid.position.y = .95; crate.add(lid);
      const balloons = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(.75, 18, 14), toonMat({ color: i === 1 ? col : C(0xffffff) })); b.position.set((i - 1) * .95, 3.4 + (i === 1 ? .5 : 0), 0); b.scale.y = 1.15; balloons.add(b);
        balloons.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3((i - 1) * .95, 2.55 + (i === 1 ? .5 : 0), 0), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ color: 0x160a26 })));
      }
      crate.add(balloons); scene.add(crate);
      const smoke = particles(1500, { size: .9, gravity: -.6 }), loot = particles(1500, { size: .5, gravity: 6 }); scene.add(smoke.obj, loot.obj);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.1, 30, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: ADD, depthWrite: false, side: THREE.DoubleSide })); beam.position.set(X, G + 15, 0); scene.add(beam);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, .08, 8, 48), new THREE.MeshBasicMaterial({ color: col, blending: ADD, transparent: true })); ring.rotation.x = Math.PI / 2; ring.position.set(X, G - .75, 0); ring.visible = false; scene.add(ring);
      const gems = Array.from({ length: 7 }, () => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.32), toonMat({ color: col, emissive: col.clone().multiplyScalar(.3) })); m.visible = false; m.userData.v = new THREE.Vector3(rand(-3, 3), rand(7, 11), rand(-1, 2)); scene.add(m); return m; });
      const land = 2.4; let landed = false, opened = false;
      return (t, dt, k) => {
        if (t < land) {
          crate.position.set(X + Math.sin(t * 2) * .4, lerp(h / 2 + 4, G, E.outCubic(t / land)), 0); crate.rotation.z = Math.sin(t * 2.2) * .12;
          if (Math.random() < .7) smoke.emit(crate.position.x + rand(-.3, .3), crate.position.y - .8, 0, rand(-.4, .4), rand(.4, 1.2), 0, rand(.6, 1.2), C(0xd8d0e8));
        } else {
          const a = t - land;
          if (!landed) { landed = true; shake(.5); sfx('boom'); balloons.visible = false; for (let i = 0; i < 70; i++) smoke.emit(X, G - .6, 0, rand(-5, 5), rand(0, 2), rand(-2, 2), rand(.6, 1.4), C(0xece4f4), 1.5); }
          crate.position.set(X, G + Math.max(0, Math.sin(a * 12) * .25 * Math.exp(-a * 4)), 0); crate.rotation.z *= .9;
          if (a > .6 && !opened) { opened = true; sfx('loot'); flash(R.c, .1); ring.visible = true; gems.forEach(g => { g.visible = true; g.position.set(X, G + 1, 0); }); for (let i = 0; i < 320; i++) loot.emit(X, G + 1, 0, rand(-4, 4), rand(4, 12), rand(-2, 2), rand(.8, 1.6), Math.random() < .5 ? col : C(0xffffff)); }
          if (opened) {
            const o = a - .6; lid.position.set(Math.min(3, o * 6), .95 + o * 4 - o * o * 6, 0); lid.rotation.z = -o * 5;
            beam.material.opacity = Math.min(.45, o * .8) * (k > .85 ? 1 - (k - .85) / .15 : 1); ring.scale.setScalar(1 + Math.sin(t * 6) * .15);
            gems.forEach(g => { g.userData.v.y -= 9 * dt; g.position.addScaledVector(g.userData.v, dt); if (g.position.y < G - .4) { g.position.y = G - .4; g.userData.v.y *= -.4; g.userData.v.x *= .7; } g.rotation.y += dt * 4; });
          }
        }
        smoke.update(dt); loot.update(dt);
      };
    },
  },

  critHits: {
    name: 'Calorie Eliminated', rarity: 'uncommon', dur: 5.5, style: 'slam', sfx: null, kcal: true,
    title: 'ELIMINATED', sub: '', hint: 'Burn 150 kcal (the loot rotates every 50)',
    lines: ['Calories eliminated.', 'Headshot. Fifty calories down.'],
    build({ scene, w, h, shake, opts }) {
      const R = rar(opts.tier || 'uncommon');
      if (opts.kcal) this.sub = `${opts.kcal} KCAL · 50 CALORIES DOWN`;
      lights(scene, 0xffffff, R.c, 1.1);
      const dummy = new THREE.Group(), X = w * .27, Y = -h * .22;
      const tan = toonMat({ color: 0xe0b98a }), red = toonMat({ color: 0xe8323c }), wht = toonMat({ color: 0xffffff });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.75, .85, 2.3, 20), tan); body.position.y = 2.1; dummy.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.62, 18, 14), tan); head.position.y = 3.75; dummy.add(head);
      [[.62, red], [.44, wht], [.24, red]].forEach(([r, m], i) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .06, 28), m); d.rotation.x = Math.PI / 2; d.position.set(0, 2.25, .8 + i * .02); d.userData.noOutline = i > 0; dummy.add(d); });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 1.2, 10), toonMat({ color: 0x5a3a20 })); pole.position.y = .5; dummy.add(pole);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1, .3, 20), toonMat({ color: 0x3a3f4a })); dummy.add(base);
      dummy.position.set(X, Y, 0); scene.add(dummy);
      const sparks = particles(1500, { size: .4, gravity: 6 }); scene.add(sparks.obj);
      const parts = [8, 6, 11, 9, 7, 9]; const hits = parts.map((v, i) => ({ at: .55 + i * .38, v, crit: i === parts.length - 1 })); hits.push({ at: .55 + parts.length * .38 + .25, v: 0, final: true });
      const nums = []; let ang = 0, angV = 0, launched = false; const lv = new THREE.Vector3();
      return (t, dt) => {
        for (const hh of hits) if (!hh.done && t >= hh.at) {
          hh.done = true; angV += rand(-3, -6); sfx('hit', hh.crit || hh.final ? 1 : 0);
          for (let i = 0; i < 40; i++) sparks.emit(X + rand(-.3, .3), Y + 2.3, .9, rand(-4, 4), rand(1, 6), rand(0, 3), rand(.3, .7), Math.random() < .5 ? C(R.c) : C(0xffe14d));
          if (hh.final) { launched = true; lv.set(9, 8, 2); shake(.6); feed(`YOU &nbsp;⌖&nbsp; <b>${opts.kcal || 50} CALORIES</b>`, R.c); }
          else { const sp = textSprite(hh.crit ? `${hh.v}!` : `${hh.v}`, hh.crit ? '#ffe14d' : '#ffffff', hh.crit ? 1.4 : .9); sp.position.set(X + rand(-1.2, 1.2), Y + 3.4 + rand(0, .6), 1.5); sp.userData.v = rand(1.2, 2); scene.add(sp); nums.push(sp); if (hh.crit) shake(.3); }
        }
        angV += (-ang * 40 - angV * 4) * dt; ang += angV * dt;
        if (launched) { lv.y -= 14 * dt; dummy.position.addScaledVector(lv, dt); dummy.rotation.z -= dt * 9; } else dummy.rotation.z = ang * .25;
        nums.forEach(n => { n.position.y += n.userData.v * dt; n.material.opacity = Math.max(0, n.material.opacity - dt * .45); });
        sparks.update(dt);
      };
    },
  },

  lootChest: {
    name: 'Loot Chest', rarity: 'epic', dur: 6, style: 'wobble', sfx: null, kcal: true,
    title: 'LOOT CHEST', sub: '', hint: 'Burn 200 kcal (the loot rotates every 50)',
    lines: ['Chest found. Open it.', 'Loot chest. Fifty more calories.'],
    build({ scene, w, h, shake, opts }) {
      const R = rar(opts.tier || 'epic'), col = C(R.c);
      if (opts.kcal) this.sub = `${opts.kcal} KCAL · ${R.label} CHEST UNLOCKED`;
      lights(scene, 0xfff1d0, R.c, 1.2);
      const chest = new THREE.Group(), X = -w * .27, Y = -h * .22;
      const wood = toonMat({ color: 0x8a4f24 }), gold = toonMat({ color: 0xffc23d, emissive: 0x3a2200 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 1.6), wood); chest.add(box);
      for (const x of [-1.05, 1.05]) { const s = new THREE.Mesh(new THREE.BoxGeometry(.22, 1.46, 1.66), gold); s.position.x = x; chest.add(s); }
      const lock = new THREE.Mesh(new THREE.BoxGeometry(.45, .55, .15), gold); lock.position.set(0, .2, .85); chest.add(lock);
      const hinge = new THREE.Group(); hinge.position.set(0, .7, -.8); chest.add(hinge);
      const lidG = new THREE.CylinderGeometry(.8, .8, 2.6, 20, 1, false, 0, Math.PI); lidG.rotateZ(Math.PI / 2); lidG.rotateX(-Math.PI / 2);
      const lid = new THREE.Mesh(lidG, wood); lid.position.set(0, 0, .8); hinge.add(lid);
      const lidBand = new THREE.Mesh(new THREE.BoxGeometry(2.7, .16, .16), gold); lidBand.position.set(0, 0, 1.6); hinge.add(lidBand);
      chest.position.set(X, Y, 0); chest.rotation.y = .35; scene.add(chest);
      const fan = [];
      for (let i = 0; i < 7; i++) { const g = new THREE.ConeGeometry(.9, 9, 16, 1, true); g.translate(0, 4.5, 0); const c = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: i % 2 ? col : C(0xffffff), transparent: true, opacity: 0, blending: ADD, depthWrite: false, side: THREE.DoubleSide })); c.position.set(X, Y + .7, 0); c.rotation.z = (i - 3) * .22; scene.add(c); fan.push(c); }
      const coins = particles(2500, { size: .45, gravity: 5 }); scene.add(coins.obj);
      const open = 1.5; let opened = false;
      return (t, dt, k) => {
        if (t < open) { chest.rotation.z = Math.sin(t * 40) * .03 * (t / open); box.material.emissive.setRGB(.15 * col.r * (t / open), .15 * col.g * (t / open), .15 * col.b * (t / open)); if (Math.random() < .3) coins.emit(X + rand(-1, 1), Y + .8, 0, 0, rand(.5, 1.5), 0, .5, col); }
        else {
          if (!opened) { opened = true; shake(.4); sfx('loot'); flash(R.c, .1); }
          const a = t - open; hinge.rotation.x = -E.outBack(Math.min(1, a / .5)) * 1.9; chest.rotation.z = 0;
          fan.forEach((c, i) => { c.material.opacity = Math.min(.22, a * .5) * (k > .85 ? 1 - (k - .85) / .15 : 1); c.rotation.z = (i - 3) * .22 + Math.sin(t * 2 + i) * .06; });
          if (a < 2.6) for (let i = 0; i < 14; i++) { const ang = rand(-.7, .7); coins.emit(X, Y + .9, 0, Math.sin(ang) * rand(2, 6), rand(6, 12), rand(-1, 2), rand(1, 1.8), Math.random() < .55 ? C(0xffc23d) : col); }
        }
        coins.update(dt);
      };
    },
  },

  stormCircle: {
    name: 'The Storm Shrinks', rarity: 'epic', dur: 6.5, style: 'glitch', sfx: 'storm', kcal: true,
    title: 'STORM SHRINKING', sub: '', hint: 'Burn 250 kcal (the loot rotates every 50)',
    lines: ['The storm is closing. Keep moving.', 'Storm shrinking. Stay in the zone.'],
    build({ scene, cam, opts }) {
      const R = rar(opts.tier || 'epic');
      if (opts.kcal) this.sub = `${opts.kcal} KCAL · STAY IN THE ZONE · KEEP MOVING`;
      cam.position.set(0, 9, 14); cam.lookAt(0, -2, 0);
      const grid = new THREE.GridHelper(80, 40, 0x6fe36a, 0x6fe36a); grid.position.y = -3; grid.material.transparent = true; grid.material.opacity = .25; grid.material.blending = ADD; scene.add(grid);
      const sc = document.createElement('canvas'); sc.width = 64; sc.height = 256; const g = sc.getContext('2d');
      for (let y = 0; y < 256; y += 16) { g.fillStyle = y % 32 ? 'rgba(190,90,255,.9)' : 'rgba(120,40,220,.5)'; g.fillRect(0, y, 64, 16); }
      const tex = new THREE.CanvasTexture(sc); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(12, 2);
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 16, 96, 1, true), new THREE.MeshBasicMaterial({ map: tex, color: 0xb35cff, transparent: true, opacity: .5, blending: ADD, depthWrite: false, side: THREE.DoubleSide }));
      wall.position.y = 4; scene.add(wall);
      const zone = new THREE.Mesh(new THREE.RingGeometry(.97, 1, 128), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: ADD, side: THREE.DoubleSide })); zone.rotation.x = -Math.PI / 2; zone.position.y = -2.95; scene.add(zone);
      const motes = particles(3000, { size: .45 }); scene.add(motes.obj);
      let bolt = null, nextBolt = .6;
      return (t, dt, k) => {
        const r = lerp(26, 7, E.inOut(Math.min(1, k * 1.25)));
        wall.scale.set(r, 1, r); tex.offset.y -= dt * .6; tex.offset.x += dt * .05; zone.scale.setScalar(6.5 + Math.sin(t * 4) * .15);
        for (let i = 0; i < 20; i++) { const a = rand(0, TAU); motes.emit(Math.cos(a) * r, rand(-3, 10), Math.sin(a) * r, -Math.sin(a) * 3, rand(-.5, 1.5), Math.cos(a) * 3, rand(.5, 1.2), Math.random() < .5 ? C(0xc26bff) : C(0xffffff)); }
        if (t > nextBolt) {
          nextBolt = t + rand(.7, 1.2); if (bolt) scene.remove(bolt);
          const a = rand(0, TAU), pts = []; let y = 12, x = Math.cos(a) * r, z = Math.sin(a) * r;
          while (y > -3) { const ny = y - rand(.8, 1.6), nx = x + rand(-.6, .6), nz = z + rand(-.6, .6); pts.push(x, y, z, nx, ny, nz); x = nx; y = ny; z = nz; }
          const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
          bolt = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0xf0d8ff, transparent: true, blending: ADD })); bolt.userData.t = t; scene.add(bolt); sfx('thunderLite');
        }
        if (bolt) bolt.material.opacity = Math.max(0, 1 - (t - bolt.userData.t) * 4);
        motes.update(dt); cam.position.x = Math.sin(t * .4) * 3; cam.lookAt(0, -2, 0);
      };
    },
  },

  rarityUpgrade: {
    name: 'Rarity Upgrade', rarity: 'legendary', dur: 6.5, style: 'zoom', sfx: null, kcal: true,
    title: 'UPGRADE', sub: '', hint: 'Burn 300 kcal (the loot rotates every 50)',
    lines: ['Upgrade! Your loot just leveled up.', 'Rarity upgraded. Keep burning.'],
    build({ scene, w, h, shake, opts }) {
      const target = Math.max(1, TIERS.indexOf(opts.tier || 'legendary')), R = rar(TIERS[target]);
      this.title = `${R.label} UPGRADE`; if (opts.kcal) this.sub = `${opts.kcal} KCAL · LOOT TIER RAISED`;
      lights(scene, 0xffffff, 0xffffff, 1.1);
      const X = -w * .27, Y = -h * .05, item = new THREE.Group();
      const canMat = toonMat({ color: C(RARITY.common.c), emissive: 0x000000 });
      item.add(new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 1.7, 26), canMat));
      for (const y of [-.9, .9]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, .18, 26), toonMat({ color: 0xd8dde4 })); cap.position.y = y; item.add(cap); }
      const bolt = new THREE.Mesh(new THREE.OctahedronGeometry(.32), toonMat({ color: 0xffffff, emissive: 0x666666 })); bolt.position.z = .62; bolt.scale.set(.7, 1.3, .3); item.add(bolt);
      item.position.set(X, Y, 0); scene.add(item);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, .6, 6), toonMat({ color: 0x2a2440 })); ped.position.set(X, Y - 1.9, 0); scene.add(ped);
      const beamM = new THREE.MeshBasicMaterial({ color: C(RARITY.common.c), transparent: true, opacity: .35, blending: ADD, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.3, 26, 24, 1, true), beamM); beam.position.set(X, Y + 11, 0); scene.add(beam);
      const rings = [], sp = particles(2000, { size: .45, gravity: 2 }); scene.add(sp.obj);
      const step = 3.8 / (target + 1); let shown = 0;
      return (t, dt) => {
        const lvl = Math.min(target, Math.floor(t / step));
        if (lvl > shown || (t > 0 && shown === 0 && !rings.length)) {
          shown = lvl; const c = C(rar(TIERS[lvl]).c); canMat.color.copy(c); canMat.emissive.copy(c).multiplyScalar(.25); beamM.color.copy(c);
          sfx('ding', 520 * Math.pow(1.26, lvl));
          const r = new THREE.Mesh(new THREE.TorusGeometry(1.3, .08, 8, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: ADD })); r.rotation.x = Math.PI / 2; r.position.set(X, Y - 1.5, 0); r.userData.t = t; scene.add(r); rings.push(r);
          for (let i = 0; i < 80; i++) sp.emit(X, Y, 0, rand(-4, 4), rand(1, 7), rand(-2, 2), rand(.6, 1.2), c);
          if (lvl === target) { shake(.45); flash(R.c, .12); sfx('loot'); for (let i = 0; i < 300; i++) sp.emit(X, Y, 0, rand(-7, 7), rand(-2, 10), rand(-3, 3), rand(.8, 1.6), Math.random() < .6 ? c : C(0xffffff)); }
        }
        item.rotation.y += dt * (2 + lvl); item.position.y = Y + Math.sin(t * 3) * .25;
        rings.forEach(r => { const a = t - r.userData.t; r.scale.setScalar(1 + a * 3); r.material.opacity = Math.max(0, 1 - a); });
        sp.update(dt);
      };
    },
  },
};


// ------------------------------------------------------------------ KAIJU SQUAD
// 10 original kaiju, each smashing a stand-in for quitting, laziness or fear.
// Layout rule: the kaiju works from one side, the enemy stands on the other,
// so the speed readout in the middle only ever sees brief, see-through effects.
const UP = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const kmat = (c, em = 0) => toonMat({ color: c, emissive: em });
const SPH = (r = 1, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
function M(geo, mat, x = 0, y = 0, z = 0, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
function pivot(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
function kEye(parent, x, y, z, color, r = .16) { M(SPH(r, 10, 8), new THREE.MeshBasicMaterial({ color }), x, y, z, parent); const g = glowSprite(color, r * 8); g.position.set(x, y, z + .05); parent.add(g); return g; }
const wpos = (o, v = V()) => o.getWorldPosition(v);

// ---------- rigs
function biped(o) {
  const R = { root: new THREE.Group(), eyes: [], arms: [], legs: [], tail: [], heads: [], jaws: [], mouths: [] };
  const skin = kmat(o.skin, o.skinEm || 0), belly = kmat(o.belly), acc = kmat(o.acc, o.accEm || 0), claw = kmat(o.claw || 0xf2efe4);
  const bw = o.bw || 1.9, bh = o.bh || 2.4, lg = o.leg || 1;
  for (const s of [-1, 1]) {
    const L = pivot(R.root, s * bw * .55, 2.6, 0);
    M(new THREE.CylinderGeometry(.8 * lg, .62 * lg, 2.4, 10), skin, 0, -1.2, 0, L);
    M(new THREE.BoxGeometry(1.45 * lg, .6, 1.9), skin, 0, -2.3, .35, L);
    for (let i = -1; i <= 1; i++) { const c = M(new THREE.ConeGeometry(.17, .6, 6), claw, i * .42 * lg, -2.4, 1.35, L); c.rotation.x = Math.PI / 2; }
    R.legs.push(L);
  }
  const body = R.body = pivot(R.root, 0, 2.6, 0); body.rotation.x = o.lean ?? .12;
  M(SPH(), skin, 0, bh * .7, 0, body).scale.set(bw, bh, 1.55);
  M(SPH(), belly, 0, bh * .66, .62, body).scale.set(bw * .72, bh * .82, 1.05);
  if (o.cracks) for (let i = 0; i < 7; i++) {   // glowing lava / crystal seams
    const c = M(new THREE.BoxGeometry(.12, rand(.7, 1.5), .12), new THREE.MeshBasicMaterial({ color: o.cracks }), rand(-1, 1) * bw * .6, bh * rand(.3, 1.1), 1.2, body);
    c.rotation.z = rand(-.8, .8); c.rotation.x = -.3;
  }
  const n = o.spikes ?? 6;
  for (let i = 0; i < n; i++) {
    const f = i / Math.max(1, n - 1), sz = (o.spikeSize || .8) * (1.1 - f * .45);
    const sp = M(new THREE.ConeGeometry(sz * (o.plates ? .95 : .35), sz * 1.7, o.plates ? 4 : 7), acc, 0, lerp(bh * 1.45, bh * .25, f), -1.3 - Math.sin(f * Math.PI) * .25, body);
    sp.rotation.x = -.9 - f * .5; if (o.plates) sp.scale.x = .25;
  }
  const heads = o.heads || [[0, 0, 0]];
  for (const [hx, hy, hz] of heads) {
    const head = pivot(body, hx, bh * 1.5 + hy, .55 + hz), hs = o.headSize || 1, sn = o.snout ?? 1;
    M(SPH(), skin, 0, .2, .35, head).scale.set(1.05 * hs, .9 * hs, 1.2 * hs);
    M(SPH(), skin, 0, .05, 1.05 * hs, head).scale.set(.78 * hs, .55 * hs, .9 * sn * hs);
    const jaw = pivot(head, 0, -.25 * hs, .6 * hs);
    M(SPH(), belly, 0, -.12, .5 * sn * hs, jaw).scale.set(.68 * hs, .26 * hs, .95 * sn * hs);
    const tooth = kmat(0xffffff);
    for (let i = 0; i < 7; i++) {
      const a = lerp(-1.2, 1.2, i / 6), x = Math.sin(a) * .55 * hs, z = (.95 + Math.cos(a) * .75 * sn) * hs;
      M(new THREE.ConeGeometry(.08 * hs, .3 * hs, 5), tooth, x, -.3 * hs, z, head).rotation.x = Math.PI;
      M(new THREE.ConeGeometry(.07 * hs, .26 * hs, 5), tooth, x * .9, .05, z - .6 * hs, jaw);
    }
    R.eyes.push(kEye(head, -.5 * hs, .5 * hs, 1.0 * hs, o.eye), kEye(head, .5 * hs, .5 * hs, 1.0 * hs, o.eye));
    for (let i = 0; i < (o.horns || 0); i++) {
      const s = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      const hn = M(new THREE.ConeGeometry(.2 * hs, (1.1 - row * .3) * hs, 7), acc, s * (.5 - row * .1) * hs, .9 * hs, -.1 - row * .45, head);
      hn.rotation.set(-.7, 0, -s * .45);
    }
    R.heads.push(head); R.jaws.push(jaw); R.mouths.push(pivot(head, 0, -.1, (1.05 + .95 * sn) * hs + .1));
  }
  R.head = R.heads[0]; R.jaw = R.jaws[0]; R.mouth = R.mouths[0];
  const al = o.armL || 2, ar = o.arm || .42;
  for (const s of [-1, 1]) {
    const A = pivot(body, s * bw * .92, bh * 1.2, .4);
    M(new THREE.CylinderGeometry(ar, ar * .8, al, 9), skin, 0, -al / 2, 0, A);
    const fist = M(SPH(ar * 1.35), o.fist ? kmat(o.fist, o.fistEm || 0) : skin, 0, -al, 0, A);
    for (let i = -1; i <= 1; i++) { const c = M(new THREE.ConeGeometry(.12 * ar / .42, .5 * ar / .42, 6), claw, i * ar * .6, -al - ar * 1.2, ar * .5, A); c.rotation.x = Math.PI * .85; }
    A.rotation.set(-.5, 0, s * .2); A.userData.fist = fist; R.arms.push(A);
  }
  let tp = pivot(body, 0, bh * .35, -1.2); const tn = o.tailN ?? 5;
  for (let i = 0; i < tn; i++) {
    const tr = o.tailR || .7, len = o.tailSeg || 1.2;
    M(new THREE.CylinderGeometry(tr * (1 - (i + 1) / tn) + .06, tr * (1 - i / tn) + .06, len, 8), skin, 0, -len / 2, 0, tp);
    if (o.tailSpikes) { const c = M(new THREE.ConeGeometry(.25 * (1 - i / tn) + .1, .8, 6), acc, 0, -len / 2, -(tr * (1 - i / tn)), tp); c.rotation.x = -Math.PI / 2; }
    tp.rotation.x = i === 0 ? 1.25 : -.1; R.tail.push(tp); tp = pivot(tp, 0, -len, 0);
  }
  R.tailTip = tp;
  R.height = 2.6 + bh * 1.5 + 1.2 * (o.headSize || 1) + (heads.length > 1 ? .6 : 0);
  return R;
}
function walkPose(R, ph, amt = 1) {
  R.legs.forEach((L, i) => L.rotation.x = Math.sin(ph + i * Math.PI) * .45 * amt);
  R.arms.forEach((A, i) => A.rotation.x = -.5 + Math.sin(ph + i * Math.PI) * .3 * amt);
  if (R.body) R.body.position.y = 2.6 + Math.abs(Math.sin(ph)) * .15 * amt;
  R.tail.forEach((T, i) => T.rotation.y = Math.sin(ph * .5 - i * .5) * .12);
}
function roarPose(R, a) {
  R.heads.forEach((H, i) => { H.rotation.x = -.45 * a; H.rotation.z = (i - (R.heads.length - 1) / 2) * .25 * a; });
  R.jaws.forEach(J => J.rotation.x = .65 * a);
  R.arms.forEach((A, i) => { A.rotation.x = -.5 - 2.1 * a; A.rotation.z = (i ? 1 : -1) * (.2 - .65 * a); });   // raised arms tilt outward
  R.eyes.forEach(e => e.scale.setScalar(1.3 + a * 1.8));
}

// ---------- shared effects
function chunks(scene, n = 220) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), kmat(0xffffff), n); mesh.frustumCulled = false;
  const P = [], white = C(0xffffff);
  for (let i = 0; i < n; i++) { P.push({ life: 0 }); tmpO.position.set(0, -999, 0); tmpO.scale.setScalar(0); tmpO.updateMatrix(); mesh.setMatrixAt(i, tmpO.matrix); mesh.setColorAt(i, white); }
  scene.add(mesh); let next = 0, floor = -99;
  return {
    mesh, setFloor(y) { floor = y; },
    burst(c, cols, count, sp = 8, size = .45, up = 4, spreadX = 1, spreadY = 1) {
      for (let k = 0; k < count; k++) {
        const i = next; next = (next + 1) % n;
        Object.assign(P[i], { x: c.x + rand(-spreadX, spreadX), y: c.y + rand(-spreadY, spreadY), z: c.z + rand(-.4, .4), vx: rand(-1, 1) * sp, vy: rand(.1, 1) * sp * .8 + up, vz: rand(-1, .4) * sp * .25,
          rx: rand(0, 6), ry: rand(0, 6), sx: rand(-9, 9), sy: rand(-9, 9), s: size * rand(.45, 1.4), life: rand(2.2, 3.6) });
        mesh.setColorAt(i, pick(cols));
      }
      mesh.instanceColor.needsUpdate = true;
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        const p = P[i]; if (p.life <= 0) continue;
        p.life -= dt; p.vy -= 22 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.sx * dt; p.ry += p.sy * dt;
        if (p.y < floor + p.s / 2) { p.y = floor + p.s / 2; p.vy *= -.35; p.vx *= .6; p.sx *= .6; p.sy *= .6; }
        tmpO.position.set(p.x, p.y, p.z); tmpO.rotation.set(p.rx, p.ry, 0); tmpO.scale.setScalar(p.life > 0 ? p.s * Math.min(1, p.life / .5) : 0); tmpO.updateMatrix(); mesh.setMatrixAt(i, tmpO.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
function beam(scene, color, r = .3) {
  const g = new THREE.Group();
  const mk = (rad, c, op) => M(new THREE.CylinderGeometry(rad, rad, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: ADD, depthWrite: false }), 0, .5, 0, g);
  mk(r * .4, 0xffffff, 1); mk(r, color, .55); mk(r * 1.8, color, .18);
  const tip = glowSprite(color, r * 14), base = glowSprite(color, r * 8); scene.add(g, tip, base); g.visible = tip.visible = base.visible = false;
  return {
    set(a, b, on, wid = 1) {
      g.visible = tip.visible = base.visible = on; if (!on) return;
      const d = V().subVectors(b, a), L = d.length(); g.position.copy(a); g.quaternion.setFromUnitVectors(UP, d.normalize());
      g.scale.set(wid * rand(.85, 1.15), L, wid * rand(.85, 1.15)); tip.position.copy(b); base.position.copy(a); tip.scale.setScalar(r * 14 * wid * rand(.8, 1.2));
    },
  };
}

// ---------- the enemies: quitting, laziness and fear, made solid so they can be smashed
const FOES = {
  flag: { word: 'QUIT', cols: [0xf4f1ea, 0xd5d0c4, 0x8f8a80], build(g) {
    M(new THREE.CylinderGeometry(.09, .09, 4.4, 8), kmat(0x8f8a80), 0, 2.2, 0, g);
    const geo = new THREE.PlaneGeometry(2.4, 1.5, 12, 4), flag = M(geo, toonMat({ color: 0xf4f1ea, side: THREE.DoubleSide }), 1.25, 3.55, 0, g); flag.userData.noOutline = true;
    const base = geo.attributes.position.array.slice();
    return { top: 4.6, update(t) { const p = geo.attributes.position.array; for (let i = 0; i < p.length; i += 3) p[i + 2] = Math.sin(t * 6 + base[i] * 2.2) * .18 * (base[i] + 1.2) / 2.4; geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); } };
  } },
  couch: { word: 'LAZY', cols: [0x6b5a7a, 0x584868, 0x8a7a99, 0xc9b9a0], build(g) {
    const m = kmat(0x6b5a7a), cu = kmat(0x8a7a99);
    M(new THREE.BoxGeometry(3.6, .8, 1.5), m, 0, .7, 0, g); M(new THREE.BoxGeometry(3.6, 1.5, .45), m, 0, 1.6, -.55, g);
    for (const s of [-1, 1]) { M(new THREE.BoxGeometry(.5, 1.1, 1.5), m, s * 1.8, 1.05, 0, g); M(new THREE.BoxGeometry(1.55, .35, 1.2), cu, s * .82, 1.25, .1, g); }
    M(new THREE.BoxGeometry(.7, .18, .35), kmat(0x2b2b33), .6, 1.5, .3, g).rotation.y = .5;   // the remote
    return { top: 2.5 };
  } },
  shadow: { word: 'FEAR', cols: [0x3a2150, 0x241433, 0x5c2f7a], build(g) {
    const m = toonMat({ color: 0x241433, emissive: 0x12061e }), blobs = [];
    for (let i = 0; i < 9; i++) { const b = M(SPH(rand(.6, 1.1)), m, rand(-1.1, 1.1), rand(.8, 2.8), rand(-.4, .2), g); blobs.push(b); }
    const head = M(SPH(1.1), m, 0, 3.2, 0, g); blobs.push(head);
    for (const s of [-1, 1]) kEye(g, s * .42, 3.35, .95, 0xff2244, .15);
    for (let i = 0; i < 6; i++) { const c = M(new THREE.ConeGeometry(.25, 1.6, 6), m, rand(-1.6, 1.6), .5, rand(-.3, .3), g); c.rotation.z = rand(-.6, .6); blobs.push(c); }
    return { top: 4.4, update(t) { blobs.forEach((b, i) => b.scale.setScalar(1 + Math.sin(t * 3 + i) * .08)); } };
  } },
  boxes: { word: 'EXCUSES', cols: [0xb98a52, 0x9c7040, 0xd9b47c], build(g) {
    const m = kmat(0xb98a52), tape = kmat(0xd9b47c);
    [[0, .75, 0, 1.6], [-.2, 2.2, .1, 1.3], [.15, 3.35, -.05, 1]].forEach(([x, y, z, s]) => {
      const b = M(new THREE.BoxGeometry(s * 1.5, s, s * 1.1), m, x, y, z, g); b.rotation.y = rand(-.3, .3);
      M(new THREE.BoxGeometry(s * .3, s * 1.01, s * 1.12), tape, 0, 0, 0, b);
    });
    return { top: 4.1 };
  } },
  wall: { word: "I CAN'T", cols: [0xa8432f, 0x8c3524, 0xc45a3e, 0x9a9a9a], build(g) {
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
      if (r === 4 && (c === 0 || c === 4)) continue;
      M(new THREE.BoxGeometry(.78, .42, .55), kmat(pick([0xa8432f, 0x8c3524, 0xc45a3e])), (c - 2) * .82 + (r % 2 ? .41 : 0), .24 + r * .46, 0, g);
    }
    return { top: 2.6 };
  } },
  cloud: { word: 'DOUBT', cols: [0x7d8796, 0x5d6676, 0xa3acba], build(g) {
    const m = kmat(0x7d8796), puffs = [];
    for (let i = 0; i < 8; i++) puffs.push(M(SPH(rand(.6, 1)), m, rand(-1.4, 1.4), 2.6 + rand(-.4, .4), rand(-.3, .3), g));
    for (let i = 0; i < 5; i++) M(new THREE.CylinderGeometry(.03, .03, .5, 4), kmat(0x9fc7ff), rand(-1.2, 1.2), rand(.6, 1.6), 0, g);
    return { top: 3.9, puffs, update(t) { puffs.forEach((p, i) => p.position.y += Math.sin(t * 2 + i) * .003); } };
  } },
  calendar: { word: 'TOMORROW', cols: [0xf7f5ef, 0xe03b3b, 0xcfcac0], build(g) {
    M(new THREE.BoxGeometry(2.4, 2.6, .18), kmat(0xf7f5ef), 0, 1.6, 0, g); M(new THREE.BoxGeometry(2.4, .55, .24), kmat(0xe03b3b), 0, 3.1, 0, g);
    for (const s of [-1, 1]) M(new THREE.TorusGeometry(.13, .04, 6, 12), kmat(0x888888), s * .6, 3.45, 0, g);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) M(new THREE.BoxGeometry(.3, .3, .02), kmat(0xd8d3c8), (c - 2) * .42, 2.3 - r * .45, .1, g);
    return { top: 4 };
  } },
  clock: { word: 'SNOOZE', cols: [0xe23b3b, 0xffffff, 0xc9c9c9, 0xffc23d], build(g) {
    const body = pivot(g, 0, 1.6, 0);
    M(new THREE.CylinderGeometry(1.2, 1.2, .6, 24), kmat(0xe23b3b), 0, 0, 0, body).rotation.x = Math.PI / 2;
    M(new THREE.CylinderGeometry(1, 1, .1, 24), kmat(0xffffff), 0, 0, .32, body).rotation.x = Math.PI / 2;
    const hm = kmat(0x222222); const h1 = M(new THREE.BoxGeometry(.08, .7, .04), hm, 0, .3, .4, body), h2 = M(new THREE.BoxGeometry(.08, .5, .04), hm, .2, 0, .4, body); h2.rotation.z = -1.2;
    for (const s of [-1, 1]) { M(SPH(.42), kmat(0xffc23d), s * .75, 1.05, 0, body); M(new THREE.CylinderGeometry(.06, .06, .7, 6), kmat(0x444444), s * .7, -1.2, 0, body).rotation.z = s * .4; }
    return { top: 3.4, update(t, ringing) { body.rotation.z = ringing ? Math.sin(t * 60) * .12 : Math.sin(t * 2) * .03; h1.rotation.z = -t * 2; } };
  } },
  sign: { word: 'GIVE UP', cols: [0xc9b458, 0xa89340, 0x7a5a3a], build(g) {
    const post = M(new THREE.BoxGeometry(.25, 2.4, .25), kmat(0x7a5a3a), 0, 1.2, 0, g);
    const board = pivot(g, 0, 2.6, 0); M(new THREE.BoxGeometry(3, 1.3, .2), kmat(0xc9b458), 0, 0, 0, board);
    return { top: 3.5, post, board };
  } },
  dome: { word: 'COMFORT ZONE', cols: [0xbfe9ff, 0xff9ec7, 0xffffff, 0x8a7a99], build(g) {
    M(SPH(1, 16, 10), kmat(0xff9ec7), -.5, .45, 0, g).scale.set(1, .45, .8); M(SPH(1, 16, 10), kmat(0xffd0e4), .7, .4, .2, g).scale.set(.8, .4, .7);
    M(new THREE.BoxGeometry(1.2, .7, .9), kmat(0x8a7a99), .1, .35, -.6, g);
    const dome = M(new THREE.SphereGeometry(2.3, 24, 14, 0, TAU, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide }), 0, 0, 0, g);
    return { top: 3.1, dome };
  } },
};
function makeFoe(scene, kind, x, gy, s) {
  const d = FOES[kind], g = new THREE.Group(); g.position.set(x, gy, 0); g.scale.setScalar(s); scene.add(g);
  const f = d.build(g), label = textSprite(d.word, '#d8c8ff', .95 * s);
  label.position.set(x, gy + (f.top + .9) * s, .6); scene.add(label);
  const foe = { ...f, g, label, word: d.word, cols: d.cols.map(C), smashed: false, lv: V(), spin: 0, ringing: false,
    center: () => V(g.position.x, gy + f.top * .5 * s, 0),
    update(t, dt) {
      if (!foe.smashed) { g.rotation.z = Math.sin(t * 3.2) * .035; label.position.y = gy + (f.top + .9) * s + Math.sin(t * 4) * .08 * s; if (f.update) f.update(t, foe.ringing); return; }
      label.position.addScaledVector(foe.lv, dt); foe.lv.y -= 9 * dt; label.material.rotation += foe.spin * dt; label.material.opacity = Math.max(0, label.material.opacity - dt * .45);
    },
  };
  return foe;
}

// ---------- driver: setup, walk in, roar, attack, smash, sink away
function kaiju(meta) {
  return {
    name: meta.name, rarity: meta.rarity, dur: meta.dur || 6.8, color: meta.color, style: 'slam', sfx: 'rumble', kaiju: true,
    title: meta.title, sub: meta.sub, hint: meta.hint || 'Shows up during workouts to keep you going', lines: meta.lines,
    build(api) {
      const { scene, w, h, shake } = api;
      lights(scene, 0xffffff, meta.light || 0xff5a1f, 1.1);
      const dir = Math.random() < .5 ? 1 : -1, gy = -h / 2;
      const R = meta.rig(dir); const s = h * (meta.size || .5) / R.height; R.root.scale.setScalar(s); scene.add(R.root);
      const KX = -dir * w * (meta.kx || .34), FX = dir * w * .28, fs = h * .21 / 4;
      R.root.position.set(-dir * (w / 2 + 6 * s), gy - .15 * s, -1.2); R.root.rotation.y = dir * (meta.face ?? .55);
      const foe = makeFoe(scene, meta.foe, FX, gy, fs);
      const debris = chunks(scene); debris.setFloor(gy - .1);
      const fx = particles(3000, { size: .55, gravity: 3 }); scene.add(fx.obj);
      const ctx = { R, foe, dir, s, gy, w, h, KX, FX, fs, scene, shake, debris, fx, smashed: false, state: {},
        smash(o = {}) {
          if (ctx.smashed) return; ctx.smashed = true; foe.smashed = true; foe.g.visible = false;
          const c = foe.center(); debris.burst(c, foe.cols, o.count || 130, o.sp || 9, .3 * fs * 1.6, 5, 1.2 * fs * 1.5, 1.5 * fs * 1.5);
          for (let i = 0; i < 420; i++) { const a = rand(0, TAU), sp = rand(2, 13); fx.emit(c.x, c.y, c.z, Math.cos(a) * sp, Math.sin(a) * sp, rand(-2, 2), rand(.5, 1.3), pick(o.glow || HOT), 1.6); }
          foe.lv.set(dir * rand(2, 5), 9, 0); foe.spin = dir * -3; shake(1.3); flash(meta.color, .12); sfx('bigboom'); sfx('shatter');
          feed(`<b>${meta.name.toUpperCase()}</b> SMASHED <b>${foe.word}</b>`, rar(meta.rarity).c);
        } };
      if (meta.setup) meta.setup(ctx);
      const T = { in: meta.tin || 1.3, roar: meta.troar || 2.2, out: (meta.dur || 6.8) - 1.2 };
      let step = -1, roared = false;
      return (t, dt) => {
        foe.update(t, dt);
        R.root.updateMatrixWorld(true);
        if (meta.update) meta.update(t, dt, ctx, T);
        else {
          if (t < T.in) {
            const p = t / T.in; R.root.position.x = lerp(-dir * (w / 2 + 6 * s), KX, E.outCubic(p)); walkPose(R, t * 7, 1 - p * .6);
            const st = Math.floor(t * 7 / Math.PI); if (st !== step) { step = st; shake(.3); sfx('thunderLite'); }
          } else if (t < T.roar) {
            if (!roared) { roared = true; sfx('roar'); shake(.5); }
            walkPose(R, 0, 0); roarPose(R, Math.sin((t - T.in) / (T.roar - T.in) * Math.PI));
          } else meta.attack(t - T.roar, dt, ctx);
        }
        if (!ctx.smashed && t > (meta.hitBy || 5)) ctx.smash();
        if (t > T.out && (!meta.update || meta.sink)) R.root.position.y = gy - .15 * s - E.inCubic((t - T.out) / 1.2) * h * .7;
        debris.update(dt); fx.update(dt);
      };
    },
  };
}
const ease01 = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const victory = (R, t) => { roarPose(R, .85 + Math.sin(t * 9) * .15); };

const KAIJU = {
  // 1 ── stomp: a shockwave of rock spikes races along the ground and launches the white flag
  kGravelmaw: kaiju({
    name: 'Gravelmaw', rarity: 'rare', color: '#c6ff2e', light: 0x9dff5a, foe: 'flag', hitBy: 4.6,
    title: 'QUIT: STOMPED', sub: 'GRAVELMAW FLATTENS THE WHITE FLAG', lines: ['Gravelmaw just stomped the white flag. Quitting is not an option.', 'No surrender today. Stomp.'],
    rig: () => biped({ skin: 0x5d6b4a, belly: 0x9aa37e, acc: 0x7c7466, eye: 0xc6ff2e, spikes: 8, spikeSize: 1, horns: 2, bw: 2.1, leg: 1.15, armL: 1.8, arm: .5 }),
    setup(c) {
      const rock = kmat(0x7c7466, 0x15120d); c.state.sp = [];
      for (let i = 0; i < 14; i++) { const m = M(new THREE.ConeGeometry(.55 * c.fs * 1.4, 1.8 * c.fs * 1.4, 6), rock, 0, -99, .4, c.scene); m.rotation.z = rand(-.3, .3); c.state.sp.push(m); }
    },
    attack(ta, dt, c) {
      const { R, state } = c, L = R.legs[1];
      if (ta < .55) { L.rotation.x = -1.1 * E.outCubic(ta / .55); R.body.rotation.x = .12 - .25 * ta / .55; roarPose(R, .5); }
      else if (ta < .7) { L.rotation.x = lerp(-1.1, .1, (ta - .55) / .15); R.body.rotation.x = .12; }
      else { L.rotation.x = .1; victory(R, ta); if (!state.stomp) { state.stomp = 1; c.shake(1); sfx('bigboom'); flash('#c6ff2e', .08); } }
      const wave = ease01(ta, .7, 1.45), x0 = c.KX + c.dir * 2 * c.s, x1 = c.FX;
      state.sp.forEach((m, i) => {
        const f = (i + 1) / state.sp.length, hit = wave >= f, age = hit ? (wave - f) * 4 : 0, x = lerp(x0, x1, f);
        m.position.set(x, c.gy + (hit ? Math.sin(Math.min(1, age) * Math.PI) * 1.3 * c.fs - .4 : -99), .4);
        if (hit && !m.userData.p) { m.userData.p = 1; for (let k = 0; k < 20; k++) c.fx.emit(x, c.gy, .4, rand(-3, 3), rand(2, 7), rand(-1, 1), rand(.4, .9), pick([C(0x9d8a6a), C(0xc6ff2e)]), 1); }
      });
      if (wave >= 1) c.smash({ glow: [C(0xffffff), C(0xc6ff2e), C(0x9dff5a)] });
    },
  }),
  // 2 ── charge: a lightning boar stampedes along the bottom and plows through the couch
  kVoltusk: kaiju({
    name: 'Voltusk', rarity: 'uncommon', color: '#6fe2ff', light: 0x6fe2ff, foe: 'couch', size: .28, hitBy: 4.4, face: 1.45, sink: true,
    title: 'LAZY: GORED', sub: 'VOLTUSK CHARGES THROUGH THE COUCH', lines: ['Voltusk just gored the couch. No lazy today.', 'Couch destroyed. Keep moving.'],
    rig() {
      const R = { root: new THREE.Group(), eyes: [], arms: [], legs: [], tail: [], heads: [], jaws: [], mouths: [] };
      const skin = kmat(0x3b3f6b), acc = kmat(0x6fe2ff, 0x1a5b6b), tusk = kmat(0xfff6d8);
      const body = R.body = pivot(R.root, 0, 2.4, 0); M(SPH(), skin, 0, 0, 0, body).scale.set(1.5, 1.4, 2.6);
      for (let i = 0; i < 7; i++) { const sp = M(new THREE.ConeGeometry(.3, 1.4 - i * .1, 4), acc, 0, 1.2, 1.6 - i * .55, body); sp.rotation.x = -.5; sp.rotation.z = (i % 2 ? .3 : -.3); }
      const head = pivot(body, 0, .2, 2.4); M(SPH(), skin, 0, 0, .3, head).scale.set(1.1, 1, 1.2); M(new THREE.CylinderGeometry(.55, .7, .5, 10), kmat(0x6b5a8a), 0, -.15, 1.45, head).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) { const t = M(new THREE.ConeGeometry(.2, 1.4, 7), tusk, s * .65, -.3, 1.2, head); t.rotation.set(-1.9, 0, s * -.5); R.eyes.push(kEye(head, s * .5, .45, 1.05, 0x6fe2ff)); }
      [[-1, 1.4], [1, 1.4], [-1, -1.5], [1, -1.5]].forEach(([s, z]) => { const L = pivot(R.root, s * .9, 1.6, z); M(new THREE.CylinderGeometry(.42, .32, 1.6, 8), skin, 0, -.8, 0, L); M(new THREE.CylinderGeometry(.38, .44, .3, 8), kmat(0x222233), 0, -1.6, 0, L); R.legs.push(L); });
      R.head = head; R.heads = [head]; R.mouth = pivot(head, 0, -.2, 1.8); R.mouths = [R.mouth]; R.height = 3.8; return R;
    },
    update(t, dt, c, T) {
      const { R, dir } = c, gallop = ph => R.legs.forEach((L, i) => L.rotation.x = Math.sin(ph + (i < 2 ? 0 : 1.6) + (i % 2) * .5) * .7);
      if (t < 1) { R.root.position.x = lerp(-dir * (c.w / 2 + 4 * c.s), c.KX, E.outCubic(t)); gallop(t * 16); }
      else if (t < 2.2) {   // paw the ground, snort sparks
        const p = t - 1; R.legs[dir > 0 ? 0 : 1].rotation.x = Math.sin(p * 14) * .8; R.head.rotation.x = .25 + Math.sin(p * 7) * .1;
        if (!c.state.snort) { c.state.snort = 1; sfx('zap'); c.shake(.3); }
        if (Math.random() < .5) { const m = wpos(R.mouth); c.fx.emit(m.x, m.y, m.z, rand(-1, 1), rand(0, 2), 2, .5, pick([C(0x6fe2ff), C(0xffffff)]), 2); }
      } else if (!c.smashed) {
        const p = ease01(t, 2.2, 3.1); R.root.position.x = lerp(c.KX, c.FX - dir * 1.2, E.inCubic(p)); gallop(t * 26); R.head.rotation.x = .35;
        const b = wpos(R.body); for (let k = 0; k < 6; k++) c.fx.emit(b.x - dir * rand(0, 2) * c.s, b.y + rand(-1, 1) * c.s, b.z, -dir * rand(2, 6), rand(-1, 2), 0, .4, pick([C(0x6fe2ff), C(0xffffff), C(0xc26bff)]), 1);
        if (p >= 1) { c.smash({ glow: [C(0x6fe2ff), C(0xffffff), C(0xc26bff)], sp: 11 }); sfx('zap'); }
      } else { const p = ease01(t, 3.1, 4); R.root.position.x = lerp(c.FX - dir * 1.2, c.FX + dir * 1.2, E.outCubic(p)); gallop(t * 26 * (1 - p)); R.head.rotation.x = -.4 * Math.sin(p * Math.PI); }
    },
  }),
  // 3 ── fire breath: a lava rex torches the shadow of fear
  kPyroclast: kaiju({
    name: 'Pyroclast Rex', rarity: 'epic', color: '#ff5a1f', light: 0xff5a1f, foe: 'shadow', hitBy: 4.4,
    title: 'FEAR: TORCHED', sub: 'PYROCLAST REX BURNS IT TO ASH', lines: ['Pyroclast Rex just burned fear to ash.', 'Fear is fuel. Burn it.'],
    rig: () => biped({ skin: 0x3a2320, belly: 0x6b3a2a, acc: 0x241512, eye: 0xffd23d, cracks: 0xff7a1f, spikes: 7, horns: 4, snout: 1.35, headSize: 1.15, armL: 1.4, arm: .32 }),
    attack(ta, dt, c) {
      const { R } = c, on = ta > .3 && ta < 1.9;
      R.head.rotation.x = .15; R.jaw.rotation.x = on ? .75 : .3; R.body.rotation.x = .25;
      if (on) {
        if (!c.state.f) { c.state.f = 1; sfx('roar'); sfx('launch'); }
        const m = wpos(R.mouth), tg = c.foe.center(), d = tg.clone().sub(m), L = d.length(); d.normalize();
        for (let k = 0; k < 45; k++) { const sp = rand(14, 20), j = .14; c.fx.emit(m.x, m.y, m.z, (d.x + rand(-j, j)) * sp, (d.y + rand(-j, j)) * sp, (d.z + rand(-j, j)) * sp, L / sp * rand(.85, 1.15), pick(HOT), 0); }
        c.shake(.25);
        if (ta > 1.4) c.smash({ glow: HOT, count: 110 });
      } else if (ta > 1.9) victory(R, ta);
    },
  }),
  // 4 ── chomp: a sea serpent erupts beside the boxes and swallows the excuses
  kTidecrusher: kaiju({
    name: 'Tidecrusher', rarity: 'rare', color: '#4fb6ff', light: 0x4fb6ff, foe: 'boxes', hitBy: 4.3, size: .5,
    title: 'EXCUSES: EATEN', sub: 'TIDECRUSHER SWALLOWS THEM WHOLE', lines: ['Tidecrusher just ate your excuses.', 'No excuses left. Keep walking.'],
    rig() {
      const R = { root: new THREE.Group(), eyes: [], arms: [], legs: [], tail: [], heads: [], jaws: [], mouths: [], segs: [] };
      const skin = kmat(0x1f6b7a), belly = kmat(0x9fe8d8), fin = kmat(0x4fb6ff, 0x0a2a3a);
      for (let i = 0; i < 22; i++) { const r = lerp(1.1, .75, i / 21), m = M(SPH(r, 14, 10), skin, 0, 0, 0, R.root); if (i % 3 === 0) { const f = M(new THREE.ConeGeometry(.5, 1.3, 4), fin, 0, r * .9, -.3, m); f.scale.x = .25; } R.segs.push(m); }
      const head = pivot(R.root); M(SPH(), skin, 0, 0, .4, head).scale.set(1.1, .9, 1.6);
      const jaw = pivot(head, 0, -.3, .2); M(SPH(), belly, 0, -.1, .8, jaw).scale.set(.95, .3, 1.4);
      for (let i = 0; i < 9; i++) { const a = lerp(-1.3, 1.3, i / 8), x = Math.sin(a) * .8, z = .6 + Math.cos(a) * 1.2; M(new THREE.ConeGeometry(.1, .4, 5), kmat(0xffffff), x, -.35, z, head).rotation.x = Math.PI; M(new THREE.ConeGeometry(.09, .35, 5), kmat(0xffffff), x * .9, .1, z - .2, jaw); }
      for (const s of [-1, 1]) { R.eyes.push(kEye(head, s * .6, .45, 1.2, 0xffe14d)); const f = M(new THREE.ConeGeometry(.45, 1.4, 4), fin, s * .9, .5, -.2, head); f.rotation.set(-1, 0, -s * 1); f.scale.x = .3; }
      R.head = head; R.jaw = jaw; R.heads = [head]; R.jaws = [jaw]; R.mouth = pivot(head, 0, 0, 1.8); R.mouths = [R.mouth]; R.height = 7; return R;
    },
    update(t, dt, c) {
      const { R, dir, w, h, gy } = c, s = c.s, baseX = c.FX + dir * w * .14;
      R.root.position.set(0, 0, 0); R.root.rotation.y = 0; R.root.scale.setScalar(1);   // segments are placed in world space
      R.segs.forEach(m => m.scale.setScalar(s)); R.head.scale.setScalar(s * 1.2);
      const rise = E.outBack(ease01(t, 0, 1.3)), hover = V(baseX - dir * 1.5 * s, gy + h * .55 * rise - 2 * s, -1);
      const tgt = c.foe.center(); tgt.z = -.4; let hp = hover.clone();
      if (t > 2.4 && t < 3.0) hp.lerp(tgt, E.inCubic(ease01(t, 2.4, 2.85)));
      else if (t >= 3.0) hp = tgt.clone().lerp(hover, E.outCubic(ease01(t, 3.2, 4.2)));
      hp.y += Math.sin(t * 3) * .2 * s;
      R.head.position.copy(hp);
      const look = t > 2.2 && t < 3.2 ? tgt : V(c.FX, hp.y + 1, 4); R.head.lookAt(look);
      R.jaw.rotation.x = t < 1.4 ? .2 : t < 2.2 ? .5 + Math.sin(t * 20) * .15 : t < 2.75 ? .9 : t < 3.2 ? .05 : .25;
      if (t > 1.4 && !c.state.r) { c.state.r = 1; sfx('roar'); c.shake(.5); }
      const base = V(baseX, gy - 1.5 * s, -1), ctrl = V(baseX, Math.max(hp.y, gy + h * .3), -1);
      R.segs.forEach((m, i) => { const f = 1 - i / R.segs.length * .97; const a = base.clone().lerp(ctrl, f), b = ctrl.clone().lerp(hp, f); m.position.copy(a.lerp(b, f)); });
      if (t < 1.4) for (let k = 0; k < 14; k++) c.fx.emit(baseX + rand(-2, 2) * s, gy, -1, rand(-4, 4), rand(5, 13), rand(-1, 1), rand(.6, 1.2), pick([C(0x4fb6ff), C(0xbfe9ff), C(0xffffff)]), .5);
      if (t > 2.75 && !c.smashed) { c.smash({ glow: [C(0x4fb6ff), C(0xffffff), C(0xd9b47c)] }); sfx('chomp'); }
      if (t > 5.6) R.segs.concat([R.head]).forEach(m => m.position.y -= dt * h * .8);
    },
  }),
  // 5 ── leap + punch: an iron-fisted ape vaults over and punches through the wall
  kIronjaw: kaiju({
    name: 'Ironjaw', rarity: 'epic', color: '#c26bff', light: 0xc26bff, foe: 'wall', size: .44, hitBy: 4.5, sink: true,
    title: "I CAN'T: KO'D", sub: 'IRONJAW BREAKS THROUGH THE WALL', lines: ['Ironjaw just punched through I cannot. Yes you can.', 'Wall down. Nothing can stop you.'],
    rig: () => biped({ skin: 0x2d2a33, belly: 0x5a5560, acc: 0x8d8d99, fist: 0xb7bccc, fistEm: 0x1a1a22, eye: 0xff2bd6, spikes: 0, tailN: 0, bw: 2.3, bh: 2.2, armL: 3.2, arm: .75, snout: .45, leg: .9, lean: .35 }),
    update(t, dt, c, T) {
      const { R, dir, s, gy, w, h } = c, startX = -dir * (w / 2 + 6 * s), landX = c.FX - dir * 3.2 * s, hopY = h * .62;
      if (t < 1.1) { const p = t / 1.1; R.root.position.x = lerp(startX, c.KX, E.outCubic(p)); walkPose(R, t * 8); R.arms.forEach((A, i) => A.rotation.x = -.6 + Math.sin(t * 8 + i * Math.PI) * .5); }
      else if (t < 2.0) {   // chest beat
        if (!c.state.r) { c.state.r = 1; sfx('roar'); }
        const b = Math.sin((t - 1.1) * 22); R.arms[0].rotation.set(-1.4 + b * .3, 0, .9); R.arms[1].rotation.set(-1.4 - b * .3, 0, -.9); R.jaw.rotation.x = .6; R.head.rotation.x = -.3;
        if (Math.floor(t * 7) !== c.state.beat) { c.state.beat = Math.floor(t * 7); c.shake(.25); sfx('hit'); }
      } else if (t < 2.9) {   // leap across, high over the middle
        const p = ease01(t, 2.0, 2.9); R.root.position.x = lerp(c.KX, landX, E.inOut(p)); R.root.position.y = gy - .15 * s + Math.sin(p * Math.PI) * hopY;
        R.legs.forEach(L => L.rotation.x = -.8); R.arms.forEach(A => A.rotation.set(-2.6, 0, 0)); R.root.rotation.y = dir * lerp(.7, 1.2, p);
        if (!c.state.j) { c.state.j = 1; sfx('whoosh'); }
      } else {
        R.root.position.y = gy - .15 * s; R.legs.forEach(L => L.rotation.x = 0);
        if (!c.state.l) { c.state.l = 1; c.shake(.8); sfx('boom'); }
        const p = ease01(t, 3.0, 3.25), A = R.arms[dir > 0 ? 0 : 1];
        if (t < 3.6) { A.rotation.set(lerp(-.3, -1.55, E.outBack(p)), 0, 0); R.body.rotation.y = dir * .25 * p; if (p >= 1) c.smash({ glow: [C(0xffffff), C(0xc26bff), C(0xff9a1f)], sp: 12 }); }
        else victory(R, t);
      }
    },
  }),
  // 6 ── ice beam: freeze the cloud of doubt solid, then shatter it
  kFrostfang: kaiju({
    name: 'Frostfang', rarity: 'rare', color: '#6fe2ff', light: 0x6fe2ff, foe: 'cloud', hitBy: 4.8,
    title: 'DOUBT: SHATTERED', sub: 'FROSTFANG FREEZES IT, THEN BREAKS IT', lines: ['Frostfang froze your doubt and shattered it.', 'Doubt is frozen. You are not.'],
    rig: () => biped({ skin: 0xdce9f2, belly: 0xffffff, acc: 0x8fe3ff, accEm: 0x1f5a70, eye: 0x6fe2ff, cracks: 0x8fe3ff, spikes: 9, spikeSize: 1.1, horns: 2, snout: 1.1 }),
    setup(c) {
      c.state.beam = beam(c.scene, 0x6fe2ff, .32); c.state.ice = [];
      const ice = new THREE.MeshToonMaterial({ gradientMap: GRAD, color: 0xbff3ff, transparent: true, opacity: .85 }); ice.userData.toon = true;
      for (let i = 0; i < 16; i++) { const m = M(new THREE.ConeGeometry(.35, rand(1, 2), 5), ice, rand(-1.6, 1.6), 2.6 + rand(-.8, .8), rand(-.2, .5), c.foe.g); m.rotation.set(rand(-1, 1), 0, rand(-1.4, 1.4)); m.scale.setScalar(0); c.state.ice.push(m); }
    },
    attack(ta, dt, c) {
      const { R, state } = c, on = ta > .2 && ta < 1.6;
      R.jaw.rotation.x = on ? .7 : .2; R.head.rotation.x = .1;
      const m = wpos(R.mouth), tg = c.foe.center(); state.beam.set(m, tg, on && !c.smashed, 1 + Math.sin(ta * 40) * .15);
      if (on) { if (!state.z) { state.z = 1; sfx('laser'); sfx('riser'); } for (let k = 0; k < 8; k++) c.fx.emit(tg.x, tg.y, tg.z, rand(-4, 4), rand(-4, 4), rand(-1, 3), .5, pick([C(0x6fe2ff), C(0xffffff)]), 2); }
      const fr = ease01(ta, .3, 1.5); state.ice.forEach((x, i) => x.scale.setScalar(E.outBack(clamp(fr * 1.4 - i / 30, 0, 1)) * 1));
      if (c.foe.puffs) c.foe.puffs.forEach(p => p.material.color.lerpColors(C(0x7d8796), C(0xcff4ff), fr));
      if (ta > 1.6 && ta < 2.2) { const L = R.legs[1]; L.rotation.x = ta < 1.95 ? -1 * ease01(ta, 1.6, 1.9) : .1; }
      if (ta >= 2.0 && !c.smashed) { c.shake(1); c.foe.cols = [C(0xbff3ff), C(0xffffff), C(0x8fe3ff)]; c.smash({ glow: [C(0xffffff), C(0x6fe2ff)], count: 160 }); }
      if (ta > 2.1) victory(R, ta);
    },
  }),
  // 7 ── spike volley: a plated kaiju whips its tail and fires plates at the calendar
  kThornback: kaiju({
    name: 'Thornback', rarity: 'uncommon', color: '#ffc23d', light: 0xffc23d, foe: 'calendar', hitBy: 4.6,
    title: 'TOMORROW: DENIED', sub: 'THORNBACK CANCELS TOMORROW · TODAY IS THE DAY', lines: ['Thornback just cancelled tomorrow. Today is the day.', 'Not tomorrow. Today.'],
    rig: () => biped({ skin: 0x6b5a2a, belly: 0xc9b47c, acc: 0xffc23d, accEm: 0x3a2a00, eye: 0xff5a1f, plates: true, spikes: 9, spikeSize: 1.3, tailN: 6, tailSpikes: true, snout: .8, headSize: .85, lean: .3 }),
    setup(c) { c.state.p = []; const m = kmat(0xffc23d, 0x3a2a00); for (let i = 0; i < 5; i++) { const x = M(new THREE.ConeGeometry(.45, 1.4, 4), m, 0, -99, 0, c.scene); x.scale.setScalar(c.fs * 1.4); c.state.p.push(x); } },
    attack(ta, dt, c) {
      const { R, state, dir } = c;
      R.root.rotation.y = dir * (.55 + Math.sin(Math.min(1, ta / 1.2) * Math.PI) * 2.4);   // spin so the tail lashes
      if (ta < 1.6) R.arms.forEach((A, i) => A.rotation.set(.2, 0, (i ? 1 : -1) * .15));   // arms tucked while spinning
      R.tail.forEach((T, i) => T.rotation.y = Math.sin(ta * 9 - i * .6) * .35);
      if (!state.s) { state.s = 1; sfx('whoosh'); }
      state.p.forEach((m, i) => {
        const t0 = .4 + i * .15, p = ease01(ta, t0, t0 + .7); if (p <= 0) return;
        if (!m.userData.l) { m.userData.l = 1; m.userData.a = wpos(R.tailTip); sfx('squeak'); }
        const a = m.userData.a, b = c.foe.center().add(V(rand(-.3, .3), rand(-.5, .5), 0)), q = a.clone().lerp(b, p); q.y += Math.sin(p * Math.PI) * c.h * .22;
        m.position.copy(q); m.rotation.z = -dir * p * 9;
        if (p >= 1 && !m.userData.hit) { m.userData.hit = 1; m.visible = false; c.shake(.4); sfx('hit', i === 4); c.debris.burst(b, [C(0xf7f5ef), C(0xe03b3b)], 14, 5, .25 * c.fs * 1.6, 3, .5, .5); if (i === 4) c.smash({ glow: [C(0xffffff), C(0xffc23d), C(0xe03b3b)] }); }
      });
      if (ta > 1.6) victory(R, ta);
    },
  }),
  // 8 ── wing gust + eye lasers: a giant moth blasts the snooze button into orbit
  kHexmoth: kaiju({
    name: 'Hexmoth', rarity: 'epic', color: '#ff2bd6', light: 0xff2bd6, foe: 'clock', hitBy: 4.6, size: .34, kx: .33,
    title: 'SNOOZE: DELETED', sub: 'HEXMOTH NEVER HITS SNOOZE', lines: ['Hexmoth just vaporized the snooze button.', 'No snooze. You are awake and walking.'],
    rig() {
      const R = { root: new THREE.Group(), eyes: [], arms: [], legs: [], tail: [], heads: [], jaws: [], mouths: [], wings: [] };
      const fur = kmat(0x4a2a5e), wingM = toonMat({ color: 0x8a3fb0, side: THREE.DoubleSide, emissive: 0x200a2a }), spot = new THREE.MeshBasicMaterial({ color: 0xff2bd6, side: THREE.DoubleSide });
      M(SPH(), fur, 0, 0, 0, R.root).scale.set(.8, 2.2, .8); const head = pivot(R.root, 0, 2.3, .2); M(SPH(.85), fur, 0, 0, 0, head);
      for (const s of [-1, 1]) {
        R.eyes.push(kEye(head, s * .42, .1, .65, 0x6fe2ff, .3));
        const ant = M(new THREE.CylinderGeometry(.04, .04, 2, 5), fur, s * .4, 1.4, 0, head); ant.rotation.z = -s * .4;
        for (const [up, sz] of [[1, 1], [-1, .7]]) {
          const W = pivot(R.root, s * .6, up * .6, 0); const g = new THREE.CircleGeometry(2 * sz, 24); const m = M(g, wingM, s * 1.9 * sz, up * 1.1 * sz, 0, W); m.scale.y = .7; m.userData.noOutline = true;
          M(new THREE.CircleGeometry(.5 * sz, 16), spot, s * 2.1 * sz, up * 1.2 * sz, .02, W);
          W.userData.s = s; R.wings.push(W);
        }
      }
      R.head = head; R.heads = [head]; R.mouth = head; R.mouths = [head]; R.height = 7; return R;
    },
    setup(c) { c.state.b = [beam(c.scene, 0xff2bd6, .2), beam(c.scene, 0xff2bd6, .2)]; },
    update(t, dt, c) {
      const { R, dir, w, h, s } = c, home = V(c.KX, h * .2, -1.5);
      R.root.rotation.y = dir * .35; R.root.rotation.x = .15;
      const flapSpeed = t > 2.0 && t < 3.0 ? 26 : 12; R.wings.forEach(W => W.rotation.y = W.userData.s * Math.sin(t * flapSpeed) * .7);
      const p = E.outCubic(ease01(t, 0, 1.4)); R.root.position.set(lerp(-dir * (w / 2 + 8 * s), home.x, p), lerp(h * .7, home.y, p) + Math.sin(t * 3) * .3 * s, home.z);
      if (t > 1.4 && !c.state.r) { c.state.r = 1; sfx('wind'); c.foe.ringing = true; sfx('ding', 1500); }
      if (t > 2.0 && t < 3.0) {   // gust
        const m = wpos(R.head), tg = c.foe.center();
        for (let k = 0; k < 14; k++) { const ox = m.x + rand(-2, 2) * s, oy = m.y + rand(-3, 2) * s; c.fx.emit(ox, oy, m.z, (tg.x - ox) / 1.1 * rand(.85, 1.15), (tg.y - oy) / 1.1 * rand(.85, 1.15), 0, 1.1, pick([C(0xff2bd6), C(0xc26bff), C(0xffffff)]), 0); }
        c.foe.g.position.x = c.FX + dir * ease01(t, 2.2, 3.0) * 1.2; c.foe.g.rotation.z = -dir * ease01(t, 2.2, 3.0) * .6;
      }
      const on = t > 3.0 && t < 3.8 && !c.smashed;
      c.state.b.forEach((b, i) => b.set(wpos(R.eyes[i]), c.foe.center(), on, 1 + Math.sin(t * 50) * .2));
      if (on && !c.state.l) { c.state.l = 1; sfx('laser'); }
      if (t > 3.6 && !c.smashed) c.smash({ glow: [C(0xff2bd6), C(0xffffff), C(0xffc23d)] });
      if (t > 5.4) R.root.position.y += dt * h * .9;
    },
  }),
  // 9 ── claw snip: a giant crab scuttles over, snips the post and crushes the sign
  kKlawdron: kaiju({
    name: 'Klawdron', rarity: 'legendary', color: '#ffc23d', light: 0xff6a4d, foe: 'sign', size: .27, hitBy: 4.8, face: 0, sink: true,
    title: 'GIVE UP: SNIPPED', sub: 'KLAWDRON CUTS IT DOWN', lines: ['Klawdron just snipped give up in half.', 'Give up? Not on Klawdron\'s watch.'],
    rig(dir) {
      const R = { root: new THREE.Group(), eyes: [], arms: [], legs: [], tail: [], heads: [], jaws: [], mouths: [], claws: [] };
      const shell = kmat(0xd9481f, 0x2a0a00), dark = kmat(0x8a2a10), tip = kmat(0x241512);
      const body = R.body = pivot(R.root, 0, 1.9, 0); M(SPH(), shell, 0, 0, 0, body).scale.set(2.4, 1, 1.6);
      for (let i = 0; i < 6; i++) M(new THREE.ConeGeometry(.18, .5, 5), dark, lerp(-1.6, 1.6, i / 5), .85, .3, body);
      for (const s of [-1, 1]) {
        const st = M(new THREE.CylinderGeometry(.08, .08, .8, 6), dark, s * .5, 1.2, 1, body); R.eyes.push(kEye(body, s * .5, 1.7, 1.05, 0x111111, .2));
        for (let i = 0; i < 3; i++) { const L = pivot(body, s * 1.9, -.2, lerp(.7, -.7, i / 2)); const a = M(new THREE.CylinderGeometry(.14, .08, 2.2, 6), dark, s * .7, -.7, 0, L); a.rotation.z = s * .9; R.legs.push(L); }
        const big = s === dir ? 1.5 : 1, A = pivot(body, s * 2, .3, 1.2); A.rotation.y = s * 1.1;
        M(new THREE.CylinderGeometry(.3 * big, .3 * big, 1.6, 8), shell, 0, .2, .7, A).rotation.x = Math.PI / 2.4;
        const pinA = pivot(A, 0, .5, 1.6), pinB = pivot(A, 0, .5, 1.6);
        M(SPH(), shell, 0, .3 * big, .8 * big, pinA).scale.set(.5 * big, .35 * big, 1 * big); M(new THREE.ConeGeometry(.2 * big, .6 * big, 6), tip, 0, .3 * big, 1.85 * big, pinA).rotation.x = Math.PI / 2;
        M(SPH(), shell, 0, -.3 * big, .7 * big, pinB).scale.set(.45 * big, .3 * big, .85 * big);
        R.claws.push({ A, pinA, pinB, big });
      }
      R.head = body; R.heads = [body]; R.mouth = body; R.mouths = [body]; R.height = 3.6; return R;
    },
    update(t, dt, c) {
      const { R, dir, s, gy, w, h } = c, claw = R.claws[dir > 0 ? 1 : 0], other = R.claws[dir > 0 ? 0 : 1];
      R.root.rotation.y = dir > 0 ? -.35 : .35;
      const stopX = c.FX - dir * 3.4 * s, scut = (ph, a = 1) => R.legs.forEach((L, i) => L.rotation.x = Math.sin(ph + i * 1.3) * .45 * a);
      if (t < 2.4) { const p = E.outCubic(ease01(t, 0, 2.4)); R.root.position.x = lerp(-dir * (w / 2 + 6 * s), stopX, p); scut(t * 22, 1 - p * .5); R.body.position.y = 1.9 + Math.abs(Math.sin(t * 22)) * .1; other.pinA.rotation.x = -.3 + Math.sin(t * 10) * .3;
        if (Math.floor(t * 5) !== c.state.tap) { c.state.tap = Math.floor(t * 5); sfx('squeak'); } }
      else {
        scut(0, 0);
        const open = t < 2.9 ? ease01(t, 2.4, 2.8) : t < 3.05 ? 1 - ease01(t, 2.9, 3.0) : 0;
        claw.pinA.rotation.x = -.7 * open; claw.pinB.rotation.x = .5 * open;
        if (t > 3.0 && !c.state.snip) { c.state.snip = 1; sfx('hit', 1); c.shake(.5); c.foe.post.visible = false; c.debris.burst(V(c.FX, gy + 1.2 * c.fs, 0), [C(0x7a5a3a)], 12, 4, .3 * c.fs * 1.6, 2, .2, .4); }
        if (c.state.snip && !c.smashed) { const p = ease01(t, 3.0, 3.5); c.foe.board.position.y = lerp(2.6, .7, E.inCubic(p)); c.foe.board.rotation.z = dir * .4 * p; }
        if (t > 3.6) { const sl = ease01(t, 3.6, 3.85); claw.A.rotation.x = -1.1 * Math.sin(sl * Math.PI); if (sl > .5) c.smash({ glow: [C(0xffc23d), C(0xffffff), C(0xff6a4d)] }); }
        if (t > 4.2) { R.claws.forEach((k, i) => { k.A.rotation.x = -.8 - Math.sin(t * 10 + i * Math.PI) * .4; k.pinA.rotation.x = -.5 + Math.sin(t * 14) * .4; }); }
      }
    },
  }),
  // 10 ── MYTHIC: a three-headed titan fires three beams into the comfort zone and ground-pounds it flat
  kOmegon: kaiju({
    name: 'Omegon', rarity: 'mythic', color: '#ff6a4d', light: 0xffc23d, foe: 'dome', size: .5, dur: 7.4, hitBy: 5.2, kx: .37,
    title: 'NO COMFORT ZONE', sub: 'OMEGON · THE THREE-HEADED TITAN OBLITERATES IT', lines: ['Omegon just obliterated your comfort zone. Growth starts now.', 'The comfort zone is gone. Welcome to the arena.'],
    rig: () => biped({ skin: 0x2a1a3a, belly: 0x6b3a5a, acc: 0xffc23d, accEm: 0x4a2a00, eye: 0xff6a4d, cracks: 0xffc23d, spikes: 10, spikeSize: 1.2, horns: 4, headSize: .78, snout: 1.1, bw: 2.4, bh: 2.6, leg: 1.2, armL: 2.4, arm: .55, heads: [[-1.15, -.2, -.1], [0, .35, 0], [1.15, -.2, -.1]] }),
    setup(c) { c.state.b = [0, 1, 2].map(() => beam(c.scene, 0xffc23d, .26)); },
    attack(ta, dt, c) {
      const { R, state } = c, on = ta > .5 && ta < 2.1, tg = c.foe.center();
      R.heads.forEach((H, i) => { H.rotation.x = .15; H.rotation.z = 0; }); R.jaws.forEach(J => J.rotation.x = on ? .8 : .3);
      R.mouths.forEach((m, i) => state.b[i].set(wpos(m), tg.clone().add(V(0, Math.sin(ta * 6 + i * 2) * .3, 0)), on && !c.smashed, 1 + Math.sin(ta * 40 + i) * .2));
      if (on) {
        if (!state.l) { state.l = 1; sfx('riser'); sfx('laser'); flash('#ffc23d', .08); }
        c.shake(.35); for (let k = 0; k < 10; k++) c.fx.emit(tg.x, tg.y, tg.z, rand(-6, 6), rand(-2, 8), rand(-1, 3), .6, pick(HOT), 1.5);
        const cr = ease01(ta, .6, 2.0); if (c.foe.dome) { c.foe.dome.material.opacity = .22 + cr * .4; c.foe.dome.material.color.lerpColors(C(0xbfe9ff), C(0xff6a4d), cr); c.foe.dome.scale.setScalar(1 + Math.sin(ta * 30) * .03 * cr); }
      }
      if (ta > 2.1 && ta < 2.7) { R.arms.forEach(A => A.rotation.x = lerp(-2.8, -.2, E.inCubic(ease01(ta, 2.25, 2.6)))); R.body.rotation.x = lerp(-.1, .5, ease01(ta, 2.25, 2.6)); }
      if (ta >= 2.6 && !c.smashed) { c.smash({ glow: [C(0xffc23d), C(0xff6a4d), C(0xffffff), C(0xbfe9ff)], count: 200, sp: 13 }); sfx('thunder'); flash('#ff6a4d', .14); for (let i = 0; i < 300; i++) { const a = rand(0, TAU); c.fx.emit(c.KX + Math.cos(a) * 2, c.gy + .2, -1, Math.cos(a) * rand(4, 16), rand(.5, 3), Math.sin(a) * 3, rand(.6, 1.4), pick([C(0xffc23d), C(0x9d8a6a)]), 1); } }
      if (ta > 2.8) victory(R, ta);
    },
  }),
};
Object.assign(HYPES, KAIJU);
const KAIJU_IDS = Object.keys(KAIJU);


// ------------------------------------------------------------------ triggers
// low = optional flavour (rate-limited, dropped when busy); high = queued so it always plays
const TRIGGERS = {
  speedUp: { ids: ['warp'], low: true }, speedDown: { ids: ['blackHole'], low: true }, topSpeed: { ids: ['outrun'] }, flow: { ids: ['neonTunnel'] },
  'ev:blast': { ids: ['meteor'] }, 'ev:strobe': { ids: ['lightning'] }, 'ev:mystery': { ids: ['ducks'] }, 'ev:breather': { ids: ['heartbeat'], low: true },
  'ev:surge': { ids: ['asteroids'], low: true }, 'ev:bounty': { ids: ['laserGrid'], opts: { bounty: true } }, 'ev:pyramid-peak': { ids: ['laserGrid'] },
  sprintWin: { ids: ['shatter'], low: true }, combo3: { ids: ['disco'] }, combo5: { ids: ['tornado'] }, sprintFail: { ids: ['skull'] },
  mile: { ids: ['confetti'] }, negSplit: { ids: ['kaiju'] }, half: { ids: ['kraken'] }, golden: { ids: ['dragon'] },
  kcal50: { ids: ['skydive', 'supplyDrop', 'critHits', 'lootChest', 'stormCircle', 'rarityUpgrade'],
    choose: o => { const n = Math.round((o.kcal || 50) / 50); o.tier = TIERS[Math.min(TIERS.length - 1, n - 1)]; return n <= 1 ? 'skydive' : ['supplyDrop', 'critHits', 'lootChest', 'stormCircle', 'rarityUpgrade'][(n - 2) % 5]; } },
  kcalGoal: { ids: ['volcano'] }, levelUp: { ids: ['galaxy'] }, jackpot: { ids: ['money'] }, goal: { ids: ['fireworks'] },
  warmupDone: { ids: ['rocket'] }, resume: { ids: ['crystal'] }, ghostPass: { ids: ['ghost'] },
  chaos: { ids: Object.keys(HYPES).filter(id => !HYPES[id].kaiju), low: true, unseenFirst: true },
  // anti-quit kaiju: works through all 10 in a shuffled order before any repeats
  kaiju: { ids: KAIJU_IDS, choose: () => { const st = host().P.settings; let o = st.kaijuOrder; if (!Array.isArray(o) || o.length !== KAIJU_IDS.length || o.some(id => !HYPES[id])) { o = [...KAIJU_IDS].sort(() => Math.random() - .5); st.kaijuOrder = o; st.kaijuPos = 0; } const id = o[(st.kaijuPos || 0) % o.length]; st.kaijuPos = ((st.kaijuPos || 0) + 1) % o.length; return id; } },
};

function seen() { const P = host().P; return (P.hypeSeen = P.hypeSeen || {}); }
function enabled() { const h = host(); return h && h.P.settings.hype !== false; }

export function fire(trigger, opts = {}) {
  if (!enabled()) return;
  const tr = TRIGGERS[trigger]; if (!tr) return;
  let ids = tr.ids; if (tr.unseenFirst) { const un = ids.filter(id => !seen()[id]); if (un.length) ids = un; }
  const o = { ...(tr.opts || {}), ...opts }, id = tr.choose ? tr.choose(o) : pick(ids), item = { id, opts: o, low: !!tr.low, trigger };
  const busy = S.active || S.queue.length;
  if (item.low) { if (busy || performance.now() - S.lastEnd < 20000) return; }
  else if (S.queue.length >= 3) S.queue.shift();
  S.queue.push(item); pump();
}
// replay (Hype Dex) or manual
export function play(id, opts = {}) { if (!HYPES[id]) return; S.queue = [{ id, opts, replay: true }]; if (S.active) end(); pump(); }

function pump() {
  if (S.active || !S.queue.length) return;
  const h = host(); if (h.CD && h.CD.active) { setTimeout(pump, 400); return; }   // never over a speed-change countdown
  start(S.queue.shift());
}
function visible(cam, z = 0) { const d = cam.position.z - z, hh = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * d; return { w: hh * cam.aspect, h: hh }; }

function start(item) {
  ensureStage();
  const def = Object.create(HYPES[item.id]);   // per-run copy so opts can rewrite title/sub
  const cam = S.cam; cam.position.set(0, 0, 10); cam.rotation.set(0, 0, 0); cam.fov = 60; cam.updateProjectionMatrix();
  const scene = new THREE.Scene(), { w, h } = visible(cam);
  const api = { scene, cam, w, h, opts: item.opts, shake: a => { if (!REDUCED) S.shake = Math.max(S.shake, a); } };
  let update;
  try { update = def.build.call(def, api); } catch (e) { console.warn('hype build failed', item.id, e); dispose(scene); return pump(); }
  S.active = { id: item.id, def, scene, update, t: 0, dur: def.dur || 5.5 };
  outlineAll(scene);
  try { S.renderer.compile(scene, cam); } catch (e) { }   // compile shaders now so the first frame doesn't hitch
  const tier = item.opts.tier || def.rarity;
  setText(def.title, def.sub, tier, REDUCED ? 'zoom' : def.style);
  if (item.trigger === 'kcal50') numbers('#kcalCard', ['+50', '+10', '+15', '+25'], rar(tier).c);   // big +50, then hits that add up to it
  S.canvas.style.opacity = 1;
  if (def.sfx) sfx(def.sfx);
  const hst = host();
  if (hst.P.settings.voice && def.lines && !(window.speechSynthesis && speechSynthesis.speaking)) hst.say(pick(def.lines));   // never talk over the coach
  if (!item.replay || !seen()[item.id]) {
    const first = !seen()[item.id]; seen()[item.id] = seen()[item.id] || Date.now(); hst.save();
    if (first) setTimeout(() => hst.toast('NEW HYPE UNLOCKED', `${def.name} · ${Object.keys(seen()).length}/${Object.keys(HYPES).length} · ${rar(def.rarity).label}`, `<div class="ic" style="color:${rar(def.rarity).c}">✦</div>`, 'badge'), 900);
  }
  S.last = performance.now(); cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(loop);
}
function loop(now) {
  const a = S.active; if (!a) return;
  const real = Math.min(.25, (now - S.last) / 1000), dt = Math.min(.05, real); S.last = now; a.t += real;   // clock = wall time (ends on time); physics step capped
  const k = Math.min(1, a.t / a.dur);
  const u0 = performance.now();
  try { a.update(a.t, dt, k); } catch (e) { console.warn('hype frame failed', a.id, e); a.t = a.dur; }
  S.cpu = (S.cpu || 0) * .9 + (performance.now() - u0) * .1;
  const cam = S.cam, base = { x: cam.position.x, y: cam.position.y };
  if (S.shake > .001) { cam.position.x += rand(-1, 1) * S.shake * .3; cam.position.y += rand(-1, 1) * S.shake * .3; S.shake *= Math.exp(-dt * 6); }
  S.renderer.render(a.scene, cam);
  cam.position.x = base.x; cam.position.y = base.y;
  S.canvas.style.opacity = a.t > a.dur - .6 ? Math.max(0, (a.dur - a.t) / .6) : 1;
  if (a.t > a.dur - .6 && !textEl.classList.contains('out')) textEl.classList.add('out');
  if (a.t >= a.dur) return end();
  S.raf = requestAnimationFrame(loop);
}
function dispose(scene) {
  scene.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { if (x.map && x.map !== GLOW) x.map.dispose(); x.dispose(); }); });
}
function end() {
  const a = S.active; if (!a) return; cancelAnimationFrame(S.raf);
  dispose(a.scene); S.active = null; S.lastEnd = performance.now(); S.shake = 0;
  S.renderer.clear(); S.canvas.style.opacity = 0; textEl.className = '';
  setTimeout(pump, 600);
}
export const list = () => Object.entries(HYPES).map(([id, d]) => ({ id, name: d.name, rarity: d.rarity, label: rar(d.rarity).label, rc: rar(d.rarity).c, hint: d.hint, kcal: !!d.kcal, kaiju: !!d.kaiju, seen: !!seen()[id] }));
export const isBusy = () => !!S.active;
export const stats = () => ({ cpuMs: +(S.cpu || 0).toFixed(2), calls: S.renderer ? S.renderer.info.render.calls : 0 });

window.HYPE = { fire, play, list, isBusy, stats, count: Object.keys(HYPES).length };
window.dispatchEvent(new Event('hype-ready'));
