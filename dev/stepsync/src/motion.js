// At this resolution a toe is typically 20–45 pixels wide. Work on a small
// grayscale image so the camera loop can keep up with a handheld phone.
export const WIDTH = 192;
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
const len = (x, y) => Math.hypot(x, y);
const at = (x, y) => Math.round(y) * WIDTH + Math.round(x);

export function grayscale(rgba) {
  const image = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; i < image.length; i++, j += 4)
    image[i] = (rgba[j] + 2 * rgba[j + 1] + rgba[j + 2]) >> 2;
  return image;
}

// Look for a curved toe/floor boundary in each guide. The sign of the
// contrast is immaterial (light socks on dark floors work too).
function locate(image, guide, lane) {
  const { x: cx, y: cy } = guide;
  // The player can place a ring precisely, even next to a high-contrast rug.
  if (guide.manual) return { x: cx, y: cy };
  const h = image.length / WIDTH;
  let best = 7,
    found = null;
  for (const r of [10, 15, 20, 25]) {
    const arc = [];
    for (let a = -1.55; a <= 1.55; a += 0.22) {
      const x = Math.sin(a),
        y = -Math.cos(a);
      arc.push([
        at(x * (r - 4), r + y * (r - 4)),
        at(x * (r + 4), r + y * (r + 4)),
        Math.round(x * (r + 4)),
      ]);
    }
    const vertical = Math.round(h * 0.24);
    for (let y = cy - vertical; y <= cy + vertical; y += 2) {
      if (y < 18 || y > h - (r * 2 + 5)) continue;
      for (
        let x = lane ? WIDTH / 2 + 13 : 11;
        x <= (lane ? WIDTH - 12 : WIDTH / 2 - 12);
        x += 2
      ) {
        const p = at(x, y);
        let total = 0,
          consistent = 0,
          count = 0,
          deviation = 0;
        const center = image[p + at(0, r)];
        for (const [a, b, outer] of arc) {
          // Toes near a side can have part of the outline off camera.
          if (x + outer < 0 || x + outer >= WIDTH) continue;
          const inner = image[p + a];
          const d = inner - image[p + b];
          total += clamp(d, -135, 135);
          consistent += clamp(d / 18, -1, 1);
          deviation += Math.min(60, Math.abs(inner - center));
          count++;
        }
        if (count < 10) continue;
        // Prefer a consistent sock interior over a curved pattern in a rug.
        const strength = Math.abs(total / count) * Math.abs(consistent / count);
        const score =
          strength /
          (1 + deviation / count / 25 + ((cx - x) ** 2 + (cy - y) ** 2) / 6400);
        if (score > best) {
          best = score;
          found = { x, y };
        }
      }
    }
  }
  return found;
}

function toePatch(image, point) {
  const x = Math.round(point.x),
    y = Math.round(point.y) + 3;
  // Leave room for camera sway even when a foot is near the edge.
  const width = Math.min(13, Math.max(8, Math.min(x, WIDTH - 1 - x) - 5));
  return patch(image, x, y, width, 10, 2);
}

// Compare patches to a resting frame, rather than integrating consecutive
// displacements. That way one long lift doesn't register as repeated taps.
function patch(image, x, y, w, h, step) {
  const offsets = [],
    values = [];
  let mean = 0,
    variance = 0;
  for (let j = -h; j <= h; j += step) {
    for (let i = -w; i <= w; i += step) {
      const v = image[at(x + i, y + j)];
      offsets.push(at(i, j));
      values.push(v);
      mean += v;
      variance += v * v;
    }
  }
  mean /= values.length;
  return {
    x,
    y,
    w,
    h,
    offsets,
    values,
    inner: image[at(x, y + 5)],
    contrast: Math.sqrt(Math.max(0, variance / values.length - mean ** 2)),
    dx: 0,
    dy: 0,
  };
}

