import test from "node:test";
import assert from "node:assert/strict";
import { FootTracker, WIDTH } from "../src/motion.js";
import { Round } from "../src/game.js";

// Deterministic, synthetic camera frames with two rounded toe tips, moving
// independently of a handheld camera looking down at the floor.
function pixels({
  left = 0,
  right = 0,
  tx = 0,
  ty = 0,
  light = 0,
  pattern = true,
  invert = false,
  empty = false,
  rotate = 0,
  zoom = 1,
  centers = [48, 151],
  noiseLevel = 0,
  seed = 1234,
} = {}) {
  const a = new Uint8Array(WIDTH * 256);
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < WIDTH; i++) {
      const x = (i - 96 - tx) * zoom + 96 + rotate * (j - 110),
        y = (j - 110 - ty) * zoom + 110 - rotate * (i - 96);
      const noise = pattern
        ? Math.sin(x * 1.1 + y * 0.8) * 6 +
          Math.cos(x * 0.41 - y * 1.7) * 4 +
          Math.sin(x * 0.13 * y * 0.021) * 8
        : 0;
      let value = 159 + noise;
      const side = x > 96 ? 1 : 0,
        lift = side ? right : left;
      const dx = x - centers[side] - (side ? 1 : -1) * 0.36 * lift;
      const dy = Math.min(0, y - 127 + lift);
      const blend = Math.min(1, Math.max(0, (17.5 - Math.hypot(dx, dy)) / 2));
      if (!empty) value += blend * (30 + Math.cos(y * 0.55) * 4 - value);
      if (noiseLevel) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        value += (seed / 4294967296 - 0.5) * noiseLevel;
      }
      a[j * WIDTH + i] = (invert ? 240 - value : value) + light;
    }
  return a;
}
function fixture(options = {}) {
  const m = new FootTracker();
  let now = 0,
    taps = [];
  function step(props = {}) {
    now += 34;
    const f = m.update(pixels({ ...options, ...props }), now);
    f.feet.forEach((p, i) => {
      if (p.tap) taps.push(i);
    });
    return f;
  }
  let rest;
  for (let i = 0; i < 12; i++) rest = step();
  return { rest, step, taps, m };
}
for (const options of [{}, { pattern: false }, { invert: true }]) {
  test(
    "locate toe tips and score one tap per return " + JSON.stringify(options),
    () => {
      const { rest, step, taps } = fixture(options);
      assert.equal(rest.ready, true);
      assert.ok(Math.abs(rest.feet[0].x - 0.25) < 0.04);
      assert.ok(Math.abs(rest.feet[1].y - 0.43) < 0.04);
      for (const side of ["left", "right"]) {
        for (const lift of [0, 0, 0, 1, 3, 5, 6, 5, 2, 0, 0])
          step({ [side]: lift });
      }
      assert.deepEqual(taps, [0, 1]);
    },
  );
}
test("no triggers from a shared pan, small rotation and exposure changes", () => {
  const { step, taps } = fixture();
  for (let i = 0; i < 90; i++) {
    const p = step({
      tx: 4 * Math.sin(i * 0.25),
      ty: 6 * Math.sin(i * 0.14),
      light: Math.round(10 * Math.cos(i * 0.18)),
      rotate: 0.027 * Math.cos(i * 0.2),
    });
    assert.equal(p.ready, true);
  }
  assert.deepEqual(taps, []);
});
test("track taps through camera drift, including a long hold", () => {
  const { step, taps } = fixture();
  for (let i = 0; i < 64; i++) {
    const f = step({
      left: i >= 4 && i < 36 ? 5 : 0,
      right: i >= 48 && i < 53 ? 4 : 0,
      tx: i * 0.13,
      ty: Math.cos(i * 0.2) * 2,
    });
    if (i >= 6 && i < 35) assert.equal(f.feet[0].raised, true);
  }
  assert.deepEqual(taps, [0, 1]);
});
test("blank view cannot start, track or trigger", () => {
  const { rest } = fixture({ empty: true, pattern: false });
  assert.equal(rest.ready, false);
  const { step, taps } = fixture();
  assert.equal(step({ empty: true, pattern: false }).ready, false);
  assert.deepEqual(taps, []);
});
test("only a return to the floor hits the beat", () => {
  const { step } = fixture();
  const round = new Round("easy", () => {});
  for (let t = 1800; t <= 2100; t += 40) {
    const f = step({ left: t >= 1840 && t < 2000 ? 4 : 0 });
    if (f.feet[0].tap) round.press(0, t, "tap");
    if (t < 2000) assert.equal(round.score, 0);
  }
  assert.equal(round.score, 100);
});
test("an immediate tap on the opposite foot is independent of the first foot's cooldown", () => {
  const { step, taps } = fixture();
  step({ left: 5 });
  step({ left: 5 });
  step();
  step({ right: 5 });
  step({ right: 5 });
  step();
  assert.deepEqual(taps, [0, 1]);
});
test("practice taps set independent thresholds without changing the other foot", () => {
  const { m } = fixture();
  m.learn(0, 3);
  m.learn(1, 7);
  assert.ok(m.thresholds[0] < m.thresholds[1]);
  m.aim(0, 0.26, 0.43);
  assert.equal(m.thresholds[0], 1.55);
  assert.ok(m.thresholds[1] > 1.55);
});
test("one noisy frame never counts as a tap", () => {
  const { step, taps } = fixture();
  assert.equal(step({ left: 5 }).feet[0].raised, false);
  step();
  step();
  assert.deepEqual(taps, []);
});
test("track alternating toe taps of different sizes under handheld drift", () => {
  const { step, taps } = fixture();
  const heights = [4, 5, 3, 6, 8, 5, 4, 4];
  for (let i = 0; i < heights.length * 16; i++) {
    const beat = Math.floor(i / 16);
    const lift =
      heights[beat] *
      ([0, 0, 0, 0, 0.33, 0.68, 0.95, 1, 0.9, 0.55, 0][i % 16] || 0);
    step({
      tx: 2.1 * Math.sin(i * 0.265),
      ty: 4 * Math.cos(i * 0.15),
      rotate: 0.011 * Math.sin(i * 0.26),
      light: Math.round(3 * Math.cos(i * 0.08)),
      [beat % 2 ? "right" : "left"]: lift,
    });
  }
  assert.deepEqual(taps, [0, 1, 0, 1, 0, 1, 0, 1]);
});

