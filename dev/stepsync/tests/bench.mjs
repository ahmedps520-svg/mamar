// Measures the movement detector on rendered players. Run `npm run bench`.
// The first run renders the clips, which takes about a minute.
//   --seed 7           other random clips
//   --fixed            keep the line between the feet in the middle
//   --sensitivity high or low, normal by default
//   --sync off         without Sync, or the path of another sync.json
import { existsSync, readFileSync } from "node:fs";
import { Sync } from "../src/sync.js";
import { Motion } from "../src/motion.js";
import { makeClips } from "./support/clips.js";
import { load, picture, prepare } from "./support/render.mjs";
import { match } from "./support/score.js";

const flag = (name, value) => {
  const i = process.argv.indexOf("--" + name);
  return i < 0 ? value : process.argv[i + 1];
};
const file = flag("sync", new URL("../src/sync.json", import.meta.url));
const model =
  file !== "off" && existsSync(file) && JSON.parse(readFileSync(file));
function play(frames, sensitivity) {
  const motion = new Motion(sensitivity, model ? new Sync(model) : null),
    moves = [];
  motion.auto = !process.argv.includes("--fixed");
  moves.counted = 0;
  for (const { time, gray } of frames)
    motion.update(picture(gray), time).feet.forEach((f, lane) => {
      if (f.fresh) moves.counted++;
      if (f.at !== null) moves.push({ lane, from: f.began, to: f.at });
    });
  return moves;
}
const clips = makeClips(Number(flag("seed", 1)));
await prepare(clips, console.log);
const groups = {};
const start = performance.now();
let frames = 0;
for (const clip of clips) {
  const list = load(clip);
  frames += list.length;
  const moves = play(list, flag("sensitivity", "normal"));
  const r = { ...match(clip.options.events, moves), counted: moves.counted };
  const g = (groups[clip.kind] ??= {
    hits: 0,
    steps: 0,
    counted: 0,
    wrong: 0,
    phantom: 0,
    late: [],
  });
  for (const k of ["hits", "steps", "counted", "wrong", "phantom"])
    g[k] += r[k];
  g.late.push(...r.late);
  if (process.argv.includes("--clips"))
    console.log(
      clip.name.padEnd(18),
      clip.options.floor.padEnd(9),
      clip.options.shake.toFixed(1),
      `${r.hits}/${r.steps} wrong ${r.wrong} phantom ${r.phantom}`,
    );
}
const total = { hits: 0, steps: 0, counted: 0, wrong: 0, phantom: 0 };
for (const [name, g] of Object.entries(groups)) {
  for (const k in total) total[k] += g[k];
  const late = g.late.sort((a, b) => a - b)[g.late.length >> 1];
  console.log(
    name.padEnd(15),
    `${g.hits}/${g.steps} steps`.padEnd(14),
    `counted ${g.counted}`.padEnd(12),
    `other side ${g.wrong}`.padEnd(15),
    `standing still ${g.phantom}`.padEnd(19),
    late === undefined ? "" : `landing ${late.toFixed(0)} ms`,
  );
}
console.log(
  `\n${total.hits} of ${total.steps} steps noticed, ${total.counted} counted, ${total.wrong} on the other side as well, ${total.phantom} while standing still. ${((performance.now() - start) / frames).toFixed(1)} ms per frame.`,
);
