import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { songs, songChart, songLength, findSong } from "../src/songs.js";
import { worlds } from "../src/worlds.js";
import { levels } from "../src/game.js";
import { rating } from "../src/rating.js";
import { playable, variety } from "./support/steps.js";

test("eight floors with six songs each, all with their sound and licence", () => {
  assert.equal(worlds.length, 8);
  for (const w of worlds)
    assert.equal(songs.filter((s) => s.world === w.id).length, 6, w.id);
  assert.equal(new Set(songs.map((s) => s.id)).size, 48);
  assert.equal(new Set(songs.map((s) => s.name)).size, 48);
  for (const s of songs) {
    assert.ok(
      existsSync(new URL(`../media/songs/${s.id}.m4a`, import.meta.url)),
      s.id,
    );
    assert.match(s.link, /^https:/, s.id);
    assert.match(
      s.licence,
      /^https:\/\/creativecommons\.org\/(licenses\/by\/|publicdomain\/zero\/)/,
      s.id,
    );
    assert.ok(s.credit.includes(s.name) && s.credit.includes(s.artist), s.id);
  }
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
        easy: [0.7, 1.4],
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

test("tiles sit on the beats and between them", () => {
  for (const song of songs)
    for (const n of songChart(song, "expert")) {
      const at = n.at - 2000;
      const i = song.beats.findLastIndex((b) => b <= at + 1);
      const gap =
        (song.beats[i + 1] ?? song.beats[i] + 60000 / song.bpm) - song.beats[i];
      const part = (4 * (at - song.beats[i])) / gap;
      assert.ok(Math.abs(part - Math.round(part)) < 0.02, `${song.id} ${at}`);
    }
});

test("songs do not share a chart", () => {
  const seen = new Set(
    songs.map((s) =>
      songChart(s, "normal")
        .map((n) => Math.round(((n.at - 2000) * s.bpm) / 15000))
        .join(),
    ),
  );
  assert.equal(seen.size, songs.length);
});

test("an unknown song becomes a known one", () => {
  assert.ok(songs.includes(findSong("no-such-song")));
});

test("every song is rated from one to four by its own steps", () => {
  const counts = [0, 0, 0, 0];
  for (const song of songs) {
    assert.equal(
      song.rating,
      rating((level) => songChart(song, level)),
      song.id,
    );
    counts[song.rating - 1]++;
  }
  // Enough to choose from at every strength.
  assert.ok(Math.min(...counts) >= 8, counts.join());
});
