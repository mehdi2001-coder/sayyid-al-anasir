// Full-body games: duel for two, shadow ladder, survival. Bodies come from the pose tracker (or from the
// computer opponent, which produces the same 33 points), and drive the same hands, balls and jets as hand play.
const FIGHT_MOVES = [['لكم فاتجاه الخصم', 'كترمي كورة.'], ['مد يدك مقادة وثبتها', 'شعاع مستمر.'], ['جمع يديك بجوج', 'كتشحن ضربة كبيرة.'], ['هز يديك بجوج لفوق', 'سور: حجر، جليد، نار ولا ريح.'], ['تحرك ونزل', 'باش تفادى الضربات.']];
const mkPlayer = i => ({ i, el: 'water', on: false, ai: null, pts: null, S: .18, c: { x: 0, y: 0 }, dir: i ? -1 : 1, hp: 100, en: 100, wins: 0, seen: -9, sup: 0, prime: 0, joinT: 0, marks: [], up: 0, wallT: -9, hitT: -9, soft: 1, err: 0, circles: [] });
const players = [mkPlayer(0), mkPlayer(1)];
let fight = null, walls = [];
const mid = (a, b, k = .5) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rival = p => { const o = players[1 - p.i]; return o.on && o.pts ? o : null; };
const live = () => fight?.phase === 'fight';

