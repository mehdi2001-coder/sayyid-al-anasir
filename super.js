// Super attacks, the element ring that circles each player (behind and in front), and damage shown on the body.
const RING = 'كتدور بيك بوحدها ملي يبان جسمك فالكاميرا، وكتطوال حتى توجد الضربة الخارقة.';
const SUPER_BODY = [['الحلقة', RING], ['ضربة خارقة', 'ملي يعمر العداد الصفر: جمع يديك، ومن بعد هزهم بجوج لفوق.']], SUPER_HAND = [['الحلقة', RING + ' العنصر ديالها هو ديال يدك اليمنى.'], ['ضربة خارقة', 'ملي تعمر الحلقة: لصق يديك بجوج، ومن بعد فرقهم بالزربة.']];
const SUPER_NAME = { water: 'تسونامي!', fire: 'تنين النار!', earth: 'زلزال!', air: 'إعصار!' };
let supers = []; const solo = { i: -1, sup: 0, near: 0, prime: 0, told: false, far: false }; // solo: the meter used in hand play
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);

function castSuper(p) {
  const S = p.S, foe = p.i < 0 ? null : rival(p); p.sup = 0; if (p.prime !== undefined) p.prime = 0; const y0 = p.i < 0 ? 0 : Math.max(0, p.c.y - S * 2.6);
  supers.push({ el: p.el, o: p.i, S, dir: p.dir, x0: p.c.x, y0, cy: p.c.y, x: p.c.x - p.dir * S * 1.5, t: 0, dealt: 0, trail: [], n: 0, foe });
  slow = .55; shake = Math.max(shake, .12); sfx('super_' + p.el, p.c.x); banner(SUPER_NAME[p.el]); const f = fight; if (f) f.flash = T + .9; else soloFlash = T + .9;
}
let soloFlash = 0, ringSeen = false; try { ringSeen = !!localStorage.getItem('bend-ring'); } catch {}
// Damage lands bit by bit while the attack overlaps the rival; a raised wall soaks up most of it and is destroyed.
function superHit(s, dt, x, y, rate) {
  const total = 34; if (s.o < 0 && run) { run.t.forEach(t => { if (t && Math.abs(t.x - x) < .2) t.hp = 0; }); return; }
  if (game === 'survive') { shots.forEach(q => { if (q.o === 9) q.hit = true; }); for (const q of [...rocks, ...water]) if (q.o === 9) q.o = -1; return; }
  const p = s.foe; if (!p || !p.on || !p.pts || s.dealt >= total) return;
  if (!s.checked) { s.checked = true; const mine = q => q.pin && q.o === p.i; s.block = rocks.some(mine) || walls.some(w => w.o === p.i); for (const q of rocks) if (mine(q)) q.hp = 0; walls = walls.filter(w => w.o !== p.i); shake = Math.max(shake, .22); sfx('hit', x); }
  const d = Math.min(rate * dt, total - s.dealt); s.dealt += d; hurt(p, d * (s.block ? .35 : 1), x, y, Math.random() < dt * 5, s.el);
}
const overlaps = (s, x, w) => s.foe?.pts && Math.abs(x - s.foe.c.x) < w + s.foe.S * .4;

