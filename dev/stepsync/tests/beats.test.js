import test from "node:test";
import assert from "node:assert/strict";
import { analyze, videoChart, leadIn } from "../src/beats.js";
import { Round } from "../src/game.js";

const rate = 32000;
function pulses(bpm, delay) {
  const samples = new Float32Array(rate * 15);
  const times = [];
  for (let t = delay; t < 14.99; t += 60 / bpm) {
    times.push(t * 1000);
    const start = Math.round(t * rate);
    for (let i = 0; i < 1000; i++)
      samples[start + i] = Math.sin(0.037 * i) * Math.exp(-i / 210);
  }
  return { times, analysis: analyze(samples, rate) };
}
for (const tempo of [90, 120, 134, 160]) {
  test("follows the onset phase and period at " + tempo + " BPM", () => {
    const { times, analysis } = pulses(tempo, 0.275);
    assert.equal(analysis.bpm, tempo);
    assert.equal(analysis.beats.length, times.length);
    for (let i = 0; i < times.length; i++)
      assert.ok(Math.abs(analysis.beats[i] - times[i]) < 12);
  });
}
test("difficulty uses actual accents with space for alternating taps and a fresh replay", () => {
  const { analysis } = pulses(120, 0.25);
  analysis.accents = analysis.beats
    .slice(0, -1)
    .map((at) => ({ at: at + 250, strength: 2 }));
  const normal = videoChart(analysis, "normal");
  assert.equal(normal[0].at, leadIn + analysis.beats[0]);
  assert.ok(videoChart(analysis, "easy").length < normal.length);
  assert.ok(videoChart(analysis, "hard").length > normal.length);
  for (const level of ["easy", "normal", "hard", "expert"]) {
    const round = new Round(
      level,
      () => {},
      videoChart(analysis, level),
      17500,
    );
    let prev = -Infinity;
    for (const n of round.notes) {
      assert.ok(n.at < round.duration && n.at - prev >= 195);
      prev = n.at;
      round.press(n.lane, n.at, "tap");
    }
    assert.equal(round.perfect, round.notes.length);
    assert.ok(videoChart(analysis, level).every((n) => !n.done && !n.active));
  }
});
test("silent tracks and short videos do not produce made-up charts", () => {
  assert.throws(() => analyze(new Float32Array(rate * 5), rate), /silent/);
  assert.throws(() => analyze(new Float32Array(rate), rate), /two seconds/);
});