// ---------- reading bodies ----------
const centre = b => mid(mid(b[11], b[12]), mid(b[23], b[24]), .3);
const torso = b => dist(mid(b[11], b[12]), mid(b[23], b[24]));
function feedBodies(list) {
  if (!fight) return;
  list = list.filter(b => (b[11].v + b[12].v + b[23].v + b[24].v) / 4 > .5 && torso(b) > .05).sort((a, b) => torso(b) - torso(a));
  list = list.filter((b, i) => !list.slice(0, i).some(o => dist(centre(o), centre(b)) < torso(o) * .45)).slice(0, 2); // the same person found twice
  const hum = players.filter(p => p.on && !p.ai);
  if (hum.length === 1) { const p = hum[0]; const b = p.pts && T - p.seen < 1 ? list.sort((a, b) => dist(centre(a), p.c) - dist(centre(b), p.c))[0] : list[0]; if (b) takeBody(p, b); return; }
  if (fight.phase === 'pick' || fight.phase === 'wait') { // left and right of the screen decide who is who
    list.sort((a, b) => centre(a).x - centre(b).x); if (list.length === 2) list.forEach((b, i) => takeBody(hum[i], b)); else if (list[0]) takeBody(hum[centre(list[0]).x > R.aspect() / 2 ? 1 : 0], list[0]); return;
  }
  if (list.length === 2) { const [a, b] = list, d = (p, l) => dist(p.c, centre(l)), swap = d(hum[0], b) + d(hum[1], a) < d(hum[0], a) + d(hum[1], b); takeBody(hum[0], swap ? b : a); takeBody(hum[1], swap ? a : b); }
  else if (list[0]) { const c = centre(list[0]); takeBody(dist(hum[0].c, c) < dist(hum[1].c, c) ? hum[0] : hum[1], list[0]); }
}
function takeBody(p, b) {
  const fresh = !p.pts || T - p.seen > .5; p.seen = T;
  p.pts = fresh ? b.map(q => ({ ...q })) : p.pts.map((q, i) => ({ x: q.x + (b[i].x - q.x) * .6, y: q.y + (b[i].y - q.y) * .6, v: b[i].v }));
  const t = p.pts, sh = mid(t[11], t[12]), hip = mid(t[23], t[24]); p.S += (clamp(dist(sh, hip), .06, .4) - p.S) * (fresh ? 1 : .15); p.c = mid(sh, hip, .3);
  const o = rival(p); p.dir = o ? Math.sign(o.c.x - p.c.x) || p.dir : p.threat || p.dir;
  const S = p.S, c = p.circles = [{ ...t[0], r: S * .34, head: true }, ...[.1, .5, .95].map(k => ({ ...mid(sh, hip, k), r: S * .40 }))];
  for (const [h, k, a] of [[23, 25, 27], [24, 26, 28]]) if (t[k].v > .4) { c.push({ ...mid(t[h], t[k], .6), r: S * .22 }); if (t[a].v > .4) c.push({ ...mid(t[k], t[a], .5), r: S * .17 }); }
  // Arms
  const arms = [[11, 13, 15, 19], [12, 14, 16, 20]]; let high = 0;
  arms.forEach(([s, e, w, f], k) => {
    const h = hands[p.i * 2 + k], raw = b[w], ok = raw.v > .35; if (!ok) return;
    const tip = { x: raw.x + (b[f].x - raw.x) * .7, y: raw.y + (b[f].y - raw.y) * .7 }, rel = [T, tip.x - centre(b).x, tip.y - centre(b).y];
    if (!h.on || h.o !== p.i) { Object.assign(h, { on: true, o: p.i, x: tip.x, y: tip.y, bx: tip.x, by: tip.y, vx: 0, vy: 0, bvx: 0, bvy: 0, peak: 0, charge: 0, boost: 0, fan: 0, mass: 0, cool: 0, br: .01, log: [], pose: 'open', el: p.el, side: 0, tips: [], t0: T }); }
    h.tx = tip.x; h.ty = tip.y; h.seen = T; h.size = S * .6; h.log.push(rel); while (h.log.length > 2 && T - h.log[0][0] > .12) h.log.shift(); fit(h);
    if (raw.y > t[0].y + S * .12) high++;
    const reach = dist(b[s], raw), arm = dist(b[s], b[e]) + dist(b[e], raw), dx = (raw.x - b[s].x) / (reach || 1), dy = (raw.y - b[s].y) / (reach || 1);
    const straight = reach > arm * .93 && reach > S * .72 && (rival(p) ? dx * p.dir > .6 : Math.abs(dx) > .7) && Math.hypot(h.vx, h.vy) < S * 3;
    if (!straight) h.t0 = T;
    h.pose = straight && T - h.t0 > .28 && p.en > (h.pose === 'point' ? 1 : 12) ? 'point' : 'open';
    if (h.pose === 'point') { h.tip = { x: tip.x + dx * S * .15, y: tip.y + dy * S * .15 }; h.dir = assist(p, h.tip, dx, dy, .55); }
  });
  if (high === 2) { p.up ||= T; } else p.up = 0;
}
// Bends an aim part of the way towards the rival, only when it already points roughly there.
function assist(p, from, x, y, k) {
  const l = Math.hypot(x, y) || 1, o = rival(p); x /= l; y /= l; if (!o) return { x, y };
  const dx = o.c.x - from.x, dy = o.c.y + p.err - from.y, d = Math.hypot(dx, dy) || 1; if ((x * dx + y * dy) / d < .5) return { x, y };
  x += (dx / d - x) * k; y += (dy / d - y) * k; const n = Math.hypot(x, y); return { x: x / n, y: y / n };
}
// Called at the peak of a swing. Returns false for swings that are not attacks (pulling back, lowering arms).
function aimThrow(h, p) {
  const v = Math.hypot(h.pvx, h.pvy), cost = 11 + h.boost * 12; if (p.up || p.en < cost || T - p.wallT < .7) return false;
  const nx = h.pvx / v, ny = h.pvy / v, out = (h.x - p.c.x) * nx + (h.y - p.c.y) * ny; if (out < p.S * .15) return false;
  if (rival(p) ? nx * p.dir < .4 : Math.abs(nx) < .4 && ny < .3) return false;
  const d = assist(p, { x: h.bx, y: h.by }, nx, ny, .5), sp = clamp(v * 1.35, 1.7, 3); h.pvx = d.x * sp; h.pvy = d.y * sp + (h.el === 'earth' || h.el === 'water' ? .22 : .05);
  if (fight.phase !== 'pick') p.en -= cost; return true;
}

