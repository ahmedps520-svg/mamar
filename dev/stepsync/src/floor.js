// Lines each camera frame up with an earlier reference frame of the floor.
// A handheld phone never stops moving, so foot movement only means something
// once the movement of the whole picture has been taken out.
export const WIDTH = 320;
const PARAMS = 10; // Eight for the floor plane, two for brightness.
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

// Three sizes of one frame. Buffers are reused, as this runs on every frame.
export class Pyramid {
  constructor(height) {
    this.height = height;
    this.tmp = new Float32Array(WIDTH * height);
    this.levels = [0, 1, 2].map((n) => {
      const w = WIDTH >> n,
        h = height >> n;
      return { w, h, data: new Float32Array(w * h) };
    });
  }
  load(gray) {
    const { tmp } = this;
    const { w, h, data } = this.levels[0];
    // Blur sensor noise a little before measuring gradients.
    for (let j = 0; j < h; j++) {
      const r = j * w,
        end = r + w - 1;
      tmp[r] = (3 * gray[r] + gray[r + 1]) * 0.25;
      for (let k = r + 1; k < end; k++)
        tmp[k] = (gray[k - 1] + 2 * gray[k] + gray[k + 1]) * 0.25;
      tmp[end] = (gray[end - 1] + 3 * gray[end]) * 0.25;
    }
    for (let j = 0; j < h; j++) {
      const up = j ? -w : 0,
        down = j < h - 1 ? w : 0;
      for (let k = j * w, end = k + w; k < end; k++)
        data[k] = (tmp[k + up] + 2 * tmp[k] + tmp[k + down]) * 0.25;
    }
    for (let n = 1; n < 3; n++) {
      const a = this.levels[n - 1],
        b = this.levels[n];
      for (let j = 0; j < b.h; j++)
        for (let i = 0, k = 2 * j * a.w, o = j * b.w; i < b.w; i++, k += 2)
          b.data[o + i] =
            (a.data[k] +
              a.data[k + 1] +
              a.data[k + a.w] +
              a.data[k + a.w + 1]) *
            0.25;
    }
    return this;
  }
}

// Solve a symmetric system in place (Cholesky).
function solve(A, b, n) {
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i * n + j];
      for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k];
      if (i !== j) A[i * n + j] = s / A[j * n + j];
      else if (s < 1e-12) return false;
      else A[i * n + i] = Math.sqrt(s);
    }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) b[i] -= A[i * n + k] * b[k];
    b[i] /= A[i * n + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) b[i] -= A[k * n + i] * b[k];
    b[i] /= A[i * n + i];
  }
  return true;
}

// Choose pixels with visible texture, spread over the whole picture.
const layout = [
  { block: 20, count: 7, steps: 4 },
  { block: 12, count: 8, steps: 5 },
  { block: 8, count: 10, steps: 9 },
];
function choose({ w, h, data }, { block, count }, scale, weigh) {
  const found = [];
  const group = [];
  for (let by = 2; by < h - 2; by += block)
    for (let bx = 2; bx < w - 2; bx += block) {
      group.length = 0;
      for (let y = by; y < Math.min(by + block, h - 2); y++)
        for (let x = bx; x < Math.min(bx + block, w - 2); x++) {
          const k = y * w + x;
          const gx = (data[k + 1] - data[k - 1]) / 2,
            gy = (data[k + w] - data[k - w]) / 2;
          const g = gx * gx + gy * gy;
          if (g > 1) group.push({ g, x, y, gx, gy, value: data[k] });
        }
      group.sort((a, b) => b.g - a.g);
      const n = Math.min(count, group.length),
        pool = Math.min(group.length, count * 3);
      for (let i = 0; i < n; i++) found.push(group[((i * pool) / n) | 0]);
    }
  const n = found.length;
  const out = { n };
  for (const k of ["x", "y", "gx", "gy", "value", "weight"])
    out[k] = new Float32Array(n);
  found.forEach((p, i) => {
    for (const k of ["x", "y", "gx", "gy", "value"]) out[k][i] = p[k];
    out.weight[i] = weigh ? weigh(p.x * scale, p.y * scale) : 1;
  });
  return out;
}

