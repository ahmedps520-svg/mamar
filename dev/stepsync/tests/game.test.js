import test from "node:test";
import assert from "node:assert/strict";
import { Round } from "../src/game.js";
import { Timing } from "../src/timing.js";

// "L2000" is a step, "R3000+800" a hold, "J4000" both feet at once.
const chart = (text) =>
  text.split(" ").flatMap((t) => {
    const [, foot, at, hold] = /^([LRJ])(\d+)(?:\+(\d+))?$/.exec(t);
    return (foot === "J" ? [0, 1] : ["LR".indexOf(foot)]).map((lane) => ({
      at: Number(at),
      lane,
      hold: Number(hold || 0),
      pair: foot === "J",
      active: false,
      done: false,
    }));
  });
const steps = "L2000 R3000 L4000 R4500 L5000";
const play = (level, text, report = () => {}, camera = false) =>
  new Round(level, report, chart(text), 20000, camera);
test("a wrong foot costs points but leaves the block for the correct foot", () => {
  const calls = [];
  const round = play("normal", steps, (text, lane) => calls.push([text, lane]));
  round.press(1, 2000);
  assert.deepEqual(calls, [["WRONG FOOT", 1]]);
  assert.equal(round.missed, 0);
  assert.equal(round.extras, 1);
  round.press(0, 2010);
  assert.equal(round.perfect, 1);
  assert.equal(round.score, 100);
});
test("a step goes to its own lane when both lanes have a block nearby", () => {
  const round = play("easy", "L2000 R2250");
  // Closer to the right block, but this was the left foot running late.
  round.press(0, 2140);
  round.press(1, 2250);
  assert.equal(round.good + round.perfect, 2);
  assert.equal(round.notes[0].offset, 140);
});
test("stray taps cost points and reset combos on Normal and above", () => {
  const round = play("normal", steps);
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
const camera = (level = "normal", calls = [], text = steps) =>
  play(level, text, (...call) => calls.push(call), true);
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
// One camera picture. Each foot: { level, started, at (when it landed) }.
const picture = (round, time, left = {}, right = {}) => {
  const feet = [left, right].map((f) => ({
    level: 0,
    started: false,
    moving: false,
    began: time,
    seen: time,
    at: null,
    ...f,
  }));
  round.track(feet, (t) => t, new Timing(0));
  round.update(time, [], 160);
};
test("on camera the other foot keeps stepping during a hold", () => {
  const calls = [],
    round = camera("normal", calls, "R2000+1500 L2500 L3000 L4000");
  picture(round, 1850, {}, { level: 9, started: true, moving: true });
  picture(round, 2010, {}, { at: 2010 });
  assert.deepEqual(calls.pop(), ["PERFECT", 1, 10]);
  assert.ok(round.notes[0].active);
  // Steps of the left foot also shake the right side of the picture.
  picture(round, 2500, { level: 9, at: 2500 }, { level: 5, started: true });
  picture(round, 3000, { level: 9, at: 3000 }, { level: 5, at: 3000 });
  picture(round, 3510);
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["PERFECT", "PERFECT", "HELD"],
  );
  assert.equal(round.score, 100 + 105 + 110 + 50);
  assert.equal(round.missed, 0);
});
test("lifting a held foot early on camera only costs the bonus", () => {
  const calls = [],
    round = camera("normal", calls, "R2000+2000 L5000");
  picture(round, 2000, {}, { at: 2000 });
  picture(round, 2300, {}, { level: 9, moving: true }); // still settling
  assert.ok(round.notes[0].active);
  picture(round, 3000, {}, { level: 9, moving: true });
  assert.equal(calls.at(-1)[0], "LET GO");
  picture(round, 4100);
  assert.equal(round.score, 100);
  assert.equal(round.combo, 1);
  assert.equal(round.missed, 0);
});
test("joined blocks need both feet", () => {
  const round = play("normal", "L2000 J3000 J4000");
  round.press(0, 2000);
  round.press(0, 3000);
  round.press(1, 3040);
  assert.equal(round.perfect, 3);
  round.press(1, 4000);
  round.update(4300, []);
  assert.equal(round.perfect, 4);
  assert.equal(round.missed, 1);
  assert.equal(round.both(2000), false);
  assert.equal(round.both(2700), true);
  assert.equal(round.both(3100), true);
  assert.equal(round.both(4400), false);
});
test("touch: one side is held while the other one is tapped", () => {
  const calls = [],
    round = play("normal", "L2000+1500 R2500 R3000 J4000", (text, lane) =>
      calls.push(text + lane),
    );
  round.press(0, 2000);
  round.update(2400, [true, false]);
  round.press(1, 2500);
  round.update(2700, [true, false]);
  round.press(1, 3000);
  round.update(3500, [true, false]);
  assert.deepEqual(calls, ["HOLD0", "PERFECT1", "PERFECT1", "PERFECT0"]);
  assert.equal(round.score, 100 + 105 + 110 + 50);
});
test("camera processing time does not consume a valid hit window", () => {
  const r = play("expert", steps);
  r.update(2160, [false, false], 80);
  r.press(0, 2090);
  assert.equal(r.good, 1);
  assert.equal(r.missed, 0);
});
test("a hold released early misses, and cannot be counted twice", () => {
  const round = play("easy", "L2000+1000");
  const [note] = round.notes;
  round.press(note.lane, note.at);
  round.update(note.at + 300, [false, false]);
  round.press(note.lane, note.at + 350);
  round.update(note.at + 1000, [true, true]);
  assert.equal(round.missed, 1);
  assert.equal(round.score, 0);
});
test("one lost camera frame does not break a hold, but putting the foot down does", () => {
  const round = play("easy", "L2000+1000");
  const [note] = round.notes;
  round.press(note.lane, note.at);
  round.update(note.at + 300, [false, false], 100);
  round.update(note.at + 340, [true, true], 100);
  round.update(note.at + 380, [false, false], 100);
  assert.equal(note.done, false);
  round.update(note.at + 490, [false, false], 100);
  assert.equal(round.missed, 1);
});

const many = (n) =>
  Array.from({ length: n }, (_, i) => "LR"[i % 2] + (2000 + 500 * i)).join(" ");
const allowed = (level, isCamera = false) => {
  const calls = [];
  const round = play(level, many(40), (text) => calls.push(text), isCamera);
  for (let t = 0; t < 22000 && !round.failed; t += 20) round.update(t, [], 0);
  assert.equal(round.energy, 0);
  assert.equal(calls.filter((c) => c === "FAILED").length, 1);
  return round.missed;
};
test("misses drain the energy, faster on harder levels", () => {
  const levels = ["easy", "normal", "hard", "expert"];
  assert.deepEqual(
    levels.map((level) => allowed(level)),
    [15, 10, 8, 6],
  );
  // The camera does not see every step, so it forgives more.
  for (const level of levels) assert.ok(allowed(level, true) > allowed(level));
});
test("good steps fill the energy again, strays drain a little", () => {
  const round = play("normal", many(8));
  round.update(2200, []);
  assert.equal(round.energy, 0.9);
  round.press(1, 2500);
  const after = round.energy;
  assert.ok(after > 0.9 && after < 1);
  round.press(1, 2700);
  assert.ok(round.energy < after && round.energy > after - 0.1);
  for (let i = 2; i < 8; i++) round.press(i % 2, 2000 + 500 * i);
  assert.ok(round.energy <= 1);
});
test("a lost round stands still until it is revived", () => {
  const round = play("expert", many(20));
  for (let t = 0; !round.failed; t += 20) round.update(t, []);
  const { missed } = round,
    next = round.notes.find((n) => !n.done);
  assert.equal(round.press(next.lane, next.at), false);
  round.update(9000, []);
  assert.equal(round.missed, missed);
  round.revive();
  assert.equal(round.energy, 1);
  assert.equal(round.continued, 1);
  assert.equal(round.press(next.lane, next.at), true);
  assert.equal(round.perfect, 1);
});
test("lifting a held foot costs half a mistake on the camera", () => {
  const calls = [];
  const round = camera("normal", calls, "L2000+2000 R6000");
  round.step(0, 2000, true);
  round.lifted(0, 3000, 9);
  assert.ok(calls.some(([text]) => text === "LET GO"));
  assert.ok(Math.abs(round.energy - 0.965) < 1e-9);
});
test("a pause does not break a hold", () => {
  const calls = [];
  const round = play("normal", "L2000+2000 R6000", (text) => calls.push(text));
  round.press(0, 2000);
  round.update(2500, [true, false], 0);
  round.rest();
  round.update(2600, [], 0);
  round.update(3000, [], 0);
  assert.equal(calls.includes("MISS"), false);
  assert.equal(round.energy, 1);
  assert.equal(round.perfect, 1);
});
