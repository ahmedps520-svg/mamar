// Renders clips in worker threads and keeps the frames in a cache folder.
import {
  Worker,
  isMainThread,
  workerData,
  parentPort,
} from "node:worker_threads";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { Scene } from "./feet.js";

export const W = 320,
  H = 427,
  FPS = 60,
  SECONDS = 8;
const self = fileURLToPath(import.meta.url);
const folder = process.env.CLIP_CACHE || join(tmpdir(), "stepsync-clips");
function path(clip) {
  const hash = createHash("sha256")
    .update(readFileSync(fileURLToPath(new URL("./feet.js", import.meta.url))))
    .update(JSON.stringify(clip.options));
  return join(folder, hash.digest("hex").slice(0, 16));
}
export const luma = (rgba) => {
  const out = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; i < out.length; i++, j += 4)
    out[i] = (rgba[j] + 2 * rgba[j + 1] + rgba[j + 2]) >> 2;
  return out;
};
function render(clip) {
  const scene = new Scene({ ...clip.options, width: W, height: H });
  const total = FPS * SECONDS;
  const data = new Uint8Array(W * H * total);
  const toes = [];
  for (let i = 0; i < total; i++) {
    const t = (i * 1000) / FPS;
    data.set(luma(scene.frame(t)), i * W * H);
    toes.push(scene.toes(t));
  }
  const file = path(clip);
  writeFileSync(file + ".tmp", data);
  renameSync(file + ".tmp", file + ".gray");
  writeFileSync(file + ".json", JSON.stringify(toes));
}
export async function prepare(clips, log = () => {}) {
  mkdirSync(folder, { recursive: true });
  const queue = clips.filter((c) => !existsSync(path(c) + ".json"));
  if (queue.length) log("Rendering " + queue.length + " clips");
  await Promise.all(
    Array.from(
      { length: Math.min(queue.length, availableParallelism()) },
      async () => {
        while (queue.length) {
          const clip = queue.shift();
          await new Promise((done, fail) => {
            const w = new Worker(self, {
              workerData: { clip: JSON.parse(JSON.stringify(clip)) },
            });
            w.on("error", fail);
            w.on("exit", done);
          });
          log("  " + clip.name);
        }
      },
    ),
  );
}
export function load(clip) {
  const file = path(clip);
  const data = new Uint8Array(readFileSync(file + ".gray"));
  const toes = JSON.parse(readFileSync(file + ".json", "utf8"));
  return toes.map((t, i) => ({
    time: (i * 1000) / FPS,
    image: data.subarray(i * W * H, (i + 1) * W * H),
    toes: t,
  }));
}
if (!isMainThread && workerData?.clip) {
  render(workerData.clip);
  parentPort.close();
}
