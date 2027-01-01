// The song library and the block patterns that belong to it.
import library from "./songs.json" with { type: "json" };
import { leadIn } from "./beats.js";
import { choreograph } from "./choreo.js";

const original = {
  id: "step-sync",
  name: "Step Sync",
  pack: "neon",
  bpm: 120,
  swing: 0,
  length: 52,
  original: true,
  start: -leadIn, // its own intro takes the place of the silence before others
  chorus: 8,
  calm: [16, 18],
  // Measured from the recording.
  chart: [
    "9110911091109120",
    "9020802080207020",
    "9010902081109020",
    "9110702080107010",
    "8010921090109110",
    "8110802081208020",
    "9020802090208130",
    "9010810091208010",
    "9011812090109120",
    "8110811081209020",
    "9020912080209020",
    "9110902091108110",
    "9110912091109110",
    "8120812081208020",
    "9020902090108120",
    "9110711080108010",
    "9010911090109120",
    "8020811080209010",
    "9020902090408020",
    "9010811081108110",
    "8110921090109220",
    "8120802080208020",
    "9120802090308120",
    "9010801080108010",
    "8101801090108110",
    "9100702081108031",
  ],
  holds: [],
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

// Every song knows how strongly each sixteenth note is played, and the
// choreographer puts its steps on the strongest moments.
export function songChart(song, level) {
  const bar = 240000 / song.bpm; // ms
  const last = song.chart.length - 1;
  const phrases = [];
  // Phrases start where the music does: every second bar, or every fourth one
  // in fast songs. The first bar is there to find the beat.
  const size = bar < 1750 ? 4 : 2;
  const moodOf = (b) => {
    if (b === last) return "end";
    if (b < 4) return "intro";
    if (b >= song.calm[0] && b < song.calm[1]) return "calm";
    if (b >= song.chorus) return "peak";
    return b >= song.chorus - 2 ? "build" : "verse";
  };
  for (let b = 1; b <= last; b++) {
    const mood = moodOf(b);
    if (b === 1 || b % size === 0 || mood === "end")
      phrases.push({ from: leadIn + timeOf(song, b, 0), mood, moments: [] });
    const { moments } = phrases.at(-1);
    [...song.chart[b]].forEach((v, step) =>
      moments.push({
        at: leadIn + timeOf(song, b, step),
        strength: Number(v),
        beat: step % 8 === 0 ? 2 : step % 4 === 0 ? 1 : step % 2 === 0 ? 0 : -1,
        // A long note in the melody is a good place for a long block.
        held: song.holds.some(([hb, hs]) => hb === b && hs === step),
      }),
    );
    phrases.at(-1).to = leadIn + timeOf(song, b + 1, 0);
  }
  return choreograph(phrases, level, song.id);
}
export const songLength = (song) =>
  song.original
    ? song.length * 1000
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