function stepSupers(dt, wat, heat, back, stone, rear) {
  const A = R.aspect(), g = dt * 9;
  supers = supers.filter(s => {
    s.t += dt; const d = s.dir;
    if (s.el === 'water') { // a wave that rises behind its caster and rolls across the screen
      const rise = clamp(s.t / .7, 0, 1); s.h = .52 * rise * clamp((2.9 - s.t) / .5, 0, 1); if (s.t > .55) s.x += d * dt * 1.05;
      own = -1; for (let n = dt * 90 + Math.random() | 0; n--;) splash(s.x + d * rnd(.02, .12), level + s.h * rnd(.8, 1), 1, rnd(.5, 1.4));
      if (overlaps(s, s.x, .16)) superHit(s, dt, s.foe.c.x, s.foe.c.y + rnd(-.1, .1), 70); else if (!s.foe) superHit(s, dt, s.x, .5, 0);
      return s.t < 2.9;
    }
    if (s.el === 'earth') { // spires burst out of the ground one after another
      const end = s.foe?.pts ? Math.abs(s.foe.c.x - s.x0) : d > 0 ? A - s.x0 : s.x0, step = .085, at = s.S * 1.1 + s.n * step;
      if (s.t > .25 + s.n * .075 && at < end + .1) {
        const x = s.x0 + d * at, k = clamp(at / end, .2, 1), high = .13 + .36 * k * k, r = .034 + .024 * k; own = s.o; const id = {};
        for (let j = 0, y = s.y0; y < s.y0 + high; j++, y += r * 1.25) { const rr = r * (1.15 - .75 * (y - s.y0) / high), q = rock(x, s.y0 - .08, 0, 0, rr); if (q) { q.pin = { w: id, x: x + d * (y - s.y0) * .22, y: y + rr * .5, rot: rnd(-.6, .6), wait: 0 }; q.life = .75 + rnd(.15); q.show = true; } }
        own = -1; dust(x, s.y0 + .03, 12, .8); if (level > 0) splash(x, level, 10, 1.3); shake = Math.max(shake, .16 + .12 * k); s.n++; s.x = x; sfx('thud', x);
      }
      if (s.t > .5) { if (overlaps(s, s.x, .09)) superHit(s, dt, s.foe.c.x, s.foe.c.y - s.S * .4 + rnd(-.1, .1), 60); else if (!s.foe) superHit(s, dt, s.x, .5, 0); }
      return s.t < 2.4;
    }
    if (s.el === 'fire') { // a dragon: loops once around its caster, behind and in front, then flies
      const loop = 1.05, cx = s.x0, cy = s.cy; let x, y, z;
      if (s.t < loop) { const a = s.t / loop * TAU * 1.25, k = .5 + .5 * s.t / loop; x = cx - d * Math.cos(a) * s.S * 1.75 * k; z = Math.sin(a); y = cy - s.S * 1.2 + s.t / loop * s.S * 2.3 + z * s.S * .25; s.lx = x; s.ly = y; }
      else { const q = s.t - loop, tx = s.foe?.pts ? s.foe.c.x : d > 0 ? A + .3 : -.3, ty = s.foe?.pts ? s.foe.c.y : .55, far = Math.abs(tx - s.lx) || .1, k = q * 1.5 / far; x = s.lx + d * q * 1.5; y = s.ly + (ty - s.ly) * clamp(k, 0, 1) + Math.sin(q * 9) * .075 * (1 - clamp(k - .6, 0, 1)); z = -1;
        if (s.foe?.pts && k > 1) { const a = (k - 1) * far / 1.5 * 9; x = tx + Math.sin(a) * s.foe.S * 1.35 * d; y = ty + a * .02 * s.S; z = -Math.cos(a); } if (overlaps(s, x, .1)) superHit(s, dt, s.foe.c.x + rnd(-.03, .03), s.foe.c.y + rnd(-.15, .1), 44); else if (!s.foe) superHit(s, dt, x, y, 0); }
      const px = s.trail[0], n = px ? Math.min(6, Math.ceil(Math.hypot(x - px.x, y - px.y) / .016)) : 1; for (let i = 1; i <= n; i++) s.trail.unshift(px ? { x: px.x + (x - px.x) * i / n, y: px.y + (y - px.y) * i / n, z } : { x, y, z }); s.trail.length = Math.min(s.trail.length, 58);
      const fade = clamp((3 - s.t) / .5, 0, 1); s.trail.forEach((q, i) => { if (i % 2) return; const k = 1 - i / 60; (q.z > 0 ? back : heat).push(q.x, q.y, .016 + .034 * k, (.55 + .75 * k) * g * fade, 0, 0, 0); });
      const o = s.trail[Math.min(4, s.trail.length - 1)], l = Math.hypot(x - o.x, y - o.y) || 1, ux = (x - o.x) / l, uy = (y - o.y) / l, L = z > 0 ? back : heat; // head: snout, jaw, two horns
      const at = (f, u, r, w, sx = 0, sy = 0) => L.push(x + ux * f - uy * u, y + uy * f + ux * u, r, w * g * fade, sx, sy, 0); at(.01, 0, .062, 1.9); at(.075, .014, .03, 1.6, ux * .03, uy * .03); at(.06, -.034, .02, 1.3, ux * .026, uy * .026); at(-.05, .06, .012, 1.5, (-ux - uy * .7) * .04, (-uy + ux * .7) * .04); at(-.03, .035, .012, 1.5, (-ux - uy * .5) * .05, (-uy + ux * .5) * .05);
      own = -1; if (z <= 0) for (let i = dt * 90 + Math.random() | 0; i--;) spark(x + rnd(-.03, .03), y + rnd(-.03, .03), ux * .4 + rnd(-.3, .3), uy * .4 + rnd(-.2, .3), rnd(.012, .03), rnd(.2, .5)); shake = Math.max(shake, .05);
      return s.t < 3;
    }
    // tornado: a turning funnel, so half of it is always behind whoever it swallows
    const go = clamp(s.t - .5, 0, 9), tx = s.foe?.pts ? s.foe.c.x : d > 0 ? A + .3 : -.3; if (go) s.x += clamp((tx - s.x) * 5, -1, 1) * dt * .95; else s.x = s.x0 + d * s.S * 1.4;
    const grow = clamp(s.t / .6, 0, 1), fade = clamp((3.1 - s.t) / .5, 0, 1), sway = Math.sin(s.t * 5) * .03;
    for (let i = 0; i < 120; i++) { const v = (i * .618034 + s.t * .22) % 1, r = (.035 + .15 * v ** 1.3) * grow, a = i * 2.4 + s.t * (15 - v * 6), y = s.y0 + v * .92 * grow, x = s.x + sway * v * 3 + Math.cos(a) * r, z = Math.sin(a), sp = -Math.sin(a) * .035 * (r / .1); (z > 0 ? back : heat).push(x, y + z * r * .22, .011 + .008 * v, .95 * g * fade * (z > 0 ? 1.3 : 1), sp, 0, 2); }
    for (let i = 0; i < 9; i++) { const v = (i * .37 + s.t * .3) % 1, a = i * 1.9 + s.t * 11, r = .05 + .14 * v, z = Math.sin(a); (z > 0 ? rear : stone).push(s.x + Math.cos(a) * r, s.y0 + v * .85, .011 + (i % 3) * .004, a, 0, 5 + i * 7, z > 0 ? 3 : 1); }
    own = -1; if (Math.random() < dt * 40) dust(s.x + rnd(-.05, .05), s.y0 + .03, 1, .6); if (level > 0 && Math.random() < dt * 40) splash(s.x, level, 2, 1.2);
    for (const q of [...water, ...sparks, ...rocks.filter(q => !q.pin && q.h < 0)]) if ((q.s === undefined || q.s === 2) && Math.abs(q.x - s.x) < .22) { q.vx += ((s.x - q.x) * 30 - (q.y % .2 > .1 ? 6 : -6)) * dt; q.vy += 5 * dt; } // sucks up whatever is loose
    if (overlaps(s, s.x, .1)) superHit(s, dt, s.foe.c.x + rnd(-.03, .03), s.foe.c.y + rnd(-.15, .1), 30); else if (!s.foe) superHit(s, dt, s.x, .5, 0);
    return s.t < 3.1;
  });
  if (!fight && soloFlash && T > soloFlash) { soloFlash = 0; banner(''); }
}
// The lake surface with any tsunami added on top.
const swollen = new Float32Array(256);
function swell() {
  const w = supers.filter(s => s.el === 'water'); if (!w.length) return pool; const A = R.aspect();
  for (let i = 0; i < 256; i++) { const x = i / 255 * A; let h = pool[i]; for (const s of w) { const u = (x - s.x) * s.dir; h += s.h * Math.exp(-(u * u) / (u > 0 ? .006 : .05)); } swollen[i] = h; } return swollen; // steep front, long back
}

