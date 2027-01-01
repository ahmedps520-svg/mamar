// The song library and the tiles that belong to every song.
import songs from "./songs.json" with { type: "json" };
import { leadIn, videoPhrases } from "./beats.js";
import { choreograph } from "./choreo.js";

export { songs };
export const findSong = (id) => songs.find((s) => s.id === id) || songs[2];

// Cuts a song into phrases of a few bars. `beats` are in ms, `chart` says how
// strong each quarter of a beat is, `bar` is the first beat that starts a bar.
function phrases({ beats, chart, bar: first, parts, bpm, length }) {
  const beat = 60000 / bpm;
  const size = 4 * beat < 1750 ? 4 : 2;
  const moments = [];
  beats.forEach((from, i) => {
    const step = ((beats[i + 1] ?? from + beat) - from) / 4;
    for (let k = 0; k < 4; k++)
      moments.push({
        at: from + k * step,
        strength: Number(chart[4 * i + k] ?? 0),
        beat: k
          ? k === 2
            ? 0
            : -1
          : i >= first && (i - first) % 2 === 0
            ? 2
            : 1,
      });
  });
  const count = Math.floor((beats.length - first + 3) / 4);
  const time = (bar) => {
    const i = first + 4 * bar;
    return beats[i] ?? beats.at(-1) + beat * (i - beats.length + 1);
  };
  const edges = new Set(parts.map(([bar]) => bar));
  for (let bar = 0; bar < count; bar += size) edges.add(bar);
  const starts = [...edges].filter((b) => b < count).sort((a, b) => a - b);
  // The last strong beat that still leaves time to stand still.
  let last = beats.length - 1;
  while (
    last > 0 &&
    !(
      beats[last] < 1000 * length - 1500 &&
      (last - first) % 2 === 0 &&
      moments[4 * last].strength > 0
    )
  )
    last--;
  const finale = beats[last];
  const out = [];
  starts.forEach((bar, n) => {
    const from = n ? time(bar) : 0,
      to = Math.min(
        n + 1 < starts.length ? time(starts[n + 1]) : finale,
        finale,
      );
    const list = moments.filter(
      (m) => m.at >= from - 20 && m.at < to - 20 && m.at <= finale - 300,
    );
    if (!list.length) return;
    const mood = parts.findLast(([b]) => b <= bar)?.[1] ?? "verse";
    out.push({ from: Math.max(from, list[0].at), to, mood, moments: list });
  });
  out.push({
    from: finale,
    to: finale + 1300,
    mood: "end",
    moments: [{ at: finale, strength: 9, beat: 2 }],
  });
  return out;
}
const late = (p) => ({
  ...p,
  from: leadIn + p.from,
  to: leadIn + p.to,
  moments: p.moments.map((m) => ({ ...m, at: leadIn + m.at })),
});
// When the beats of a song are, and which mood it has from when on. The street
// and its giant move to this.
export function rhythm(song) {
  const beats = (song.analysis ?? song).beats.map((at) => leadIn + at);
  const parts = song.analysis
    ? videoPhrases(song.analysis)
    : phrases(song).map(late);
  return { beats, moods: parts.map(({ from, mood }) => ({ from, mood })) };
}
export function songChart(song, level) {
  const list = phrases(song).map(late);
  // On hard, some songs come out with fewer steps than others for no reason.
  // Of three versions, take the busiest.
  const tries = level === "hard" || level === "expert" ? ["", "b", "c"] : [""];
  return tries
    .map((t) => choreograph(list, level, song.id + t))
    .reduce((a, b) => (b.length > a.length ? b : a));
}
export const songLength = (song) => leadIn + 1000 * song.length + 300;
