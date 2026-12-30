// Every sound is synthesised here into AudioBuffers: no files, no network.
const Sound = (() => {
  let ac, out, verb, bank = {}, loops = {}, mus, on = true; const last = {};
  const TAU = Math.PI * 2, SR = 32000, rn = () => Math.random() * 2 - 1;
  // State-variable filter over a source; fc(t) in Hz, mode 'l' | 'b' | 'h'.
  function filt(src, fc, q, mode) {
    let lo = 0, ba = 0; const o = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) { const f = 2 * Math.sin(Math.PI * Math.min(5200, fc(i / SR)) / SR), hi = src[i] - lo - ba / q; ba += f * hi; lo += f * ba; o[i] = mode === 'l' ? lo : mode === 'b' ? ba : hi; }
    return o;
  }
  const make = (len, fn) => { const a = new Float32Array(len * SR | 0); for (let i = 0; i < a.length; i++) a[i] = fn(i / SR, i); return a; };
  const noise = len => make(len, rn), exp = (t, k) => Math.exp(-t * k), rise = (t, a) => Math.min(1, t / a);
  const mix = (...l) => { const n = Math.max(...l.map(x => x[0].length)), o = new Float32Array(n); for (const [a, g, at = 0] of l) { const s = at * SR | 0; for (let i = 0; i < a.length && i + s < n; i++) o[i + s] += a[i] * g; } return o; };
  const env = (a, f) => { for (let i = 0; i < a.length; i++) a[i] *= f(i / SR); return a; };
  const norm = (a, p = .9) => { let m = 1e-6; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] / m * 1.3) / Math.tanh(1.3) * p; return a; };
  const sweep = (len, f0, f1, k, d) => { let p = 0; return make(len, t => { p += (f1 + (f0 - f1) * exp(t, k)) / SR; return Math.sin(p * TAU) * exp(t, d); }); };
  // Random short resonant grains: bubbles, crackle, gravel, ice shards.
  function grains(len, n, f0, f1, d0, d1, amp, up = 0) {
    const a = new Float32Array(len * SR | 0);
    for (let k = 0; k < n; k++) { const s = Math.random() * a.length | 0, f = f0 * (f1 / f0) ** Math.random(), d = d0 + Math.random() * (d1 - d0), g = Math.random() ** 2 * amp(s / SR); let p = Math.random();
      for (let i = 0; i < d * 5 * SR && s + i < a.length; i++) { const t = i / SR; p += f * (1 + up * t / d) / SR; a[s + i] += Math.sin(p * TAU) * exp(t, 1 / d) * g; } }
    return a;
  }
  const loopable = (a, x = .4) => { const n = x * SR | 0, o = a.slice(0, a.length - n); for (let i = 0; i < n; i++) { const k = i / n; o[i] = a[i] * Math.sqrt(k) + a[a.length - n + i] * Math.sqrt(1 - k); } return o; };
  const taiko = (f, d) => mix([sweep(.9, f * 2.1, f, 38, d), 1], [env(filt(noise(.12), () => 900, 1, 'l'), t => exp(t, 55)), .55]);
  const whoosh = (len, f0, f1, q, peak) => env(filt(noise(len), t => f0 + (f1 - f0) * Math.sin(Math.min(1, t / len) * Math.PI), q, 'b'), t => Math.sin(Math.min(1, (t / len) ** peak) * Math.PI) ** 1.6);
  const pluck = (f, len) => { const n = SR / f | 0, b = Array.from({ length: n }, rn); let i = 0; return make(len, () => { const v = b[i], j = (i + 1) % n; b[i] = (v + b[j]) * .4975; i = j; return v; }); };

  const RECIPES = {
    whoosh: () => mix([whoosh(.8, 180, 1500, 1.1, .6), 1], [env(filt(noise(.8), () => 240, .8, 'l'), t => rise(t, .05) * exp(t, 4)), 1.4], [grains(.8, 60, 900, 3500, .001, .004, () => .8), .5]),
    boom: () => mix([sweep(1.3, 170, 38, 16, 4), 1.2], [env(filt(noise(1.3), t => 160 + 3600 * exp(t, 9), .8, 'l'), t => rise(t, .003) * exp(t, 4.5)), 1.5], [grains(1.3, 70, 500, 3000, .001, .005, t => exp(t, 3)), .5]),
    throwWater: () => mix([whoosh(.6, 300, 1900, 1.6, .7), .8], [grains(.9, 90, 380, 1700, .008, .03, t => rise(t, .1) * exp(t, 3), .5), .7]),
    splash: () => mix([env(filt(noise(1), t => 700 + 3400 * exp(t, 7), .8, 'l'), t => rise(t, .008) * exp(t, 6)), 1], [grains(1, 130, 420, 2200, .006, .028, t => exp(t, 3.2), .6), .8], [sweep(1, 150, 60, 20, 12), .5]),
    hiss: () => mix([env(filt(noise(1.2), t => 2600 + 1800 * exp(t, 3), .7, 'h'), t => rise(t, .02) * exp(t, 3.6)), .7], [grains(1.2, 160, 2200, 6500, .0008, .003, t => exp(t, 2.6)), .8]),
    gust: () => mix([whoosh(.9, 260, 1150, 3.2, .55), 1], [whoosh(.9, 500, 2300, 4, .7), .45], [env(filt(noise(.9), () => 300, .8, 'l'), t => rise(t, .06) * exp(t, 5)), 1]),
    throwEarth: () => mix([whoosh(.7, 110, 520, 1.2, .6), 1.1], [grains(.7, 60, 160, 900, .003, .012, t => exp(t, 3)), .8]),
    thud: () => mix([sweep(.5, 150, 48, 30, 11), 1.2], [env(filt(noise(.4), () => 480, .8, 'l'), t => exp(t, 22)), 1], [grains(.5, 22, 300, 1300, .002, .007, t => exp(t, 7)), .5]),
    crack: () => mix([env(filt(noise(.9), t => 500 + 4200 * exp(t, 26), .8, 'l'), t => exp(t, 13)), 1.2], [grains(1, 90, 260, 1900, .003, .012, t => exp(t, 3.6)), 1], [sweep(.6, 170, 55, 24, 9), .8]),
    ice: () => mix([grains(1.1, 110, 1900, 7200, .008, .05, t => exp(t, 4.5)), 1], [env(filt(noise(.3), () => 3800, .7, 'h'), t => exp(t, 26)), .6]),
    wallEarth: () => mix([env(filt(noise(1.5), t => 90 + 160 * t, 1, 'l'), t => rise(t, .1) * exp(Math.max(0, t - .7), 6)), 3], [grains(1.5, 170, 110, 900, .004, .018, t => rise(t, .2) * exp(Math.max(0, t - .7), 5)), 1], [taiko(46, 6), 1, .62]),
    wallWater: () => mix([grains(1.4, 230, 1400, 6500, .003, .022, t => rise(t, .5) * exp(Math.max(0, t - .7), 5), .3), 1], [whoosh(1.1, 500, 3600, 2.4, .9), .5], [grains(1.4, 9, 2100, 4400, .12, .3, t => t > .5 ? .6 : .1), .5]),
    wallFire: () => mix([whoosh(1.2, 130, 1250, .9, .6), 1], [env(filt(noise(1.3), () => 200, .8, 'l'), t => rise(t, .15) * exp(t, 2.4)), 2], [grains(1.3, 110, 900, 3800, .0008, .004, () => .8), .6]),
    wallAir: () => mix([whoosh(1.3, 240, 1700, 5, .8), 1], [whoosh(1.3, 420, 2600, 6, .6), .6], [env(filt(noise(1.3), () => 260, .8, 'l'), t => Math.sin(Math.min(1, t / 1.3) * Math.PI)), .9]),
    hit: () => mix([sweep(.4, 230, 62, 42, 15), 1.3], [env(filt(noise(.2), t => 500 + 2600 * exp(t, 50), .9, 'l'), t => exp(t, 32)), 1.4]),
    charge: () => { let p = 0; return env(make(1.5, t => { p += (90 + 260 * (t / 1.5) ** 2) / SR; return Math.sin(p * TAU) * .5 + Math.sin(p * 3 * TAU) * .18 + Math.sin(p * 2.01 * TAU) * .25; }), t => (t / 1.5) * Math.min(1, (1.5 - t) * 12) * (.8 + .2 * Math.sin(t * 60 * (1 + t)))); },
    tick: () => mix([sweep(.3, 1150, 720, 60, 30), .9], [taiko(130, 16), .5]),
    gong: () => { const f = 92, ps = [[1, 1, 1], [1.48, .7, 1.3], [2.09, .6, 1.6], [2.56, .5, 2], [3.39, .45, 2.6], [4.08, .35, 3.3], [5.2, .25, 4.2], [6.63, .18, 5.5]]; return mix([make(3.4, t => ps.reduce((s, [r, a, d]) => s + Math.sin(TAU * f * r * t * (1 + .004 * exp(t, 3))) * a * exp(t, d * .8) * rise(t, .004 + (r - 1) * .02), 0)), 1], [taiko(62, 6), 1.6]); },
    super_water: () => mix([env(filt(noise(3), t => 180 + 900 * Math.sin(Math.min(1, t / 2.6) * Math.PI), .8, 'l'), t => rise(t, 1) * exp(Math.max(0, t - 1.5), 2)), 2.2], [grains(3, 420, 350, 2400, .006, .03, t => rise(t, .9) * exp(Math.max(0, t - 1.6), 2), .6), .9], [taiko(42, 3), 1.6]),
    super_fire: () => mix([(() => { let p = 0; return env(make(2.6, t => { p += (62 + 40 * Math.sin(t * 2.4) + 9 * Math.sin(t * 47)) / SR; const q = p * TAU; return Math.sin(q) + .6 * Math.sin(2.02 * q) + .5 * Math.sin(3.1 * q) + .35 * Math.sin(5.3 * q + Math.sin(q * .5) * 2); }), t => rise(t, .15) * exp(Math.max(0, t - 1), 2.4)); })(), .7], [env(filt(noise(2.6), t => 260 + 1500 * Math.sin(Math.min(1, t / 2.4) * Math.PI), .9, 'l'), t => rise(t, .2) * exp(Math.max(0, t - 1.2), 2)), 1.8], [RECIPES.boom(), .8]),
    super_earth: () => mix([env(filt(noise(2.6), t => 70 + 40 * Math.sin(t * 21), 1, 'l'), t => rise(t, .1) * exp(Math.max(0, t - 1.4), 2.6)), 4], [grains(2.6, 330, 90, 800, .004, .02, t => rise(t, .1) * exp(Math.max(0, t - 1.3), 2)), 1], ...[0, .22, .44, .66, .88, 1.1].map(at => [taiko(44, 6), 1, at])),
    super_air: () => mix([env(filt(noise(2.8), t => 420 + 900 * (t / 2.8) + 240 * Math.sin(t * 9), 6, 'b'), t => rise(t, .5) * exp(Math.max(0, t - 1.8), 2.4)), 1.2], [env(filt(noise(2.8), t => 950 + 1300 * (t / 2.8) + 420 * Math.sin(t * 9 + 1), 7, 'b'), t => rise(t, .5) * exp(Math.max(0, t - 1.8), 2.4)), .6], [env(filt(noise(2.8), () => 210, .8, 'l'), t => rise(t, .4) * exp(Math.max(0, t - 1.8), 2)), 1.6]),
    full: () => mix([pluck(293.7, 1), .8], [pluck(440, 1), .8, .07], [pluck(587.3, 1.2), .9, .14], [RECIPES.point(), .5, .14]),
    ko: () => mix([RECIPES.gong(), 1], [RECIPES.boom(), .8]),
    point: () => mix([make(.6, t => (Math.sin(TAU * 880 * t) + .4 * Math.sin(TAU * 2640 * t) * exp(t, 12)) * exp(t, 9)), .8], [make(.5, t => (Math.sin(TAU * 1318 * t) + .4 * Math.sin(TAU * 3954 * t) * exp(t, 12)) * exp(t, 8)), .8, .09]),
    win: () => mix([new Float32Array(3 * SR), 0], ...[[293, 0], [349, .16], [440, .32], [587, .52], [440, .52], [293, .52]].map(([f, at]) => [pluck(f, 2), .7, at]), [taiko(62, 5), 1, 0], [taiko(62, 5), 1, .32], [taiko(50, 4), 1.4, .52], [RECIPES.gong(), .5, .52]),
    // Ambience loops
    L_water: () => loopable(mix([filt(noise(3.4), t => 700 + 260 * Math.sin(t * 5) + 160 * Math.sin(t * 11.3), 1.6, 'b'), .7], [grains(3.4, 230, 350, 1500, .008, .035, () => .8, .6), .8])),
    L_fire: () => loopable(mix([filt(noise(3.4), t => 230 + 90 * Math.sin(t * 7) + 60 * Math.sin(t * 17.7), .9, 'l'), 2.4], [filt(noise(3.4), () => 1300, 1, 'b'), .22], [grains(3.4, 260, 900, 4200, .0006, .004, () => 1), .8])),
    L_earth: () => loopable(mix([filt(noise(3.4), t => 95 + 30 * Math.sin(t * 6), 1, 'l'), 3], [grains(3.4, 240, 130, 900, .003, .014, () => 1), .8])),
    L_air: () => loopable(mix([filt(noise(3.4), t => 620 + 260 * Math.sin(t * 1.9 * 1.05) + 90 * Math.sin(t * 5.1), 5, 'b'), 1], [filt(noise(3.4), t => 1250 + 420 * Math.sin(t * 2.7), 6, 'b'), .4], [filt(noise(3.4), () => 260, .8, 'l'), 1])),
    // Eight bars of war drums with a low drone and a pentatonic lute line
    MUSIC: () => {
      const b = 60 / 104, bars = 8, len = bars * 4 * b, o = new Float32Array(len * SR | 0), add = (a, g, beat) => { const s = beat * b * SR | 0; for (let i = 0; i < a.length; i++) o[(s + i) % o.length] += a[i] * g; };
      const lo = taiko(54, 5), mid = taiko(92, 9), rim = env(filt(noise(.06), () => 2300, 2, 'b'), t => exp(t, 70)), scale = [146.8, 174.6, 196, 220, 261.6, 293.7];
      const A = 'X..xX.x.X..xx.xx', B = 'X.xxX.x.XxxxXxXx', tune = [[0, 0], [1.5, 2], [2, 3], [4, 5], [5.5, 4], [6, 3], [8, 2], [9.5, 3], [10, 0], [12, 1], [13, 2], [14, 0]];
      for (let r = 0; r < bars; r++) { const pat = r % 4 === 3 ? B : A; [...pat].forEach((c, i) => { if (c === 'X') add(lo, .9, r * 4 + i / 4); if (c === 'x') add(mid, .42, r * 4 + i / 4); if (i % 2 === 0) add(rim, .16, r * 4 + i / 4); }); }
      for (const h of [0, 16]) for (const [at, n] of tune) add(pluck(scale[n], 1.4), h ? .2 : .13, h + at);
      for (let i = 0; i < o.length; i++) { const t = i / SR, w = Math.round(73.4 * len) / len; o[i] += (Math.sin(TAU * w * t) * .10 + Math.sin(TAU * Math.round(110 * len) / len * t) * .05) * (1 + .3 * Math.sin(TAU * t / len * 8)); }
      return o; }
  };
  function buffer(a) { const b = ac.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); return b; }
  function start() { // call from a click
    if (ac) { ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; out = ac.createGain(); out.connect(comp).connect(ac.destination);
    verb = ac.createConvolver(); const ir = ac.createBuffer(2, ac.sampleRate * 1.3, ac.sampleRate); for (const c of [0, 1]) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = rn() * Math.exp(-i / ac.sampleRate * 4.5); } verb.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = .13; verb.connect(wet).connect(out);
    const names = Object.keys(RECIPES); (function next() { const k = names.shift(); if (!k) return; bank[k] = buffer(norm(RECIPES[k]())); if (k.startsWith('L_')) loop(k); if (k === 'MUSIC') { loop(k); if (mus) music(mus); } setTimeout(next, 0); })();
  }
  function loop(k) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = bank[k]; s.loop = true; g.gain.value = 0; s.connect(g).connect(out); s.start(); loops[k] = g; }
  const VOL = { hiss: .28, splash: .5, tick: .5, point: .45, thud: .7, charge: .35, gong: .7, throwWater: .6, ice: .5 }, GAP = { hiss: .22, splash: .12, thud: .07, crack: .08, hit: .1, ice: .1 };
  function play(k, { pan = 0, vol = 1 } = {}) {
    if (!ac || !on || !bank[k] || ac.currentTime - (last[k] ?? -9) < (GAP[k] ?? .06)) return; last[k] = ac.currentTime;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = bank[k]; s.playbackRate.value = /gong|win|ko|point|tick/.test(k) ? 1 : .9 + Math.random() * .22; g.gain.value = (VOL[k] ?? .75) * vol; s.connect(g);
    let end = g; if (ac.createStereoPanner) { end = ac.createStereoPanner(); end.pan.value = Math.max(-.85, Math.min(.85, pan)); g.connect(end); } end.connect(out); end.connect(verb); s.start();
  }
  const amb = (el, v) => loops['L_' + el]?.gain.setTargetAtTime(on ? Math.min(.55, v * .34) : 0, ac.currentTime, .09);
  const music = v => { mus = v; loops.MUSIC?.gain.setTargetAtTime(on ? v : 0, ac.currentTime, .4); };
  return { start, play, amb, music, toggle() { on = !on; music(mus || 0); return on; }, RECIPES, SR };
})();
