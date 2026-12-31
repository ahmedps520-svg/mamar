// Plays rendered feet to the app as if they came from the rear camera. The
// player in the clip practises once per foot, then steps along with the song.
import { createServer } from "node:http";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Scene, random } from "./feet.js";
import { makeChart } from "../../src/game.js";

const W = 288,
  H = 384,
  FPS = 30,
  START = -4200,
  END = 10500;
const self = fileURLToPath(import.meta.url);
const total = Math.round(((END - START) * FPS) / 1000);
// Steps at most 40 ms off the beat, like a decent player. Every step looks
// different: small and high lifts, sideways steps and big toe taps.
export function player(seed) {
  const rand = random(seed);
  const styles = [
    { kind: "stomp", height: 7, rise: 200, fall: 120 },
    { kind: "stomp", height: 13, rise: 240, fall: 150 },
    { kind: "stomp", height: 4, rise: 200, fall: 130, slide: 8 },
    { kind: "tap", height: 9, rise: 190, fall: 90 },
    { kind: "stomp", height: 8, rise: 200, fall: 120 },
    { kind: "stomp", height: 4, rise: 200, fall: 130, slide: -8 },
  ];
  const made = [0, 0];
  const step = (lane, at) => ({
    lane,
    at,
    hold: 10 * rand(),
    ...styles[made[lane]++ % styles.length],
  });
  return [
    step(0, -1900),
    step(1, -1000),
    ...makeChart("normal")
      .filter((n) => n.at < END - 400)
      .map((n) => step(n.lane, n.at + 80 * (rand() - 0.5))),
  ];
}
const options = (look) => ({
  width: W,
  height: H,
  samples: 2,
  events: player(look.seed),
  ...look,
});
if (!isMainThread && workerData?.look) {
  const { look, from, to } = workerData;
  const scene = new Scene(options(look));
  const out = new Uint8Array((to - from) * W * H * 3);
  for (let i = from, o = 0; i < to; i++) {
    const rgba = scene.frame(START + (i * 1000) / FPS);
    for (let k = 0; k < rgba.length; k += 4) {
      out[o++] = rgba[k];
      out[o++] = rgba[k + 1];
      out[o++] = rgba[k + 2];
    }
  }
  parentPort.postMessage(out);
}
async function render(look) {
  const folder = process.env.CLIP_CACHE || join(tmpdir(), "stepsync-clips");
  mkdirSync(folder, { recursive: true });
  const code = ["./feet.js", "./stream.mjs"].map((f) =>
    readFileSync(new URL(f, import.meta.url)),
  );
  const hash = createHash("sha256").update(JSON.stringify(look));
  code.forEach((c) => hash.update(c));
  const file = join(folder, "stream-" + hash.digest("hex").slice(0, 16));
  if (!existsSync(file)) {
    const n = 4;
    const parts = await Promise.all(
      Array.from({ length: n }, (_, i) => {
        const [from, to] = [i, i + 1].map((k) => Math.round((total * k) / n));
        return new Promise((done, fail) => {
          const w = new Worker(self, { workerData: { look, from, to } });
          w.once("message", done);
          w.once("error", fail);
        });
      }),
    );
    writeFileSync(file, Buffer.concat(parts));
  }
  return readFileSync(file);
}
export async function serve(looks) {
  const clips = {};
  await Promise.all(
    Object.entries(looks).map(
      async ([name, look]) => (clips[name] = await render(look)),
    ),
  );
  const server = createServer((req, res) => {
    const clip = clips[req.url.slice(1)];
    res.writeHead(clip ? 200 : 404, { "Access-Control-Allow-Origin": "*" });
    res.end(clip);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: "http://127.0.0.1:" + server.address().port + "/",
    size: { W, H, FPS, START, total },
    close: () => server.close(),
  };
}

// Runs in the page before the app loads.
export function fakeCamera({ url, size: { W, H, FPS, START, total }, clip }) {
  const loaded = fetch(url + clip).then(
    async (r) => new Uint8Array(await r.arrayBuffer()),
  );
  const at = (t) =>
    Math.max(0, Math.min(total - 1, Math.round(((t - START) * FPS) / 1000)));
  window.cam = { mode: "idle", since: performance.now() };
  window.act = (mode) =>
    Object.assign(window.cam, {
      mode,
      since: performance.now(),
      from: window.cam.t,
    });
  // The clip follows the song from the moment the round starts.
  addEventListener("DOMContentLoaded", () => {
    if (window !== top) return; // the page with the terms
    new MutationObserver(() => {
      if (
        !document.getElementById("hud").hidden &&
        cam.mode === "idle" &&
        cam.follow !== false
      )
        act("song");
    }).observe(document.getElementById("hud"), { attributes: true });
  });
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    window.constraints = constraints;
    const data = await loaded;
    const small = new OffscreenCanvas(W, H);
    const pixels = new ImageData(W, H);
    const canvas = document.createElement("canvas");
    canvas.width = W * 2;
    canvas.height = H * 2;
    const ctx = canvas.getContext("2d");
    const paint = () => {
      const { mode, since } = window.cam;
      const age = performance.now() - since;
      if (mode === "blank") {
        ctx.fillStyle = "#050505"; // a hand over the lens
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        return;
      }
      let t = age;
      if (mode === "practice") t = Math.min(-300, window.cam.from + age);
      // Rock back and forth through a stretch without steps.
      if (mode === "idle") t = START + 1400 - Math.abs((age % 2800) - 1400);
      window.cam.t = t;
      const frame = at(t) * W * H * 3;
      for (let i = 0, k = frame; i < pixels.data.length; i += 4) {
        pixels.data[i] = data[k++];
        pixels.data[i + 1] = data[k++];
        pixels.data[i + 2] = data[k++];
        pixels.data[i + 3] = 255;
      }
      small.getContext("2d").putImageData(pixels, 0, 0);
      ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
    };
    paint();
    clearInterval(window.painting);
    window.painting = setInterval(paint, 1000 / FPS);
    window.stream = canvas.captureStream(FPS);
    const track = window.stream.getVideoTracks()[0];
    let light = false;
    const facing = constraints.video.facingMode.ideal;
    track.getCapabilities = () => ({
      torch: !window.noLight && facing === "environment",
    });
    track.getSettings = () => ({ torch: light, facingMode: facing });
    track.applyConstraints = async ({ advanced }) => {
      if (window.blockLight) throw new DOMException("Busy", "NotReadableError");
      light = advanced[0].torch;
    };
    return window.stream;
  };
}