// ---------- ring around the player: shows the super meter, and passes behind the body ----------
function ring(cx, cy, rx, ry, el, k, wat, heat, back, stone, rear, g) {
  const full = k >= 1, n = el === 'water' ? 34 : el === 'earth' ? 13 : 26, arc = TAU * clamp(k, .08, 1), sp = full ? 3.6 : 2.1;
  for (let i = 0; i < n; i++) {
    const f = i / n, a = T * sp - f * arc, c = Math.cos(a), z = Math.sin(a), x = cx + c * rx, y = cy + z * ry + Math.sin(a * 2 + T) * ry * .25, b = z > 0, thin = k >= 1 ? 1 : 1 - f * .6, tx = -z * rx * .12, ty = c * ry * .12;
    if (el === 'water') wat.push(x, y, .021 * thin + .006, 1.0, tx * .5, ty * .5, b ? 1 : 0);
    else if (el === 'fire') (b ? back : heat).push(x, y, .017 * thin + .004, (full ? 1.0 : .75) * thin * g, tx, ty, 0);
    else if (el === 'air') (b ? back : heat).push(x, y + Math.sin(i * 7) * .012, .009, (b ? 1 : .8) * thin * g, tx * 1.6, ty * 1.6, 2);
    else (b ? rear : stone).push(x, y, (.011 + (i * 7 % 5) * .0022) * (full ? 1.25 : 1), a * 2 + i, 0, 3 + i * 5, b ? 3 : 1);
  }
}
function auras(dt, wat, heat, back, stone, rear) {
  const g = dt * 9;
  if (isBody()) { if (!fight) return; for (const p of players) if (p.on && p.pts && T - p.seen < .6 && !(fight.phase === 'round' && p.hp <= 0)) { const hy = p.c.y - p.S * .45; ring(p.c.x, hy, p.S * 1.02, p.S * .24, p.el, p.sup, wat, heat, back, stone, rear, g); if (p.prime > T) ring(p.c.x, p.c.y + p.S * .5, p.S * .85, p.S * .2, p.el, 1, wat, heat, back, stone, rear, g); } return; }
  // Hand play: both hands touch, then fly apart
  const s = solo, [a, b] = two; s.sup = Math.min(1, s.sup + dt / 22); if (s.sup >= 1 && !s.told) { s.told = true; sfx('full'); say('الخارقة واجدة: لصق يديك وفرقهم بالزربة', 4); }
  const right = a.on && a.side_ === 'R' ? a : b.on && b.side_ === 'R' ? b : a.on ? a : b, el = right.on ? right.el : elements.R;
  if (a.on && b.on) { const q = Math.hypot(a.tx - b.tx, a.ty - b.ty), size = (a.size + b.size) / 2; if (q < size * 1.5) { s.near += dt; if (s.near > .4 && s.sup >= 1) s.prime = T + 1.1; } else s.near = 0;
    if (s.prime > T && q > size * 3.2) { s.prime = 0; s.told = false; const A = R.aspect(), x = (a.tx + b.tx) / 2, y = (a.ty + b.ty) / 2; castSuper(Object.assign(s, { el, S: .18, c: { x, y }, dir: x < A / 2 ? 1 : -1 })); } }
  // First-time guidance for the ring, once the hands are found and no other hint is up
  if (source === 'camera' && maskNow && (a.on || b.on) && T > hintUntil && !run) {
    if (!spot && !s.far) { s.far = true; say('رجع اللور باش يبان جسمك، والعنصر غادي يدور بيك', 6); }
    else if (spot && !ringSeen) { ringSeen = true; try { localStorage.setItem('bend-ring', 1); } catch {} say('هاد الحلقة كتطوال بوحدها. ملي تكمل، توجد الضربة الخارقة', 6); }
  }
  if (spot && maskNow) ring(spot.x, spot.y, spot.r, spot.r * .2, el, s.sup, wat, heat, back, stone, rear, g);
}
// Where the player's chest is in hand play, from the cut-out alone.
function findSpot(m) {
  const { data, w, h } = m; let top = -1, n = 0, sx = 0; const count = y => { let c = 0, s = 0; for (let x = 0; x < w; x += 2) if (data[y * w + x] > 128) { c++; s += x; } return [c * 2, s * 2]; };
  for (let y = 0; y < h; y += 3) if (count(y)[0] > w * .05) { top = y; break; } if (top < 0) return null;
  const row = Math.min(h - 8, Math.round(top + (h - top) * .68)); for (let y = row - 6; y <= row + 6; y += 3) { const [c, s] = count(y); n += c; sx += s; } if (n < w * .3) return null;
  const A = R.aspect(), va = video.videoWidth / video.videoHeight, cx = va > A ? A / va : 1, cy = va > A ? 1 : va / A; let x = (sx / n / w - .5) / cx + .5; if (facing === 'user') x = 1 - x;
  const o = { x: x * A, y: Math.max(.3, .5 - (row / h - .5) / cy), r: clamp(n / 5 / w / cx * A * .62, .12, .42) }; if (!spot) return o; for (const k in o) o[k] = spot[k] + (o[k] - spot[k]) * .2; return o;
}

