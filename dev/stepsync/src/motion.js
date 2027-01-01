// Notices movement on the left and right side of the camera picture.
//
// Nothing here knows what a foot looks like. Every frame is compared with the
// picture from a tenth of a second ago. The movement of the phone itself is
// taken out first. What still changed must have moved on its own, and the side
// it happened on tells which foot it was. Any kind of step works: a toe tap, a
// stomp, a slide or a whole leg.
export const WIDTH = 160;
const BACK = 100; // ms between the two pictures that are compared
const CELL = 8; // pixels of the half-size picture
const EASE = 0.75; // how much less movement a step needs that Sync recognized
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

// Average 2 x 2 camera pixels into one grey pixel, which also removes noise.
export function grayscale(rgba) {
  const row = 8 * WIDTH,
    height = (rgba.length / row) >> 1,
    out = new Float32Array(WIDTH * height);
  for (let i = 0; i < out.length; i++) {
    const a = 2 * row * ((i / WIDTH) | 0) + 8 * (i % WIDTH);
    let sum = 0;
    for (const p of [a, a + 4, a + row, a + row + 4])
      sum += rgba[p] + 2 * rgba[p + 1] + rgba[p + 2];
    out[i] = sum / 16;
  }
  return out;
}

// The picture at half and quarter size, slightly blurred, with its slopes.
function layers(gray) {
  let w = WIDTH,
    h = gray.length / WIDTH,
    data = gray;
  return [0, 1].map(() => {
    const W = w >> 1,
      H = h >> 1,
      small = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = 2 * y * w + 2 * x;
        small[y * W + x] =
          (data[i] + data[i + 1] + data[i + w] + data[i + w + 1]) / 4;
      }
    [w, h, data] = [W, H, small];
    const soft = new Float32Array(small),
      gx = new Float32Array(W * H),
      gy = new Float32Array(W * H);
    const inside = (each) => {
      for (let y = 1; y < H - 1; y++)
        for (let i = y * W + 1; i < y * W + W - 1; i++) each(i);
    };
    inside((i) => {
      const d = small;
      soft[i] =
        (4 * d[i] +
          2 * (d[i - 1] + d[i + 1] + d[i - W] + d[i + W]) +
          (d[i - W - 1] + d[i - W + 1] + d[i + W - 1] + d[i + W + 1])) /
        16;
    });
    inside((i) => {
      gx[i] = (soft[i + 1] - soft[i - 1]) / 2;
      gy[i] = (soft[i + W] - soft[i - W]) / 2;
    });
    return { w: W, h: H, data: soft, gx, gy };
  });
}

function solve(A, b, n) {
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++)
      if (Math.abs(A[r * n + i]) > Math.abs(A[p * n + i])) p = r;
    if (Math.abs(A[p * n + i]) < 1e-9) return false;
    if (p !== i) {
      for (let c = 0; c < n; c++)
        [A[i * n + c], A[p * n + c]] = [A[p * n + c], A[i * n + c]];
      [b[i], b[p]] = [b[p], b[i]];
    }
    for (let r = i + 1; r < n; r++) {
      const f = A[r * n + i] / A[i * n + i];
      for (let c = i; c < n; c++) A[r * n + c] -= f * A[i * n + c];
      b[r] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let c = i + 1; c < n; c++) b[i] -= A[i * n + c] * b[c];
    b[i] /= A[i * n + i];
  }
  return true;
}

// How the phone moved between two pictures: shift, zoom and turn, plus a
// change in brightness. Whatever moves differently gets little say.
const N = 6;
const A = new Float64Array(N * N),
  B = new Float64Array(N),
  J = new Float64Array(N),
  UNIT = [1, 1, 0.05, 0.05, 0.02, 1],
  MOST = [3, 3, 0.05, 0.05, 0.2, 30],
  // A gentle pull towards no change keeps a blank floor stable.
  PULL = [0.01, 0.01, 0.4, 0.4, 0.4, 0.02];
