// Finds both toe tips in a single picture, so nobody has to mark them by hand.
//
// This is a very small convolutional network. It was trained on tens of
// thousands of rendered feet, see tools/finder. It runs in plain JavaScript,
// a slice at a time between camera frames, and nothing leaves the device.
import weights from "./locate-weights.js";
export const SEE_W = 96,
  SEE_H = 128;
const GW = SEE_W / 4,
  GH = SEE_H / 4;
// Kernel, input and output channels for each layer.
export const layers = [
  [5, 3, 12],
  [3, 12, 24],
  [3, 24, 32],
  [3, 32, 40],
  [3, 40, 40],
  [1, 40, 32],
  [3, 32, 32],
  [1, 32, 24],
  [3, 24, 24],
  [1, 24, 3],
];
export function unpack(text) {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  let at = 0;
  return layers.map(([k, input, output]) => {
    const floats = new Float32Array(bytes.slice(at, at + 8 * output).buffer);
    at += 8 * output;
    const small = new Int8Array(bytes.buffer, at, k * k * input * output);
    at += small.length;
    const w = new Float32Array(small.length);
    for (let i = 0; i < w.length; i++) w[i] = small[i] * floats[i % output];
    return { k, input, output, w, bias: floats.subarray(output) };
  });
}

function* conv(x, w, h, layer, stride = 1, relu = true) {
  const { k, input, output, bias } = layer;
  const pad = k >> 1,
    W = w / stride,
    H = h / stride;
  const out = new Float32Array(W * H * output);
  const sum = new Float32Array(output);
  let work = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      sum.set(bias);
      for (let b = 0; b < k; b++) {
        const y = j * stride + b - pad;
        if (y < 0 || y >= h) continue;
        for (let a = 0; a < k; a++) {
          const q = i * stride + a - pad;
          if (q < 0 || q >= w) continue;
          let from = (y * w + q) * input,
            to = (b * k + a) * input * output;
          for (let n = 0; n < input; n++, from++, to += output) {
            const v = x[from];
            if (v !== 0)
              for (let o = 0; o < output; o++) sum[o] += v * layer.w[to + o];
          }
        }
      }
      const at = (j * W + i) * output;
      for (let o = 0; o < output; o++)
        out[at + o] = relu && sum[o] < 0 ? 0 : sum[o];
    }
    work += W * k * k * input * output;
    if (work > 1.5e6) {
      work = 0;
      yield;
    }
  }
  return out;
}
const add = (a, b) => {
  for (let i = 0; i < a.length; i++) a[i] += b[i];
  return a;
};
function grow(x, w, h, n) {
  const out = new Float32Array(x.length * 4);
  for (let y = 0; y < h * 2; y++)
    for (let i = 0; i < w * 2; i++) {
      const from = ((y >> 1) * w + (i >> 1)) * n;
      out.set(x.subarray(from, from + n), (y * w * 2 + i) * n);
    }
  return out;
}
// Average a camera frame down to the size the network expects. It wants an
// upright 3:4 picture, so wider or taller frames lose their edges.
export function shrink(rgba, w, h) {
  const box = frameBox(w, h);
  const out = new Uint8ClampedArray(SEE_W * SEE_H * 4);
  const step = box.w / SEE_W;
  for (let j = 0; j < SEE_H; j++) {
    const y0 = Math.floor(box.y + j * step),
      y1 = Math.max(y0 + 1, Math.min(h, Math.floor(box.y + (j + 1) * step)));
    for (let i = 0; i < SEE_W; i++) {
      const x0 = Math.floor(box.x + i * step),
        x1 = Math.max(x0 + 1, Math.min(w, Math.floor(box.x + (i + 1) * step)));
      let r = 0,
        g = 0,
        b = 0;
      for (let y = y0; y < y1; y++)
        for (
          let k = (y * w + x0) * 4, end = (y * w + x1) * 4;
          k < end;
          k += 4
        ) {
          r += rgba[k];
          g += rgba[k + 1];
          b += rgba[k + 2];
        }
      const n = (y1 - y0) * (x1 - x0),
        o = (j * SEE_W + i) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = 255;
    }
  }
  return out;
}
export function frameBox(w, h) {
  const width = Math.min(w, h * 0.75),
    height = width / 0.75;
  return { x: (w - width) / 2, y: (h - height) / 2, w: width, h: height };
}

