import test from "node:test";
import assert from "node:assert/strict";
import { FootTracker, WIDTH, grayscale } from "../src/motion.js";
import { Scene } from "./support/feet.js";
import { match } from "./support/score.js";

const H = 427;
const looks = {
  carpet: { floor: "carpet", floorColor: "#a58f78", shoe: "#24252c" },
  wood: { floor: "wood", floorColor: "#b98a5a", shoe: "#e8e6e2" },
  tile: { floor: "tile", floorColor: "#c9c2b4", shoe: "#7a7f8a" },
};
const camera = { x: 0, y: 22, z: 98, pitch: 3, roll: 0, yaw: 0 };
const tap = (lane, at, more) => ({
  lane,
  at,
  kind: "tap",
  height: 4.5,
  rise: 160,
  fall: 80,
  hold: 10,
  ...more,
});
// Feeds rendered frames to a tracker, as the camera would.
function film(
  options,
  length,
  { tracker = new FootTracker(), aim = true, change = (f) => f, fps = 30 } = {},
) {
  const scene = new Scene({
    width: WIDTH,
    height: H,
    samples: 1,
    seed: 3,
    camera,
    ...options,
  });
  tracker.resize(H);
  if (aim) scene.toes(0).forEach((p, i) => tracker.aim(i, p.x, p.y));
  const taps = [],
    results = [];
  for (let t = 0; t < length; t += 1000 / fps) {
    const result = tracker.update(
      change(grayscale(scene.frame(t)), t, scene),
      t,
    );
    result.feet.forEach(
      (f, lane) => f.tap && taps.push({ lane, time: f.tapAt }),
    );
    results.push({ t, ...result });
  }
  return { taps, results, scene, tracker };
}

for (const [name, look] of Object.entries(looks))
  test(`every step on ${name} counts once, on the correct foot and close to the beat`, () => {
    const events = [
      tap(0, 900),
      tap(1, 1400),
      tap(0, 1900),
      tap(1, 2150),
      tap(1, 2700, { height: 2.6 }),
    ];
    const { taps } = film({ ...look, events }, 3000);
    const { hits, extra, errors } = match(events, taps);
    assert.equal(hits, events.length);
    assert.equal(extra, 0);
    for (const e of errors) assert.ok(Math.abs(e) < 60, `off by ${e} ms`);
  });
test("moving the phone around never counts as a step", () => {
  const { taps, results } = film({ ...looks.wood, shake: 2.5, sway: 3 }, 3500);
  assert.deepEqual(taps, []);
  assert.ok(results.every((r) => !r.feet.some((f) => f.raised)));
});
test("rings stay on the toes while the phone moves", () => {
  const { results, scene } = film({ ...looks.carpet, sway: 2.5 }, 2500);
  for (const { t, feet } of results.slice(1))
    scene.toes(t).forEach((toe, i) => {
      const off = Math.hypot(
        (toe.x - feet[i].x) * WIDTH,
        (toe.y - feet[i].y) * H,
      );
      assert.ok(off < 14, `${off.toFixed(0)} px off at ${t.toFixed(0)} ms`);
    });
});
test("held toes stay up until they come down", () => {
  const { taps, results } = film(
    { ...looks.wood, events: [tap(0, 2100, { hold: 900 })] },
    2500,
  );
  for (const { t, feet } of results)
    if (t > 1200 && t < 1980)
      assert.ok(feet[0].raised && !feet[1].raised, "at " + t);
  assert.equal(taps.length, 1);
  assert.ok(Math.abs(taps[0].time - 2100) < 70);
});
test("a step between two camera frames is timed more finely than the frame rate", () => {
  const errors = [0, 8, 16, 25].map((shift) => {
    const { taps } = film(
      { ...looks.carpet, samples: 2, sway: 0.4, events: [tap(1, 900 + shift)] },
      1150,
    );
    assert.equal(taps.length, 1);
    assert.equal(taps[0].lane, 1);
    return taps[0].time - 900 - shift;
  });
  assert.ok(Math.max(...errors) - Math.min(...errors) < 24, errors.join(" "));
});
test("an unready tracker says so, and waits until both feet are placed", () => {
  const tracker = new FootTracker();
  const { results } = film(looks.wood, 200, { tracker, aim: false });
  assert.ok(results.every((r) => !r.ready && !r.feet[0].found));
  tracker.aim(0, 0.3, 0.6);
  const image = new Uint8Array(WIDTH * H).fill(128);
  const one = tracker.update(image, 240);
  assert.deepEqual(
    [one.ready, one.feet[0].found, one.feet[1].found],
    [false, true, false],
  );
});
test("covering the lens loses the feet, and a short gap does not", () => {
  const wall = (from, to) => (frame, t) =>
    t > from && t < to ? new Uint8Array(frame.length).fill(150) : frame;
  const brief = film(looks.wood, 1300, { change: wall(600, 700) });
  assert.ok(brief.results.every((r) => r.feet[0].found));
  assert.ok(brief.results.at(-1).ready);
  assert.deepEqual(brief.taps, []);
  const long = film(looks.wood, 1700, { change: wall(600, 1e9) });
  const last = long.results.at(-1);
  assert.deepEqual(
    [last.ready, last.feet[0].found, last.feet[1].found],
    [false, false, false],
  );
});
test("darkness and a bare floor are reported", () => {
  const dim = film(looks.wood, 100, { change: (f) => f.map((v) => v / 12) });
  assert.equal(dim.results.at(-1).dark, true);
  const fine = film(looks.wood, 100);
  assert.equal(fine.results.at(-1).dark, false);
  assert.equal(fine.results.at(-1).plain, false);
  const bare = film(
    {
      floor: "plain",
      floorColor: "#d8d4cc",
      bare: true,
      shoe: "#d9a98a",
      trousers: "#d8d4cc",
    },
    100,
  );
  assert.equal(bare.results.at(-1).plain, true);
});
test("a changing light does not look like a step", () => {
  const { taps } = film(looks.tile, 2200, {
    change: (f, t) =>
      f.map((v) => Math.min(255, v * (0.75 + 0.35 * Math.sin(t / 300)))),
  });
  assert.deepEqual(taps, []);
});
test("sensitivity decides how small a step may be", () => {
  const events = [
    tap(0, 900, { height: 1.8 }),
    tap(1, 1500, { height: 1.8 }),
    tap(0, 2100, { height: 1.8 }),
  ];
  const count = (s) =>
    film({ ...looks.carpet, events }, 2400, { tracker: new FootTracker(s) })
      .taps.length;
  assert.equal(count("low"), 0);
  assert.ok(count("high") >= 2);
});