export class Floor {
  constructor(height) {
    this.height = height;
    this.cx = (WIDTH - 1) / 2;
    this.cy = (height - 1) / 2;
    this.A = new Float64Array(PARAMS * PARAMS);
    this.b = new Float64Array(PARAMS);
    this.J = new Float64Array(PARAMS);
    this.histogram = new Uint32Array(256);
    this.error = new Float32Array(4096);
    this.pose = new Float64Array(8);
    this.speed = new Float64Array(8);
    this.light = [0, 0];
  }
  // Use this frame as the reference for the frames that follow.
  anchor(pyramid, weigh) {
    this.reference = pyramid;
    this.points = pyramid.levels.map((level, n) =>
      choose(level, layout[n], 1 << n, weigh),
    );
    this.pose.fill(0);
    this.speed.fill(0);
    this.light = [0, 0];
    // How strongly the floor is patterned, away from the feet and legs.
    const { gx, gy, weight, n } = this.points[2];
    const edges = [];
    for (let i = 0; i < n; i++)
      if (weight[i] > 0.5) edges.push(Math.hypot(gx[i], gy[i]));
    this.texture = edges.sort((a, b) => a - b)[edges.length >> 1] ?? 0;
    // With nothing to hold on to, the legs are better than no reference.
    // From 0 on a patterned floor to 1 on one without any detail.
    this.bare = Math.min(1, Math.max(0, (2.2 - this.texture) / 0.8));
    if (this.bare)
      for (const { weight } of this.points)
        weight.forEach((v, i) => (weight[i] = Math.max(v, 0.4 * this.bare)));
  }
  // Movement of a floor point between the reference and the current frame.
  shift(x, y, pose = this.pose) {
    const u = (x - this.cx) / 160,
      v = (y - this.cy) / 160,
      q = pose[6] * u + pose[7] * v;
    return {
      x: pose[0] + pose[1] * u + pose[2] * v + q * u,
      y: pose[3] + pose[4] * u + pose[5] * v + q * v,
    };
  }
  align(pyramid) {
    if (this.points[2].n < 24) return false;
    const last = this.pose;
    const least = 0.35 - 0.23 * this.bare;
    const guess = last.map((v, i) => v + 0.7 * this.speed[i]);
    let fit = this.refine(pyramid, guess);
    if (
      !fit ||
      fit.agree < 0.5 ||
      fit.scale > 9 ||
      this.match(pyramid, fit) < least
    ) {
      // A sudden jerk. Look for the floor nearby before giving up.
      const retry = this.refine(pyramid, this.search(pyramid, last));
      if (retry && !(fit && fit.agree / fit.scale > retry.agree / retry.scale))
        fit = retry;
    }
    if (!fit || fit.agree < 0.3 || this.match(pyramid, fit) < least)
      return false;
    for (let i = 0; i < 8; i++) this.speed[i] = fit.pose[i] - last[i];
    this.pose = fit.pose;
    this.light = fit.light;
    return true;
  }
  // Are the edges of the reference picture still where the fit says they are?
  // Near 1 for the same floor, near 0 for a wall or a covered lens.
  match(pyramid, { pose }, level = 2) {
    const p = this.points[level];
    const { w, h, data } = pyramid.levels[level];
    const f = 1 << level;
    let sum = 0,
      total = 0;
    for (let i = 0; i < p.n; i += 2) {
      const m = this.shift(p.x[i] * f, p.y[i] * f, pose);
      const x = Math.round(p.x[i] + m.x / f),
        y = Math.round(p.y[i] + m.y / f);
      if (x < 1 || y < 1 || x > w - 2 || y > h - 2) continue;
      const k = y * w + x;
      const g = Math.hypot(p.gx[i], p.gy[i]);
      const now =
        ((data[k + 1] - data[k - 1]) * p.gx[i] +
          (data[k + w] - data[k - w]) * p.gy[i]) /
        (2 * g);
      sum += Math.max(-g, Math.min(g, now));
      total += g;
    }
    return total ? sum / total : 0;
  }
  search(pyramid, start) {
    const { w, h, data } = pyramid.levels[2];
    const p = this.points[2];
    let best = Infinity,
      bx = 0,
      by = 0;
    for (let dy = -8; dy <= 8; dy++)
      for (let dx = -8; dx <= 8; dx++) {
        let sum = 0,
          n = 0;
        for (let i = 0; i < p.n; i += 3) {
          const m = this.shift(p.x[i] * 4, p.y[i] * 4, start);
          const x = Math.round(p.x[i] + m.x / 4 + dx),
            y = Math.round(p.y[i] + m.y / 4 + dy);
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          sum += Math.min(
            30,
            Math.abs(data[y * w + x] - p.value[i] - this.light[0]),
          );
          n++;
        }
        const cost =
          n > p.n / 8 ? sum / n + 0.02 * (dx * dx + dy * dy) : Infinity;
        if (cost < best) {
          best = cost;
          bx = dx;
          by = dy;
        }
      }
    const pose = start.slice();
    pose[0] += bx * 4;
    pose[3] += by * 4;
    return pose;
  }
  // Robust least squares from coarse to fine. Whatever moves on its own,
  // such as a lifted foot or a knee, ends up as an outlier without a vote.
  refine(pyramid, pose) {
    const { A, b, J, histogram } = this;
    const light = this.light.slice();
    let agree = 0,
      scale = 1;
    for (let level = 2; level >= 0; level--) {
      const p = this.points[level];
      const { w, h, data } = pyramid.levels[level];
      if (this.error.length < p.n) this.error = new Float32Array(p.n * 2);
      const error = this.error;
      const f = 1 << level,
        size = 160 / f,
        cx = (w - 1) / 2,
        cy = (h - 1) / 2;
      for (let step = 0; step < layout[level].steps; step++) {
        histogram.fill(0);
        let count = 0;
        for (let i = 0; i < p.n; i++) {
          const u = (p.x[i] - cx) / size,
            v = (p.y[i] - cy) / size,
            q = pose[6] * u + pose[7] * v;
          const x = p.x[i] + (pose[0] + pose[1] * u + pose[2] * v + q * u) / f,
            y = p.y[i] + (pose[3] + pose[4] * u + pose[5] * v + q * v) / f;
          if (!(x >= 1 && y >= 1 && x < w - 2 && y < h - 2)) {
            error[i] = NaN;
            continue;
          }
          const x0 = x | 0,
            y0 = y | 0,
            fx = x - x0,
            fy = y - y0,
            k = y0 * w + x0;
          const now =
            (data[k] * (1 - fx) + data[k + 1] * fx) * (1 - fy) +
            (data[k + w] * (1 - fx) + data[k + w + 1] * fx) * fy;
          const value = p.value[i];
          const e = now - value - light[0] - (light[1] * (value - 128)) / 64;
          error[i] = e;
          histogram[Math.min(255, (Math.abs(e) * 4) | 0)]++;
          count++;
        }
        if (count < 24 || count < p.n * 0.3) return null;
        let half = 0,
          bin = 0;
        while (half < count / 2) half += histogram[bin++];
        scale = Math.max(1, (1.4826 * bin) / 4);
        const cut = scale * 3.2;
        A.fill(0);
        b.fill(0);
        agree = 0;
        for (let i = 0; i < p.n; i++) {
          const e = error[i] / cut;
          if (!(e > -1 && e < 1)) continue;
          const r = 1 - e * e,
            weight = r * r * p.weight[i];
          if (e < 0.6 && e > -0.6) agree++;
          const u = (p.x[i] - cx) / size,
            v = (p.y[i] - cy) / size,
            gx = p.gx[i] / f,
            gy = p.gy[i] / f,
            q = gx * u + gy * v;
          J[0] = gx;
          J[1] = gx * u;
          J[2] = gx * v;
          J[3] = gy;
          J[4] = gy * u;
          J[5] = gy * v;
          J[6] = q * u;
          J[7] = q * v;
          J[8] = -1;
          J[9] = (128 - p.value[i]) / 64;
          for (let m = 0; m < PARAMS; m++) {
            const s = weight * J[m];
            b[m] -= s * error[i];
            for (let n = 0; n <= m; n++) A[m * PARAMS + n] += s * J[n];
          }
        }
        agree /= count;
        this.prior(pose);
        if (!solve(A, b, PARAMS)) return null;
        let moved = 0;
        for (let i = 0; i < 8; i++) {
          pose[i] += b[i];
          moved += Math.abs(b[i]);
        }
        light[0] = clamp(light[0] + b[8], -90, 90);
        light[1] = clamp(light[1] + b[9], -60, 60);
        if (moved < 0.025) break;
      }
    }
    return { pose, light, agree, scale };
  }
  // On a bare floor few pixels constrain the fit. Prefer plain shifts, turns
  // and zooms over skewed or bent planes unless the picture says otherwise.
  prior(pose) {
    const { A, b } = this;
    const k = 150;
    const at = (i, j) => i * PARAMS + j;
    const stretch = k * (pose[1] - pose[5]),
      shear = k * (pose[2] + pose[4]);
    for (const i of [1, 2, 4, 5, 6, 7]) A[at(i, i)] += k;
    A[at(5, 1)] -= k;
    A[at(4, 2)] += k;
    b[1] -= stretch;
    b[5] += stretch;
    b[2] -= shear;
    b[4] -= shear;
    b[6] -= k * pose[6];
    b[7] -= k * pose[7];
    for (let i = 0; i < PARAMS; i++) A[at(i, i)] += i < 8 ? 0.01 : 5;
  }
}

