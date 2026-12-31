import test from "node:test";
import assert from "node:assert/strict";
import { Motion, WIDTH, grayscale } from "../src/motion.js";
import { Scene, random } from "./support/feet.js";
import { match } from "./support/score.js";

const H = 214;
const looks = {
  carpet: { floor: "carpet", floorColor: "#a58f78", shoe: "#24252c" },
  wood: { floor: "wood", floorColor: "#b98a5a", shoe: "#e8e6e2", bare: true },
  plain: { floor: "plain", floorColor: "#c9c2b4", shoe: "#7a7f8a" },
};
// Four kinds of steps, one foot after the other.
const lift = { kind: "stomp", height: 9, rise: 220, fall: 140 };
const slow = { kind: "stomp", height: 14, rise: 420, fall: 280 };
const side = { kind: "stomp", height: 4, rise: 220, fall: 140, slide: 9 };
const quick = { kind: "stomp", height: 6, rise: 130, fall: 90 };
const steps = [lift, lift, slow, slow, side, quick, quick].map((kind, i) => {
  const at = [1500, 2200, 3100, 4000, 4700, 5100, 5400][i];
  return {
    hold: 0,
    ...kind,
    lane: i % 2,
    at,
    from: at - kind.rise - kind.fall,
  };
});
function draw(options, length) {
  const scene = new Scene({
    seed: 5,
    width: WIDTH,
    height: H,
    samples: 2,
    camera: { x: 0, y: 22, z: 95, pitch: 5, roll: 0, yaw: 0 },
    ...options,
  });
  return Array.from({ length: (length * 30) / 1000 }, (_, i) => {
    const time = (i * 1000) / 30,
      rgba = scene.frame(time),
      gray = new Float32Array(WIDTH * H);
    for (let p = 0; p < gray.length; p++)
      gray[p] = (rgba[4 * p] + 2 * rgba[4 * p + 1] + rgba[4 * p + 2]) / 4;
    return { time, gray };
  });
}
function watch(frames, motion = new Motion()) {
  const moves = [];
  moves.counted = 0;
  for (const { time, gray } of frames)
    motion.update(gray, time).feet.forEach((f, lane) => {
      if (f.fresh) moves.counted++;
      if (f.at !== null) moves.push({ lane, from: f.began, to: f.at });
    });
  return moves;
}

for (const [name, look] of Object.entries(looks))
  test(`lifts, slow lifts, side steps and quick steps all register on ${name}`, () => {
    const moves = watch(draw({ ...look, events: steps }, 5900));
    const { hits, wrong, phantom, late } = match(steps, moves);
    assert.equal(hits, steps.length);
    assert.ok(wrong + phantom <= 2, `${wrong} + ${phantom}`);
    assert.ok(Math.abs(moves.counted - steps.length) <= 2, moves.counted);
    late.sort((a, b) => a - b);
    assert.ok(Math.abs(late[3]) < 50, late.join(" "));
  });
test("holding the phone in a normal hand does not make steps", () => {
  const frames = draw({ ...looks.wood, shake: 1.2, sway: 1.2 }, 5000);
  assert.ok(watch(frames).counted <= 1);
});

