// Turns camera frames into lifts and landings for each foot.
//
// 1. floor.js removes the movement of the phone, using the whole picture.
// 2. A grid of small windows over each forefoot measures what is left.
// 3. A lift grows well beyond the resting jitter of that same foot. The tap
//    counts when the toe comes back down, timed between two frames.
import { Floor, Pyramid, WIDTH, drift } from "./floor.js";
export { WIDTH };

export function grayscale(rgba) {
  const image = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; i < image.length; i++, j += 4)
    image[i] = (rgba[j] + 2 * rgba[j + 1] + rgba[j + 2]) >> 2;
  return image;
}
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));
// All movement is in pixels of the 320 px wide picture, all times in ms.
const LIFT = 0.7, // Movement beyond rest that starts a lift,
  JITTER = 4, // or this many times the usual jitter at rest.
  SUDDEN = 220, // A lift gets there quickly. Swaying takes longer.
  LANDED = 0.36, // Share of the highest lift at which the foot is down.
  LOWEST = 0.42,
  STILL = 80, // A foot that stops moving this long has landed too.
  LONGEST = 2600,
  RENEW = 260; // How often a resting foot gets a new reference frame.
// Windows over the forefoot, relative to the middle of the toes.
const grid = [];
for (let y = -16; y <= 24; y += 10)
  for (let x = -20; x <= 20; x += 10) grid.push([x, y]);
// The floor just around the foot.
const around = [
  [-22, -34],
  [0, -36],
  [22, -34],
  [-37, -18],
  [37, -18],
  [-38, 2],
  [38, 2],
  [-38, 22],
  [38, 22],
];
const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1];

// A half-size picture of the toes. It pulls the ring back onto the shoe when
// the floor fit has drifted, or when the foot itself has shuffled along.
const T = 11;
class Portrait {
  constructor() {
    this.pixels = new Float32Array((2 * T + 1) ** 2);
    this.scratch = new Float32Array(this.pixels.length);
    this.scores = new Float32Array(81);
    this.empty = true;
  }
  static cut({ w, h, data }, x, y, out) {
    let sum = 0,
      power = 0;
    for (let j = -T, n = 0; j <= T; j++)
      for (let i = -T; i <= T; i++, n++) {
        const v = data[clamp(y + j, 0, h - 1) * w + clamp(x + i, 0, w - 1)];
        out[n] = v;
        sum += v;
      }
    const mean = sum / out.length;
    for (let n = 0; n < out.length; n++) power += (out[n] -= mean) * out[n];
    const scale = 1 / Math.sqrt(power + 60);
    for (let n = 0; n < out.length; n++) out[n] *= scale;
    return out;
  }
  // Returns how far the toes are from the expected place, in full pixels.
  find(pyramid, spot) {
    const level = pyramid.levels[1];
    const x = Math.round(spot.x / 2),
      y = Math.round(spot.y / 2);
    if (this.empty) {
      Portrait.cut(level, x, y, this.pixels);
      this.empty = false;
      return null;
    }
    let best = -1,
      at = 40;
    for (let k = 0; k < 81; k++) {
      Portrait.cut(level, x + (k % 9) - 4, y + ((k / 9) | 0) - 4, this.scratch);
      let sum = 0;
      for (let n = 0; n < this.pixels.length; n++)
        sum += this.pixels[n] * this.scratch[n];
      this.scores[k] = sum;
      const dx = (k % 9) - 4,
        dy = ((k / 9) | 0) - 4;
      const score = sum - 0.002 * (dx * dx + dy * dy);
      if (score > best) {
        best = score;
        at = k;
      }
    }
    const score = this.scores[at];
    if (score < 0.72) return { x: 0, y: 0, score };
    const i = at % 9,
      j = (at / 9) | 0;
    const peak = (a, b) =>
      clamp((0.5 * (a - b)) / Math.min(-1e-4, a + b - 2 * score), -0.5, 0.5);
    const fx =
        i > 0 && i < 8 ? peak(this.scores[at - 1], this.scores[at + 1]) : 0,
      fy = j > 0 && j < 8 ? peak(this.scores[at - 9], this.scores[at + 9]) : 0;
    // Keep up with turning feet and changing light.
    Portrait.cut(level, x + i - 4, y + j - 4, this.scratch);
    for (let n = 0; n < this.pixels.length; n++)
      this.pixels[n] += 0.12 * (this.scratch[n] - this.pixels[n]);
    return {
      x: 2 * (x + i - 4 + fx) - spot.x,
      y: 2 * (y + j - 4 + fy) - spot.y,
      score,
    };
  }
}