// A generator, so the work can be spread over several camera frames.
export function* locate(rgba, net) {
  let x = new Float32Array(SEE_W * SEE_H * 3);
  let mean = 0,
    power = 0;
  for (let i = 0, j = 0; i < x.length; i += 3, j += 4)
    for (let c = 0; c < 3; c++) {
      const v = (x[i + c] = rgba[j + c]);
      mean += v;
      power += v * v;
    }
  mean /= x.length;
  const scale =
    1 / (Math.sqrt(Math.max(0, power / x.length - mean * mean)) + 8);
  for (let i = 0; i < x.length; i++) x[i] = (x[i] - mean) * scale;
  const [w, h] = [SEE_W, SEE_H];
  x = yield* conv(x, w, h, net[0], 2);
  const fine = yield* conv(x, w / 2, h / 2, net[1], 2);
  const mid = yield* conv(fine, w / 4, h / 4, net[2], 2);
  const low = yield* conv(mid, w / 8, h / 8, net[3], 2);
  x = add(yield* conv(low, w / 16, h / 16, net[4]), low);
  x = yield* conv(x, w / 16, h / 16, net[5], 1, false);
  x = add(grow(x, w / 16, h / 16, 32), mid);
  x = x.map((v) => Math.max(0, v));
  x = yield* conv(x, w / 8, h / 8, net[6]);
  x = yield* conv(x, w / 8, h / 8, net[7], 1, false);
  x = add(grow(x, w / 8, h / 8, 24), fine);
  x = x.map((v) => Math.max(0, v));
  x = yield* conv(x, GW, GH, net[8]);
  x = yield* conv(x, GW, GH, net[9], 1, false);
  // One map per foot, and one that votes for "no foot here".
  let none = 0;
  for (let i = 2; i < x.length; i += 3) none += x[i] / (GW * GH);
  return [0, 1].map((lane) => {
    let top = none,
      at = 0;
    for (let i = 0; i < GW * GH; i++) top = Math.max(top, x[i * 3 + lane]);
    let total = Math.exp(none - top);
    const map = new Float32Array(GW * GH);
    for (let i = 0; i < map.length; i++) {
      total += map[i] = Math.exp(x[i * 3 + lane] - top);
      if (map[i] > map[at]) at = i;
    }
    let sum = 0,
      sx = 0,
      sy = 0,
      near = 0;
    const ax = at % GW,
      ay = (at / GW) | 0;
    for (let j = Math.max(0, ay - 2); j <= Math.min(GH - 1, ay + 2); j++)
      for (let i = Math.max(0, ax - 2); i <= Math.min(GW - 1, ax + 2); i++) {
        const v = map[j * GW + i];
        near += v;
        if (Math.abs(i - ax) > 1 || Math.abs(j - ay) > 1) continue;
        sum += v;
        sx += v * (i + 0.5);
        sy += v * (j + 0.5);
      }
    return { x: sx / sum / GW, y: sy / sum / GH, score: near / total };
  });
}

const far = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.33);
// Looks at a frame now and then, and decides when a sighting is solid enough
// to move a ring. Rings the player placed by hand always stay.
export class Finder {
  constructor() {
    this.net = unpack(weights);
    this.reset();
  }
  reset() {
    this.job = this.last = null;
    this.doubt = [0, 0];
    this.lookedAt = -Infinity;
  }
  // Whether the next update needs a picture.
  due(ready, time, pause) {
    return !this.job && !(ready && time - this.lookedAt < pause);
  }
  // Call on every frame with the pixels and the tracker's result. Returns
  // where to put each ring, or null for the ones that are fine.
  update(rgba, w, h, { ready, feet }, time, pause) {
    if (!this.job) {
      if (!this.due(ready, time, pause)) return null;
      this.lookedAt = time;
      this.then = feet.map((f) => ({ ...f }));
      this.box = frameBox(w, h);
      this.job = locate(shrink(rgba, w, h), this.net);
      return null;
    }
    // Take small bites during play, and bigger ones while nothing works yet.
    let next;
    for (let i = ready ? 1 : 3; i > 0 && !next?.done; i--)
      next = this.job.next();
    if (!next.done) return null;
    this.job = null;
    const { box } = this;
    const spots = next.value.map((s) => ({
      x: (box.x + s.x * box.w) / w,
      y: (box.y + s.y * box.h) / h,
      score: s.score,
    }));
    const aims = this.judge(spots, this.then, ready);
    if (!aims.some(Boolean)) return null;
    // The phone kept moving while the picture was studied.
    return aims.map(
      (aim, i) =>
        aim && {
          x: aim.x + (ready ? feet[i].x - this.then[i].x : 0),
          y: aim.y + (ready ? feet[i].y - this.then[i].y : 0),
        },
    );
  }
  judge(spots, feet, ready) {
    const before = this.last;
    this.last = spots;
    // Feet never cross here. Two sightings of the same shoe are no use.
    if (spots[1].x - spots[0].x < 0.08) return [null, null];
    return spots.map((spot, i) => {
      const foot = feet[i];
      const steady =
        before && before[i].score > 0.4 && far(before[i], spot) < 0.07;
      if (foot.found && foot.manual) return null;
      if (!foot.found || !ready)
        return steady && spot.score > 0.4 ? spot : null;
      const wrong =
        steady && !foot.raised && spot.score > 0.6 && far(spot, foot) > 0.13;
      this.doubt[i] = wrong ? this.doubt[i] + 1 : 0;
      if (this.doubt[i] < 3) return null;
      this.doubt[i] = 0;
      return spot;
    });
  }
}
