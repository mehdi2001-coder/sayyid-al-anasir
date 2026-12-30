const $ = i => document.getElementById(i), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const ELS = { water: { n: 'الما', c: '#4fc0d8' }, fire: { n: 'النار', c: '#ff7a2f' }, earth: { n: 'الأرض', c: '#c79a62' }, air: { n: 'الهوا', c: '#e6f2ee' } };
const ICON = { water: '<path fill="currentColor" d="M12 2c4 5.500 7 8.500 7 12.500a7 7 0 0 1-14 0C5 10.500 8 7.500 12 2z"/>', fire: '<path fill="currentColor" d="M13 2c1 4 6 6.500 6 12.500A7 7 0 0 1 12 22a7 7 0 0 1-7-7c0-3 1.500-4.500 3-6.500.3 2 1 3 2 3.500C10 8 10.500 5 13 2z"/>',
  earth: '<path fill="currentColor" d="M8 4l8-1 5 7-2 9-9 2-7-6 1-7z"/><path d="M8 4l3 7 10-1M11 11l-1 10" stroke="#0c2a2c" stroke-width="1.500" fill="none"/>', air: '<path d="M2 9h12a3.500 3.500 0 1 0-3.500-3.500M2 14h16a3 3 0 1 1-3 3M2 19h7" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" fill="none"/>' };
const MOVES = [['حل يدك', 'الكورة كتجمع فوق كفك.'], ['لوح بالزربة', 'الكورة كتطير فين لحتيها.'], ['زير يدك وحلها', 'كتزير وكتفركع.'],
  ['هز صبع السبابة', 'كيخرج شعاع من صبعك.'], ['قرب يديك بجوج', 'العناصر كيتخلطو.']];
const MIX = [['الما والنار', 'بخار، وكيطفيو بعضياتهم.'], ['الهوا والنار', 'العافية كتكبر وكتجري مع الريح.'], ['الهوا والما', 'الما كيتشتت رشاش.'], ['النار والأرض', 'الحجر كيحمار ويولي حمم.'], ['الما والحمم', 'بخار، والحجر كيتشقق.'], ['الهوا والأرض', 'غبرة، والحجر الصغير كيطير.'], ['حجر مع حجر', 'كيتهرسو.']];
const li = a => a.map(([a, b]) => `<li><b>${a}:</b> ${b}</li>`).join('');
$('moves').innerHTML = li(MOVES); $('help').firstElementChild.innerHTML = li(MOVES) + li(MIX);
document.querySelectorAll('.pick').forEach(d => d.querySelector('div').innerHTML = Object.entries(ELS).map(([k, e]) => `<button data-el="${k}" aria-label="${e.n}" title="${e.n}" style="--c:${e.c}"><svg viewBox="0 0 24 24">${ICON[k]}</svg></button>`).join(''));

const canvas = $('c'), video = $('v'), R = makeRenderer(canvas);
let state = 'start', source = 'scene', facing = 'user', T = 0, prevT = 0, sceneFresh = true;

let game = 'free'; const BODY = ['duel', 'shadow', 'survive'], isBody = () => state === 'play' && BODY.includes(game);
const activeEls = () => [...new Set(isBody() ? players.filter(p => p.on).map(p => p.el) : Object.values(elements))];
const elements = { L: 'water', R: 'fire' };

