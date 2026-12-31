import test from "node:test";
import assert from "node:assert/strict";
import { Round, duration, makeChart } from "../src/game.js";
test("a wrong foot costs points but leaves the block for the correct foot", () => {
  const calls = [];
  const round = new Round("normal", (text, lane) => calls.push([text, lane]));
  round.press(1, 2000);
  assert.deepEqual(calls, [["WRONG FOOT", 1]]);
  assert.equal(round.missed, 0);
  assert.equal(round.extras, 1);
  round.press(0, 2010);
  assert.equal(round.perfect, 1);
  assert.equal(round.score, 100);
});
test("a step goes to its own lane when both lanes have a block nearby", () => {
  const chart = [0, 1].map((lane, i) => ({
    at: 2000 + 250 * i,
    lane,
    hold: 0,
    active: false,
    done: false,
  }));
  const round = new Round("easy", () => {}, chart);
  // Closer to the right block, but this was the left foot running late.
  round.press(0, 2140);
  round.press(1, 2250);
  assert.equal(round.good + round.perfect, 2);
  assert.equal(chart[0].offset, 140);
});
test("stray taps cost points and reset combos on Normal and above", () => {
  const round = new Round("normal", () => {});
  round.press(0, 2000);
  round.press(1, 2500);
  assert.equal(round.extras, 1);
  assert.equal(round.combo, 0);
  assert.equal(round.score, 60);
  round.press(1, 3130);
  assert.equal(round.good, 1);
  round.update(4230, [false, false]);
  assert.equal(round.missed, 1);
});
const camera = (level = "normal", calls = []) =>
  new Round(
    level,
    (text, lane, offset) => calls.push([text, lane, offset]),
    undefined,
    undefined,
    true,
  );
test("a camera step counts by its start or its landing, whichever is closer", () => {
  const round = camera();
  // Lands on the beat.
  round.step(0, 1840, false);
  assert.equal(round.perfect, 0);
  round.step(0, 2020, true);
  assert.equal(round.perfect, 1);
  // Sets off on the beat. The landing long after it changes nothing.
  const next = round.notes.find((n) => !n.done);
  round.step(next.lane, next.at + 10, false);
  assert.equal(round.perfect, 2);
  assert.equal(round.step(next.lane, next.at + 230, true), null);
  assert.equal(round.score, 205);
});
test("an early camera step waits for a better landing, then counts as good", () => {
  const calls = [],
    round = camera("normal", calls);
  round.step(0, 1870, true);
  round.update(2150, [], 160);
  assert.equal(calls.length, 0);
  round.update(2250, [], 160);
  assert.deepEqual(calls, [["GOOD", 0, -130]]);
  assert.equal(round.missed, 0);
});
test("a foot that is moving while the block arrives has made the step", () => {
  const calls = [],
    round = camera("normal", calls);
  round.moving(0, 1990);
  round.moving(1, 2010);
  assert.equal(round.notes[0].offset, undefined);
  round.moving(0, 2030);
  round.update(2300, [], 160);
  assert.deepEqual(calls, [["GOOD", 0, 0]]);
});
test("extra movement in camera mode costs nothing, and a missing step is a miss", () => {
  const round = camera("hard");
  round.step(1, 2000, false);
  round.step(0, 1200, true);
  assert.equal(round.extras, 0);
  round.step(0, 2000, true);
  assert.equal(round.score, 100);
  round.update(round.notes[1].at + 500, [], 160);
  assert.equal(round.missed, 1);
  assert.equal(round.combo, 0);
});
test("the camera cannot see held feet, so hold blocks become steps there", () => {
  const round = camera("easy");
  assert.ok(round.notes.every((n) => !n.hold));
  assert.ok(makeChart("easy").some((n) => n.hold));
});
test("camera processing time does not consume a valid hit window", () => {
  const r = new Round("expert", () => {});
  r.update(2160, [false, false], 80);
  r.press(0, 2090);
  assert.equal(r.good, 1);
  assert.equal(r.missed, 0);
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
test("one lost camera frame does not break a hold, but putting the foot down does", () => {
  const round = new Round("easy", () => {});
  const note = round.notes.find((n) => n.hold);
  round.notes = [note];
  round.press(note.lane, note.at);
  round.update(note.at + 300, [false, false], 100);
  round.update(note.at + 340, [true, true], 100);
  round.update(note.at + 380, [false, false], 100);
  assert.equal(note.done, false);
  round.update(note.at + 490, [false, false], 100);
  assert.equal(round.missed, 1);
});
for (const level of ["easy", "normal", "hard", "expert"]) {
  test(level + " chart is fully playable one leg at a time", () => {
    const round = new Round(level, () => {});
    let next = 0;
    const nextByFoot = [0, 0];
    const held = [false, false];
    for (const n of round.notes) {
      assert.ok(n.at >= next);
      assert.ok(n.at >= nextByFoot[n.lane]);
      assert.ok(n.at + n.hold < duration);
      round.press(n.lane, n.at);
      next = n.at + n.hold + 250;
      nextByFoot[n.lane] = n.at + n.hold + 500;
      held[n.lane] = true;
      round.update(n.at + n.hold, held);
      held[n.lane] = false;
    }
    assert.equal(round.perfect, round.notes.length);
    assert.equal(round.missed, 0);
  });
}