class Foot {
  constructor() {
    this.toe = null;
    this.portrait = new Portrait();
    this.manual = false;
    this.cells = grid.map(() => ({
      x: 0,
      y: 0,
      weight: 0,
      rx: 0,
      ry: 0,
      noise: 0.25,
      active: 1,
      px: 0,
      py: 0,
      sx: 0,
      sy: 0,
      ok: false,
    }));
    this.border = around.map(() => ({ x: 0, y: 0, weight: 0 }));
    this.sizes = new Float32Array(grid.length);
    this.clear();
  }
  clear() {
    this.up = false;
    this.level = this.last = 0;
    this.quiet = 0.25;
    this.jitter = 0.08;
    this.peak = 0;
    this.pending = 0;
    this.moveX = this.moveY = 0;
    this.slowX = this.slowY = 0;
    this.seenX = this.seenY = 0;
    this.blockedUntil = 0;
    this.landedAt = this.lowAt = -Infinity;
    this.raisedAt = null;
    for (const c of this.cells) {
      c.rx = c.ry = 0;
      c.noise = 0.25;
    }
  }
  measure(floor, pyramid) {
    const { x, y } = this.toe;
    // The fit can be a pixel out next to one foot, mostly on boards and tiles.
    // Then the floor beside that foot is out by the same amount.
    const edge = this.border.filter(
      (c, i) =>
        drift(
          floor,
          pyramid,
          Math.round(x + around[i][0]),
          Math.round(y + around[i][1]),
          c,
        ) && c.weight > 1.5,
    );
    const trust = clamp((edge.length - 2) / 4, 0, 1);
    const ex = trust && trust * middle(edge.map((c) => c.x)),
      ey = trust && trust * middle(edge.map((c) => c.y));
    let sx = 0,
      sy = 0,
      total = 0;
    grid.forEach(([dx, dy], i) => {
      const c = this.cells[i];
      c.ok = drift(floor, pyramid, Math.round(x + dx), Math.round(y + dy), c);
      if (!c.ok) return;
      c.x -= ex;
      c.y -= ey;
      // Trouser legs and knees sway even while the foot rests.
      c.weight =
        (Math.min(c.weight, 6) * c.active) / (1 + (c.noise / 0.6) ** 2);
      sx += c.weight * (c.x - c.rx);
      sy += c.weight * (c.y - c.ry);
      total += c.weight;
    });
    this.total = total;
    this.moveX = total > 1 ? sx / total : 0;
    this.moveY = total > 1 ? sy / total : 0;
  }
  // Average distance from rest, without the part both feet share.
  distance(cx, cy) {
    if (this.total <= 1) return 0;
    this.cells.forEach((c, i) => {
      this.sizes[i] = c.ok ? Math.hypot(c.x - c.rx - cx, c.y - c.ry - cy) : 0;
    });
    // A lift moves the whole forefoot. A knee or a hem passing over a few
    // windows does not get to outvote the rest.
    const cap = 1.3 * this.sizes.slice().sort()[(grid.length * 0.72) | 0];
    let sum = 0;
    this.cells.forEach((c, i) => {
      if (c.ok) sum += c.weight * Math.min(cap, this.sizes[i]) ** 2;
    });
    return Math.sqrt(sum / this.total);
  }
  // Remember a pose, and tell how far the windows have moved away from it.
  mark(x, y) {
    for (const c of this.cells) {
      c[x] = c.x;
      c[y] = c.y;
    }
  }
  since(x, y) {
    let sum = 0;
    for (const c of this.cells)
      if (c.ok) sum += c.weight * ((c.x - c[x]) ** 2 + (c.y - c[y]) ** 2);
    return this.total > 1 ? Math.sqrt(sum / this.total) : 0;
  }
  // Windows that moved most in a real step show where the shoe is.
  favour() {
    let most = 0.5;
    for (const c of this.cells)
      most = Math.max(most, (c.reach = Math.hypot(c.px - c.rx, c.py - c.ry)));
    for (const c of this.cells)
      if (c.ok)
        c.active +=
          0.35 * (0.35 + 1.3 * Math.min(1, (1.4 * c.reach) / most) - c.active);
  }
  learn(amount, cx, cy) {
    for (const c of this.cells)
      if (c.ok)
        c.noise +=
          amount * (Math.hypot(c.x - c.rx - cx, c.y - c.ry - cy) - c.noise);
  }
  // Follow slow changes such as parallax while the foot is on the floor. Right
  // after a landing the change is the foot's own, and no news for the other.
  relax(amount, other, settled) {
    if (other) {
      if (settled) {
        this.slowX += amount * this.moveX;
        this.slowY += amount * this.moveY;
      }
      this.seenX = other.slowX;
      this.seenY = other.slowY;
    }
    for (const c of this.cells)
      if (c.ok) {
        c.rx += amount * (c.x - c.rx);
        c.ry += amount * (c.y - c.ry);
      }
  }
}