// ---------- walls ----------
function raiseWall(p) {
  p.wallT = T; if (fight.phase !== 'pick') p.en -= 30; const S = p.S, A = R.aspect(), o = rival(p);
  let x = p.c.x + p.dir * S * 1.75; if (o) x = p.dir > 0 ? Math.min(x, (p.c.x + o.c.x) / 2) : Math.max(x, (p.c.x + o.c.x) / 2); x = clamp(x, .05, A - .05);
  const feet = p.pts[27].v > .4 ? Math.min(p.pts[27].y, p.pts[28].y) : p.c.y - S * 2.6, y0 = Math.max(.0, feet - S * .1), h = clamp(p.pts[0].y + S * .35 - y0, .2, .9);
  for (const q of rocks) if (q.pin && q.o === p.i) { q.pin = null; q.o = -1; q.life = 1; } walls = walls.filter(w => w.o !== p.i);
  sfx({ earth: 'wallEarth', water: 'wallWater', fire: 'wallFire', air: 'wallAir' }[p.el], x);
  if (p.el === 'fire' || p.el === 'air') { walls.push({ el: p.el, o: p.i, x, y0, h, w: S * .42, dir: p.dir, life: 3.6, age: 0 }); return; }
  const r = clamp(S * .34, .03, .07), rows = Math.min(11, Math.ceil(h / (r * 1.42))), id = {}; own = p.i;
  for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) { const q = rock(x + (i - .5) * r * 1.5, y0 - r - .02, 0, 0, r * rnd(.94, 1.12)); if (!q) continue;
    q.pin = { w: id, x: x + (i - .5) * r * 1.5 + rnd(-.004, .004), y: y0 + r * .7 + j * r * 1.42 + i * r * .4, rot: rnd(-.5, .5), wait: (rows - j) * .012 }; q.ice = p.el === 'water'; q.life = 7 + rnd(1); q.om = 0; q.rot = q.pin.rot; }
  own = -1; if (p.el === 'earth') dust(x, y0 + .02, 24, .6); else puff(x, y0 + .05, 6);
}
function stepWalls(dt) {
  walls = walls.filter(w => {
    w.life -= dt; w.age += dt; if (w.life < 0) return false; const h = w.h * Math.min(1, w.age * 4); own = w.o;
    if (w.el === 'fire') for (let n = dt * 210 + Math.random() | 0; n--;) spark(w.x + rnd(-w.w, w.w) * .6, w.y0 + rnd(h), rnd(-.08, .08), rnd(.3, .8), rnd(.022, .04), rnd(.2, .45));
    else for (let n = dt * 230 + Math.random() | 0; n--;) { const a = rnd(TAU); gust(w.x + Math.cos(a) * w.w, w.y0 + rnd(h), -Math.sin(a) * 1.6 + w.dir * .35, rnd(.5, 1.3), rnd(.15, .35)); }
    own = -1; const inside = q => Math.abs(q.x - w.x) < w.w && q.y > w.y0 - .05 && q.y < w.y0 + h;
    const air = w.el === 'air', push = (air ? 26 : 9) * w.dir * dt;
    for (const s of shots) if (s.o !== w.o && inside(s)) { s.vx += push * 1.6; s.vy += (air ? 3 : 1) * dt; if (!air && (s.el === 'fire' || s.r < .03)) s.hit = true; if (air && s.vx * w.dir > .4) s.o = w.o; } // wind turns a shot back on its owner
    for (const q of rocks) if (!q.pin && q.h < 0 && q.o !== w.o && inside(q)) { q.vx += push; if (air) { q.vy += 3 * dt; if (q.vx * w.dir > .3) q.o = w.o; } else { q.vx *= Math.exp(-dt * 6); q.heat = Math.min(1, q.heat + dt * 3); } }
    for (const q of water) if (q.s === 2 && q.o !== w.o && inside(q)) { q.vx += push * 1.5; if (air) q.vy += 2 * dt; }
    for (const q of sparks) if (!q.kind && q.o !== w.o && inside(q)) { q.vx += push * 1.5; q.vy += dt * 3; }
    return true;
  });
}

