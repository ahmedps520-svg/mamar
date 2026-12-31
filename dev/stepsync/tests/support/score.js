// Compare the taps a tracker reports with the moments the feet landed.
export function resize(src, w, h, W, H) {
  // Area average, close to what a browser does when it shrinks a video.
  const out = new Uint8Array(W * H);
  const sx = w / W,
    sy = h / H;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x0 = i * sx,
        x1 = x0 + sx,
        y0 = j * sy,
        y1 = Math.min(h, y0 + sy);
      let sum = 0,
        area = 0;
      for (let y = y0 | 0; y < y1; y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = x0 | 0; x < x1 && x < w; x++) {
          const a = wy * (Math.min(x + 1, x1) - Math.max(x, x0));
          sum += a * src[y * w + x];
          area += a;
        }
      }
      out[j * W + i] = sum / area + 0.5;
    }
  return out;
}
export function match(events, taps, early = 160, late = 220) {
  const used = new Set();
  let hits = 0,
    wrong = 0;
  const errors = [],
    missed = [];
  for (const e of events) {
    let best = -1;
    taps.forEach((t, i) => {
      const d = t.time - e.at;
      if (used.has(i) || t.lane !== e.lane || d < -early || d > late) return;
      if (best < 0 || Math.abs(d) < Math.abs(taps[best].time - e.at)) best = i;
    });
    if (best < 0) {
      missed.push(e);
      continue;
    }
    used.add(best);
    hits++;
    errors.push(taps[best].time - e.at);
  }
  taps.forEach((t, i) => {
    if (
      !used.has(i) &&
      events.some((e) => e.lane !== t.lane && Math.abs(e.at - t.time) < 160)
    )
      wrong++;
  });
  return {
    steps: events.length,
    hits,
    extra: taps.length - hits,
    wrong,
    errors,
    missed,
  };
}
export function spread(errors) {
  if (!errors.length) return { median: 0, spread: 0 };
  const s = errors.slice().sort((a, b) => a - b);
  const median = s[s.length >> 1];
  const off = s.map((e) => Math.abs(e - median)).sort((a, b) => a - b);
  return { median, spread: off[Math.floor(off.length * 0.9)] };
}