function fit(old, now, start, rounds, reach) {
  const { w, h, data, gx, gy } = old;
  const d = now.data,
    cx = (w - 1) / 2,
    cy = (h - 1) / 2,
    step = w > 60 ? 2 : 1,
    pose = start.slice();
  for (let round = 0; round < rounds; round++) {
    A.fill(0);
    B.fill(0);
    // Start tolerant, then listen only to what agrees with the rest.
    const strict = reach * Math.max(0.35, 1 - round * 0.22);
    const [tx, ty, zoom, turn, gain, light] = pose;
    for (let y = 2; y < h - 2; y += step)
      for (let x = 2; x < w - 2; x += step) {
        const i = y * w + x,
          sx = gx[i],
          sy = gy[i],
          slope = Math.sqrt(sx * sx + sy * sy);
        if (slope < 0.6) continue;
        const u = x - cx,
          v = y - cy,
          X = x + tx + zoom * u - turn * v,
          Y = y + ty + zoom * v + turn * u;
        if (!(X >= 1 && Y >= 1 && X < w - 2 && Y < h - 2)) continue;
        const k = (Y | 0) * w + (X | 0),
          fx = X % 1,
          fy = Y % 1;
        const value =
          (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fy) +
          (d[k + w] * (1 - fx) + d[k + w + 1] * fx) * fy;
        const error = value - data[i] * (1 + gain) - light;
        // In pixels of movement, so the bold edge of a trouser leg counts no
        // more than a faint line on the floor.
        const size = slope + 2.5,
          off = error / size / strict,
          keep = 1 / (1 + off * off) ** 2 / (size * size);
        J[0] = sx;
        J[1] = sy;
        J[2] = (sx * u + sy * v) * UNIT[2];
        J[3] = (sy * u - sx * v) * UNIT[3];
        J[4] = -data[i] * UNIT[4];
        J[5] = -1;
        for (let a = 0; a < N; a++) {
          const g = keep * J[a];
          B[a] -= g * error;
          for (let c = a; c < N; c++) A[a * N + c] += g * J[c];
        }
      }
    for (let a = 0; a < N; a++) {
      A[a * N + a] += PULL[a];
      for (let c = 0; c < a; c++) A[a * N + c] = A[c * N + a];
    }
    if (!solve(A, B, N)) break;
    for (let a = 0; a < N; a++)
      pose[a] += clamp(B[a] * UNIT[a], -MOST[a], MOST[a]);
    if (Math.abs(B[0]) + Math.abs(B[1]) < 0.02) break;
  }
  return pose;
}
function align(old, now) {
  const [x, y, ...rest] = fit(old[1], now[1], [0, 0, 0, 0, 0, 0], 7, 1.4);
  return fit(old[0], now[0], [2 * x, 2 * y, ...rest], 5, 1.1);
}

// How far each patch of the picture moved on its own, in pixels.
const spread = new Uint32Array(64);
function changes([a], [b], [tx, ty, zoom, turn, gain, light]) {
  const { w, h } = a;
  const cols = (w / CELL) | 0,
    rows = (h / CELL) | 0,
    cells = new Float32Array(cols * rows),
    cx = (w - 1) / 2,
    cy = (h - 1) / 2,
    error = new Float32Array(w * h).fill(-1),
    slope = new Float32Array(w * h);
  spread.fill(0);
  let count = 0;
  for (let y = 0; y < rows * CELL; y++)
    for (let x = 0; x < cols * CELL; x++) {
      const u = x - cx,
        v = y - cy,
        X = x + tx + zoom * u - turn * v,
        Y = y + ty + zoom * v + turn * u;
      if (!(X >= 1 && Y >= 1 && X < w - 2 && Y < h - 2)) continue;
      const k = (Y | 0) * w + (X | 0),
        i = y * w + x,
        fx = X % 1,
        fy = Y % 1,
        d = b.data;
      const value =
        (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fy) +
        (d[k + w] * (1 - fx) + d[k + w + 1] * fx) * fy;
      error[i] = Math.abs(value - a.data[i] * (1 + gain) - light);
      slope[i] = Math.sqrt(
        Math.max(
          a.gx[i] * a.gx[i] + a.gy[i] * a.gy[i],
          b.gx[k] * b.gx[k] + b.gy[k] * b.gy[k],
        ),
      );
      spread[Math.min(63, (error[i] * 16) | 0)]++;
      count++;
    }
  // Most of the picture stands still. What differs there is camera noise.
  let half = 0,
    seen = 0;
  while (half < 63 && (seen += spread[half]) < count / 2) half++;
  const noise = clamp((2.5 * (half + 1)) / 16, 0.4, 1.6);
  for (let cell = 0; cell < cells.length; cell++) {
    const start = ((cell / cols) | 0) * CELL * w + (cell % cols) * CELL;
    let diff = 0,
      edge = 0,
      n = 0;
    for (let y = 0; y < CELL; y++)
      for (let i = start + y * w; i < start + y * w + CELL; i++) {
        if (error[i] < 0) continue;
        diff += Math.max(0, error[i] - noise);
        edge += slope[i];
        n++;
      }
    if (n > (CELL * CELL) / 3)
      cells[cell] = Math.min(3, diff / (edge + 2.2 * n));
  }
  return { cols, rows, cells };
}