// ---------- backdrop used before the camera opens ----------
const scene = document.createElement('canvas'); scene.width = 1600; scene.height = 1000;
{
  const g = scene.getContext('2d');
  const grad = (y0, y1, ...c) => { const q = g.createLinearGradient(0, y0, 0, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
  g.fillStyle = grad(0, 800, '#0f4a4f', '#3b7f78', '#e9a66f', '#ffd9a0'); g.fillRect(0, 0, 1600, 1000);
  g.fillStyle = '#fff0cf'; g.beginPath(); g.arc(800, 560, 118, 0, TAU); g.fill();
  const ridge = (y, amp, seed, fill, foot) => { g.beginPath(); g.moveTo(0, 1000);
    for (let x = 0; x <= 1600; x += 8) g.lineTo(x, y - amp * (Math.abs(Math.sin(x * .0031 + seed)) * .7 + Math.abs(Math.sin(x * .0079 + seed * 2.3)) * .3 + Math.sin(x * .05 + seed) * .02) + foot * (1 - Math.abs(x - 800) / 800));
    g.lineTo(1600, 1000); g.fillStyle = fill; g.fill(); };
  ridge(740, 220, 1.1, '#c98a68', 60); ridge(790, 230, 2.7, '#87685c', 90); ridge(850, 250, 4.4, '#3f5450', 130); ridge(930, 240, .4, '#183b3b', 160);
  g.fillStyle = grad(900, 1000, '#184646', '#0c2a2c'); g.fillRect(0, 900, 1600, 100);
}

// ---------- hands ----------
const newHand = i => ({ i, o: -1, boost: 0, t0: 0, on: false, side_: i % 2 ? 'R' : 'L', votes: 0, x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, size: .12, side: 0, pose: 'open', want: '', wantN: 0, seen: -9, el: i % 2 ? 'fire' : 'water', log: [],
  mass: 0, cool: 0, charge: 0, fan: 0, peak: 0, pvx: 0, pvy: 0, bx: 0, by: 0, br: 0, bvx: 0, bvy: 0, dir: { x: 0, y: 1 }, tip: { x: 0, y: 0 }, tips: [], cx: 0, cy: 0, cr: .1 });
const hands = [0, 1, 2, 3].map(newHand), two = hands.slice(0, 2); // body games use all four: two wrists per player
let own = -1; // whoever is acting right now; stamped on everything they create
const DEMO = [{ L: 'water', R: 'fire' }, { L: 'earth', R: 'air' }];
const elementOf = side => (state === 'start' ? DEMO[(T / 8 | 0) % 2] : elements)[side];

// Velocity is the straight-line fit over the last moments of the swing, so a throw leaves exactly along it.
function fit(h) {
  const n = h.log.length; if (n < 2) return;
  let mt = 0, mx = 0, my = 0, tt = 0, tx = 0, ty = 0; for (const [a, b, c] of h.log) { mt += a / n; mx += b / n; my += c / n; }
  for (const [a, b, c] of h.log) { tt += (a - mt) ** 2; tx += (a - mt) * (b - mx); ty += (a - mt) * (c - my); } if (tt > 1e-7) { h.vx = tx / tt; h.vy = ty / tt; }
}
// Takes fresh observations and matches them to the two hand slots by distance.
function feed(obs, dt) {
  const free = obs.slice(0, 2), claim = [];
  for (const h of two.filter(h => h.on)) {
    let b = -1, bd = .6; free.forEach((o, i) => { const q = Math.hypot(o.x - h.tx - h.vx * .03, o.y - h.ty - h.vy * .03); if (q < bd) { bd = q; b = i; } });
    if (b >= 0) claim.push([h, free.splice(b, 1)[0]]);
  }
  for (const o of free) {
    const h = two.find(h => !h.on && !claim.some(c => c[0] === h)); if (!h) break;
    h.x = h.tx = h.bx = o.x; h.y = h.ty = h.by = o.y; h.vx = h.vy = h.bvx = h.bvy = h.peak = h.charge = h.fan = 0; h.log = []; h.br = .02; h.mass = 0; h.cool = 0; h.pose = 'open'; h.on = true; h.seen = -9;
    const other = hands[1 - h.i]; h.votes = o.hand === 'R' ? 3 : -3; h.side_ = other.on ? (other.side_ === 'R' ? 'L' : 'R') : o.hand; h.el = elementOf(h.side_); claim.push([h, o]);
  }
  for (const [h, o] of claim) {
    h.votes = clamp(h.votes + (o.hand === 'R' ? 1 : -1), -8, 8);
    h.log.push([T, o.x, o.y]); while (h.log.length > 2 && T - h.log[0][0] > .13) h.log.shift();
    fit(h);
    h.tx = o.x; h.ty = o.y; h.size += (o.size - h.size) * .4; h.side += (o.side - h.side) * .3; h.tip = o.tip; h.tips = o.tips; h.seen = T;
    const dx = h.dir.x * .45 + o.dir.x * .55, dy = h.dir.y * .45 + o.dir.y * .55, l = Math.hypot(dx, dy) || 1; h.dir = { x: dx / l, y: dy / l };
    if (o.pose && o.pose !== h.pose) { h.wantN = o.pose === h.want ? h.wantN + 1 : 1; h.want = o.pose; if (h.wantN >= 2 || o.sure) { const was = h.pose; h.pose = o.pose; h.wantN = 0; if (was === 'fist' && h.pose === 'open') burst(h); } } else h.wantN = 0;
  }
  // Which slot is the right hand: only change it once the evidence is clear.
  const [a, b] = hands;
  if (a.on && b.on) { if (a.votes - b.votes > 5) { a.side_ = 'R'; b.side_ = 'L'; } else if (b.votes - a.votes > 5) { b.side_ = 'R'; a.side_ = 'L'; } }
  else for (const h of hands) if (h.on && Math.abs(h.votes) > 5) h.side_ = h.votes > 0 ? 'R' : 'L';
}

// ---------- shared grid: every element leaves its mass and momentum here, and feels the others through it ----------
const CELL = 1 / 28, GX = 100, GY = 34, OY = 2, NC = GX * GY, K = { water: 0, fire: 1, air: 2, earth: 3 };
const gm = [0, 1, 2].map(() => new Float32Array(NC)), gx = gm.map(() => new Float32Array(NC)), gy = gm.map(() => new Float32Array(NC)), rockAt = new Int16Array(NC), wind = new Float32Array(NC * 4);
const cell = (x, y) => { const i = Math.floor(x / CELL) + 2, j = Math.floor(y / CELL) + OY; return i < 1 || j < 1 || i > GX - 2 || j > GY - 2 ? -1 : j * GX + i; };
const put = (k, x, y, vx, vy, m) => { const c = cell(x, y); if (c >= 0) { gm[k][c] += m; gx[k][c] += vx * m; gy[k][c] += vy * m; } };
function disc(x, y, r, fn) { const n = Math.ceil(r / CELL); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i, j) * CELL <= r + CELL * .4) { const c = cell(x + i * CELL, y + j * CELL); if (c >= 0) fn(c); } }
function sense(k, x, y, r) { let m = 0, vx = 0, vy = 0; disc(x, y, r, c => { m += gm[k][c]; vx += gx[k][c]; vy += gy[k][c]; }); return { m, vx: m ? vx / m : 0, vy: m ? vy / m : 0 }; }
function buildGrid() {
  for (const a of [...gm, ...gx, ...gy]) a.fill(0); rockAt.fill(-1);
  for (const p of water) if (p.s) put(0, p.x, p.y, p.vx, p.vy, 1);
  for (const s of sparks) if (s.kind === 0) put(1, s.x, s.y, s.vx, s.vy, 1);
  for (const p of airs) put(2, p.x, p.y, p.vx, p.vy, 1);
  for (const h of hands) if (h.on && h.el === 'fire' && h.pose !== 'point' && h.br > .03) disc(h.bx, h.by, h.br * .9, c => { gm[1][c] += 2.5 * h.mass; gx[1][c] += h.bvx * 2.5 * h.mass; gy[1][c] += h.bvy * 2.5 * h.mass; });
  for (const s of shots) disc(s.x, s.y, s.r * .9, c => { const k = K[s.el]; gm[k][c] += 3; gx[k][c] += s.vx * 3; gy[k][c] += s.vy * 3; });
  rocks.forEach((q, i) => disc(q.x, q.y, q.r, c => rockAt[c] = i));
  for (let c = 0; c < NC; c++) { let m = .8, x = 0, y = 0; for (let k = 0; k < 3; k++) { const w = k === 2 ? 1 : .35; m += gm[k][c] * w; x += gx[k][c] * w; y += gy[k][c] * w; } wind[c * 4] = x / m; wind[c * 4 + 1] = y / m; }
}
// What any light particle feels: drag from the other elements, streams colliding with each other, stones in the way.
function feel(p, k, dt) {
  const c = cell(p.x, p.y); if (c < 0) return c;
  const mw = gm[0][c], mf = gm[1][c], ma = gm[2][c], own = gm[k][c], all = mw + mf + ma;
  const weight = [.55, .6, .7][k]; // how hard each element is to push
  for (let j = 0; j < 3; j++) { const m = gm[j][c]; if (!m) continue; const f = Math.min(.8, dt * m * (j === k ? .9 : j === 2 ? 2.2 : j === 0 ? 1.8 : 1.4) / (j === k ? 1 : weight)); p.vx += (gx[j][c] / m - p.vx) * f; p.vy += (gy[j][c] / m - p.vy) * f; }
  const mx = (gx[0][c] + gx[1][c] + gx[2][c]) / all, my = (gy[0][c] + gy[1][c] + gy[2][c]) / all, rel = Math.hypot(p.vx - mx, p.vy - my);
  if (rel > .35 && all > 2) { const d = i => gm[0][i] + gm[1][i] + gm[2][i], q = Math.min(rel, 3) * dt * 9 / (all + 2); p.vx -= (d(c + 1) - d(c - 1)) * q; p.vy -= (d(c + GX) - d(c - GX)) * q; }
  const q = rocks[rockAt[c]];
  if (q && !(q.pin && q.o >= 0 && q.o === p.o)) { /* your own wall lets your attacks through */ const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1e-4; if (d < q.r) { const nx = dx / d, ny = dy / d, vn = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny; p.x = q.x + nx * q.r; p.y = q.y + ny * q.r; if (vn < 0) { p.vx -= vn * 1.35 * nx; p.vy -= vn * 1.35 * ny; } } }
  return c;
}

// ---------- water ----------
const NW = 720, water = Array.from({ length: NW }, () => ({ s: 0, x: 0, y: 0, vx: 0, vy: 0, r: .02, h: 0, rho: 0, ph: 0, tilt: 0, w: 10, age: 0 }));
let cursor = 0;
function drop() { for (let k = 0; k < NW; k++) { const p = water[cursor = (cursor + 1) % NW]; if (!p.s) { p.age = 0; p.o = own; return p; } } return null; }
function splash(x, y, n, v) { for (; n-- > 0;) { const p = drop(); if (!p) return; const a = rnd(.15, .85) * Math.PI; p.s = 2; p.x = x + rnd(-.03, .03); p.y = y; p.vx = Math.cos(a) * v * rnd(.3, 1); p.vy = Math.sin(a) * v * rnd(.4, 1); p.r = rnd(.012, .022); } }
const pool = new Float32Array(256), poolV = new Float32Array(256); let level = -.06;
function ripple(x, v) { const c = Math.round(x / R.aspect() * 255); for (let k = -5; k <= 5; k++) { const i = c + k; if (i >= 0 && i < 256) poolV[i] += v * Math.exp(-k * k / 8); } }
const surface = x => level + pool[clamp(Math.round(x / R.aspect() * 255), 0, 255)];