test("automatic setup finds feet higher and lower in the preview, without practice taps", () => {
  for (const ty of [-44, 48]) {
    const { rest, taps } = fixture({ ty });
    assert.equal(rest.ready, true);
    assert.ok(
      rest.feet.every((f) => f.found && Math.abs(f.y * 256 - (110 + ty)) < 6),
    );
    assert.deepEqual(taps, []);
  }
});
test("a dark or blank view stays uncalibrated even after touching the preview", () => {
  const m = new FootTracker();
  const dark = new Uint8Array(WIDTH * 256);
  assert.equal(m.update(dark, 0).dark, true);
  m.aim(0, 0.26, 0.43);
  m.aim(1, 0.75, 0.43);
  const result = m.update(dark, 300);
  assert.equal(result.ready, false);
  assert.ok(result.feet.every((f) => !f.found));
});
test("settling after a flashlight change or starting a game clears unfinished lifts", () => {
  const { m, step, taps } = fixture();
  step({ left: 5 });
  assert.equal(step({ left: 6 }).feet[0].raised, true);
  m.settle(14 * 34);
  for (let i = 0; i < 12; i++) {
    const f = step({ light: i < 4 ? 23 : 0 });
    assert.ok(f.feet.every((p) => !p.raised));
  }
  assert.deepEqual(taps, []);
});
for (const pattern of [true, false]) {
  test(
    "no taps or holds when the phone rolls and changes height over a " +
      (pattern ? "textured" : "plain") +
      " floor",
    () => {
      const { step, taps } = fixture({ pattern });
      for (let i = 0; i < 92; i++) {
        const f = step({
          tx: 4.5 * Math.sin(0.22 * i) + 1.1 * Math.cos(0.43 * i),
          ty: 5 * Math.sin(0.17 * i) + 0.9 * Math.cos(0.51 * i),
          rotate: 0.06 * Math.cos(0.214 * i) + 0.006 * Math.sin(0.33 * i),
          zoom: 1 + 0.034 * Math.cos(0.23 * i),
          light: 5 * Math.sin(0.18 * i),
          noiseLevel: 3,
          seed: i + 50,
        });
        assert.equal(f.ready, true);
        assert.ok(
          f.feet.every((p) => !p.raised && !p.tap),
          "unexpected input at frame " + i,
        );
      }
      assert.deepEqual(taps, []);
    },
  );
}