// Where the two feet are, learned from where single feet moved. The phone
// drifts in the hand, so the line between left and right has to follow.
const BINS = 24;
class Middle {
  constructor() {
    this.bins = new Float64Array(BINS);
  }
  // Takes the center of one movement and returns the middle between both feet,
  // or null while only one of them has moved.
  add(x, weight) {
    this.bins.forEach((v, i) => (this.bins[i] = v * 0.985));
    this.bins[clamp((x * BINS) | 0, 0, BINS - 1)] += weight;
    let all = 0,
      sum = 0;
    this.bins.forEach((v, i) => {
      all += v;
      sum += v * (i + 0.5);
    });
    let left = 0,
      leftSum = 0,
      best = 0,
      middle = null;
    for (let i = 0; i < BINS - 1; i++) {
      left += this.bins[i];
      leftSum += this.bins[i] * (i + 0.5);
      const right = all - left;
      if (left < 0.12 * all || right < 0.12 * all || all < 2) continue;
      const a = leftSum / left,
        b = (sum - leftSum) / right,
        score = left * right * (b - a) ** 2;
      if (score <= best) continue;
      best = score;
      // One foot also wanders a little. Two feet are further apart.
      middle = (b - a) / BINS > 0.16 ? (a + b) / 2 / BINS : null;
    }
    return middle;
  }
}

