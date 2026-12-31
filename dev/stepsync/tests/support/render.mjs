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
  renameSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { Scene } from "./feet.js";

export const FPS = 30;
const self = fileURLToPath(import.meta.url);
const folder = process.env.CLIP_CACHE || join(tmpdir(), "stepsync-clips");
const source = readFileSync(new URL("./feet.js", import.meta.url));
const path = (clip) =>
  join(
    folder,
    createHash("sha256")
      .update(source)
      .update(JSON.stringify([clip.options, clip.length, FPS]))
      .digest("hex")
      .slice(0, 16),
  );
// Grey frames as 16-bit numbers, 64 steps per level.
export function draw(clip) {
  const scene = new Scene(clip.options);
  const { width, height } = clip.options;
  return Array.from({ length: (clip.length * FPS) / 1000 }, (_, i) => {
    const time = (i * 1000) / FPS,
      rgba = scene.frame(time),
      gray = new Uint16Array(width * height);
    for (let p = 0; p < gray.length; p++)
      gray[p] = 16 * (rgba[4 * p] + 2 * rgba[4 * p + 1] + rgba[4 * p + 2]);
    return { time, gray };
  });
}
export const picture = (gray) => Float32Array.from(gray, (v) => v / 64);
export async function prepare(clips, log = () => {}) {
  mkdirSync(folder, { recursive: true });
  const queue = clips.filter((c) => !existsSync(path(c)));
  if (queue.length) log(`Rendering ${queue.length} clips`);
  await Promise.all(
    Array.from(
      { length: Math.min(queue.length, availableParallelism()) },
      async () => {
        const worker = new Worker(self, { workerData: "render" });
        while (queue.length) {
          const clip = queue.shift();
          worker.postMessage(clip);
          await new Promise((done, fail) => {
            worker.once("message", done);
            worker.once("error", fail);
          });
          worker.removeAllListeners("error");
        }
        await worker.terminate();
      },
    ),
  );
}
export function load(clip) {
  const file = readFileSync(path(clip)),
    size = clip.options.width * clip.options.height,
    all = new Uint16Array(file.buffer, file.byteOffset, file.length / 2);
  return Array.from({ length: all.length / size }, (_, i) => ({
    time: (i * 1000) / FPS,
    gray: all.subarray(i * size, (i + 1) * size),
  }));
}
if (!isMainThread && workerData === "render")
  parentPort.on("message", (clip) => {
    const file = path(clip);
    writeFileSync(
      file + ".tmp",
      Buffer.concat(draw(clip).map((f) => Buffer.from(f.gray.buffer))),
    );
    renameSync(file + ".tmp", file);
    parentPort.postMessage("done");
  });
