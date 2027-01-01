import test from "node:test";
import assert from "node:assert/strict";
import { Timing } from "../src/timing.js";
import { findSong, songChart } from "../src/songs.js";

const makeChart = (level) => songChart(findSong("copper-lamp"), level);

for (const late of [-60, 0, 90, 140])
  test(`a constant ${late} ms difference is learned within a few steps`, () => {
    const timing = new Timing();
    const notes = makeChart("normal");
    let n = 0;
    for (const note of notes.slice(0, 24)) {
      const wobble = [18, -25, 6, -12, 30, -17][n++ % 6];
      timing.learn(notes, note.lane, note.at + late + wobble);
    }
    assert.ok(Math.abs(timing.offset - late) < 22, String(timing.offset));
  });
test("random steps and broken settings never move the timing far", () => {
  const timing = new Timing("oops");
  assert.equal(timing.offset, 0);
  assert.equal(new Timing(5000).offset, 180);
  const notes = makeChart("easy");
  for (let i = 0; i < 60; i++) timing.learn(notes, i % 2, 2000 + i * 777.7);
  assert.ok(Math.abs(timing.offset) <= 180);
  const before = timing.offset;
  // Half way between two blocks says nothing about the delay.
  timing.learn(
    [
      { at: 0, lane: 0 },
      { at: 400, lane: 0 },
    ],
    0,
    200 + before,
  );
  assert.equal(timing.offset, before);
});

test("learns from the landing, not from the top of a lift", () => {
  const notes = Array.from({ length: 40 }, (_, i) => ({
    at: 1000 + i * 500,
    lane: i % 2,
  }));
  const timing = new Timing();
  for (const { at, lane } of notes) {
    timing.learn(notes, lane, at - 170);
    timing.learn(notes, lane, at + 30);
  }
  assert.ok(Math.abs(timing.offset - 30) < 12, String(timing.offset));
});