// ---------- fire, steam, dust (sparks), wind (airs), thrown balls (shots), stones (rocks) ----------
let sparks = [], shots = [], airs = [], rocks = [], quake = 0;
const spark = (x, y, vx, vy, r, life, kind = 0) => { if (sparks.length < 1300) sparks.push({ x, y, vx, vy, r, life, max: life, kind, o: own }); };
const puff = (x, y, n = 1, vx = 0, vy = 0) => { for (let i = 0; i < n; i++) spark(x + rnd(-.02, .02), y + rnd(-.02, .02), vx + rnd(-.12, .12), vy + rnd(.05, .28), rnd(.03, .06), rnd(.3, .7), 1); };
const dust = (x, y, n = 1, v = .3) => { for (let i = 0; i < n; i++) { const a = rnd(TAU); spark(x, y, Math.cos(a) * rnd(v), Math.sin(a) * rnd(v), rnd(.02, .05), rnd(.25, .6), 3); } };
const gust = (x, y, vx, vy, life = rnd(.35, .7)) => { if (airs.length < 560) airs.push({ o: own, x, y, vx, vy, r: rnd(.006, .012), life, max: life }); };
function boom(x, y, r, n = 70) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(.15, 1.1) * (.6 + r * 4); spark(x, y, Math.cos(a) * v, Math.sin(a) * v, rnd(.02, .055), rnd(.2, .55)); } sfx('boom'); }
function blast(x, y, r, n = 80) { for (let i = 0; i < n; i++) { const a = i / n * TAU, v = rnd(1, 2.2) * (.6 + r * 3); gust(x + Math.cos(a) * r * .4, y + Math.sin(a) * r * .4, Math.cos(a) * v, Math.sin(a) * v, rnd(.2, .45)); } sfx('gust'); }
const rock = (x, y, vx, vy, r, heat = 0) => { if (rocks.length > 110) { const i = rocks.findIndex(q => q.h < 0 && !q.pin); if (i < 0) return null; rocks.splice(i, 1); } const q = { o: own, ice: false, pin: null, hp: 1, x, y, vx, vy, r, heat, h: -1, rk: 0, rho: 0, ph: 0, w: 12, rot: rnd(TAU), om: rnd(-4, 4), seed: rnd(1, 90), life: rnd(7, 10) }; rocks.push(q); return q; };
function shatter(q) {
  q.dead = true; own = -1; const n = q.r > .06 ? 5 : 3; if (q.ice) puff(q.x, q.y, 2); else dust(q.x, q.y, 8, .5); sfx(q.ice ? 'ice' : 'crack', q.x);
  if (q.r > .026) for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(1); const c = rock(q.x + Math.cos(a) * q.r * .5, q.y + Math.sin(a) * q.r * .5, q.vx * .7 + Math.cos(a) * rnd(.3, .8), q.vy * .7 + Math.sin(a) * rnd(.3, .8), q.r * rnd(.36, .52), q.heat); if (c) { c.life = rnd(4, 7); c.ice = q.ice; } }
}

function burst(h) {
  if (h.charge < .25 || h.mass < .2) return; const p = .5 + h.charge;
  if (h.el === 'fire') { boom(h.bx, h.by, h.cr * p, 90); h.mass *= .5; }
  if (h.el === 'air') { for (const a of airs) if (a.h === h) a.h = null; blast(h.bx, h.by, h.br * p * 1.6, 130); h.mass *= .4; }
  if (h.el === 'earth') { for (const q of rocks) if (q.h === h.i) { const a = Math.atan2(q.y - h.by, q.x - h.bx) + rnd(-.3, .3), v = rnd(1, 2.2) * p; q.h = -1; q.vx = Math.cos(a) * v; q.vy = Math.sin(a) * v + .3; if (!q.rho) shatter(q); } dust(h.bx, h.by, 26, .9); h.mass = 0; h.cool = .4; sfx('thud'); }
  if (h.el === 'water') { for (const w of water) if (w.s === 1 && w.h === h.i) { const a = Math.atan2(w.y - h.by, w.x - h.bx) + rnd(-.4, .4), v = rnd(.7, 2.4) * p; w.vx += Math.cos(a) * v; w.vy += Math.sin(a) * v; if (Math.random() < .45) w.s = 2; } h.mass *= .55; sfx('splash'); }
  h.charge = 0;
}
function hurl(h) {
  const v = Math.hypot(h.pvx, h.pvy) || 1, k = clamp(v * 1.05, 1.3, 3.6) / v, vx = h.pvx * k, vy = h.pvy * k;
  if (h.el === 'fire' || h.el === 'air') { shots.push({ o: h.o, el: h.el, x: h.bx, y: h.by, vx, vy, r: h.br * .85, life: 1.8 }); sfx(h.el === 'air' ? 'gust' : 'whoosh', h.bx); }
  if (h.el === 'air') airs = airs.filter(a => a.h !== h);
  if (h.el === 'water') { for (const w of water) if (w.s === 1 && w.h === h.i) { w.s = 2; w.age = 0; w.vx = vx * rnd(.92, 1.04) + rnd(-.05, .05); w.vy = vy * rnd(.92, 1.04) + rnd(-.05, .05) + .1; } sfx('throwWater', h.bx); }
  if (h.el === 'earth') { for (const q of rocks) if (q.h === h.i) { q.h = -1; q.vx = vx * rnd(.95, 1.03); q.vy = vy * rnd(.95, 1.03) + .1; q.om = -vx * 3 + rnd(-2, 2); } sfx('throwEarth', h.bx); }
  h.mass = 0; h.br = .02; h.cool = h.o < 0 ? .5 : .35; h.peak = 0; h.boost = 0;
}
function letGo(h) {
  for (const w of water) if (w.s === 1 && w.h === h.i) { w.s = 2; w.age = 0; w.o = -1; w.vx *= .5; w.vy *= .5; }
  for (const q of rocks) if (q.h === h.i) { q.h = -1; q.o = -1; } for (const a of airs) if (a.h === h) a.h = null; h.mass = 0;
}

function stepHands(dt) {
  for (const h of hands) {
    if (!h.on) continue;
    const body = h.o >= 0 ? players[h.o] : null, swing = body ? clamp(body.S * 4.2, .35, 1.5) : 1.5 * clamp(h.size / .15, .65, 1.15), gone = T - h.seen;
    if (gone > .3 || gone > .13 && h.peak > swing && h.mass > .3) { if (h.peak > swing && h.mass > .3 && h.pose !== 'point' && !body) hurl(h); else letGo(h); h.on = false; h.br = 0; continue; } // left the frame mid-swing: still a throw
    const e = 1 - Math.exp(-dt * 24); h.x += (h.tx - h.x) * e; h.y += (h.ty - h.y) * e; h.cool -= dt;
    const want = body ? body.el : elementOf(h.side_); if (want !== h.el) { letGo(h); h.el = want; h.br = .02; }
    const sp = Math.hypot(h.vx, h.vy);
    if (sp > h.peak) { h.peak = sp; h.pvx = h.vx; h.pvy = h.vy; }
    if (h.peak > swing && sp < h.peak * .82) { if (h.mass > .3 && h.cool < 0 && h.pose !== 'point' && (!body || aimThrow(h, body))) hurl(h); else h.peak = sp; }
    if (h.peak <= swing) h.peak = sp;
    const fist = h.pose === 'fist', k = clamp(h.size, .05, .3);
    h.cx = h.x; h.cy = h.y + k * (.25 + .85 * h.side * h.side); h.cr = clamp(k * .80, .055, .19) * (fist ? .52 : 1) * (.35 + .65 * h.mass) * (1 + h.fan * .55);
    if (body) { h.cy = h.y + body.S * .1; h.cr = body.S * .30 * (.35 + .65 * h.mass) * (1 + h.boost * .9); }
    h.charge = fist ? Math.min(1, h.charge + dt * .9) : h.charge * Math.exp(-dt * 2);
    if (h.pose === 'point') h.mass = Math.max(0, h.mass - dt * 1.5); else if (h.cool < 0) h.mass = Math.min(1, h.mass + dt * (fist ? .25 : .8));
  }
  const [a, b] = two;
  if (a.o < 0 && a.on && b.on && a.pose !== 'point' && b.pose !== 'point') {
    const q = Math.hypot(a.x - b.x, a.y - b.y);
    if (q < (a.size + b.size) * 2.3) { const cr = clamp(q * .36, .07, .23) * (.4 + .3 * (a.mass + b.mass)); if (a.el === b.el) for (const h of hands) { h.cx = (a.x + b.x) / 2; h.cy = (a.y + b.y) / 2 + .03; h.cr = cr; } }
  }
  for (const h of hands) if (h.on) {
    const f = 1 - Math.exp(-dt * 13), ox = h.bx, oy = h.by; h.bx += (h.cx - h.bx) * f; h.by += (h.cy - h.by) * f; h.br += (h.cr - h.br) * (1 - Math.exp(-dt * 7)); h.bvx = clamp((h.bx - ox) / dt, -4, 4); h.bvy = clamp((h.by - oy) / dt, -4, 4);
    if (h.el === 'fire' && h.pose !== 'point') { const w = sense(0, h.bx, h.by, h.br).m, air = sense(2, h.bx, h.by, h.br * 1.2).m; if (w) h.mass = Math.max(.12, h.mass - dt * w * .03); h.fan += (Math.min(1, air / 30) - h.fan) * (1 - Math.exp(-dt * 5)); } else h.fan = 0;
  }
}