function match(image, p, exposure, range) {
  const { x, y, w, h, offsets, values } = p;
  // Discount changes in the rug texture outside the sock. Retain a small
  // raw brightness term so patches on a flat toe still have a unique match.
  const marker = p.inner;
  const threshold = Math.max(35, Math.min(75, p.contrast));
  const lo = marker - threshold,
    hi = marker + threshold;
  const features = values.map((v) => clamp(v, lo, hi));
  const height = image.length / WIDTH;
  function cost(dx, dy) {
    if (x + dx < w || x + dx >= WIDTH - w || y + dy < h || y + dy >= height - h)
      return Infinity;
    const pos = at(x + dx, y + dy);
    let sum = 0;
    for (let n = 0; n < values.length; n++) {
      const v = image[pos + offsets[n]] - exposure;
      sum +=
        Math.abs(clamp(v, lo, hi) - features[n]) +
        0.18 * Math.abs(v - values[n]);
    }
    return sum / values.length;
  }
  let best = Infinity,
    u = 0,
    v = 0;
  function search(a, b, d, step) {
    for (let i = b - d; i <= b + d; i += step) {
      for (let j = a - d; j <= a + d; j += step) {
        const c = cost(j, i) + 0.018 * ((p.dx - j) ** 2 + (p.dy - i) ** 2);
        if (c < best) {
          best = c;
          u = j;
          v = i;
        }
      }
    }
  }
  search(Math.round(p.dx), Math.round(p.dy), range, 2);
  search(u, v, 2, 1);
  if (!Number.isFinite(best)) return false;
  const e = cost(u, v);
  const refine = (a, b) =>
    Number.isFinite(a + b)
      ? clamp((0.5 * (a - b)) / Math.max(0.1, a + b - 2 * e), -0.5, 0.5)
      : 0;
  p.dx = u + refine(cost(u - 1, v), cost(u + 1, v));
  p.dy = v + refine(cost(u, v - 1), cost(u, v + 1));
  // Validate the winner against the original pixels. A blank view can
  // otherwise look similar to a clipped patch when both are bright.
  const pos = at(x + u, y + v);
  let error = 0;
  for (let n = 0; n < values.length; n++)
    error += Math.abs(image[pos + offsets[n]] - values[n] - exposure);
  return error / values.length < Math.max(6, p.contrast * 0.72);
}

function average(image) {
  let sum = 0;
  for (let i = 0; i < image.length; i += 17) sum += image[i];
  return sum / Math.ceil(image.length / 17);
}

// Smooth the background separately so individual noisy pixels from the
// camera sensor do not obscure the difference between two alignments.
function smooth(frame) {
  if (frame.smoothed) return frame.smoothed;
  const src = frame.image;
  const out = new Uint8Array(src.length);
  for (let i = WIDTH + 1; i < src.length - WIDTH - 1; i++) {
    const sum =
      src[i - 1] +
      src[i] +
      src[i + 1] +
      src[i - WIDTH - 1] +
      src[i - WIDTH] +
      src[i - WIDTH + 1] +
      src[i + WIDTH - 1] +
      src[i + WIDTH] +
      src[i + WIDTH + 1];
    out[i] = (sum + 4) / 9;
  }
  return (frame.smoothed = out);
}