// ---------- damage ----------
function hurt(p, d, x, y, big, el) {
  if (!live()) return; const foe = rival(p); p.sup = Math.min(1, p.sup + d * .011); if (foe) foe.sup = Math.min(1, foe.sup + d * .016); mark(p, d, x, y, el || (foe ? foe.el : 'earth')); p.hp = Math.max(0, p.hp - d * p.soft); if (big) { p.hitT = T; sfx('hit', x); }
}
function stepBodies() {
  if (!fight) return;
  for (const p of players) {
    if (!p.on || !p.pts || T - p.seen > .6) continue; const reach = p.S * 3.2, foe = o => o >= 0 && o !== p.i;
    const touch = (q, r = 0) => Math.abs(q.x - p.c.x) < reach && Math.abs(q.y - p.c.y) < reach && p.circles.find(c => Math.hypot(q.x - c.x, q.y - c.y) < c.r + r);
    const bounce = (q, c, e) => { const d = Math.hypot(q.x - c.x, q.y - c.y) || 1e-4, nx = (q.x - c.x) / d, ny = (q.y - c.y) / d, vn = q.vx * nx + q.vy * ny; if (vn < 0) { q.vx -= vn * (1 + e) * nx; q.vy -= vn * (1 + e) * ny; } };
    for (const q of water) if (q.s === 2 && foe(q.o)) { const c = touch(q); if (c) { const v = Math.hypot(q.vx, q.vy); hurt(p, .062 * Math.min(v, 3) * (c.head ? 1.4 : 1), q.x, q.y, false, 'water'); bounce(q, c, .25); q.vy += rnd(.5); q.o = -1; if (v > 1) sfx('splash', q.x); } }
    for (const q of sparks) if (!q.kind && foe(q.o)) { const c = touch(q); if (c) { hurt(p, .085 * (c.head ? 1.4 : 1), q.x, q.y, false, 'fire'); bounce(q, c, .2); q.o = -1; if (Math.random() < .08) sfx('hiss', q.x); } }
    for (const q of airs) if (!q.h && foe(q.o)) { const c = touch(q); if (c) { hurt(p, .068 * (c.head ? 1.4 : 1), q.x, q.y, false, 'air'); bounce(q, c, .3); q.o = -1; } }
    for (const q of rocks) if (!q.pin && q.h < 0 && foe(q.o)) { const c = touch(q, q.r * .7); if (c) { const v = Math.hypot(q.vx, q.vy), d = q.r * q.r * Math.min(v, 3) * 2100 * (c.head ? 1.4 : 1) * (1 + q.heat * .5); hurt(p, d, q.x, q.y, d > 2, 'earth'); bounce(q, c, .35); dust(q.x, q.y, 3); q.o = -1; } }
    for (const s of shots) if (foe(s.o) && !s.hit) { const c = touch(s, s.r * .6); if (c) { s.hit = true; hurt(p, (5 + s.r * 95) * (c.head ? 1.4 : 1), s.x, s.y, true, s.el); shake = Math.max(shake, .10); } }
  }
}

// ---------- a thrown thing that nobody's hand threw ----------
function launch(el, x, y, vx, vy, r, o) {
  own = o;
  if (el === 'fire' || el === 'air') shots.push({ o, el, x, y, vx, vy, r, life: 3 });
  if (el === 'earth') { const q = rock(x, y, vx, vy, r * .85); if (q) q.om = -vx * 4; for (let i = 0; i < 3; i++) rock(x + rnd(-r, r), y + rnd(-r, r), vx * rnd(.92, 1.05), vy * rnd(.92, 1.05), r * .32); }
  if (el === 'water') for (let i = 0; i < 80; i++) { const p = drop(); if (!p) break; const a = rnd(TAU), d = Math.sqrt(rnd()) * r; p.s = 2; p.x = x + Math.cos(a) * d; p.y = y + Math.sin(a) * d; p.vx = vx * rnd(.96, 1.04); p.vy = vy * rnd(.96, 1.04); p.r = rnd(.016, .026); }
  own = -1; sfx({ fire: 'whoosh', air: 'gust', earth: 'throwEarth', water: 'throwWater' }[el], x);
}
const DROP = { fire: .45, air: .05, earth: 1.9, water: 1.5 };
function hazard() {
  const p = players[0]; if (!p.pts) return; const A = R.aspect(), left = Math.random() < .5, el = Object.keys(ELS)[Math.random() * 4 | 0], x = left ? .03 : A - .03, y = rnd(.35, .85);
  const aim = p.circles[Math.random() * Math.min(4, p.circles.length) | 0] || p.c, sp = rnd(.8, 1) + Math.min(.9, fight.t * .012), t = Math.max(.35, Math.abs(aim.x - x) / sp);
  launch(el, x, y, (aim.x - x) / t, (aim.y - y) / t + .5 * DROP[el] * t, .05, 9); p.threat = left ? -1 : 1;
}