function stepWater(dt, out) {
  const A = R.aspect(), wet = state === 'start' || activeEls().includes('water'); level += ((wet ? .125 : -.06) - level) * (1 - Math.exp(-dt * 2.2));
  for (let i = 0; i < 256; i++) { const l = pool[Math.max(0, i - 1)], r = pool[Math.min(255, i + 1)]; poolV[i] += ((l + r - 2 * pool[i]) * 900 - pool[i] * 14) * dt; poolV[i] *= Math.exp(-dt * 1.3); }
  for (let i = 0; i < 256; i++) pool[i] = clamp(pool[i] + poolV[i] * dt, -.07, .09);
  if (Math.random() < dt * 3) ripple(rnd(A), rnd(-.05, .05));
  const have = [0, 0, 0, 0]; for (const p of water) if (p.s === 1) have[p.h]++;
  for (const h of hands) {
    if (!h.on) continue;
    if (Math.abs(h.y - surface(h.x)) < .09) ripple(h.x, clamp(h.vy * .5 + Math.abs(h.vx) * .12, -.6, .6) * dt * 9);
    if (h.el !== 'water') continue;
    if (h.pose === 'point') {
      own = h.o;
      for (let n = dt * (h.o < 0 ? 200 : 120) + Math.random() | 0; n--;) { const p = drop(); if (!p) break; const v = rnd(1.75, 2.05); p.s = 2; p.x = h.tip.x + h.dir.x * rnd(.03); p.y = h.tip.y + h.dir.y * rnd(.03); p.vx = h.dir.x * v + rnd(-.05, .05); p.vy = h.dir.y * v + rnd(-.05, .05); p.r = rnd(.016, .026); }
    } else {
      own = h.o; const full = h.o < 0 ? 230 : 75 + h.boost * 45, need = Math.floor(full * h.mass) - have[h.i];
      for (let n = Math.min(need, dt * 330 + Math.random() | 0); n-- > 0;) { // drawn up from the lake
        const p = drop(); if (!p) break; p.s = 1; p.h = h.i; p.x = h.bx + rnd(-.05, .05); p.y = Math.min(level, h.by); p.vx = rnd(-.2, .2); p.vy = rnd(.4, 1); p.r = rnd(.014, .027); p.rho = Math.cbrt(rnd(.25, 1)); p.ph = rnd(TAU); p.tilt = rnd(TAU); p.w = rnd(9, 17); ripple(p.x, -.02);
      }
      out.push(h.bx, h.by, h.br * 1.35, 1.9 * h.mass * Math.min(1, have[h.i] / full * 1.9), 0, 0, 0);
    }
  }
  own = -1;
  for (const p of water) {
    if (!p.s) continue; p.age += dt;
    if (p.s === 1) {
      const h = hands[p.h]; p.ph += dt * (3.2 + h.charge * 7) * (1.25 - p.rho * .4);
      const u = Math.cos(p.ph) * p.rho * h.br, z = Math.sin(p.ph) * p.rho * h.br, c = Math.cos(p.tilt), s = Math.sin(p.tilt);
      const tx = h.bx + u * c - z * .35 * s, ty = h.by + u * s + z * .35 * c, w = p.w;
      p.vx += (w * w * (tx - p.x) - 1.3 * w * (p.vx - h.vx * .5)) * dt; p.vy += (w * w * (ty - p.y) - 1.3 * w * (p.vy - h.vy * .5)) * dt;
    } else { p.vy -= 1.5 * dt; p.vx *= Math.exp(-dt * .2); }
    const c = feel(p, 0, dt);
    if (c >= 0) {
      const mf = gm[1][c], ma = gm[2][c];
      if (mf && Math.random() < dt * 15 * mf) { if (Math.random() < .6) puff(p.x, p.y, 1, p.vx * .2, p.vy * .2 + .1); if (p.s === 1) hands[p.h].mass = Math.max(.1, hands[p.h].mass - .003); p.s = 0; sfx('hiss'); continue; }
      if (ma > 1 && p.s === 2 && Math.hypot(p.vx, p.vy) > .9) { p.r = Math.max(.009, p.r - dt * .012); if (Math.random() < dt * 1.2) spark(p.x, p.y, p.vx * .6, p.vy * .6, .03, .35, 1); }
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.s === 2) { if (p.x < .005 && p.vx < 0 || p.x > A - .005 && p.vx > 0) { p.x = clamp(p.x, .005, A - .005); p.vy += rnd(-.5, .5) * Math.abs(p.vx); p.vx *= -rnd(.08, .3); }
      if (p.y < surface(p.x) - .01 && p.vy < 0 || p.y < -.05 || p.age > 5) { if (p.y < level + .02) ripple(p.x, clamp(p.vy * .035, -.09, 0)); p.s = 0; continue; } }
    const v = Math.hypot(p.vx, p.vy), k = Math.min(.03, v * .012) / (v || 1);
    const near = p.s === 1 && Math.hypot(p.x - hands[p.h].bx, p.y - hands[p.h].by) < hands[p.h].br * 1.15;
    out.push(p.x, p.y, near ? p.r * 1.9 : p.r, near ? .13 : .95, p.vx * k, p.vy * k, 0);
  }
}

function stepFire(dt, out) {
  const A = R.aspect(), g = dt * 9;
  for (const h of hands) {
    if (!h.on || h.el !== 'fire') continue;
    if (h.pose === 'point') {
      own = h.o; for (let n = dt * (h.o < 0 ? 170 : 125) + Math.random() | 0; n--;) { const v = rnd(1.3, 1.8); spark(h.tip.x, h.tip.y, h.dir.x * v + rnd(-.12, .12), h.dir.y * v + rnd(-.12, .12), rnd(.018, .032), rnd(.4, .7)); } own = -1;
    } else {
      out.push(h.bx, h.by, h.br * 1.15, (.62 + h.charge * .8 + h.fan * .4) * h.mass * g, 0, 0, 0);
      for (let n = dt * (90 + h.fan * 120) * h.mass + Math.random() | 0; n--;) { const a = rnd(TAU), q = h.br * rnd(.5, 1); spark(h.bx + Math.cos(a) * q, h.by + Math.sin(a) * q, -Math.sin(a) * .45 + h.vx * .3, Math.cos(a) * .45 + .15 + h.vy * .3, rnd(.012, .03), rnd(.15, .4)); }
      if (h.pose === 'open') for (const t of h.tips) out.push(t.x, t.y + .012, .02, .75 * g, 0, 0, 0);
    }
  }
  // Thrown fire and wind balls: real projectiles that other elements push, feed or put out.
  shots = shots.filter(s => {
    if (s.dead) return false;
    const fire = s.el === 'fire', w = sense(0, s.x, s.y, s.r), other = sense(fire ? 2 : 1, s.x, s.y, s.r * 1.2), M = 400 * s.r;
    for (const [q, k] of [[w, 1], [other, .5]]) { const f = Math.min(.5, dt * q.m * k * 6 / M); s.vx += (q.vx - s.vx) * f; s.vy += (q.vy - s.vy) * f; }
    s.life -= dt; s.vy -= (fire ? .45 : .05) * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    if (fire) { s.r -= dt * w.m * .009; if (w.m > 3) { if (Math.random() < dt * 40) puff(s.x, s.y, 1, s.vx * .2, 0); sfx('hiss'); } s.r = Math.min(.2, s.r + dt * Math.min(other.m, 20) * .012); if (s.r < .02) { puff(s.x, s.y, 18); return false; } }
    const v = Math.hypot(s.vx, s.vy) || 1;
    if (fire) { out.push(s.x, s.y, s.r * 1.1, 1.3 * g, -s.vx / v * .04, -s.vy / v * .04, 0); for (let n = dt * 120 + Math.random() | 0; n--;) spark(s.x + rnd(-s.r, s.r) * .7, s.y + rnd(-s.r, s.r) * .7, s.vx * .25, s.vy * .25, rnd(.015, .035), rnd(.15, .45)); }
    else for (let n = dt * 260 + Math.random() | 0; n--;) { const a = rnd(TAU), q = s.r * rnd(.4, 1); gust(s.x + Math.cos(a) * q, s.y + Math.sin(a) * q, s.vx * .85 - Math.sin(a) * 1.6, s.vy * .85 + Math.cos(a) * 1.6, rnd(.12, .3)); }
    const end = () => { fire ? boom(s.x, clamp(s.y, .02, 1), s.r, 60) : blast(s.x, s.y, s.r); return false; };
    if (s.hit) return end();
    if (level > 0 && s.y < surface(s.x)) { ripple(s.x, -.9); if (fire) { puff(s.x, level + .03, 26); sfx('hiss'); } else { splash(s.x, level + .02, 60, 1.3); blast(s.x, level + .05, s.r, 40); } return false; }
    if (s.life < 0 || s.y < .02 || s.x < s.r * .5 && s.vx < 0 || s.x > A - s.r * .5 && s.vx > 0) return end();
    for (const o of shots) if (o !== s && !o.dead && !(s.o >= 0 && s.o === o.o) && Math.hypot(o.x - s.x, o.y - s.y) < (o.r + s.r) * .8) { o.dead = true; if (o.el !== s.el) { boom((o.x + s.x) / 2, (o.y + s.y) / 2, .2, 130); blast(s.x, s.y, .15); return false; } if (!fire) blast(o.x, o.y, o.r); else boom(o.x, o.y, o.r); return end(); }
    for (const q of rocks) if (q.r > .03 && !(q.o >= 0 && q.o === s.o) && Math.hypot(q.x - s.x, q.y - s.y) < q.r + s.r * .6) { const m = Math.min(1, s.r / q.r * .5); if (q.h < 0) { q.vx += s.vx * m; q.vy += s.vy * m; } if (q.pin) { const w = q.pin.w; for (const b of rocks) if (b.pin?.w === w) { const d = Math.hypot(b.x - s.x, b.y - s.y); if (d < .16) { b.hp -= (fire && b.ice ? 1.1 : .7) * (s.r / .06) * (1 - d / .2); if (fire && b.ice) b.r *= .75; } } if (fire && q.ice) { puff(q.x, q.y, 14); sfx('hiss', q.x); } }
      if (fire && !q.ice) q.heat = Math.min(1, q.heat + .6); return end(); }
    return !s.dead && s.y < 1.4;
  });
  sparks = sparks.filter(s => {
    s.life -= dt; const d = Math.exp(-dt * 1.6); s.vx *= d; s.vy = s.vy * d + dt * (s.kind === 3 ? -.25 : .5);
    const c = feel(s, s.kind ? 2 : 1, dt);
    if (c >= 0 && !s.kind) { const w = gm[0][c], a = gm[2][c]; if (w) { s.life -= dt * w * .55; if (Math.random() < dt * w * .9) puff(s.x, s.y); } if (a > .5) { s.life = Math.min(s.max * 1.2, s.life + dt * .75); s.r = Math.min(.06, s.r + dt * .05); } }
    if (s.life <= 0) return false; s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.x < 0 && s.vx < 0 || s.x > A && s.vx > 0) s.vx *= -.3;
    const k = Math.min(1, s.life / s.max); out.push(s.x, s.y, s.r * (1.5 - k * .5), (s.kind === 1 ? .32 : s.kind === 3 ? .22 : .95) * k * g, s.vx * .012, s.vy * .012, s.kind); return true;
  });
}

