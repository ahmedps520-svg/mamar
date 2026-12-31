// Sync: a small network that learned what a step looks like.
//
// The movement detector in motion.js adds up what moves on each side. Sync looks
// at how that movement behaves over the last third of a second: does it stay in
// one place, does it grow and fade like a foot, or does it flicker like noise?
// When it recognizes a step, the detector asks for less movement on that side.
// It never makes the detector ask for more, so it cannot swallow a step that
// would have counted without it.
//
// tools/sync trains it. Its knowledge is in sync.json.
export const FEATURES = 18; // numbers per side and moment
export const MOMENTS = 10;
export const SPACING = 33; // ms between two moments
const ln = (v) => Math.log1p(Math.max(0, v));
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

// Describe the movement on both sides of the line, seen from each foot.
export function describe(motion, sides, scale, previous) {
  const { map, divider, pose } = motion,
    { cols, cells } = map;
  const own = [0, 1].map(() => ({ sum: 0, top: 0, area: 0, kept: 0 }));
  cells.forEach((v, i) => {
    const s = own[+(((i % cols) + 0.5) / cols > divider)];
    s.sum += v;
    s.top = Math.max(s.top, v);
    if (v > 0.3) s.area++;
    // A foot is still in the same place a moment later. Noise is not.
    if (previous?.length === cells.length) s.kept += Math.min(v, previous[i]);
  });
  const [tx, ty, zoom, turn, gain, light] = pose;
  const shared = [
    ln(scale * Math.hypot(tx, ty)),
    ln(40 * scale * Math.abs(zoom)),
    ln(40 * scale * Math.abs(turn)),
    ln(5 * Math.abs(gain) + Math.abs(light) / 10),
  ];
  return [0, 1].map((i) => {
    const s = motion.sides[i],
      o = 1 - i,
      side = sides[i];
    return [
      ln(scale * side.all),
      ln(scale * side.level),
      ln(s.level),
      ln(scale * own[i].sum),
      own[i].top,
      ln(own[i].area),
      own[i].sum > 0.05 ? own[i].kept / own[i].sum : 0,
      clamp(s.calm, 0, 2),
      side.all > 0.2
        ? clamp(4 * (i ? 1 : -1) * (side.x / side.all - divider), -1, 3)
        : 0,
      side.all > 0.2 ? 2 * (side.y / side.all) - 1 : 0,
      ln(scale * sides[o].all),
      ln(scale * sides[o].level),
      ln(motion.sides[o].level),
      own[o].top,
      ...shared,
    ];
  });
}

export class Sync {
  // `model` holds the mean and scale of every feature and the layers, each
  // { w: rows of weights, b: one offset per output }.
  constructor(model) {
    this.model = model;
    this.reset();
  }
  reset() {
    this.past = [];
    this.cells = null;
    this.sure = [0, 0];
  }
  // How sure it is, from 0 to 1, that each foot is making a step right now.
  update(motion, sides, scale, time) {
    const seen = describe(motion, sides, scale, this.cells);
    this.cells = motion.map.cells;
    this.past.push({ time, seen });
    const reach = MOMENTS * SPACING + 60;
    this.past = this.past.filter((p) => time - p.time <= reach);
    return (this.sure = [0, 1].map((i) => this.judge(this.window(i, time))));
  }
  // The same distance between two moments, whatever the camera's frame rate.
  window(side, time) {
    const { past } = this,
      out = new Float32Array(MOMENTS * FEATURES);
    for (let m = 0; m < MOMENTS; m++) {
      const at = time - m * SPACING;
      let i = past.length - 1;
      while (i > 0 && past[i].time > at) i--;
      const a = past[i],
        b = past[i + 1] || a;
      const k = b === a ? 0 : clamp((at - a.time) / (b.time - a.time), 0, 1);
      for (let f = 0; f < FEATURES; f++)
        out[m * FEATURES + f] = a.seen[side][f] * (1 - k) + b.seen[side][f] * k;
    }
    return out;
  }
  judge(input) {
    const { mean, scale, layers } = this.model;
    let x = Array.from(
      input,
      (v, i) => (v - mean[i % FEATURES]) * scale[i % FEATURES],
    );
    layers.forEach(({ w, b }, n) => {
      const last = n === layers.length - 1;
      x = w.map((row, r) => {
        let sum = b[r];
        for (let i = 0; i < row.length; i++) sum += row[i] * x[i];
        return last ? sum : Math.max(0, sum);
      });
    });
    return 1 / (1 + Math.exp(-x[0]));
  }
}
