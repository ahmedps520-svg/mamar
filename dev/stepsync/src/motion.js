// MediaPipe uses the person's anatomical left (indices 23,25,27).
// Mirror only the presentation, never the input to the model.
export function measure(points) {
  if (!points) return null;
  const legs = points.slice(23, 29);
  if (
    legs.length !== 6 ||
    legs.some(
      (p) =>
        p.visibility < 0.52 ||
        p.y < 0.01 ||
        p.y > 0.988 ||
        p.x < 0.015 ||
        p.x > 0.985,
    )
  )
    return null;
  const [lh, rh, lk, rk, la, ra] = legs;
  const span = Math.max(la.y - lh.y, ra.y - rh.y);
  if (span < 0.15) return null;
  return {
    span,
    knees: rk.y - lk.y,
    ankles: ra.y - la.y,
    level:
      Math.abs(ra.y - la.y) < 0.105 * span &&
      Math.abs(rk.y - lk.y) < 0.17 * span,
  };
}

export class Motion {
  constructor(sensitivity) {
    this.threshold = { low: 0.21, normal: 0.14, high: 0.09 }[sensitivity];
    this.base = null;
    this.reset();
  }
  reset() {
    this.since = null;
    this.sample = null;
    this.down = [false, false];
    this.smoothed = [0, 0];
  }
  calibrate(m, now) {
    if (!m?.level) {
      this.reset();
      return 0;
    }
    if (this.since === null) {
      this.since = now;
      this.sample = { ...m };
    }
    for (const key of ["span", "knees", "ankles"])
      this.sample[key] += (m[key] - this.sample[key]) * 0.15;
    const progress = Math.min(1, (now - this.since) / 1600);
    if (progress === 1) this.base = this.sample;
    return progress;
  }
  // Subtract opposite-side heights to reject camera motion and vertical body bounce.
  // Hysteresis lets the player hold a knee up without repeated triggers.
  track(m) {
    const b = this.base;
    const scale = Math.max(b.span * 0.7, m.span);
    return [0, 1].map((i) => {
      const sign = i ? -1 : 1;
      const lift =
        Math.max(0, sign * (m.knees - b.knees), sign * (m.ankles - b.ankles)) /
        scale;
      this.smoothed[i] += (lift - this.smoothed[i]) * 0.74;
      this.down[i] =
        this.smoothed[i] > this.threshold * (this.down[i] ? 0.48 : 1);
      return {
        amount: Math.min(1, this.smoothed[i] / this.threshold),
        down: this.down[i],
      };
    });
  }
}