function stepAir(dt, out) {
  const g = dt * 9, A = R.aspect();
  for (const h of hands) {
    if (!h.on || h.el !== 'air') continue;
    if (h.pose === 'point') { own = h.o; for (let n = dt * (h.o < 0 ? 170 : 130) + Math.random() | 0; n--;) { const v = rnd(1.9, 2.5), o = rnd(-.02, .02); gust(h.tip.x - h.dir.y * o, h.tip.y + h.dir.x * o, h.dir.x * v + rnd(-.18, .18), h.dir.y * v + rnd(-.18, .18), rnd(.35, .6)); } own = -1; continue; }
    let n = 0; for (const a of airs) if (a.h === h) n++;
    if (n < (h.o < 0 ? 90 : 34) * h.mass) { const a = { x: h.bx, y: h.by, vx: 0, vy: 0, r: rnd(.006, .011), life: 1, max: 1, h, rho: Math.sqrt(rnd(.08, 1)), ph: rnd(TAU), sp: rnd(8, 13) }; airs.push(a); }
    if (level > 0 && h.by - h.br < level + .12) { ripple(h.bx + rnd(-.06, .06), -dt * 5); if (Math.random() < dt * 25) splash(h.bx + rnd(-.05, .05), surface(h.bx) + .01, 1, 1); }
  }
  airs = airs.filter(p => {
    if (p.h) { const h = p.h; p.ph += dt * p.sp * (1 + h.charge) * (1.4 - p.rho * .5); const R0 = p.rho * h.br * 1.1, x = h.bx + Math.cos(p.ph) * R0, y = h.by + Math.sin(p.ph) * R0 * .92; p.vx = clamp((x - p.x) / dt, -4, 4); p.vy = clamp((y - p.y) / dt, -4, 4); p.x = x; p.y = y; }
    else { p.life -= dt; if (p.life <= 0) return false; const d = Math.exp(-dt * .9); p.vx *= d; p.vy *= d; feel(p, 2, dt); p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < 0 && p.vx < 0 || p.x > A && p.vx > 0) { p.vy += rnd(-.6, .6); p.vx *= -.4; }
      if (level > 0 && p.y < surface(p.x) + .015) { ripple(p.x, -.035); if (Math.random() < .12) splash(p.x, surface(p.x) + .015, 1, Math.abs(p.vx) + .5); p.vy = Math.abs(p.vy) * .4; p.y = surface(p.x) + .016; } }
    const k = p.life / p.max; out.push(p.x, p.y, p.r, (p.h ? .5 : .62) * k * g, p.vx * .016, p.vy * .016, 2); return true;
  });
}

