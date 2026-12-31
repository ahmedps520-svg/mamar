// The song library and the block patterns that belong to it.
import library from "./songs.json" with { type: "json" };
import { leadIn } from "./beats.js";
import { duration, makeChart } from "./game.js";

const original = {
  id: "step-sync",
  name: "Step Sync",
  pack: "neon",
  bpm: 120,
  length: duration / 1000,
  original: true,
};
export const packs = library.packs;
// Nobody wrote down where the first song came from, so the app that is sold does
// without it. All other songs were composed for this game, see tools/music.
const sold = import.meta.env?.VITE_APP === "1";
export const songs = sold ? library.songs : [original, ...library.songs];
export const findSong = (id) => songs.find((s) => s.id === id) || songs[0];

// Milliseconds from the start of the audio file to a sixteenth note.
export function timeOf(song, bar, step) {
  const sixteenth = 15000 / song.bpm;
  const late = step % 2 ? song.swing * sixteenth : 0;
  return song.start + (bar * 16 + step) * sixteenth + late;
}

// steps: how many blocks per second to aim for
// gap: the shortest time between two blocks, in ms
// same: the shortest time between two blocks for one foot
// grid: 4 uses quarter notes only, 2 eighth notes, 1 everything
const style = {
  easy: { steps: 0.95, gap: 640, same: 900, grid: 4 },
  normal: { steps: 1.6, gap: 400, same: 520, grid: 2 },
  hard: { steps: 2.2, gap: 235, same: 460, grid: 2 },
  expert: { steps: 2.9, gap: 160, same: 330, grid: 1 },
};

// Every song knows how strongly each sixteenth note is played. A bar gets its
// strongest moments as blocks, so the feet follow the drums and the melody.
export function songChart(song, level) {
  if (song.original) return makeChart(level);
  const { steps, gap, same, grid } = style[level];
  const notes = [];
  const last = song.chart.length - 1;
  const bar = 240 / song.bpm; // seconds
  let budget = 0;
  let quietUntil = -Infinity; // the end of a long block
  // The first bar is there to find the beat.
  for (let b = 1; b <= last; b++) {
    const calm = b >= song.calm[0] && b < song.calm[1];
    const mood = calm ? 0.65 : b < 3 ? 0.7 : b >= song.chorus ? 1.08 : 0.94;
    budget = Math.min(1, budget) + steps * bar * mood;
    const picks = [];
    const options = [...song.chart[b]]
      .map((v, step) => ({
        step,
        at: leadIn + timeOf(song, b, step),
        // Prefer the beat when two moments are about as strong.
        weight: Number(v) + (step % 8 === 0 ? 2.2 : step % 4 === 0 ? 1.4 : 0),
        loud: Number(v) > 0,
      }))
      .filter((o) => o.loud && o.step % grid === 0)
      .sort((p, q) => q.weight - p.weight || p.step - q.step);
    const before = notes.at(-1)?.at ?? -Infinity;
    for (const o of options) {
      if (picks.length + 1 > budget) break;
      if (o.at - before < gap || o.at < quietUntil) continue;
      if (picks.every((p) => Math.abs(p.at - o.at) >= gap)) picks.push(o);
    }
    budget -= picks.length;
    picks.sort((p, q) => p.at - q.at);
    for (const { at, step } of picks) {
      if (at < quietUntil) {
        budget++;
        continue;
      }
      const previous = notes.at(-1);
      // Feet take turns. Now and then one foot steps twice.
      const twice =
        level !== "easy" &&
        previous &&
        notes.length % 7 === 4 &&
        at - previous.at >= same;
      const lane = previous ? (twice ? previous.lane : 1 - previous.lane) : 0;
      const long = song.holds.find(([hb, hs]) => hb === b && hs === step);
      const wait = notes.length - notes.findLastIndex((n) => n.hold);
      const hold =
        long && wait > 6 && b < last
          ? Math.min(1200, (long[2] * 15000) / song.bpm)
          : 0;
      if (hold >= 600) quietUntil = at + hold + gap;
      notes.push({
        at,
        lane,
        hold: hold >= 600 ? hold : 0,
        active: false,
        done: false,
      });
    }
  }
  return notes;
}
export const songLength = (song) =>
  song.original
    ? duration
    : leadIn + timeOf(song, song.chart.length - 1, 0) + 2200;

// Letters for the results, from the share of perfect and good steps.
export function rank(accuracy, missed) {
  if (accuracy >= 95 && !missed) return "S";
  if (accuracy >= 88) return "A";
  if (accuracy >= 75) return "B";
  if (accuracy >= 60) return "C";
  return "D";
}
const order = "DCBAS";
export const better = (a, b) => order.indexOf(a) > order.indexOf(b);
