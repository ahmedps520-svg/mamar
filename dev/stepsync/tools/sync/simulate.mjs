// Makes training material from rendered players: node simulate.mjs 100 124
// Every number is a set of different floors, shoes, hands and steps. The sets
// below 100 are left for the benchmark, which has to see something new.
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { existsSync, mkdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { makeClips } from "../../tests/support/clips.js";
import { Scene, random } from "../../tests/support/feet.js";
import { Recorder, write } from "./record.mjs";

const folder = new URL("./data/simulated/", import.meta.url).pathname;
if (isMainThread) {
  const [from, to] = process.argv.slice(2).map(Number);
  if (!(from >= 100 && to > from))
    throw new Error("Usage: node simulate.mjs 100 124");
  mkdirSync(folder, { recursive: true });
  const queue = [];
  for (let seed = from; seed < to; seed++)
    makeClips(seed, 2).forEach((clip, n) => {
      const file = `${folder}${seed}-${n}`;
      if (!existsSync(file + ".json")) queue.push({ clip, file });
    });
  const all = queue.length;
  await Promise.all(
    Array.from({ length: availableParallelism() }, async () => {
      const worker = new Worker(fileURLToPath(import.meta.url), {
        workerData: "clip",
      });
      while (queue.length) {
        worker.postMessage(queue.shift());
        await new Promise((done, fail) => {
          worker.once("message", done);
          worker.once("error", fail);
        });
        worker.removeAllListeners("error");
        if (queue.length % 100 === 0) console.log(all - queue.length, "/", all);
      }
      await worker.terminate();
    }),
  );
} else if (workerData === "clip")
  parentPort.on("message", ({ clip, file }) => {
    const { options, length } = clip;
    const rand = random(options.seed * 7 + 1);
    // Phones deliver between 24 and 60 pictures a second.
    const rate = [24, 30, 30, 30, 48][(rand() * 5) | 0];
    // Smaller, slower and less regular than the benchmark's players.
    const small = 0.35 + 0.95 * rand(),
      slow = 0.8 + 0.6 * rand(),
      pauses = 0.4 * rand();
    const events = options.events
      .filter(() => rand() > pauses)
      .map((s) => {
        const rise = s.rise * slow,
          fall = s.fall * slow;
        const from = s.at - rise - fall;
        return { ...s, rise, fall, from, height: s.height * small };
      });
    const scene = new Scene({ ...options, events, samples: 1 });
    const recorder = new Recorder();
    for (let time = 0; time < length; time += 1000 / rate) {
      const rgba = scene.frame(time),
        gray = new Float32Array(options.width * options.height);
      for (let p = 0; p < gray.length; p++)
        gray[p] = (rgba[4 * p] + 2 * rgba[4 * p + 1] + rgba[4 * p + 2]) / 4;
      recorder.add(gray, time);
    }
    write(file, recorder, {
      source: "simulated",
      kind: clip.kind,
      steps: events.map((s) => [s.lane, s.from, s.at]),
    });
    parentPort.postMessage("done");
  });
