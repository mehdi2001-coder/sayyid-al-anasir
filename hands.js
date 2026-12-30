// Camera + MediaPipe hand tracking. detect() gives hands in world units (y up, x 0..aspect).
const Hands = (() => {
  const FILES = { wasm: ['mp/vision_wasm.wasm', 11153617], hand: ['mp/hand_landmarker.task', 7819105], pose: ['mp/pose_landmarker_lite.task', 5777746] };
  let seg, segCv, segG, maskPrev; const markers = {}; let set, lib, stream, last = -1, stamp = 0;

  async function grab(path, onBytes) {
    const r = await fetch(path); if (!r.ok) throw Error(path + ' ' + r.status);
    if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); onBytes(b.length); return b; }
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }

  // kind: 'hand' (close up, two hands) or 'pose' (full body, two people)
  async function load(kind, progress) {
    if (markers[kind]) return;
    const total = (set ? 0 : FILES.wasm[1]) + FILES[kind][1]; let got = 0; const add = n => progress(Math.min(1, (got += n) / total));
    const [model, wasm] = await Promise.all([grab(FILES[kind][0], add), set ? null : grab(FILES.wasm[0], add), lib || import('./mp/vision_bundle.js').then(m => lib = m)]);
    if (!set) {
      let wasmBinaryPath = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
      try { await fetch(wasmBinaryPath); } catch { wasmBinaryPath = new URL(FILES.wasm[0], document.baseURI).href; }
      set = { wasmLoaderPath: new URL('mp/vision_wasm.js', document.baseURI).href, wasmBinaryPath };
    }
    const make = delegate => { const o = { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO' };
      return kind === 'hand' ? lib.HandLandmarker.createFromOptions(set, { ...o, numHands: 2, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .4 })
        : lib.PoseLandmarker.createFromOptions(set, { ...o, numPoses: 2, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 }); };
    try { markers[kind] = await make('GPU'); } catch (e) { console.warn('GPU delegate failed, using CPU', e); markers[kind] = await make('CPU'); }
  }

  async function open(video, facing) {
    close();
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    video.srcObject = stream; await video.play();
  }
  function close() { stream?.getTracks().forEach(t => t.stop()); stream = null; last = -1; }

  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // Turns 21 landmarks into what the game needs.
  function read(lm, hand) {
    const palm = [0, 5, 9, 13, 17].reduce((s, i) => ({ x: s.x + lm[i].x / 5, y: s.y + lm[i].y / 5 }), { x: 0, y: 0 });
    const size = Math.max(d(lm[0], lm[9]), d(lm[5], lm[17]) * 1.25, .03);
    const ext = [[8, 6, 5], [12, 10, 9], [16, 14, 13], [20, 18, 17]].map(([tip, pip, mcp]) => d(lm[tip], lm[0]) / Math.max(d(lm[pip], lm[0]), .01));
    const up = ext.map(e => e > 1.08), n = up.filter(Boolean).length;
    const reach = d(lm[8], lm[5]) / size;
    const dir = { x: lm[8].x - lm[5].x, y: lm[8].y - lm[5].y }, l = Math.hypot(dir.x, dir.y) || 1;
    const side = Math.abs(lm[9].x - lm[0].x) / Math.max(d(lm[0], lm[9]), .01);
    return { hand, x: palm.x, y: palm.y, size, side,
      pose: up[0] && !up[1] && !up[2] && !up[3] && reach > .5 ? 'point' : n >= 2 ? 'open' : n === 0 ? 'fist' : '',
      tip: lm[8], dir: { x: dir.x / l, y: dir.y / l }, tips: [4, 8, 12, 16, 20].map(i => lm[i]) };
  }
  // Cuts the people out of the picture, so elements can pass behind them. Small input keeps it quick on phones.
  const MW = 256, MH = 144;
  async function loadMask() {
    if (seg || !set) return; const model = await grab('mp/selfie_segmenter.tflite', () => {});
    segCv = document.createElement('canvas'); segCv.width = MW; segCv.height = MH; segG = segCv.getContext('2d', { willReadFrequently: true });
    seg = await lib.ImageSegmenter.createFromOptions(set, { baseOptions: { modelAssetBuffer: model, delegate: 'CPU' }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
  }
  // Returns { data, w, h } with 0..255 per pixel in camera orientation, or null.
  function mask(video) {
    if (!seg || video.readyState < 2) return null;
    segG.drawImage(video, 0, 0, MW, MH); let out = null; stamp = Math.max(stamp + 1, performance.now());
    seg.segmentForVideo(segCv, stamp, res => { const m = res.confidenceMasks[0], a = m.getAsFloat32Array(); out = maskPrev && maskPrev.length === a.length ? maskPrev : (maskPrev = new Uint8Array(a.length)); for (let i = 0; i < a.length; i++) out[i] = out[i] * .3 + a[i] * 178.5; });
    return out && { data: out, w: MW, h: MH };
  }
  // Runs a tracker on the newest video frame; null = no new frame. Points come back in world units.
  function track(kind, video, asp, mirror) {
    const m = markers[kind]; if (!m || video.readyState < 2 || video.currentTime === last) return null;
    last = video.currentTime; stamp = Math.max(stamp + 1, performance.now());
    const res = m.detectForVideo(video, stamp), va = video.videoWidth / video.videoHeight, cx = va > asp ? asp / va : 1, cy = va > asp ? 1 : va / asp;
    return { res, pts: res.landmarks.map(l => l.map(p => { let x = (p.x - .5) / cx + .5; if (mirror) x = 1 - x; return { x: x * asp, y: .5 - (p.y - .5) / cy, v: p.visibility ?? 1 }; })) };
  }
  function detect(...a) { // the raw, unmirrored frame gives the person's own side
    const t = track('hand', ...a); return t && t.pts.map((l, i) => read(l, t.res.handedness[i]?.[0]?.categoryName === 'Left' ? 'L' : 'R'));
  }
  const detectBodies = (...a) => track('pose', ...a)?.pts ?? null;
  return { load, open, close, detect, detectBodies, loadMask, mask };
})();
