// Lets rendered players dance real songs in front of the camera and counts the
// blocks they get credit for. Run `npm run bench:dance`.
//   --seed 7           other players, songs and floors
//   --level hard       normal by default
//   --list             every missed block
import { readFileSync } from "node:fs";
import { Sync } from "../src/sync.js";
import { Motion } from "../src/motion.js";
import { Round } from "../src/game.js";
import { Timing } from "../src/timing.js";
import { songs, songChart } from "../src/songs.js";
import { makeClips } from "./support/clips.js";
import { dancer } from "./support/dancer.js";
import { load, picture, prepare } from "./support/render.mjs";

const flag = (name, value) => {
  const i = process.argv.indexOf("--" + name);
  return i < 0 ? value : process.argv[i + 1];
};
const level = flag("level", "normal"),
  seed = Number(flag("seed", 1));
const LENGTH = 20000,
  START = 3800;
const model = JSON.parse(
  readFileSync(new URL("../src/sync.json", import.meta.url)),
);
// The looks and shaky hands of the other benchmark, with other feet.
// Two steps with each foot on the setup screen come first.
const practice = [0, 1, 0, 1].map((lane, i) => ({
  kind: "stomp",
  lane,
  at: 800 + 700 * i,
  from: 480 + 700 * i,
  height: 8,
  rise: 200,
  fall: 120,
  hold: 0,
}));
const looks = makeClips(seed + 40, 1).filter((c) => c.options.events.length);
const clips = looks.map((look, i) => {
  const song = songs[(seed * 17 + i * 5) % songs.length];
  const all = songChart(song, level);
  // Somewhere in the song, moved to the start of the clip.
  const from = all[Math.floor(all.length * (0.15 + 0.05 * i))].at - START;
  const chart = all
    .filter(
      (n) => n.at > from + START - 1 && n.at + n.hold < from + LENGTH - 700,
    )
    .map((n) => ({ ...n, at: n.at - from }))
    .filter(
      (n, _, list) => !n.pair || list.some((m) => m !== n && m.at === n.at),
    );
  return {
    name: song.id,
    length: LENGTH,
    chart,
    options: {
      ...look.options,
      drift: 0,
      // Both feet are in the picture, as the setup screen asks for.
      camera: {
        ...look.options.camera,
        x: Math.max(-6, Math.min(6, look.options.camera.x)),
      },
      events: [...practice, ...dancer(chart, seed * 50 + i)],
    },
  };
});
await prepare(clips, console.log);
const lows = [];
const total = {},
  kept = [0, 0];
for (const clip of clips) {
  const calls = [];
  const notes = clip.chart.map((n) => ({ ...n }));
  const round = new Round(
    level,
    (text, lane) => calls.push(text),
    notes,
    LENGTH,
    true,
  );
  const motion = new Motion("normal", new Sync(model)),
    timing = new Timing(0);
  let low = 1; // how close this player came to losing
  for (const { time, gray } of load(clip)) {
    motion.both =
      !process.argv.includes("--plain") && round.both(time - timing.offset);
    const { feet } = motion.update(picture(gray), time);
    round.track(feet, (t) => t, timing);
    round.update(time, [], 160 + Math.max(0, timing.offset));
    low = Math.min(low, round.energy);
    if (round.failed) round.revive();
  }
  round.update(LENGTH + 5000, [], 0);
  const line = {};
  const held = calls.filter((c) => c === "HELD").length,
    gone = calls.filter((c) => c === "LET GO").length;
  kept[0] += held;
  kept[1] += held + gone;
  notes.forEach((n, i) => {
    const under = notes.some(
      (m) => m.hold && m.lane !== n.lane && m.at < n.at && m.at + m.hold > n.at,
    );
    const last = notes.slice(0, i).findLast((m) => m.at < n.at);
    const kind = n.pair
      ? "both feet"
      : n.hold
        ? "hold"
        : under
          ? "while holding"
          : last?.lane === n.lane
            ? "same foot again"
            : "other foot";
    const hit = n.offset !== undefined;
    for (const k of [kind, "all"]) {
      line[k] ??= [0, 0];
      total[k] ??= [0, 0, 0];
      line[k][0] += hit;
      line[k][1]++;
      total[k][0] += hit;
      total[k][1]++;
      total[k][2] += !!n.perfect;
    }
    if (!hit && process.argv.includes("--list"))
      console.log(`  missed ${kind} ${"LR"[n.lane]} at ${n.at.toFixed(0)}`);
  });
  console.log(
    clip.name.padEnd(20),
    clip.options.floor.padEnd(9),
    Object.entries(line)
      .map(([k, [a, b]]) => `${k} ${a}/${b}`)
      .join(", "),
    `energy never below ${Math.round(100 * low)} %`,
  );
  lows.push(low);
}
console.log();
console.log(
  `lost ${lows.filter((l) => l <= 0).length} of ${lows.length} songs, lowest energy ${lows.map((l) => Math.round(100 * l)).join(" ")} %`,
);
for (const [k, [hit, all, perfect]] of Object.entries(total))
  console.log(
    k.padEnd(16),
    `${hit}/${all}`.padEnd(9),
    ((100 * hit) / all).toFixed(0) + " %",
    `${perfect} perfect`,
  );
console.log(`held to the end ${kept[0]}/${kept[1]}`);
