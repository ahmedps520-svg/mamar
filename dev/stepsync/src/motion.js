// At this resolution a toe is typically 20–45 pixels wide. Work on a small
// grayscale image so the camera loop can keep up with a handheld phone.
export const WIDTH = 192;
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
const len = (x, y) => Math.hypot(x, y);
const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const at = (x, y) => Math.round(y) * WIDTH + Math.round(x);

export function grayscale(rgba) {
  const image = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; i < image.length; i++, j += 4)
    image[i] = (rgba[j] + 2 * rgba[j + 1] + rgba[j + 2]) >> 2;
  return image;
}

// Look for a curved toe/floor boundary in each guide. The sign of the
// contrast is immaterial (light socks on dark floors work too).
function locate(image, guide, manual) {
  const h = image.length / WIDTH;
  const cx = guide.x,
    cy = guide.y;
  let best = 0,
    found = null;
  for (const r of [10, 15, 20, 25]) {
    const arc = [];
    for (let a = -1.55; a <= 1.55; a += 0.22) {
      const x = Math.sin(a),
        y = -Math.cos(a);
      arc.push([
        at(x * (r - 4), r + y * (r - 4)),
        at(x * (r + 4), r + y * (r + 4)),
      ]);
    }
    const reach = manual ? 9 : 29;
    for (let y = cy - reach; y <= cy + reach; y += 2) {
      if (y < 25 || y > h - 36) continue;
      for (let x = cx - reach; x <= cx + reach; x += 2) {
        if (x < 31 || x >= WIDTH - 31) continue;
        const p = at(x, y);
        let total = 0,
          consistent = 0;
        for (const [a, b] of arc) {
          const d = image[p + a] - image[p + b];
          total += clamp(d, -95, 95);
          consistent += clamp(d / 18, -1, 1);
        }
        const strength =
          Math.abs(total / arc.length) * Math.abs(consistent / arc.length);
        const score = strength / (1 + ((cx - x) ** 2 + (cy - y) ** 2) / 900);
        if (score > best) {
          best = score;
          found = { x, y };
        }
      }
    }
  }
  if (best > 7) return found;
  return manual ? { x: cx, y: cy } : null;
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
    contrast: Math.sqrt(Math.max(0, variance / values.length - mean ** 2)),
    dx: 0,
    dy: 0,
  };
}

