import test from "node:test";
import assert from "node:assert/strict";
import { Round, duration } from "../src/game.js";
test("return taps and sustained lifts score different notes", () => {
  const round = new Round("easy", () => {});
  const hold = round.notes.find((n) => n.hold);
  round.press(0, 2000, "hold");
  assert.equal(round.score, 0);
  round.press(0, 2000, "tap");
  assert.equal(round.score, 100);
  round.press(hold.lane, hold.at, "tap");
  assert.equal(hold.active, false);
  round.press(hold.lane, hold.at, "hold");
  assert.equal(hold.active, true);
});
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
test("a stray movement in camera mode does not end the combo", () => {
  const round = new Round("normal", () => {}, undefined, undefined, true);
  round.press(0, 2000);
  round.press(1, 2500, "tap");
  assert.equal(round.extras, 1);
  assert.equal(round.combo, 1);
  assert.equal(round.score, 60);
});
test("camera processing time does not consume a valid hit window", () => {
  const r = new Round("expert", () => {});
  r.update(2160, [false, false], 80);
  r.press(0, 2090, "tap");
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
  round.press(note.lane, note.at, "hold");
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