function stepEarth(dt, out, draw) {
  const A = R.aspect();
  for (const h of hands) {
    if (!h.on || h.el !== 'earth') continue;
    if (h.pose === 'point') { own = h.o; for (let n = dt * (h.o < 0 ? 26 : 13) + Math.random() | 0; n--;) { const v = rnd(1.7, 2.1), q = rock(h.tip.x + h.dir.x * .03, h.tip.y + h.dir.y * .03, h.dir.x * v + rnd(-.06, .06), h.dir.y * v + rnd(-.06, .06), rnd(.011, .02)); if (q) q.life = rnd(2.5, 4); } if (Math.random() < dt * 25) dust(h.tip.x, h.tip.y, 1, .2); own = -1; continue; }
    const mine = rocks.filter(q => q.h === h.i), big = mine.some(q => !q.rho); h.stone = (h.stone || 0) - dt;
    if (mine.length < (h.o < 0 ? 11 : 5) * h.mass && h.stone < 0 && h.cool < 0) { // torn out of the ground
      own = h.o; const q = rock(clamp(h.bx + rnd(-.12, .12), .03, A - .03), .02, 0, rnd(.6, 1.2), .02); own = -1; h.stone = .07;
      if (q) { q.h = h.i; q.rho = big ? rnd(.85, 1.15) : 0; q.rk = big ? rnd(.2, .34) : .72; q.ph = mine.length * 2.4; q.w = rnd(8, 13); dust(q.x, .03, 4, .4); ripple(q.x, .15); if (!big) sfx('thud'); }
    }
  }
  rocks.forEach((q, i) => {
    if (q.dead) return; const M = q.r * q.r * 420 + .02, wx = q.x, hot0 = q.heat;
    if (q.h >= 0) {
      const h = hands[q.h]; q.ph += dt * (1.3 + h.charge * 6); const a = q.ph, tx = h.bx + Math.cos(a) * q.rho * h.br, ty = h.by + Math.sin(a) * q.rho * h.br * .8, w = q.w;
      q.r += (Math.max(.012, q.rk * h.br) - q.r) * Math.min(1, dt * 7); q.vx += (w * w * (tx - q.x) - 1.5 * w * (q.vx - h.vx * .5)) * dt; q.vy += (w * w * (ty - q.y) - 1.5 * w * (q.vy - h.vy * .5)) * dt; q.om += ((q.rho ? 3 : .8) + h.charge * 6 - q.om) * dt * 3;
    } else if (q.pin) { // part of a raised wall: held in place, chipped away by hits
      const w = q.pin; q.life -= dt; w.wait -= dt; if (w.wait < 0) { q.vx += (300 * (w.x - q.x) - 26 * q.vx) * dt; q.vy += (150 * (w.y - q.y) - 20 * q.vy) * dt; } else { q.vx = q.vy = 0; } q.om += ((w.rot - q.rot) * 40 - q.om * 9) * dt;
      if (q.hp <= 0) { shatter(q); return; } if (q.life < 0) { q.pin = null; q.o = -1; q.life = rnd(1.5, 3); }
    } else {
      q.life -= dt; const under = level > 0 && q.y < surface(q.x); q.vy -= (under ? .7 : 1.9) * dt;
      if (under) { const d = Math.exp(-dt * 3); if (!q.wet) { q.wet = true; const v = Math.abs(q.vy); ripple(q.x, clamp(-v * q.r * 9, -.8, 0)); splash(q.x, level + .02, v * q.r * 260 | 0, v * .8 + .2); sfx('splash'); } q.vx *= d; q.vy *= d; q.heat = Math.max(0, q.heat - dt * 2); if (hot0 > .15 && Math.random() < dt * 30) puff(q.x, level + .02); } else q.wet = false;
    }
    for (let k = 0; k < 3; k++) { const f = sense(k, q.x, q.y, q.r + .012); if (!f.m) continue; const e = Math.min(.5, dt * f.m * [.32, .05, .22][k] / M); q.vx += (f.vx - q.vx) * e; q.vy += (f.vy - q.vy) * e;
      if (k === 1) { if (q.ice) { // ice melts into real water and steam
          q.r -= dt * Math.min(f.m, 25) * .0055; own = -1; if (Math.random() < dt * 22) { const d = drop(); if (d) { d.s = 2; d.x = q.x + rnd(-q.r, q.r); d.y = q.y - q.r * .5; d.vx = rnd(-.2, .2); d.vy = 0; d.r = rnd(.012, .02); } } if (Math.random() < dt * 14) { puff(q.x, q.y); sfx('hiss', q.x); } if (q.r < .016) { splash(q.x, q.y, 5, .5); q.dead = true; return; }
        } else q.heat = Math.min(1, q.heat + dt * Math.min(f.m, 30) * .05); } if (k === 2 && Math.random() < dt * Math.min(f.m, 10) * .8) spark(q.x, q.y, f.vx * .4, f.vy * .4, rnd(.02, .04), .5, 3);
      if (k === 0 && q.pin && !q.ice) q.hp -= dt * Math.min(f.m, 20) * .012;
      if (k === 0 && q.heat > .05) { q.heat = Math.max(0, q.heat - dt * f.m * .16); if (Math.random() < dt * 40) puff(q.x, q.y); sfx('hiss'); if (hot0 > .5 && q.heat <= .5 && q.h < 0) shatter(q); } }
    q.heat = Math.max(0, q.heat - dt * .10); if (q.ice && !q.pin) q.r -= dt * .002;
    q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.om * dt;
    if (q.h < 0 && !q.pin) {
      const hit = v => { if (v > 1.1 && q.r > .034 && !q.dead) shatter(q); else if (v > .5) { sfx('thud'); dust(q.x, q.y, 2, .25); } };
      if (q.y < q.r && q.vy < 0) { hit(-q.vy); q.y = q.r; q.vy *= -.32; q.vx *= .8; q.om = -q.vx / q.r; }
      if (q.x < q.r && q.vx < 0 || q.x > A - q.r && q.vx > 0) { hit(Math.abs(q.vx)); q.x = clamp(q.x, q.r, A - q.r); q.vx *= -.4; }
    }
    for (let j = i + 1; j < rocks.length; j++) {
      const p = rocks[j]; if (p.dead || q.h >= 0 && p.h === q.h || (q.pin || p.pin) && q.o >= 0 && q.o === p.o) continue; const dx = p.x - q.x, dy = p.y - q.y, rr = p.r + q.r, d = Math.hypot(dx, dy) || 1e-4; if (d >= rr) continue;
      const nx = dx / d, ny = dy / d, ma = q.r * q.r, mb = p.r * p.r, vn = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny, o = (rr - d) * .8;
      q.x -= nx * o * mb / (ma + mb); q.y -= ny * o * mb / (ma + mb); p.x += nx * o * ma / (ma + mb); p.y += ny * o * ma / (ma + mb);
      if (vn < 0) { const J = -1.35 * vn / (1 / ma + 1 / mb); q.vx -= J * nx / ma; q.vy -= J * ny / ma; p.vx += J * nx / mb; p.vy += J * ny / mb; const m = (q.heat + p.heat) / 2; q.heat += (m - q.heat) * .2; p.heat += (m - p.heat) * .2;
        if (vn < -1.5) { for (const s of [q, p]) if (s.r > .034 && s.r > .5 * Math.max(q.r, p.r) && !s.dead) { if (s.pin) { s.hp -= -vn * .42; continue; } if (s.h >= 0) { hands[s.h].mass *= .5; s.h = -1; } shatter(s); } } else if (vn < -.4) { sfx('thud'); dust((p.x + q.x) / 2, (p.y + q.y) / 2, 1); } }
    }
  });
  rocks = rocks.filter(q => !q.dead && q.life > 0 && q.y > -.3);
  for (const q of rocks) { if (q.heat > .2) out.push(q.x, q.y + q.r * .4, q.r * 1.1, q.heat * .22 * dt * 9, 0, 0, 0); }
}

// ---------- challenge: put out flames with water, boil away water with fire ----------
let run = null; const rings = [...document.querySelectorAll('.ring')];
const BEATS = { water: 'fire', fire: 'water', earth: 'earth', air: 'cloud' }; // your element -> what it can destroy
function target(slot) {
  const A = R.aspect(), o = run.t.find(Boolean), by = activeEls(); let x, y, n = 0;
  do { x = rnd(.14, .86) * A; y = rnd(.42, .80); } while (o && Math.hypot(x - o.x, y - o.y) < .3 && ++n < 20);
  const need = by[slot % by.length]; return { x, y, hp: 1, left: 9, need, kind: BEATS[need], seed: rnd(1, 90) };
}
function stepRun(dt, W, H, D) {
  if (!run) return; run.time -= dt; $('clock').textContent = Math.ceil(Math.max(0, run.time));
  for (let i = 0; i < 2; i++) {
    let t = run.t[i];
    if (!t) { if ((run.wait[i] -= dt) < 0) run.t[i] = target(i); rings[i].hidden = true; continue; }
    t.left -= dt; let hit = 0; const s = .55 + t.hp * .45, m = k => sense(k, t.x, t.y, .06).m;
    if (t.kind === 'fire') { H.push(t.x, t.y - .015, .055 * s, .9 * dt * 9, 0, 0, 0); const w = m(0); hit = dt * w * .16; if (Math.random() < dt * w) puff(t.x, t.y); }
    if (t.kind === 'water') { const w = Math.sin(T * 4 + i) * .008; W.push(t.x, t.y, .075 * s, 1.3, w, 0, 0, t.x + w * 3, t.y - w * 2, .045, .6, 0, 0, 0); hit = dt * m(1) * .09; if (hit && Math.random() < dt * 20) puff(t.x, t.y); }
    if (t.kind === 'cloud') { H.push(t.x - .03, t.y, .05, .5 * t.hp * dt * 9, 0, 0, 1, t.x + .03, t.y + .01, .055, .5 * t.hp * dt * 9, 0, 0, 1); hit = dt * m(2) * .10; }
    if (t.kind === 'earth') { D.push(t.x, t.y, .055, T * .3, 0, t.seed, 1); for (const q of rocks) if (Math.hypot(q.x - t.x, q.y - t.y) < q.r + .055) { const v = Math.hypot(q.vx, q.vy); if (v > .5) { hit += q.r * v * 9; dust(q.x, q.y, 3); q.vx *= -.4; q.vy *= -.4; if (q.r > .034 && q.h < 0) q.dead = true; } } }
    t.hp -= Math.min(hit, 1);
    if (t.hp <= 0) { run.n++; $('pts').textContent = run.n; if (t.kind === 'earth') { dust(t.x, t.y, 20, .7); for (let k = 0; k < 6; k++) rock(t.x, t.y, rnd(-.8, .8), rnd(-.3, .9), rnd(.014, .026)); sfx('crack'); } else puff(t.x, t.y, 20); sfx('point', t.x); two.forEach(h => { solo.sup = Math.min(1, solo.sup + .07); }); run.t[i] = null; run.wait[i] = .5; }
    else if (t.left < 0) { run.t[i] = null; run.wait[i] = .3; }
    const r = rings[i]; r.hidden = !run.t[i]; r.style.transform = `translate(${t.x / R.aspect() * innerWidth}px,${(1 - t.y) * innerHeight}px) rotate(${T * 40}deg)`; r.style.borderColor = ELS[t.need].c;
  }
  if (run.time <= 0) {
    const n = run.n, pair = [...new Set(Object.values(elements))].sort().join('-'), key = 'bend-best-' + (pair === 'fire-water' ? 'both' : pair); let best = 0; try { best = +localStorage.getItem(key) || 0; localStorage.setItem(key, Math.max(best, n)); } catch {}
    $('res').textContent = `ربحتي ${n} نقطة`; $('best').textContent = n > best ? 'هادا أحسن رقم عندك.' : `أحسن رقم عندك: ${best}`; stopRun(); sfx('win'); $('free').textContent = 'لعب حر'; $('end').hidden = false;
  }
}
const GOAL = { water: 'طفي العوافي بالما', fire: 'بخر كورات الما بالنار', earth: 'هرس الصخور بالحجر', air: 'شتت الضبابة بالهوا' };
function startRun() { sfx('gong'); run = { time: 60, n: 0, t: [null, null], wait: [.6, 2] }; $('pts').textContent = 0; $('score').hidden = false; $('end').hidden = true; $('chal').textContent = 'وقف التحدي';
  say([...new Set(Object.values(elements))].map(e => GOAL[e]).join('، '), 5); }