// How far a small window has moved beyond the movement of the floor itself.
const R = 7,
  AREA = (2 * R + 1) ** 2;
export function drift(floor, pyramid, x, y, out) {
  const { w, h, data: ref } = floor.reference.levels[0];
  const { data } = pyramid.levels[0];
  if (x - R < 1 || y - R < 1 || x + R > w - 2 || y + R > h - 2) return false;
  let xx = 0,
    xy = 0,
    yy = 0;
  for (let j = y - R; j <= y + R; j++)
    for (let k = j * w + x - R, end = k + 2 * R; k <= end; k++) {
      const gx = (ref[k + 1] - ref[k - 1]) / 2,
        gy = (ref[k + w] - ref[k - w]) / 2;
      xx += gx * gx;
      xy += gx * gy;
      yy += gy * gy;
    }
  // Damping keeps a window with an edge in only one direction from sliding
  // along it, and an empty one from moving at all.
  const damp = AREA * 0.9,
    a = xx + damp,
    c = yy + damp,
    det = a * c - xy * xy;
  const base = floor.shift(x, y);
  const [offset, contrast] = floor.light;
  let dx = 0,
    dy = 0;
  for (let step = 0; step < 4; step++) {
    const px = x + base.x + dx,
      py = y + base.y + dy;
    if (px - R < 1 || py - R < 1 || px + R >= w - 2 || py + R >= h - 2)
      return false;
    const x0 = px | 0,
      y0 = py | 0,
      fx = px - x0,
      fy = py - y0;
    const w00 = (1 - fx) * (1 - fy),
      w10 = fx * (1 - fy),
      w01 = (1 - fx) * fy,
      w11 = fx * fy;
    let bx = 0,
      by = 0;
    for (let j = -R; j <= R; j++) {
      let q = (y0 + j) * w + x0 - R,
        k = (y + j) * w + x - R;
      for (const end = k + 2 * R; k <= end; k++, q++) {
        const v = ref[k];
        const e =
          data[q] * w00 +
          data[q + 1] * w10 +
          data[q + w] * w01 +
          data[q + w + 1] * w11 -
          v -
          offset -
          (contrast * (v - 128)) / 64;
        bx += (ref[k + 1] - ref[k - 1]) * e;
        by += (ref[k + w] - ref[k - w]) * e;
      }
    }
    const sx = (xy * by - c * bx) / 2 / det,
      sy = (xy * bx - a * by) / 2 / det;
    dx += sx;
    dy += sy;
    const size = Math.hypot(dx, dy);
    if (size > 12) {
      dx *= 12 / size;
      dy *= 12 / size;
    }
    if (Math.abs(sx) + Math.abs(sy) < 0.03) break;
  }
  out.x = dx;
  out.y = dy;
  out.weight = Math.sqrt((xx + yy) / AREA);
  return true;
}