test("a pair enables Start on the first frame, even with long gaps and repeated acquisition", () => {
  const tracker = new FootTracker();
  for (const t of [0, 205, 415, 620, 1080, 1280]) {
    const f = tracker.update(pixels({ light: t === 415 ? 60 : 0 }), t);
    assert.equal(f.ready, true);
    assert.ok(f.feet.every((p) => p.found && !p.tap && !p.raised));
  }
});

test("manual rings stay where touched near a side and a slow feed can still score", () => {
  const tracker = new FootTracker();
  const frame = (right = 0) => pixels({ centers: [38, 175], ty: 39, right });
  const auto = tracker.update(frame(), 0);
  assert.ok(auto.feet[1].x > 0.86);
  tracker.aim(0, 38 / WIDTH, 149 / 256);
  tracker.aim(1, 175 / WIDTH, 149 / 256);
  const aligned = tracker.update(frame(), 30);
  assert.equal(aligned.ready, true);
  assert.deepEqual(
    aligned.feet.map((f) => f.x * WIDTH),
    [38, 175],
  );
  const taps = [];
  for (const [i, lift] of [0, 0, 6, 6, 6, 0, 0].entries()) {
    const f = tracker.update(frame(lift), 30 + (i + 1) * 210);
    assert.equal(f.ready, true);
    f.feet.forEach((foot, lane) => {
      if (foot.tap) taps.push(lane);
    });
  }
  assert.deepEqual(taps, [1]);
});

test("small alternating taps still return to the correct side during handheld sway", () => {
  const { step, taps } = fixture();
  let matched = 0;
  const amplitude = [0, 0, 0, 0, 0.1, 0.45, 0.8, 1, 0.9, 0.7, 0.4, 0, 0, 0, 0];
  for (let i = 0; i < 180; i++) {
    const side = Math.floor(i / 15) % 2;
    const f = step({
      tx: 3.5 * Math.sin(0.22 * i) + 0.9 * Math.cos(0.43 * i),
      ty: 3.8 * Math.sin(0.17 * i) + 0.7 * Math.cos(0.51 * i),
      zoom: 1 + 0.009 * Math.cos(0.23 * i),
      rotate: 0.022 * Math.cos(0.214 * i) + 0.006 * Math.sin(0.33 * i),
      light: 5 * Math.sin(0.18 * i),
      [side ? "right" : "left"]: 3.4 * amplitude[i % 15],
    });
    if (f.feet[side].tap && Math.abs((i % 15) - 10) <= 2) matched++;
  }
  assert.ok(matched >= 10, "matched " + matched + " of 12");
  assert.equal(taps.length, matched);
});
test("show a lift immediately without awarding a hit until it returns", () => {
  const { step, taps } = fixture();
  const first = step({ right: 4 });
  assert.ok(first.feet[1].motion > 0);
  assert.equal(first.feet[1].raised, false);
  assert.deepEqual(taps, []);
  assert.equal(step({ right: 4 }).feet[1].raised, true);
  step();
  assert.deepEqual(taps, [1]);
});