function stopRun() { run = null; $('score').hidden = true; rings.forEach(r => r.hidden = true); $('chal').textContent = 'تحدي 60 ثانية'; }

// ---------- sound ----------
const audio = () => Sound.start();
function sfx(k, x) { if (state === 'play') Sound.play(k, x === undefined ? {} : { pan: x / R.aspect() * 2 - 1 }); }
function ambient() {
  for (const k in ELS) { let v = 0; for (const h of hands) if (h.on && h.el === k) v += (h.pose === 'point' ? 1.1 : h.mass * .3) * (h.o < 0 ? 1 : .8) + Math.min(.6, Math.hypot(h.vx, h.vy) * .16);
    for (const w of walls) if (w.el === k) v += .6; Sound.amb(k, state === 'play' ? v : 0); }
}

// ---------- pointer play, when there is no camera ----------
const ptr = new Map(); let jet = false;
const at = e => ({ x: e.clientX / innerWidth * R.aspect(), y: 1 - e.clientY / innerHeight });
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || ptr.has(e.pointerId)) ptr.set(e.pointerId, { ...ptr.get(e.pointerId), ...at(e) }); });
canvas.addEventListener('pointerdown', e => { ptr.set(e.pointerId, { ...at(e), down: e.pointerType === 'mouse', hand: e.pointerType === 'mouse' || e.clientX > innerWidth / 2 ? 'R' : 'L' }); try { canvas.setPointerCapture(e.pointerId); } catch {} });
for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { if (e.pointerType === 'mouse') { const p = ptr.get(e.pointerId); if (p) p.down = false; } else ptr.delete(e.pointerId); });
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ptr.delete(e.pointerId); });
addEventListener('keydown', e => { if (e.code === 'Space' && source === 'pointer' && state === 'play') { jet = true; e.preventDefault(); } }); addEventListener('keyup', e => { if (e.code === 'Space') jet = false; });
const fake = (x, y, pose, size = .15, hand = 'R') => ({ hand, x, y, size, side: 0, pose, sure: true, tip: { x, y }, dir: { x: x < R.aspect() / 2 ? .8 : -.8, y: .6 }, tips: [] });
// Start screen: two invisible benders show the game off.
const demo = () => { const A = R.aspect(), w = Math.min(.42, A * .27); return [-1, 1].map(s => fake(A / 2 + s * w + Math.sin(T * .8 + s) * .05, .56 + Math.sin(T * 1.1 + s * 1.4) * .05, 'open', .17, s < 0 ? 'L' : 'R')); };

// ---------- main loop ----------
let slow = 0, shake = 0, lag = 0, layersOn = true, maskNow = false, spot = null; // slow motion, camera shake, whether people are cut out, where the player stands in hand play
let hintUntil = 0, idle = 0; const heat = [], heatB = [], wat = [], stone = [], rear = [], balls = new Float32Array(16);
function say(s, sec) { $('hint').textContent = s; $('hint').hidden = false; hintUntil = T + sec; }
function frame(ms) {
  requestAnimationFrame(frame); let real = Math.min(.1, (ms - prevT) / 1000 || .016); prevT = ms; if (document.hidden) return; const wall = real; slow = Math.max(0, slow - wall); shake *= Math.exp(-wall * 5); if (slow) real *= .35; T += real;
  let fresh = false, mask;
  if (source === 'camera') {
    let o = null; try { o = Hands[isBody() ? 'detectBodies' : 'detect'](video, R.aspect(), facing === 'user'); } catch (e) { console.error(e); }
    if (o) { fresh = true; isBody() ? feedBodies(o) : feed(o, real);
      if (layersOn) { try { mask = Hands.mask(video) || undefined; } catch (e) { console.warn(e); layersOn = false; } if (mask) { maskNow = true; if (!isBody()) spot = findSpot(mask); } }
      // Too slow on this device: drop the cut-out rather than the fun
      lag = wall > .055 && layersOn && maskNow ? lag + wall : Math.max(0, lag - wall); if (lag > 5) { layersOn = false; lag = 0; paintLayers(); }
    }
  } else { fresh = sceneFresh; sceneFresh = false; feed(state === 'start' ? demo() : [...ptr.values()].slice(0, 2).map(p => fake(p.x, p.y, jet ? 'point' : p.down ? 'fist' : 'open', .15, p.hand || 'R')), real); }
  if (isBody()) stepFight(real); else if (state === 'play') {
    idle = hands.some(h => h.on) ? 0 : idle + real;
    if (idle > 1.5) say(source === 'camera' ? 'وري يديك للكاميرا' : 'حرك الفأرة ولا صبعك فالشاشة', .2); else if (T > hintUntil) $('hint').hidden = true;
  }
  wat.length = heat.length = 0; const n = Math.ceil(real / .017), dt = real / n;
  for (let i = 0; i < n; i++) { wat.length = 0; stone.length = 0; stepHands(dt); buildGrid(); stepWater(dt, wat); stepFire(dt, heat); stepAir(dt, heat); stepEarth(dt, heat); stepWalls(dt); stepBodies(dt); stepRun(dt, wat, heat, stone); }
  heatB.length = rear.length = 0; stepSupers(real, wat, heat, heatB, stone, rear); if (state === 'play') auras(real, wat, heat, heatB, stone, rear);
  for (const q of rocks) stone.push(q.x, q.y, q.r, q.rot, q.heat, q.ice ? -q.seed : q.seed, q.pin ? 1 : Math.min(1, q.life));
  hands.forEach((h, i) => balls.set(h.on && (h.el === 'fire' || h.el === 'air') && h.pose !== 'point' ? [h.bx, h.by, h.br * 1.1, h.mass] : [0, 0, .001, 0], i * 4));
  ambient();
  const cam = source === 'camera' && video.videoWidth; if (!layersOn || !cam) { maskNow = false; mask = false; }
  canvas.style.transform = shake > .002 ? `translate(${rnd(-1, 1) * shake * 40}px,${rnd(-1, 1) * shake * 40}px) scale(${1 + shake * .1})` : '';
  R.draw({ src: cam ? video : scene, sw: cam ? video.videoWidth : 1600, sh: cam ? video.videoHeight : 1000, fresh, fig: isBody() ? drawFigures() : null, mirror: cam && facing === 'user', dim: cam ? .84 : 1, water: wat, heat, heatB, stone: rear.concat(stone), mask, layers: layersOn, life: lives(), wind, balls, pool: swell(), level, dt: real, t: T });
}