export class FootTracker {
  constructor(sensitivity = "normal") {
    this.feet = [new Foot(), new Foot()];
    this.setSensitivity(sensitivity);
    this.ready = this.lost = false;
  }
  setSensitivity(sensitivity) {
    this.factor = { low: 1.5, normal: 1, high: 0.72 }[sensitivity];
  }
  resize(height) {
    this.height = height;
    this.current = new Pyramid(height);
    // Feet usually share one reference frame of the floor. While one foot is
    // in the air, the other can move on to a newer one.
    this.spare = [
      new Pyramid(height),
      new Pyramid(height),
      new Pyramid(height),
    ];
    this.floors = [new Floor(height), new Floor(height)];
    this.ready = false;
  }
  // Put a foot's ring at a spot in the latest frame (fractions of its size).
  aim(lane, x, y, manual = true) {
    this.follow();
    const foot = this.feet[lane];
    foot.toe = this.inside(x * WIDTH, y * this.height);
    foot.manual = manual;
    foot.portrait.empty = true;
    foot.clear();
    this.ready = this.lost = false;
  }
  inside(x, y) {
    return { x: clamp(x, 12, WIDTH - 13), y: clamp(y, 14, this.height - 15) };
  }
  // The next frame becomes a new reference. Start from where the feet are now.
  follow() {
    if (this.ready) for (const f of this.feet) f.toe = this.position(f);
  }
  // Ignore movement for a moment, for example while the exposure changes.
  settle(time) {
    this.follow();
    for (const f of this.feet) {
      f.clear();
      f.blockedUntil = time + 150;
    }
    this.ready = this.lost = false;
  }
  position(foot) {
    const m = foot.floor.shift(foot.toe.x, foot.toe.y);
    return { x: foot.toe.x + m.x, y: foot.toe.y + m.y };
  }
  // What the other foot did since this one was last at rest on the floor.
  common(f, other) {
    if (f.up && other.up) return [0, 0];
    const x = other.moveX + other.slowX - f.seenX,
      y = other.moveY + other.slowY - f.seenY;
    return Math.hypot(x, y) < Math.hypot(f.moveX, f.moveY)
      ? [x, y]
      : [f.moveX, f.moveY];
  }
  // Make the current frame the new reference for these feet.
  anchor(feet, time) {
    const spots = this.feet.map((f) => (this.ready ? this.position(f) : f.toe));
    const [a, b] = spots;
    const bottom = Math.max(a.y, b.y);
    // Legs are far above the floor and swing with the phone. Shoes may lift.
    const weigh = (x, y) => {
      const leg = clamp(1 - (y - bottom - 15) / 25, 0.03, 1);
      return leg;
    };
    const kept = this.feet.find((f) => !feet.includes(f))?.floor;
    const floor = this.floors.find((v) => v !== kept);
    if (floor.reference) this.spare.push(floor.reference);
    floor.anchor(this.current, weigh);
    floor.anchoredAt = time;
    this.current = this.spare.pop();
    this.feet.forEach((f, i) => {
      if (!feet.includes(f)) return;
      f.floor = floor;
      if (!f.up) {
        const off = f.portrait.find(floor.reference, spots[i]);
        if (off) {
          spots[i].x += 0.5 * off.x;
          spots[i].y += 0.5 * off.y;
        }
      }
      f.toe = this.inside(spots[i].x, spots[i].y);
      for (const c of f.cells) {
        c.rx = c.ok ? c.rx - c.x : 0;
        c.ry = c.ok ? c.ry - c.y : 0;
      }
    });
  }
  update(image, time) {
    const height = image.length / WIDTH;
    if (this.height !== height) this.resize(height);
    this.current.load(image);
    let sum = 0;
    for (let i = 0; i < image.length; i += 97) sum += image[i];
    this.light = (sum * 97) / image.length;
    if (this.feet.some((f) => !f.toe)) return this.result();
    if (!this.ready) {
      for (const f of this.feet) for (const c of f.cells) c.ok = false;
      this.anchor(this.feet, time);
      this.ready = true;
      this.time = time;
      return this.result();
    }
    const dt = clamp(time - this.time, 1, 400);
    const [a, b] = this.feet;
    if (
      !a.floor.align(this.current) ||
      (b.floor !== a.floor && !b.floor.align(this.current))
    ) {
      return this.lose(time);
    }
    this.lost = false;
    a.measure(a.floor, this.current);
    b.measure(b.floor, this.current);
    // A shift that both feet share is parallax, never a step.
    const shared = [this.common(a, b), this.common(b, a)];
    this.feet.forEach((f, i) => {
      f.last = f.level;
      f.level = f.distance(...shared[i]);
    });
    const taps = this.feet.map((f, i) =>
      this.judge(f, this.feet[1 - i], time, dt, ...shared[i]),
    );
    this.time = time;
    const out = this.result(taps);
    const renew = this.feet.filter((f) => {
      const m = f.floor.shift(f.toe.x, f.toe.y),
        travel = Math.hypot(m.x, m.y);
      if (f.up) return travel > 80;
      const calm =
        !f.pending &&
        f.level < f.quiet + 0.3 * this.factor &&
        time > f.landedAt + 160;
      return travel > 40 || (calm && time - f.floor.anchoredAt > RENEW);
    });
    if (renew.length) this.anchor(renew, time);
    return out;
  }
  // The floor is gone: a covered lens, a wall, or the phone went down. Wait a
  // moment for it to come back, then ask for the feet to be found again.
  lose(time) {
    const gone = time - this.time;
    if (gone > 150) this.lost = true;
    if (gone > 700) {
      for (const f of this.feet) {
        f.clear();
        f.toe = null;
        f.manual = false;
      }
      this.ready = false;
    }
    return this.result();
  }
  judge(f, other, time, dt, cx, cy) {
    const limit = LIFT * this.factor * (1 + 0.3 * f.floor.bare);
    const start = f.quiet + Math.max(limit, JITTER * f.jitter);
    if (!f.up) {
      const crowded = other.up && f.level < 0.34 * other.level;
      // A step is sudden. Drifting past the limit is the phone, not the foot.
      if (f.level < f.quiet + (start - f.quiet) * 0.45) f.lowAt = time;
      const sudden = time - f.lowAt < SUDDEN;
      if (f.level > start && !crowded && sudden && time > f.blockedUntil) {
        if (!f.pending)
          f.pending =
            time - (dt * (f.level - start)) / Math.max(0.01, f.level - f.last);
        // One frame is never enough. It could be noise or a dropped frame.
        else {
          f.up = true;
          f.raisedAt = f.pending;
          f.peak = Math.max(f.level, f.last);
          f.pending = 0;
          f.mark("px", "py");
          f.mark("sx", "sy");
          f.stillSince = time;
        }
        return null;
      }
      f.pending = 0;
      const since = time - f.landedAt;
      // Feet rarely land exactly where they started. Accept the new spot.
      const pace = since > 40 && since < 220 ? 70 : 320;
      if (since > 40) f.relax(1 - Math.exp(-dt / pace), other, since >= 220);
      if (since > 250 && f.level < start) {
        f.learn(1 - Math.exp(-dt / 700), cx, cy);
        const k = 1 - Math.exp(-dt / 900);
        f.jitter +=
          k *
          (Math.min(Math.abs(f.level - f.quiet) * 1.25, 2 * f.jitter) -
            f.jitter);
        f.quiet += k * (f.level - f.quiet);
      }
      return null;
    }
    if (f.level > f.peak) {
      f.peak = f.level;
      f.mark("px", "py");
    }
    if (f.since("sx", "sy") > f.quiet + 0.2) {
      f.mark("sx", "sy");
      f.stillSince = time;
    }
    // A foot can come down beside its old spot. It leaves the top of the lift
    // and then stops moving, without ever getting back to where it began.
    const height = f.peak - f.quiet;
    const parked =
      time - f.stillSince > STILL &&
      (f.level < f.quiet + height * 0.62 ||
        f.since("px", "py") > f.quiet + height * 0.6);
    const down =
      f.quiet + Math.max(LOWEST * this.factor, (f.peak - f.quiet) * LANDED);
    const age = time - f.raisedAt;
    if (f.level <= down) {
      const at =
        time - (dt * (down - f.level)) / Math.max(0.01, f.last - f.level);
      const { peak, raisedAt } = f;
      this.land(f, time);
      // A real step is either clearly visible or takes a moment.
      if (at - raisedAt < (height < 1.6 * this.factor ? 75 : 20)) return null;
      f.favour();
      return { at: clamp(at, time - dt, time), peak };
    }
    if (parked) {
      const { peak, stillSince } = f;
      this.land(f, time);
      f.favour();
      f.relax(1);
      return { at: stillSince - 20, peak };
    }
    // Held far too long. The foot has moved to a new place.
    if (age > LONGEST) {
      this.land(f, time);
      f.relax(1);
    }
    return null;
  }
  land(f, time) {
    f.up = false;
    f.raisedAt = null;
    f.pending = 0;
    f.landedAt = time;
    f.blockedUntil = time + 70;
  }
  result(taps = [null, null]) {
    const ready = this.ready && !this.lost;
    return {
      ready,
      dark: this.light < 24,
      // A bare floor shows little to tell a moving phone from a moving foot.
      plain: this.ready && this.feet.some((f) => f.floor.bare === 1),
      feet: this.feet.map((f, i) => {
        const p = this.ready ? this.position(f) : f.toe;
        const span = Math.max(0, f.level - f.quiet);
        return {
          x: p ? p.x / WIDTH : i ? 0.7 : 0.3,
          y: p ? p.y / this.height : 0.6,
          found: !!f.toe,
          manual: f.manual,
          motion: clamp(span / 3, 0, 1),
          level: f.level,
          raised: f.up,
          raisedAt: f.raisedAt,
          tap: !!taps[i],
          tapAt: taps[i]?.at ?? null,
          peak: taps[i]?.peak ?? 0,
        };
      }),
    };
  }
}
