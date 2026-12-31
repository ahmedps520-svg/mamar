// Measures the whole camera pipeline on rendered clips: finding the feet,
// following them and timing every step. Run `npm run bench`. The first run
// renders the clips, which takes a few minutes. Later runs reuse them.
//   --fresh 900   a new random set nobody has tuned for (any seed)
//   --fps 60      camera frame rate, 30 by default
//   --floor plain only clips with this kind of floor
//   --sensitivity high or low, normal by default
//   --placed      start with perfectly placed rings instead of finding them
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { FootTracker } from "../src/motion.js";
import { Finder } from "../src/locate.js";
import { clips, heldOut } from "./support/clips.js";
import { Scene } from "./support/feet.js";
import { prepare, load, W, H, FPS } from "./support/render.mjs";
import { match, spread } from "./support/score.js";

const flag = (name, value) => {
  const i = process.argv.indexOf("--" + name);
  return i < 0 ? value : (process.argv[i + 1] ?? true);
};
export function run(clip, { fps, placed, sensitivity }) {
  const frames = load(clip).filter((_, i) => i % (FPS / fps) === 0);
  const tracker = new FootTracker(sensitivity);
  tracker.resize(H);
  if (placed) frames[0].toes.forEach((t, i) => tracker.aim(i, t.x, t.y));
  const finder = new Finder();
  // The finder sees colour, as in the game. Those few frames are drawn here.
  const scene = new Scene({ ...clip.options, width: W, height: H });
  const taps = [];
  let off = 0,
    seen = 0,
    ready = 0,
    foundAt = null,
    cost = 0;
  for (const f of frames) {
    const start = performance.now();
    const result = tracker.update(f.image, f.time);
    cost += performance.now() - start;
    if (!placed) {
      const picture = finder.due(result.ready, f.time, 1000)
        ? scene.frame(f.time)
        : null;
      const aims = finder.update(picture, W, H, result, f.time, 1000);
      aims?.forEach((aim, i) => aim && tracker.aim(i, aim.x, aim.y, false));
    }
    if (!result.ready) continue;
    foundAt ??= f.time;
    ready++;
    result.feet.forEach((p, i) => {
      if (p.tap) taps.push({ lane: i, time: p.tapAt });
      off += Math.hypot((p.x - f.toes[i].x) * W, (p.y - f.toes[i].y) * H);
      seen++;
    });
  }
  const { hits, steps, extra, errors } = match(clip.options.events, taps);
  return {
    name: clip.name,
    hits,
    steps,
    extra,
    errors,
    foundAt,
    off: seen ? off / seen : NaN,
    lost: 1 - ready / frames.length,
    cost: cost / frames.length,
  };
}
if (!isMainThread)
  parentPort.on("message", ({ clip, options }) =>
    parentPort.postMessage(run(clip, options)),
  );
else {
  const seed = flag("fresh");
  const set = (seed ? heldOut(30, Number(seed)) : clips).filter(
    (c) => !flag("floor") || c.options.floor === flag("floor"),
  );
  const options = {
    fps: Number(flag("fps", 30)),
    placed: process.argv.includes("--placed"),
    sensitivity: flag("sensitivity", "normal"),
  };
  await prepare(set, console.log);
  const results = [];
  const queue = set.map((clip, i) => ({
    clip: JSON.parse(JSON.stringify(clip)),
    i,
  }));
  await Promise.all(
    Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
      const worker = new Worker(fileURLToPath(import.meta.url));
      while (queue.length) {
        const { clip, i } = queue.shift();
        worker.postMessage({ clip, options });
        results[i] = await new Promise((done, fail) =>
          worker.once("message", done).once("error", fail),
        );
        worker.removeAllListeners("error");
      }
      await worker.terminate();
    }),
  );
  const total = { hits: 0, steps: 0, extra: 0, errors: [] };
  for (const r of results) {
    for (const k of ["hits", "steps", "extra"]) total[k] += r[k];
    total.errors.push(...r.errors);
    console.log(
      r.name.padEnd(28),
      `${r.hits}/${r.steps}`.padEnd(7),
      `extra ${r.extra}`.padEnd(9),
      `ring ${r.off.toFixed(0)}px off`.padEnd(14),
      `found ${r.foundAt === null ? "never" : (r.foundAt / 1000).toFixed(1) + "s"}`.padEnd(
        13,
      ),
      `${r.cost.toFixed(1)}ms`,
    );
  }
  const s = spread(total.errors);
  console.log(
    `\n${total.hits} of ${total.steps} steps caught, ${total.extra} extra. Timing ${s.median.toFixed(0)} ms, spread ${s.spread.toFixed(0)} ms.`,
  );
}