// ---------- computer opponent ----------
const LADDER = ['water', 'air', 'earth', 'fire'];
function stepAI(p, dt) {
  const a = p.ai, me = rival(p), S = a.S ??= p.S, L = a.level, A = R.aspect(); p.dir = me ? Math.sign(me.c.x - a.x) || p.dir : p.dir;
  a.t += dt; a.x += clamp(a.tx - a.x, -.35 * dt, .35 * dt);
  if (a.act === 'idle' && a.t > a.next && (fight.phase === 'fight')) {
    const threat = shots.some(s => s.o !== p.i && s.o >= 0 && Math.abs(s.x - a.x) < .8) || rocks.some(q => !q.pin && q.h < 0 && q.o >= 0 && q.o !== p.i && Math.abs(q.x - a.x) < .7) || water.filter(q => q.s === 2 && q.o >= 0 && q.o !== p.i && Math.abs(q.x - a.x) < .7).length > 25, k = Math.random();
    a.t = 0; a.next = rnd(.35, .9) * (1.7 - L * .3); p.err = rnd(-1, 1) * (.20 - L * .045);
    a.act = p.sup >= 1 && k < .5 ? 'super' : p.en > 32 && T - p.wallT > 5 && k < (threat ? .35 + L * .12 : .06) ? 'wall' : p.en < 14 ? 'idle' : k > .86 ? 'charge' : k > .68 ? 'jet' : 'punch';
    if (Math.random() < .5) a.tx = clamp(a.home + rnd(-.13, .13), .1, A - .1);
  }
  const len = { idle: 9e9, punch: .8, jet: 1.5 + L * .2, wall: .75, charge: 1.9, super: 1.7 }[a.act]; if (a.t > len) { a.act = 'idle'; a.t = 0; }
  // Body points from the current move
  const down = fight.phase === 'round' && p.hp <= 0 ? .75 : 0, bob = Math.sin(T * 3.1) * S * .03, feet = .06, hy = feet + S * 1.75 * (1 - down * .8) + bob, sy = hy + S * (1 - down * .5), d = p.dir, x = a.x + d * S * .08, P = Array.from({ length: 33 }, () => ({ x, y: sy, v: 1 })), set = (i, X, Y) => P[i] = { x: X, y: Y, v: 1 };
  set(0, x + d * S * .1, sy + S * .52); const sh = [x + d * S * .26, x - d * S * .30]; set(11, sh[0], sy); set(12, sh[1], sy); set(23, a.x + S * .18, hy); set(24, a.x - S * .18, hy); set(25, a.x + S * .36, feet + S * .9); set(26, a.x - S * .36, feet + S * .9); set(27, a.x + S * .42, feet); set(28, a.x - S * .42, feet);
  const guard = [[x + d * S * .62, sy - S * .22 + bob * 2], [x - d * S * .10, sy - S * .42 - bob * 2]], back = [x - d * S * .45, sy - S * .1], hit = [sh[0] + d * S * 1.14, sy + p.err * .4], high = [[x + S * .4, sy + S * 1.15], [x - S * .4, sy + S * 1.15]], together = [x + d * S * .45, sy - S * .35];
  const lerp = (a, b, k) => { k = clamp(k, 0, 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }, strike = t0 => t => t < t0 ? lerp(guard[0], back, t / (t0 * .7)) : t < t0 + .4 ? lerp(back, hit, (t - t0) / .13) : lerp(hit, guard[0], (t - t0 - .4) / .2);
  let w = guard; const t = a.t;
  if (a.act === 'punch') w = [strike(.38)(t), guard[1]]; if (a.act === 'jet') w = [t < .2 ? lerp(guard[0], hit, t / .2) : lerp(hit, guard[0], (t - len + .2) / .2), guard[1]];
  if (a.act === 'wall') w = guard.map((g, i) => t < .5 ? lerp(g, high[i], t / .2) : lerp(high[i], g, (t - .5) / .25));
  if (a.act === 'charge') w = [0, 1].map(i => t < 1.25 ? lerp(guard[i], together, t / .25) : i ? together : t < 1.65 ? lerp(together, hit, (t - 1.25) / .12) : lerp(hit, guard[0], (t - 1.65) / .2));
  if (a.act === 'super') w = [0, 1].map(i => t < .95 ? lerp(guard[i], together, t / .25) : t < 1.4 ? lerp(together, high[i], (t - .95) / .16) : lerp(high[i], guard[i], (t - 1.4) / .25));
  if (down) w = [[x + d * S * .5, feet + S * .2], [x - d * S * .5, feet + S * .2]];
  w.forEach((q, i) => { const s = [sh[i], sy], l = Math.hypot(q[0] - s[0], q[1] - s[1]), o = Math.sqrt(Math.max(0, (S * .575) ** 2 - l * l / 4)), nx = -(q[1] - s[1]) / (l || 1), ny = (q[0] - s[0]) / (l || 1), k = ny > 0 ? -1 : 1; set(13 + i, (s[0] + q[0]) / 2 + nx * o * k, (s[1] + q[1]) / 2 + ny * o * k); set(15 + i, ...q); set(19 + i, ...q); });
  takeBody(p, P); p.S = S;
}

// ---------- drawing: the shadow opponent, and a ring under each player so they see they are tracked ----------
const fig = document.createElement('canvas'), fg = fig.getContext('2d');
function drawFigures() {
  const A = R.aspect(), H = 480, W = Math.round(H * A); if (fig.width !== W) { fig.width = W; fig.height = H; } fg.clearRect(0, 0, W, H); fg.lineCap = fg.lineJoin = 'round';
  const X = x => x * H, Y = y => (1 - y) * H;
  for (const p of players) {
    if (!p.on || !p.pts || T - p.seen > .6) continue; const t = p.pts, S = p.S * H, c = ELS[p.el].c, hit = T - p.hitT < .18;
    const fy = t[27].v > .4 ? Math.min(t[27].y, t[28].y) : p.c.y - p.S * 2.6; fg.strokeStyle = hit ? '#ff4b30' : c; fg.lineWidth = 4; fg.globalAlpha = .9; fg.beginPath(); fg.ellipse(X(p.c.x), Y(fy) + 4, S * .8, S * .17, 0, 0, TAU); fg.stroke(); fg.globalAlpha = 1;
    if (!p.ai) { drawMarks(p); if (hit) for (const q of p.circles) { fg.fillStyle = '#ff4b3055'; fg.beginPath(); fg.arc(X(q.x), Y(q.y), q.r * H, 0, TAU); fg.fill(); } continue; }
    const body = hit ? '#6b2a24' : '#122426', line = (w, col, ...i) => { fg.strokeStyle = col; fg.lineWidth = w; fg.beginPath(); i.forEach((k, n) => fg[n ? 'lineTo' : 'moveTo'](X(t[k].x), Y(t[k].y))); fg.stroke(); };
    for (const [o, col] of [[S * .09, c], [0, body]]) { line(S * .25 + o, col, 12, 14, 16); line(S * .36 + o, col, 24, 26, 28); line(S * .36 + o, col, 23, 25, 27); line(S * .5 + o, col, 11, 12, 24, 23, 11); fg.fillStyle = col; fg.beginPath(); fg.arc(X(t[0].x), Y(t[0].y), S * .31 + o / 2, 0, TAU); fg.fill(); line(S * .25 + o, col, 11, 13, 15); }
    // sash, headband with loose ends, eyes
    const bx = X((t[23].x + t[24].x) / 2), by = Y((t[23].y + t[24].y) / 2), hx = X(t[0].x), hY = Y(t[0].y), f = Math.sin(T * 6) * S * .08; fg.strokeStyle = c; fg.lineWidth = S * .11;
    fg.beginPath(); fg.moveTo(bx - S * .4, by - S * .05); fg.lineTo(bx + S * .4, by - S * .05); fg.stroke(); fg.beginPath(); fg.moveTo(hx + S * .3, hY - S * .12); fg.lineTo(hx - S * .3, hY - S * .12); fg.stroke();
    fg.lineWidth = S * .08; for (const k of [0, .12]) { fg.beginPath(); fg.moveTo(hx - p.dir * S * .3, hY - S * .12); fg.quadraticCurveTo(hx - p.dir * S * .55, hY - S * .1 + f, hx - p.dir * S * .85, hY + S * k - f); fg.stroke(); }
    drawMarks(p); fg.fillStyle = '#fff6ea'; for (const k of [.06, .2]) { fg.beginPath(); fg.ellipse(hx + p.dir * S * k, hY + S * .03, S * .035, S * .055, 0, 0, TAU); fg.fill(); }
  }
  return fig;
}

// ---------- the match ----------
const HUD = [...document.querySelectorAll('.side')], banner = s => { $('banner').hidden = !s; $('banner').textContent = s || ''; };
const nameOf = p => p.ai ? `خيال ${ELS[p.el].n}` : game === 'duel' ? (p.i ? 'اللاعب اليمن' : 'اللاعب اليسر') : 'نتا';
function setupFight() {
  walls = []; rocks = []; shots = []; fight = { phase: 'pick', t: 0, need: 0, level: 0, count: 0, best: 0 };
  players.forEach((p, i) => Object.assign(p, mkPlayer(i), { on: i === 0 || game === 'duel', el: elements[i ? 'R' : 'L'] }));
  $('dock').hidden = false; $('ready').hidden = false; $('hud').hidden = true; banner('');
}
function readyFight() {
  Sound.start(); setupFight(); fight.phase = 'wait'; $('ready').hidden = $('dock').hidden = true;
  if (game === 'shadow') addShadow(0);
}
function addShadow(level) {
  const me = players[0], p = players[1], A = R.aspect(), S = clamp(me.pts ? me.S : .18, .13, .21), side = me.pts && me.c.x > A / 2 ? .17 : .83; fight.level = level;
  hands[2].on = hands[3].on = false; Object.assign(p, mkPlayer(1), { on: true, el: LADDER[level], S }); p.ai = { level, act: 'idle', t: 0, next: 1, x: A * side, tx: A * side, home: A * side };
}
function endFight() { fight = null; walls = []; supers = []; rocks = rocks.filter(q => !q.pin); players.forEach(p => { p.on = false; p.pts = null; p.ai = null; }); $('hud').hidden = $('ready').hidden = true; banner(''); }
function newRound() { players.forEach(p => { p.hp = p.en = 100; p.marks = []; p.prime = 0; }); shots = []; supers = []; fight.phase = 'fight'; fight.t = 0; fight.left = 75; fight.next = 1; sfx('gong'); banner(game === 'duel' ? 'قاتلو!' : 'يلاه!'); fight.flash = T + .8; }
function finish(title, sub) {
  fight.phase = 'over'; fight.t = 0; banner(''); $('res').textContent = title; $('best').textContent = sub + ' هز يديك بجوج لفوق باش تعاود.'; $('free').textContent = 'بدل اللعبة'; $('end').hidden = false; sfx('win');
}
const record = (k, n) => { let b = 0; try { b = +localStorage.getItem(k) || 0; localStorage.setItem(k, Math.max(b, n)); } catch {} return n > b ? 'هادا أحسن رقم عندك.' : `أحسن رقم عندك: ${b}.`; };
function endRound(loser) { // null = draw
  const win = loser ? players[1 - loser.i] : null; fight.phase = 'round'; fight.t = 0; fight.win = win; if (win) win.wins++; sfx('ko'); banner(!win ? 'تعادل' : win.ai ? 'خسرتي' : game === 'duel' ? `ربح ${nameOf(win)}` : 'ربحتي!');
}
function stepFight(dt) {
  if (!fight) return; const F = fight, hum = players.filter(p => p.on && !p.ai); F.t += dt; $('hint').hidden = true;
  for (const p of players) if (p.on && p.ai) stepAI(p, dt);
  const here = hum.filter(p => p.pts && T - p.seen < (F.phase === 'fight' ? 1.2 : .4)), all = here.length === hum.length;
  for (const p of players) {
    if (!p.on) continue; const jets = hands.filter(h => h.on && h.o === p.i && h.pose === 'point').length; p.en = F.phase === 'pick' ? 100 : clamp(p.en + dt * (jets ? -26 * jets : 15), 0, 100);
    if (F.phase !== 'over' && p.up && T - p.up > .12 && p.prime > T && !supers.some(s => s.o === p.i)) { p.prime = 0; p.wallT = T; castSuper(p); }
    else if (F.phase !== 'over' && !(p.sup >= 1 && T - p.joinT < 1.2) && p.up && T - p.up > .16 && p.en >= 30 && T - p.wallT > 1.3) raiseWall(p);
    // Both fists together build one bigger ball
    const [a, b] = hands.slice(p.i * 2, p.i * 2 + 2), joined = a.on && b.on && !p.up && dist({ x: a.tx, y: a.ty }, { x: b.tx, y: b.ty }) < p.S * .62;
    // Super: with the meter full, hold both fists together, then throw both arms up
    p.join0 ??= T; if (!joined) p.join0 = T; else { p.joinT = T; if (p.sup >= 1 && T - p.join0 > .45 && F.phase !== 'over') { if (p.prime < T) sfx('full', p.c.x); p.prime = T + 1.6; } } if (F.phase === 'pick') p.sup = 1;
    for (const h of [a, b]) if (h.on) { if (joined) { if (h.boost < .05) sfx('charge', h.x); h.boost = Math.min(1, h.boost + dt * .8); } else h.boost = Math.max(0, h.boost - dt * 1.1); }
  }
  if (F.phase === 'pick') players.forEach((p, i) => p.el = elements[i ? 'R' : 'L']);
  if (F.phase === 'pick') say(!all ? (game === 'duel' ? 'وقفو بجوج قدام الكاميرا، واحد فكل جهة' : 'رجع اللور حتى يبان جسمك كامل') : 'ختار العنصر، جرب الحركات، وملي توجد ورك', .3);
  if (F.phase === 'wait') { F.need = all ? F.need + dt : 0; say(all ? (game === 'duel' ? 'بقاو فبلاصتكم...' : 'بقا فبلاصتك...') : game === 'duel' ? (innerHeight > innerWidth ? 'قلب التيليفون بالعرض، ورجعو اللور بجوج' : 'رجعو اللور حتى تبانو بجوج، واحد فكل جهة') : 'رجع اللور حتى يبان جسمك كامل', .3); if (F.need > 1.2) { F.phase = 'count'; F.t = 0; F.count = 0; if (game === 'shadow' && !players[1].wins && !players[0].wins) addShadow(F.level); players.forEach(p => { p.hp = p.en = 100; }); } }
  if (F.phase === 'count') { const n = 3 - Math.floor(F.t); if (n !== F.count) { F.count = n; if (n > 0) { banner(n); sfx('tick'); } else newRound(); } }
  else if (F.phase === 'fight') {
    if (F.flash && T > F.flash) { banner(''); F.flash = 0; }
    if (!all) { say('رجع قدام الكاميرا', .3); F.t -= dt; }
    else if (game === 'survive') { players[0].en = Math.min(100, players[0].en + dt * 6); players[0].sup = Math.min(1, players[0].sup + dt / 25); if ((F.next -= dt) < 0) { hazard(); F.next = Math.max(.55, 1.9 - F.t * .018) * rnd(.8, 1.2); } if (players[0].hp <= 0) { const n = Math.floor(F.t); sfx('ko'); finish(`صمدتي ${n} ثانية`, record('bend-survive', n)); } }
    else { F.left -= dt; const [a, b] = players; if (a.hp <= 0 || b.hp <= 0 || F.left <= 0) endRound(Math.abs(a.hp - b.hp) < .5 ? null : a.hp < b.hp ? a : b); }
  } else if (F.phase === 'round' && F.t > 3) {
    const w = F.win, goal = game === 'duel' ? 2 : 1;
    if (w && w.wins >= goal) {
      if (game === 'duel') finish(`${nameOf(w)} هو السيّد`, `${players[0].wins} - ${players[1].wins}.`);
      else if (w.ai) finish(`وصلتي للخصم ${F.level + 1} من 4`, record('bend-shadow', F.level));
      else if (F.level === 3) finish('غلبتي العناصر بأربعة', record('bend-shadow', 4));
      else { players[0].wins = 0; addShadow(F.level + 1); F.phase = 'wait'; F.need = 0; banner(''); }
    } else { F.phase = 'wait'; F.need = 0; banner(''); }
  } else if (F.phase === 'over' && F.t > 2 && hum.some(p => p.up && T - p.up > 1)) { $('end').hidden = true; readyFight(); return; }
  const bars = !['pick', 'over'].includes(F.phase); $('hud').hidden = !bars; if (!bars) return;
  $('ft').textContent = game === 'survive' ? Math.floor(F.phase === 'fight' ? F.t : 0) : Math.ceil(Math.max(0, F.left ?? 75));
  HUD.forEach((d, i) => { const p = players[i]; d.style.visibility = p.on ? '' : 'hidden'; if (!p.on) return; d.style.setProperty('--c', ELS[p.el].c); d.classList.toggle('low', p.hp < 25); d.children[0].textContent = nameOf(p); d.children[1].firstElementChild.style.transform = `scaleX(${p.hp / 100})`; d.children[2].firstElementChild.style.transform = `scaleX(${p.en / 100})`; d.children[3].firstElementChild.style.transform = `scaleX(${p.sup})`; d.classList.toggle('full', p.sup >= 1); d.children[4].textContent = p.sup >= 1 && !p.ai ? 'الخارقة واجدة!' : game === 'duel' ? '★'.repeat(p.wins) : p.ai ? `${F.level + 1} / 4` : ''; });
}