export class Motion {
  // `sync` may recognize steps that are too small for the plain rules.
  constructor(sensitivity = "normal", sync = null) {
    this.sync = sync;
    this.divider = 0.5;
    this.auto = true; // let the divider follow the feet
    this.both = false; // the song asks for a step with both feet right now
    this.setSensitivity(sensitivity);
    this.reset();
  }
  setSensitivity(sensitivity) {
    this.limit = { low: 2, normal: 1, high: 0.55 }[sensitivity];
  }
  reset() {
    this.past = [];
    this.quietUntil = -Infinity;
    this.dark = false;
    this.map = null;
    this.middle = new Middle();
    this.sync?.reset();
    this.sides = [0.25, 0.75].map((x) => ({
      level: 0, // how much moves right now, a clear step is 5 or more
      calm: 0.3,
      need: 1.2, // the level that counts as a step right now
      moving: false,
      began: 0,
      ended: -Infinity,
      peak: 0,
      trough: 0,
      x,
      y: 0.5,
    }));
  }
  // Ignore the picture for a moment, for example while the light changes.
  settle(time) {
    this.past = [];
    this.map = null;
    this.sync?.reset();
    this.quietUntil = time;
    for (const s of this.sides) {
      s.moving = false;
      s.level = 0;
    }
  }
  update(gray, time) {
    this.seen = time - BACK * 0.5;
    let sum = 0;
    for (let i = 0; i < gray.length; i += 61) sum += gray[i];
    this.dark = (sum * 61) / gray.length < 14;
    // Uncovering the lens is not a step.
    if (this.dark) this.settle(time + 200);
    const now = layers(gray);
    if (this.past[0]?.now[0].h !== now[0].h) this.past = [];
    this.past = this.past.filter((p) => time - p.time < 260);
    // The picture closest to a tenth of a second old.
    const age = (p) => Math.abs(time - p.time - BACK);
    const old = this.past.reduce(
      (a, p) => (a && age(a) < age(p) ? a : p),
      null,
    );
    const before = this.past.at(-1)?.time;
    this.past.push({ time, now });
    if (!old || time - old.time < 45 || time < this.quietUntil)
      return this.result();
    this.pose = align(old.now, now);
    this.map = changes(old.now, now, this.pose);
    const scale = BACK / (time - old.time);
    const sides = this.weigh(this.map, scale, time - before);
    this.sync?.update(this, sides, scale, time);
    return this.result(this.sides.map((s, i) => this.follow(i, time, old.now)));
  }
  // Add up what moved left and right of the divider.
  split({ cols, rows, cells }) {
    const sides = [0, 1].map(() => ({ all: 0, x: 0, y: 0 }));
    let square = 0;
    cells.forEach((v, i) => {
      // Slight changes are leftovers of the phone's own movement.
      const m = v - 0.1;
      if (m <= 0) return;
      const x = ((i % cols) + 0.5) / cols,
        y = (((i / cols) | 0) + 0.5) / rows,
        right = clamp((x - this.divider) * cols + 0.5, 0, 1);
      square += m * x * x;
      sides.forEach((s, side) => {
        const k = m * (side ? right : 1 - right);
        s.all += k;
        s.x += k * x;
        s.y += k * y;
      });
    });
    const total = sides[0].all + sides[1].all,
      center = total && (sides[0].x + sides[1].x) / total;
    // A movement in one narrow place is a single foot, even on the line.
    const single = total > 0 && square / total - center * center < 0.15 ** 2;
    if (single) {
      const own = +(center > this.divider);
      for (const k of ["all", "x", "y"]) {
        sides[own][k] += sides[1 - own][k];
        sides[1 - own][k] = 0;
      }
    }
    // What happens on both sides at once is mostly the phone or the body.
    const shared = Math.min(sides[0].all, sides[1].all);
    for (const s of sides) s.level = s.all - (this.both ? 0.25 : 0.75) * shared;
    return { sides, single, total, center };
  }
  weigh(map, scale, passed) {
    const { sides, single, total, center } = this.split(map);
    if (single && this.auto && total * scale > 1.2) {
      const middle = this.middle.add(center, Math.min(1, (total * scale) / 4));
      if (middle !== null)
        this.divider += 0.12 * (clamp(middle, 0.2, 0.8) - this.divider);
    }
    // A flicker lasts one frame, a movement several.
    const fresh = 1 - 0.3 ** (passed / 33);
    this.sides.forEach((s, side) => {
      const { all, x, y, level } = sides[side];
      s.level += fresh * (level * scale - s.level);
      if (all > 0.4) {
        s.x += 0.4 * (x / all - s.x);
        s.y += 0.4 * (y / all - s.y);
      }
    });
    return sides;
  }
  // Lifting a foot and putting it down again is one step, even with a pause in
  // between. While the foot is up, the picture still differs from the one
  // before the step.
  landing(s, side, old) {
    const pause = s.began - s.ended;
    if (pause < 60) return true;
    if (pause > 450 || s.before?.[0].h !== old[0].h) return false;
    const map = changes(s.before, old, align(s.before, old));
    return this.split(map).sides[side].level > 0.5 * Math.max(s.peak, s.need);
  }
  // One movement runs from the first clear change until it dies down.
  follow(side, time, old) {
    const s = this.sides[side],
      other = this.sides[1 - side];
    // A steady phone lets small steps through. A restless one asks for more,
    // but never for more than a clear step gives.
    let start = clamp(0.25 + 3.5 * s.calm, 0.25, 4) * this.limit;
    // Sync can only make this easier.
    if (this.sync)
      start *= 1 - EASE * clamp(3 * this.sync.sure[side] - 1.5, 0, 1);
    s.need = start;
    if (!s.moving) {
      s.trough = Math.min(s.trough, s.level);
      // A foot that swings across the middle also stirs the other side.
      if (
        s.level > Math.max(start, 1.4 * s.trough) &&
        s.level > 0.45 * other.level
      ) {
        s.moving = true;
        s.began = time - BACK * 0.5;
        const fresh = !this.landing(s, side, old);
        if (fresh) s.before = old;
        s.peak = s.level;
        return { started: true, fresh };
      }
      s.calm += 0.05 * (Math.min(s.level, 2) - s.calm);
      return null;
    }
    s.peak = Math.max(s.peak * 0.985, s.level);
    if (s.level > Math.max(0.45 * s.peak, 0.6 * start)) return null;
    s.moving = false;
    s.trough = s.level;
    return { at: (s.ended = time - 78) };
  }
  result(steps = [null, null]) {
    return {
      ready: this.past.length > 1 && !this.dark,
      dark: this.dark,
      // The phone itself moves so much that small steps drown in it.
      shaky: this.sides.every((s) => s.calm > 0.9),
      map: this.map,
      feet: this.sides.map(({ level, need, moving, began, x, y }, i) => ({
        level,
        need,
        moving,
        began,
        seen: this.seen,
        x,
        y,
        started: !!steps[i]?.started,
        fresh: !!steps[i]?.fresh, // not the second half of the same step
        at: steps[i]?.at ?? null, // when a movement ended, usually the landing
      })),
    };
  }
}
