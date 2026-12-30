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
