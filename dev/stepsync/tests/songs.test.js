import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  packs,
  songs,
  songChart,
  songLength,
  findSong,
  rank,
  better,
} from "../src/songs.js";
import { levels } from "../src/game.js";
import { playable, variety } from "./support/steps.js";

const own = songs.filter((s) => !s.original);

test("ten packs with five new songs each, all with their audio", () => {
  assert.equal(packs.length, 10);
  for (const p of packs)
    assert.equal(own.filter((s) => s.pack === p.id).length, 5, p.id);
  assert.equal(new Set(songs.map((s) => s.id)).size, 51);
  assert.equal(new Set(songs.map((s) => s.name)).size, 51);
  for (const s of own)
    assert.ok(
      existsSync(new URL(`../media/songs/${s.id}.mp3`, import.meta.url)),
      s.id,
    );
  for (const p of packs.slice(1))
    for (const size of ["narrow", "mid", "wide"])
      assert.ok(
        existsSync(
          new URL(`../media/worlds/${p.id}-${size}.png`, import.meta.url),
        ),
      );
});

test("every song can be played with two feet on every level", () => {
  for (const song of songs) {
    let previous = 0;
    for (const level in levels) {
      const chart = songChart(song, level);
      const where = song.id + " " + level;
      playable(chart, level, song.id);
      assert.ok(
        chart.length > previous,
        where + " has more blocks than before",
      );
      previous = chart.length;
      const rate = chart.length / song.length;
      const [min, max] = {
        easy: [0.7, 1.2],
        normal: [1.1, 2.1],
        hard: [1.4, 2.6],
        expert: [1.8, 3.4],
      }[level];
      assert.ok(
        rate > min && rate < max,
        `${where}: ${rate.toFixed(2)} a second`,
      );
      assert.ok(chart[0].at >= 2000 && chart[0].at < 9500, where);
      assert.ok(!chart[0].hold && !chart[0].pair, where + " starts simply");
      // The last beat lands on both feet.
      assert.ok(chart.at(-1).pair && chart.at(-1).hold, where);
      assert.ok(chart.at(-1).at + chart.at(-1).hold < songLength(song));
      const left = chart.filter((n) => !n.lane).length / chart.length;
      assert.ok(left > 0.4 && left < 0.6, where + " uses both feet");
    }
  }
});

test("no song just goes left, right, left, right", () => {
  const all = [];
  for (const song of songs)
    for (const level in levels) {
      const chart = songChart(song, level);
      const v = variety(chart);
      const where = song.id + " " + level;
      assert.ok(v.longest <= 9, `${where}: ${v.longest} turns in a row`);
      assert.ok(v.turns / v.moments < 0.66, where + " " + v.turns);
      assert.ok(v.both >= 4, where + " uses both feet at once");
      assert.ok(v.holds >= 3, where + " has long blocks");
      assert.ok(v.again >= 5, where + " repeats a foot");
      if (level !== "easy")
        assert.ok(v.during >= 4, where + " steps while the other foot holds");
      assert.deepEqual(songChart(song, level), chart, "the same every time");
      all.push(v.turns / v.moments);
    }
  all.sort((a, b) => a - b);
  assert.ok(all[all.length >> 1] < 0.52);
});

test("blocks sit on the beat grid of the song", () => {
  for (const song of own) {
    const sixteenth = 15000 / song.bpm;
    for (const n of songChart(song, "expert")) {
      const steps = (n.at - 2000 - song.start) / sixteenth;
      const off = Math.abs(steps - Math.round(steps - song.swing / 2));
      assert.ok(off < 0.01 || Math.abs(off - song.swing) < 0.01, song.id);
    }
  }
});

test("songs do not share a chart", () => {
  const seen = new Set(
    own.map((s) =>
      songChart(s, "normal")
        .map((n) => Math.round(((n.at - 2000) * s.bpm) / 15000))
        .join(),
    ),
  );
  assert.equal(seen.size, own.length);
});

test("ranks and unknown songs", () => {
  assert.equal(rank(100, 0), "S");
  assert.equal(rank(96, 1), "A");
  assert.equal(rank(80, 3), "B");
  assert.equal(rank(20, 9), "D");
  assert.ok(better("S", "A"));
  assert.ok(!better("C", "B"));
  assert.ok(better("D", undefined));
  assert.equal(findSong("no-such-song").id, "step-sync");
});
