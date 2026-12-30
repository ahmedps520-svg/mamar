import test from "node:test";
import assert from "node:assert/strict";
import { Round, duration } from "../src/game.js";
import { Motion, measure } from "../src/motion.js";

function pose(leftKnee = 0, rightFoot = 0) {
  const points = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 1,
  }));
  points[25].y = 0.7 - leftKnee;
  points[26].y = 0.7;
  points[27].y = 0.9;
  points[28].y = 0.9 - rightFoot;
  return points;
}

test("partial views cannot calibrate or score", () => {
  const points = pose();
  points[26].visibility = 0.3;
  assert.equal(measure(points), null);
  points[26].visibility = 1;
  points[28].y = 1.05;
  assert.equal(measure(points), null);
  const m = new Motion("normal");
  m.calibrate(measure(pose()), 0);
  assert.equal(m.calibrate(null, 1500), 0);
  assert.equal(m.calibrate(measure(pose()), 1700), 0);
  assert.equal(m.calibrate(measure(pose(0.11)), 3300), 0);
  assert.equal(m.base, null);
});
test("mirrored camera input maps anatomical sides, filters jitter and re-arms", () => {
  const motion = new Motion("normal");
  const rest = measure(pose());
  motion.calibrate(rest, 0);
  assert.equal(motion.calibrate(rest, 1600), 1);
  const step = (...offsets) =>
    motion.track(measure(pose(...offsets))).map((s) => s.down);
  assert.deepEqual(step(0.01), [false, false]);
  assert.deepEqual(step(0.1), [true, false]);
  assert.deepEqual(step(0.04), [true, false]);
  step();
  assert.deepEqual(step(), [false, false]);
  assert.deepEqual(step(0, 0.12), [false, true]);
});
test("a calibrated camera knee lift scores the matching beat", () => {
  const m = new Motion("normal"),
    round = new Round("easy", () => {});
  m.calibrate(measure(pose()), 0);
  m.calibrate(measure(pose()), 2000);
  const down = [false, false];
  for (let t = 0; t < 3500; t += 50) {
    const points = pose(t >= 2000 && t < 2300 ? 0.12 : 0, t >= 3000 ? 0.12 : 0);
    m.track(measure(points)).forEach((side, i) => {
      if (!down[i] && side.down) round.press(i, t);
      down[i] = side.down;
    });
    round.update(t, down);
  }
  assert.equal(round.perfect, 2);
  assert.equal(round.score, 205);
});
test("off-beat presses do not score and a miss breaks the combo", () => {
  const round = new Round("normal", () => {});
  round.press(0, 1500);
  round.press(1, 2000);
  assert.equal(round.score, 0);
  round.press(0, 2180);
  round.press(0, 2190);
  assert.equal(round.score, 60);
  round.update(3300, [false, false]);
  assert.equal(round.combo, 0);
  assert.equal(round.missed, 1);
});
test("a hold released early misses, and cannot be counted twice", () => {
  const round = new Round("easy", () => {});
  const note = round.notes.find((n) => n.hold);
  round.notes = [note];
  round.press(note.lane, note.at);
  round.update(note.at + 300, [false, false]);
  round.press(note.lane, note.at + 350);
  round.update(note.at + 1000, [true, true]);
  assert.equal(round.missed, 1);
  assert.equal(round.score, 0);
});
for (const level of ["easy", "normal", "hard"]) {
  test(level + " chart is fully playable one leg at a time", () => {
    const round = new Round(level, () => {});
    let next = 0;
    const held = [false, false];
    for (const n of round.notes) {
      assert.ok(n.at >= next);
      assert.ok(n.at + n.hold < duration);
      round.press(n.lane, n.at);
      next = n.at + n.hold + 350;
      held[n.lane] = true;
      round.update(n.at + n.hold, held);
      held[n.lane] = false;
    }
    assert.equal(round.perfect, round.notes.length);
    assert.equal(round.missed, 0);
  });
}