// ---------- life and wounds on the body ----------
function lives() {
  if (!isBody() || !fight || !['count', 'fight', 'round'].includes(fight.phase)) return [];
  return players.filter(p => p.on && p.pts && T - p.seen < .6).map(p => { const t = p.pts, foot = t[27].v > .4 ? Math.min(t[27].y, t[28].y) - .02 : p.c.y - p.S * 2.6; p.show = (p.show ?? 100) + (p.hp - (p.show ?? 100)) * .15; return [p.c.x, foot, t[0].y + p.S * .42, p.show / 100, ...rgb(ELS[p.el].c)]; });
}
function mark(p, d, x, y, el) { // small hits add up into one wound
  p.hurtSum = (p.hurtSum || 0) + d; if (p.hurtSum < 3.5 || !p.circles.length) return; const size = clamp(p.hurtSum / 14, .35, 1); p.hurtSum = 0;
  let k = 0, bd = 9; p.circles.forEach((c, i) => { const q = Math.hypot(c.x - x, c.y - y) - c.r; if (q < bd) { bd = q; k = i; } }); const c = p.circles[k], dx = x - c.x, dy = y - c.y, l = Math.hypot(dx, dy) || 1, m = Math.min(l, c.r * .5) / l;
  p.marks.push({ k, dx: dx * m / p.S, dy: dy * m / p.S, el, size, t: T, seed: rnd(99) }); if (p.marks.length > 14) p.marks.shift();
}
function drawMarks(p) {
  const H = fig.height, S = p.S * H;
  for (const m of p.marks) {
    const c = p.circles[m.k]; if (!c) continue; const age = T - m.t, x = (c.x + m.dx * p.S) * H, y = (1 - c.y - m.dy * p.S) * H, r = S * .30 * m.size * Math.min(1, age * 9 + .3), hot = Math.exp(-age * .5), rays = 7;
    const [glowC, core] = { fire: ['#ff6a1f', '#1a0d08'], water: ['#bdf3ff', '#dff9ff'], earth: ['#e0b070', '#2a1d12'], air: ['#f2fffb', '#f2fffb'] }[m.el], n = i => Math.abs(Math.sin(m.seed + i * 12.9898) * 43758.5453) % 1;
    fg.save(); fg.translate(x, y); fg.lineCap = 'round';
    if (m.el === 'fire' || m.el === 'earth') { fg.globalAlpha = .62; fg.fillStyle = core; fg.beginPath(); for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU, q = r * (.45 + .3 * n(i % 12)); fg[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } fg.fill(); }
    for (const [w, col, al] of [[S * .055, glowC, .35 + .5 * hot], [S * .02, m.el === 'fire' ? '#ffd36b' : m.el === 'earth' ? core : '#ffffff', .55 + .45 * hot]]) { fg.strokeStyle = col; fg.lineWidth = w; fg.globalAlpha = al; fg.beginPath();
      for (let i = 0; i < rays; i++) { const a = (i + n(i) * .7) / rays * TAU, q = r * (.65 + .55 * n(i + 20)), b = a + (n(i + 40) - .5) * .8; if (m.el === 'air') { fg.moveTo(-r * 1.1, (i - 3) * r * .28); fg.lineTo(r * (.6 + n(i) * .6), (i - 3) * r * .28 - r * .5); i += 1; continue; } fg.moveTo(Math.cos(a) * r * .12, Math.sin(a) * r * .12); fg.lineTo(Math.cos(b) * q * .55, Math.sin(b) * q * .55); fg.lineTo(Math.cos(a) * q, Math.sin(a) * q); if (n(i + 60) > .5) { fg.moveTo(Math.cos(b) * q * .55, Math.sin(b) * q * .55); fg.lineTo(Math.cos(a + .5) * q * .85, Math.sin(a + .5) * q * .85); } } fg.stroke(); }
    fg.restore();
  }
}
