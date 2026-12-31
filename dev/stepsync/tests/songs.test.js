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
  const least = { easy: 640, normal: 400, hard: 235, expert: 160 };
  const foot = { easy: 900, normal: 520, hard: 460, expert: 320 };
  for (const song of own) {
    let previous = 0;
    for (const level in levels) {
      const chart = songChart(song, level);
      const where = song.id + " " + level;
      assert.ok(
        chart.length > previous,
        where + " has more blocks than before",
      );
      previous = chart.length;
      const rate = chart.length / song.length;
      const [min, max] = {
        easy: [0.5, 1.1],
        normal: [0.9, 1.9],
        hard: [1.2, 2.6],
        expert: [1.4, 3.4],
      }[level];
      assert.ok(
        rate > min && rate < max,
        `${where}: ${rate.toFixed(2)} a second`,
      );
      const last = [-Infinity, -Infinity];
      chart.forEach((n, i) => {
        const prev = chart[i - 1];
        if (prev) {
          assert.ok(n.at - prev.at - prev.hold >= least[level] - 1, where);
          assert.ok(n.at - last[n.lane] >= foot[level] - 1, where + " " + n.at);
        }
        last[n.lane] = n.at;
      });
      assert.ok(chart[0].at > 3000 && chart[0].at < 9500, where);
      assert.ok(chart.at(-1).at + chart.at(-1).hold < songLength(song));
      const left = chart.filter((n) => !n.lane).length / chart.length;
      assert.ok(left > 0.4 && left < 0.6, where + " uses both feet");
    }
  }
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