// Test the camera-only explanation for a change in toe spacing. Two matched
// tips define a translation, scale and rotation. If the feet stayed still,
// that transform also aligns the floor and the area down by the ankles.
function surroundings(base, frame, lane) {
  const { points } = frame;
  const other = 1 - lane;
  const a = base.points[other],
    b = base.points[lane];
  const A = points[other],
    B = points[lane];
  const x = b.x - a.x,
    y = b.y - a.y,
    size = x * x + y * y;
  if (size < 30 * 30) return null;
  const h = frame.image.length / WIDTH;
  const light = frame.mean - base.mean;
  if (Math.abs(light) > 12) return null;
  const image = smooth(frame);
  const source = smooth(base);
  const samples = [];
  // Sample away from the forefeet. The top and center give us floor
  // texture, and the lower strip helps when the floor is featureless.
  const top = Math.min(a.y, b.y),
    bottom = Math.max(a.y, b.y);
  for (
    let j = Math.max(12, Math.round(top) - 66);
    j < Math.min(h - 12, bottom + 102);
    j += 4
  ) {
    for (let i = 12; i < WIDTH - 12; i += 4) {
      if (
        j > top - 10 &&
        j < bottom + 47 &&
        Math.min(Math.abs(i - a.x), Math.abs(i - b.x)) < 29
      )
        continue;
      const dx = i - a.x,
        dy = j - a.y;
      const u = (dx * x + dy * y) / size,
        v = (dy * x - dx * y) / size;
      const p = j * WIDTH + i;
      const value = source[p];
      samples.push({ u, v, value });
    }
  }
  function cost(cx, cy) {
    const rx = B.x - A.x - cx,
      ry = B.y - A.y - cy;
    let error = 0,
      n = 0;
    for (const { u, v, value } of samples) {
      const px = A.x + u * rx - v * ry,
        py = A.y + u * ry + v * rx;
      if (px < 1 || px >= WIDTH - 1 || py < 1 || py >= h - 1) continue;
      const i = px | 0,
        j = py | 0,
        fx = px - i,
        fy = py - j,
        k = j * WIDTH + i;
      const sample =
        (image[k] * (1 - fx) + image[k + 1] * fx) * (1 - fy) +
        (image[k + WIDTH] * (1 - fx) + image[k + WIDTH + 1] * fx) * fy;
      error += Math.min(32, Math.abs(sample - value - light));
      n++;
    }
    return n ? error / n : Infinity;
  }
  const still = cost(0, 0);
  if (still < 0.15) return null;
  // Compare a stationary pair to one independent toe. Refine around the
  // better fit in two small steps to allow for simultaneous camera motion.
  const dx = B.x - A.x - x,
    dy = B.y - A.y - y;
  const full = cost(dx, dy);
  let best = still,
    cx = 0,
    cy = 0;
  if (full < still) {
    best = full;
    cx = dx;
    cy = dy;
  }
  for (const step of [1.25, 0.6]) {
    const ox = cx,
      oy = cy;
    for (let ix = -1; ix <= 1; ix++)
      for (let iy = -1; iy <= 1; iy++) {
        if (!ix && !iy) continue;
        const nx = ox + step * ix,
          ny = oy + step * iy;
        const c = cost(nx, ny);
        if (c < best) {
          best = c;
          cx = nx;
          cy = ny;
        }
      }
  }
  const sign = lane === 0 ? 1 : -1;
  return {
    x: cx * sign,
    y: cy * sign,
    d: len(cx, cy),
    score: (still - best) / Math.max(1.8, still),
    error: best,
  };
}

