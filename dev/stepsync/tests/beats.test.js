import test from "node:test";
import assert from "node:assert/strict";
import { analyze, videoChart, leadIn } from "../src/beats.js";
import { playable, variety } from "./support/steps.js";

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
test("music from a video gets the same kinds of steps as the songs", () => {
  const { times, analysis } = pulses(120, 0.25);
  // Quieter hits between the beats, and a louder second half.
  const between = analysis.beats
    .slice(0, -1)
    .map((at) => ({ at: at + 250, strength: 2 }));
  analysis.accents = [...analysis.accents, ...between].sort(
    (a, b) => a.at - b.at,
  );
  analysis.loud = analysis.beats.map((at) => (at > 7000 ? 1 : 0.6));
  let previous = 0;
  for (const level of ["easy", "normal", "hard", "expert"]) {
    const chart = videoChart(analysis, level);
    playable(chart, level, "video");
    assert.ok(chart.length > previous, level);
    previous = chart.length;
    // Every block is on something that can be heard.
    for (const n of chart)
      assert.ok(
        [...times, ...between.map((a) => a.at)].some(
          (t) => Math.abs(leadIn + t - n.at) < 15,
        ),
      );
    const v = variety(chart);
    assert.ok(v.longest <= 8 && v.turns / v.moments < 0.7, level);
    assert.ok(v.both + v.holds + v.again >= 4, level);
    assert.deepEqual(videoChart(analysis, level), chart);
  }
  // Older results of the analysis and plain onsets work as well.
  delete analysis.loud;
  assert.ok(videoChart(analysis, "normal").length > 10);
});
test("silent tracks and short videos do not produce made-up charts", () => {
  assert.throws(() => analyze(new Float32Array(rate * 5), rate), /silent/);
  assert.throws(() => analyze(new Float32Array(rate), rate), /two seconds/);
});