// A speckled floor with two dark blocks for feet.
const rand = random(3);
const speckle = Float32Array.from(
  { length: 300 * 300 },
  () => 110 + 50 * rand(),
);
const smooth = speckle.map((_, i) => {
  let sum = 0;
  for (const d of [0, 1, 2, 300, 301, 302, 600, 601, 602])
    sum += speckle[(i + d) % speckle.length];
  return sum / 9;
});
function picture({ feet, shift = 0, light = 1 }) {
  const out = new Float32Array(WIDTH * H);
  // Edges fade over a few pixels, as in a real photo.
  const inside = (distance) => Math.max(0, Math.min(1, distance / 4 + 0.5));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < WIDTH; x++) {
      const foot = Math.max(
        ...feet.map(
          ([fx, fy]) =>
            inside(13 - Math.abs(x + shift - fx)) *
            inside(32 - Math.abs(y - fy)),
        ),
      );
      const floor = smooth[(y + 20) * 300 + x + 20 + shift];
      out[y * WIDTH + x] = light * (floor + (45 - floor) * foot);
    }
  return out;
}
// Moves one block up and down again, `change` may alter each picture.
function hop(
  which,
  places,
  { motion = new Motion(), change = () => ({}) } = {},
) {
  const frames = Array.from({ length: 45 }, (_, i) => {
    const up = i > 14 && i < 26 ? 14 * Math.sin(((i - 14) / 12) * Math.PI) : 0;
    const feet = places.map(([x, y], n) => [x, n === which ? y - up : y]);
    return { time: i * 33.3, gray: picture({ feet, ...change(i) }) };
  });
  return watch(frames, motion);
}
const middle = [
  [45, 110],
  [115, 110],
];
test("each foot answers on its own side only", () => {
  for (const lane of [0, 1]) {
    const moves = hop(lane, middle);
    assert.equal(moves.counted, 1);
    assert.ok(moves.every((m) => m.lane === lane));
  }
});
test("the phone moving, a light change and a flicker are not steps", () => {
  const still = (change) => hop(-1, middle, { change });
  assert.equal(still((i) => ({ shift: Math.round(i / 2) })).counted, 0);
  assert.equal(still((i) => ({ light: i > 20 ? 0.8 : 1 })).counted, 0);
  assert.equal(still((i) => ({ light: i % 2 ? 0.9 : 1 })).counted, 0);
});
test("a foot still registers while the phone moves", () => {
  const moves = hop(1, middle, { change: (i) => ({ shift: i >> 1 }) });
  assert.ok(moves.some((m) => m.lane === 1));
  assert.ok(moves.every((m) => m.lane === 1));
});
test("the line moves between feet that are not in the middle", () => {
  const motion = new Motion();
  const aside = [
    [90, 110],
    [135, 110],
  ];
  let moves;
  for (let i = 0; i < 8; i++) {
    moves = hop(i % 2, aside, { motion });
    motion.settle(-Infinity);
  }
  assert.ok(motion.divider > 0.62 && motion.divider < 0.78, motion.divider);
  assert.ok(moves.every((m) => m.lane === 1));
  assert.ok(hop(0, aside, { motion }).every((m) => m.lane === 0));
  // A line that was dragged by hand stays where it is.
  const fixed = new Motion();
  fixed.auto = false;
  for (let i = 0; i < 8; i++) hop(i % 2, aside, { motion: fixed });
  assert.equal(fixed.divider, 0.5);
});
test("sensitivity decides how small a movement may be", () => {
  const levels = ["low", "normal", "high"].map((name) => {
    const motion = new Motion(name);
    for (let i = 0; i < 40; i++)
      motion.update(picture({ feet: middle }), i * 33);
    return motion.result().feet[0].need;
  });
  assert.ok(levels[0] > levels[1] && levels[1] > levels[2], levels.join());
});
test("darkness is reported and does not count as movement", () => {
  const motion = new Motion();
  let result;
  for (let i = 0; i < 30; i++)
    result = motion.update(
      picture({ feet: middle, light: i < 15 ? 1 : 0.02 }),
      i * 33,
    );
  assert.equal(result.dark, true);
  assert.equal(result.ready, false);
  assert.ok(result.feet.every((f) => !f.moving));
  // Neither does the picture coming back.
  for (let i = 30; i < 60; i++) {
    result = motion.update(picture({ feet: middle }), i * 33);
    assert.ok(result.feet.every((f) => !f.started));
  }
  assert.equal(result.ready, true);
});
test("camera pixels are averaged to one grey picture", () => {
  const rgba = new Uint8ClampedArray(4 * 320 * 8).fill(80);
  for (let i = 0; i < 320 * 4; i++) rgba[i] = 160;
  const gray = grayscale(rgba);
  assert.equal(gray.length, WIDTH * 4);
  assert.equal(gray[0], 120);
  assert.equal(gray.at(-1), 80);
});