function match(image, p, exposure, range) {
  const { x, y, w, h, offsets, values } = p;
  const height = image.length / WIDTH;
  function cost(dx, dy) {
    if (x + dx < w || x + dx >= WIDTH - w || y + dy < h || y + dy >= height - h)
      return Infinity;
    const pos = at(x + dx, y + dy);
    let sum = 0;
    for (let n = 0; n < values.length; n++)
      sum += Math.abs(image[pos + offsets[n]] - values[n] - exposure);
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
  if (w < 12) {
    // Fine search near the last position prevents jumps between similar patches.
    search(Math.round(p.dx), Math.round(p.dy), 3, 1);
    if (best > p.contrast * 0.6)
      search(Math.round(p.dx), Math.round(p.dy), range, 2);
  } else search(Math.round(p.dx), Math.round(p.dy), range, 2);
  search(u, v, 2, 1);
  if (!Number.isFinite(best)) return false;
  const e = cost(u, v);
  const refine = (a, b) =>
    Number.isFinite(a + b)
      ? clamp((0.5 * (a - b)) / Math.max(0.1, a + b - 2 * e), -0.5, 0.5)
      : 0;
  p.dx = u + refine(cost(u - 1, v), cost(u + 1, v));
  p.dy = v + refine(cost(u, v - 1), cost(u, v + 1));
  return e < Math.max(6, p.contrast * 0.72);
}

function average(image) {
  let sum = 0;
  for (let i = 0; i < image.length; i += 17) sum += image[i];
  return sum / Math.ceil(image.length / 17);
}

// Fit a camera translation, roll and scale from textured floor patches.
// Median estimates keep an errant shadow or moving foot from steering the fit.
function stabilize(floor) {
  const scales = [],
    rolls = [];
  for (let i = 0; i < floor.length; i++) {
    const p = floor[i];
    for (const q of floor.slice(i + 1)) {
      const x = p.x - q.x,
        y = p.y - q.y,
        s = x * x + y * y;
      if (s < 36 * 36) continue;
      const u = p.dx - q.dx,
        v = p.dy - q.dy;
      scales.push((u * x + v * y) / s);
      rolls.push((v * x - u * y) / s);
    }
  }
  if (!scales.length || floor.length < 3) return null;
  const scale = median(scales),
    roll = median(rolls);
  const tx = median(floor.map((p) => p.dx - p.x * scale + p.y * roll));
  const ty = median(floor.map((p) => p.dy - p.y * scale - p.x * roll));
  const residual = (p) =>
    len(
      p.dx - tx - p.x * scale + p.y * roll,
      p.dy - ty - p.y * scale - p.x * roll,
    );
  if (
    Math.abs(scale) > 0.15 ||
    Math.abs(roll) > 0.15 ||
    median(floor.map(residual)) > 1.15
  )
    return null;
  return residual;
}

export class FootTracker {
  constructor(sensitivity = "normal") {
    this.factor = { low: 1.42, normal: 1, high: 0.75 }[sensitivity];
    this.thresholds = [1.55, 1.55];
    this.history = [];
    this.guides = [0.26, 0.74].map((x) => ({ x: Math.round(WIDTH * x), y: 0 }));
    this.cooldown = 0;
  }
  aim(lane, x, y) {
    this.guides[lane] = {
      x: clamp(Math.round(x * WIDTH), 26, WIDTH - 27),
      y: clamp(Math.round(y * this.height), 26, this.height - 31),
      manual: true,
    };
    this.thresholds[lane] = 1.55;
    this.clear();
  }
  clear() {
    this.active = null;
    this.history = [];
    this.anchor = null;
  }
  reference(image, points, time) {
    this.anchor = points.map(({ x, y }) =>
      patch(image, Math.round(x), Math.round(y) + 6, 20, 14, 2),
    );
    this.floor = [];
    const top = Math.min(...points.map((p) => p.y));
    for (const y of [Math.round(top * 0.24), Math.round(top * 0.62)]) {
      for (const x of [23, 72, 120, 169]) {
        if (y < 9 || y > top - 15) continue;
        const p = patch(image, x, y, 8, 8, 2);
        if (p.contrast >= 3.5) this.floor.push(p);
      }
    }

    this.mean = average(image);
    this.since = time;
  }
  update(image, time) {
    const height = image.length / WIDTH;
    if (this.height !== height) {
      this.height = height;
      this.guides.forEach((p) => {
        p.y = Math.round(height * 0.435);
        p.manual = false;
      });
      this.clear();
    }
    if (!this.anchor) {
      const points = this.guides.map((g) => locate(image, g, g.manual));
      if (points.every(Boolean)) {
        this.reference(image, points, time);
        if (this.anchor.some((p) => p.contrast < 7)) this.clear();
      }
      this.cooldownLane = null;
      this.validFrom = this.cooldown = time + 230;
      return this.result(
        points.map((p, i) => p || this.guides[i]),
        false,
      );
    }
    const exposure = average(image) - this.mean;
    const ok = this.anchor.every((p) => match(image, p, exposure, 10));
    const points = this.anchor.map((p) => ({
      x: p.x + p.dx,
      y: p.y + p.dy - 6,
    }));
    if (
      !ok ||
      Math.abs(exposure) > 45 ||
      points.some(
        (p) => p.x < 22 || p.x >= WIDTH - 22 || p.y < 18 || p.y > height - 24,
      )
    ) {
      this.clear();
      return this.result(this.guides, false);
    }
    const floorMotion = stabilize(
      this.floor.filter((p) => match(image, p, exposure, 6)),
    );
    const tapped = this.gesture(points, time, floorMotion);
    // Refresh the visual template separately from the resting geometry. A tap
    // may span several template updates, especially on a moving phone.
    if (time - this.since >= 165 || Math.abs(exposure) > 10)
      this.reference(image, points, time);
    return this.result(points, time >= this.validFrom, tapped);
  }
  // Adapt to each foot's range during the practice taps, then freeze it.
  learn(lane, peak) {
    this.thresholds[lane] = clamp(peak * 0.33, 1.13, 2.35);
  }
  gesture(points, time, floorMotion) {
    const x0 = points[0].x - points[1].x,
      y0 = points[0].y - points[1].y;
    const delta = { x: x0, y: y0 };
    const sample = { points, time, delta };
    const history = this.history;
    history.push(sample);
    while (history.length > 2 && time - history[0].time > 360) history.shift();
    if (time < this.validFrom || history.length < 2) return null;
    if (this.active !== null) {
      const x = delta.x - this.origin.x,
        y = delta.y - this.origin.y;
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
        return this.frames >= 2 && duration >= 44 && duration < 1500
          ? lane
          : null;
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
      if (dt > 130) break;
      const x = delta.x - base.delta.x,
        y = delta.y - base.delta.y;
      const d = len(x, y);
      if (d < 0.8) continue;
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
        d < threshold ||
        dominance < Math.max(0.62, threshold * 0.4) ||
        distances[lane] < 0.7 * d
      )
        continue;
      if (floorMotion) {
        const a = floorMotion(this.anchor[lane]),
          b = floorMotion(this.anchor[1 - lane]);
        if (Math.max(a, b) < threshold * 0.65 || a < b * 0.5) continue;
      }
      const score = dominance / (0.7 + dt / 165);
      if (!best || score > best.score) best = { score, lane, x, y, d, base };
    }
    if (best) {
      this.active = best.lane;
      this.raisedAt = time;
      this.origin = { ...best.base.delta };
      this.peak = best.d;
      this.axis = { x: best.x / best.d, y: best.y / best.d };
      this.frames = 1;
    }
    return null;
  }
  result(points, ready, tapped = null) {
    return {
      ready: !!this.anchor && ready,
      feet: points.map((p, i) => ({
        x: p.x / WIDTH,
        y: p.y / this.height,
        raised: this.active === i,
        tap: tapped === i,
        peak: tapped === i ? this.peak : 0,
      })),
    };
  }
}