// ---------- screens ----------
const msg = s => $('msg').textContent = s;
function enter(src) { source = src; state = 'play'; sceneFresh = true; $('start').hidden = true; $('play').hidden = false; hands.forEach(h => { letGo(h); h.on = false; h.o = -1; }); supers = []; solo.sup = 0; solo.far = false; spot = null; slow = shake = 0; $('flip').hidden = src !== 'camera'; idle = 0;
  const b = BODY.includes(game); $('chal').hidden = b; Sound.music(b ? .32 : .2); document.querySelector('[data-hand=R]').hidden = b && game !== 'duel'; paint();
  if (b) return setupFight(); $('dock').hidden = false; if (game === 'targets') return startRun();
  say(src === 'camera' ? 'حل يدك قدام الكاميرا' : 'حرك باش تهز، ورك باش تزير، المسافة للشعاع', 5); }
function leave() { stopRun(); endFight(); Hands.close(); video.srcObject = null; source = 'scene'; state = 'start'; Sound.music(0); hands.forEach(h => { letGo(h); h.on = false; h.o = -1; }); sceneFresh = true; ptr.clear(); $('play').hidden = true; $('end').hidden = $('help').hidden = true; $('start').hidden = false; }
function paintLayers() { $('lay').textContent = `العناصر من وراك: ${layersOn ? 'شاعلة' : 'طافية'}`; $('lay').setAttribute('aria-pressed', layersOn); }
function paint() { document.querySelectorAll('.pick').forEach(d => { const k = d.dataset.hand; d.querySelector('span').textContent = `${BODY.includes(game) && state === 'play' ? (game !== 'duel' ? 'العنصر ديالك' : k === 'R' ? 'اللاعب اليمن' : 'اللاعب اليسر') : k === 'R' ? 'اليد اليمنى' : 'اليد اليسرى'}: ${ELS[elements[k]].n}`; d.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.el === elements[k])); }); }
const flag = v => { try { return v === undefined ? sessionStorage.getItem('bend-asked') : v ? sessionStorage.setItem('bend-asked', 1) : sessionStorage.removeItem('bend-asked'); } catch {} };
if (flag()) { flag(0); $('go').textContent = 'الكاميرا واجدة، ابدا'; msg('إلا عطيتي الإذن، ورك مرة أخرى باش تبدا.'); }

$('go').onclick = async () => {
  audio(); $('go').disabled = true; msg('عطي الإذن للكاميرا...');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error(), { name: 'NotFoundError' });
    flag(1); await Hands.open(video, facing); flag(0);
    $('bar').hidden = false; msg('كنوجدو تتبع اليدين، غير المرة الأولى اللي كتعطل...');
    const cut = () => layersOn && Hands.loadMask().catch(e => { console.warn(e); layersOn = false; paintLayers(); });
    await Hands.load(BODY.includes(game) ? 'pose' : 'hand', p => $('bar').firstElementChild.style.width = p * 100 + '%'); await cut();
    enter('camera'); msg('الفيديو كيبقى فجهازك، ما كيتسجل ما كيتصيفط.');
  } catch (e) {
    console.error(e); Hands.close();
    msg(e.name === 'NotAllowedError' ? 'الكاميرا ما تحلاتش. عطي الإذن، ولا حل هاد الرابط ف Chrome ولا Safari ماشي من تطبيق Claude.'
      : e.name === 'NotFoundError' ? 'ما لقيناش كاميرا هنا. جرب جهاز آخر ولا العب بلا كاميرا.'
      : e.name === 'NotReadableError' ? 'الكاميرا خدامة فتطبيق آخر. سدو وعاود.' : 'تتبع اليدين ما تحملش. شوف الكونيكسيون وعاود.');
  }
  $('go').disabled = false; $('bar').hidden = true;
};
$('nocam').onclick = () => { audio(); enter('pointer'); };
$('exit').onclick = leave;
// Full screen. iPhones have no such API for pages, so the button only shows where it works.
const root = document.documentElement, fsNow = () => document.fullscreenElement || document.webkitFullscreenElement;
if (root.requestFullscreen || root.webkitRequestFullscreen) for (const b of document.querySelectorAll('.fs')) { b.hidden = false; b.onclick = async () => {
  try { await (fsNow() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' })); } catch (e) { console.warn(e); } }; }
for (const k of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(k, () => { const on = !!fsNow(); document.body.classList.toggle('full', on); document.querySelectorAll('.fs').forEach(b => { b.setAttribute('aria-label', on ? 'خرج من الشاشة الكاملة' : 'الشاشة كاملة'); const t = b.querySelector('span'); if (t) t.textContent = on ? 'صغر الشاشة' : 'الشاشة كاملة'; }); });
$('chal').onclick = () => run ? stopRun() : startRun(); $('again').onclick = () => { $('end').hidden = true; isBody() ? readyFight() : startRun(); }; $('free').onclick = () => { $('end').hidden = true; if (isBody()) leave(); };
$('ready').onclick = () => readyFight();
const GAMES = { free: ['لعب حر', 'قدام الكاميرا بيديك'], targets: ['60 ثانية', 'ضرب الأهداف بيديك'], duel: ['قتال بجوج', 'جوج لاعبين، الجسم كامل'], shadow: ['ضد الخيال', 'أربعة ديال الخصوم'], survive: ['الصمود', 'تفادى وصد الضربات'] };
$('games').innerHTML = Object.entries(GAMES).map(([k, [a, b]]) => `<button data-g="${k}" aria-pressed="false"><b>${a}</b><small>${b}</small></button>`).join('');
function pickGame(g) { game = g; const b = BODY.includes(g); $('moves').innerHTML = li(b ? FIGHT_MOVES : MOVES); $('help').firstElementChild.innerHTML = li(b ? FIGHT_MOVES : MOVES) + li(b ? SUPER_BODY : SUPER_HAND) + li(MIX); $('nocam').hidden = b;
  document.querySelectorAll('[data-g]').forEach(x => x.setAttribute('aria-pressed', x.dataset.g === g)); try { localStorage.setItem('bend-game', g); } catch {} }
$('games').onclick = e => { const b = e.target.closest('[data-g]'); if (b) { audio(); pickGame(b.dataset.g); } };
$('hlp').onclick = () => $('help').hidden = false; $('lay').onclick = async () => { layersOn = !layersOn; lag = -20; paintLayers(); try { localStorage.setItem('bend-layers', layersOn ? 1 : 0); } catch {} if (layersOn && source === 'camera') try { await Hands.loadMask(); } catch (e) { layersOn = false; paintLayers(); } };
try { layersOn = localStorage.getItem('bend-layers') !== '0'; } catch {} paintLayers();
$('hx').onclick = () => $('help').hidden = true;
$('snd').onclick = () => { const sound = Sound.toggle(); $('snd').setAttribute('aria-pressed', sound); $('waves').style.display = sound ? '' : 'none'; };
$('flip').onclick = async () => { const old = facing; facing = old === 'user' ? 'environment' : 'user'; try { await Hands.open(video, facing); } catch { facing = old; try { await Hands.open(video, old); } catch { leave(); } } };
document.querySelectorAll('.pick').forEach(d => d.onclick = e => { const b = e.target.closest('[data-el]'); if (!b) return; elements[d.dataset.hand] = b.dataset.el; try { localStorage.setItem('bend-els', JSON.stringify(elements)); } catch {} if (run) run.t = [null, null]; paint(); });
try { const o = JSON.parse(localStorage.getItem('bend-els')); for (const k of ['L', 'R']) if (ELS[o?.[k]]) elements[k] = o[k]; } catch {} paint();
addEventListener('pagehide', () => Hands.close());

addEventListener('load', () => { let g; try { g = localStorage.getItem('bend-game'); } catch {} pickGame(GAMES[g] ? g : 'free'); });
document.addEventListener('visibilitychange', () => { if (document.hidden) Sound.music(0); else if (state === 'play') Sound.music(isBody() ? .32 : .2); });
if (R) addEventListener('load', () => requestAnimationFrame(frame)); // body.js loads after this file
if (!R) { msg('هاد المتصفح ما فيهش WebGL2. جرب Chrome ولا Safari جديد.'); $('go').disabled = $('nocam').disabled = true; }