export class FootTracker {
  constructor(sensitivity = "normal") {
    this.setSensitivity(sensitivity);
    this.thresholds = [1.55, 1.55];
    this.history = [];
    this.guides = [{}, {}];
    this.cooldown = 0;
  }
  setSensitivity(sensitivity) {
    this.factor = { low: 1.42, normal: 1, high: 0.78 }[sensitivity];
    this.minShift = sensitivity === "high" ? 1.3 : 1.7;
  }
  aim(lane, x, y) {
    this.guides[lane] = {
      x: clamp(
        Math.round(x * WIDTH),
        lane ? WIDTH / 2 + 15 : 10,
        lane ? WIDTH - 11 : WIDTH / 2 - 15,
      ),
      y: clamp(Math.round(y * this.height), 18, this.height - 25),
      manual: true,
    };
    this.thresholds[lane] = 1.55;
    this.clear();
  }
  settle(time) {
    this.motion = [0, 0];
    this.active = null;
    this.base = null;
    this.history = [];
    this.cooldownLane = null;
    this.scoreFrom = this.cooldown = time + 120;
  }
  clear() {
    this.settle(0);
    this.anchor = null;
  }
  reference(image, points, time) {
    this.anchor = points.map((p) => toePatch(image, p));
    this.mean = average(image);
    this.since = time;
  }
  acquire(image, time) {
    const points = this.guides.map((g, i) => locate(image, g, i));
    const found = points.map(
      (p, i) =>
        p && toePatch(image, p).contrast >= (this.guides[i].manual ? 4.5 : 7),
    );
    // A very close pair cannot supply two independent motion estimates.
    if (found.every(Boolean) && points[1].x - points[0].x < 30)
      found.fill(false);
    this.settle(time);
    this.anchor = null;
    if (found.every(Boolean)) this.reference(image, points, time);
    return this.result(
      points.map((p, i) => (found[i] ? p : this.guides[i])),
      null,
      found,
      average(image) < 42,
    );
  }
  update(image, time) {
    const height = image.length / WIDTH;
    if (this.height !== height) {
      this.height = height;
      this.guides.forEach((p, i) => {
        p.x = Math.round(WIDTH * (i ? 0.74 : 0.26));
        p.y = Math.round(height * 0.435);
        p.manual = false;
      });
      this.clear();
    }
    if (!this.anchor) return this.acquire(image, time);
    const exposure = average(image) - this.mean;
    const ok = this.anchor.every((p) => match(image, p, exposure, 10));
    const points = this.anchor.map((p) => ({
      x: p.x + p.dx,
      y: p.y + p.dy - 3,
    }));
    if (
      !ok ||
      Math.abs(exposure) > 45 ||
      points.some(
        (p) => p.x < 9 || p.x >= WIDTH - 9 || p.y < 18 || p.y > height - 24,
      )
    ) {
      return this.acquire(image, time);
    }
    const tapped = this.gesture(points, time, image);
    // Refresh the visual template separately from the resting geometry. A tap
    // may span several template updates, especially on a moving phone.
    if (time - this.since >= 165 || Math.abs(exposure) > 10)
      this.reference(image, points, time);
    return this.result(points, tapped);
  }
  // Adapt to each foot's range during the practice taps, then freeze it.
  learn(lane, peak) {
    this.thresholds[lane] = clamp(peak * 0.33, 1.55, 2.35);
  }
  gesture(points, time, image) {
    const x0 = points[0].x - points[1].x,
      y0 = points[0].y - points[1].y;
    const delta = { x: x0, y: y0 };
    // Reject interrupted capture rather than continuing a stale lift.
    if (this.history.length && time - this.history.at(-1).time > 300)
      this.settle(time);
    this.motion = [0, 0];
    const sample = { points, time, delta, image, mean: average(image) };
    const history = this.history;
    history.push(sample);
    while (history.length > 2 && time - history[0].time > 360) history.shift();
    if (time < this.scoreFrom || history.length < 2) return null;
    if (this.active !== null) {
      let x = delta.x - this.base.delta.x,
        y = delta.y - this.base.delta.y;
      // Correct the return as well as the initial lift. A rotating phone
      // can otherwise keep the raw toe separation far from its origin.
      const age = time - this.raisedAt;
      const fit =
        age < 430 ? surroundings(this.base, sample, this.active) : null;
      if (fit && fit.error < 7 && (fit.score > 0.25 || fit.d < 1.25)) {
        x = fit.x;
        y = fit.y;
      }
      const d = len(x, y);
      if (d > this.peak) {
        this.peak = d;
        this.axis = { x: x / d, y: y / d };
      }
      const projected = x * this.axis.x + y * this.axis.y;
      if (
        projected < Math.max(0.75, this.peak * 0.44) ||
        d < this.peak * 0.48
      ) {
        const lane = this.active;
        const duration = time - this.raisedAt;
        this.active = null;
        this.cooldownLane = lane;
        this.cooldown = time + 115;
        this.history = [sample];
        return this.confirmed && duration >= 44 && duration < 1500
          ? lane
          : null;
      }
      // A single camera frame cannot start a hold or register a tap.
      if (!this.confirmed) {
        if (
          fit &&
          fit.score > 0.28 &&
          fit.d >= this.confirmShift &&
          fit.x * this.axis.x + fit.y * this.axis.y > 1.1
        )
          this.confirmed = true;
        else if (this.frames >= 2) {
          this.active = null;
          return null;
        }
      }
      this.frames++;
      if (time - this.raisedAt > 1750) {
        this.active = null;
        this.history = [sample];
      }
      return null;
    }
    if (time < this.cooldown && history.length > 2) history.shift();
    // Subtract the motion shared by both feet. On a plain floor we estimate
    // the phone's velocity from the frames immediately preceding the lift.
    let best = null;
    for (let j = history.length - 2; j >= 0; j--) {
      const base = history[j],
        dt = time - base.time;
      if (dt > 170 && (j < history.length - 2 || dt > 300)) break;
      const x = delta.x - base.delta.x,
        y = delta.y - base.delta.y;
      const d = len(x, y);
      if (d < 0.65) continue;
      let prev = j;
      while (prev > 0 && base.time - history[prev].time < 90) prev--;
      const start = history[prev];
      const scale =
        start === base ? 0 : Math.min(1.5, dt / (base.time - start.time));
      const distances = points.map((p, i) => {
        const a = base.points[i],
          b = start.points[i];
        return len(
          p.x - a.x - (a.x - b.x) * scale,
          p.y - a.y - (a.y - b.y) * scale,
        );
      });
      const lane = distances[0] > distances[1] ? 0 : 1;
      if (time < this.cooldown && lane === this.cooldownLane) continue;
      const threshold = this.thresholds[lane] * this.factor;
      const dominance = distances[lane] - distances[1 - lane];
      if (
        d < Math.max(1.55, threshold) * 0.5 ||
        dominance < Math.max(0.5, threshold * 0.24) ||
        distances[lane] < 0.7 * d
      )
        continue;
      // Look farther back for small or slow lifts, while favoring recent
      // frames during a fast sequence of opposite-foot taps.
      const score = dominance / (0.7 + dt / 165 + Math.max(0, dt - 115) / 45);
      if (!best || score > best.score) best = { score, lane, x, y, d, base };
    }
    if (!best) return null;
    const fits = [0, 1].map((lane) => surroundings(best.base, sample, lane));
    const lane =
      (fits[1 - best.lane]?.score || 0) > (fits[best.lane]?.score || 0) + 0.1
        ? 1 - best.lane
        : best.lane;
    const fit = fits[lane];
    if (!fit || (lane === this.cooldownLane && time < this.cooldown))
      return null;
    const alignment = (fit.x * best.x + fit.y * best.y) / best.d;
    // Show small changes immediately, while scoring still requires a
    // consistent direction over multiple frames and a return to rest.
    if (alignment > 0.6 && fit.score > 0.17)
      this.motion[lane] = Math.min(0.6, fit.d / 5);
    // Permit subtler shifts only with a clean match and a stationary
    // reference foot. This protects high sensitivity against wrist roll.
    const p = points[1 - lane],
      q = best.base.points[1 - lane];
    const steady =
      fit.score > 0.62 && len(p.x - q.x, p.y - q.y) < 0.6 && fit.error < 1.5;
    const minShift = steady ? this.minShift : 1.7;
    if (
      fit.d < Math.max(minShift, this.thresholds[lane] * this.factor) ||
      // Ignore a small residual if most of the apparent shift was camera roll.
      fit.d < best.d * 0.4 ||
      alignment < 1.0 ||
      fit.score < 0.32
    )
      return null;
    this.confirmShift = minShift;
    this.active = lane;
    this.raisedAt = time;
    this.base = best.base;
    this.confirmed = false;
    this.peak = fit.d;
    this.axis = { x: fit.x / fit.d, y: fit.y / fit.d };
    this.frames = 1;
    return null;
  }
  result(points, tapped = null, found = null, dark = false) {
    return {
      // The rings are usable immediately. Only gesture scoring needs history.
      ready: !!this.anchor,
      dark,
      feet: points.map((p, i) => ({
        x: p.x / WIDTH,
        y: p.y / this.height,
        found: found ? !!found[i] : !!this.anchor,
        manual: !!this.guides[i].manual,
        motion: this.active === i ? 0.65 : this.motion?.[i] || 0,
        raisedAt: this.active === i ? this.raisedAt : null,
        raised: this.active === i && this.confirmed,
        tap: tapped === i,
        peak: tapped === i ? this.peak : 0,
      })),
    };
  }
}
