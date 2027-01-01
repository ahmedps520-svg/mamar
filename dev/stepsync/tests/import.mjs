// End-to-end import and audio-clock test. Requires ffmpeg and the built preview.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyze, videoChart } from "../src/beats.js";
const directory = mkdtempSync(join(tmpdir(), "stepsync-test-"));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const clip = join(directory, "pulse.mov"),
    silent = join(directory, "silent.mp4"),
    song = join(directory, "My song.mp3");
  // Short test impulses every half second starting 250 ms into the file.
  const video = [
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "color=size=96x96:rate=6:duration=8",
  ];
  execFileSync("ffmpeg", [
    ...video,
    "-f",
    "lavfi",
    "-i",
    "aevalsrc=sin(2*PI*180*t)*lt(mod(t+0.25\\,0.5)\\,0.035):d=8",
    "-c:v",
    "mpeg4",
    "-c:a",
    "aac",
    clip,
  ]);
  execFileSync("ffmpeg", [...video, "-c:v", "mpeg4", silent]);
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-i",
    clip,
    "-vn",
    "-ar",
    "44100",
    song,
  ]);
  // The blocks the game should come up with for this clip.
  const sound = execFileSync(
    "ffmpeg",
    `-loglevel error -i ${clip} -ac 1 -ar 32000 -f f32le -`.split(" "),
  );
  const analysis = analyze(
    new Float32Array(new Uint8Array(sound).buffer),
    32000,
  );
  const chart = videoChart(analysis, "normal");
  const [one, two] = chart;
  const sides = [80, 305];
  const page = await browser.newPage({
    viewport: { width: 390, height: 740 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    // An audio clock that runs like a real one but can skip ahead.
    let base = 0,
      since = performance.now();
    window.clock = () => base + (performance.now() - since) / 1000;
    window.skipTo = (t) => {
      base = t;
      since = performance.now();
    };
    window.plays = [];
    window.AudioContext = class extends AudioContext {
      get currentTime() {
        return window.clock();
      }
      // The speaker plays everything 30 ms after it was scheduled.
      get outputLatency() {
        return 0.03;
      }
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0) {
      if (this.buffer.duration > 1)
        window.plays.push({
          at: window.clock(),
          wait: when - window.clock(),
          offset,
          duration: this.buffer.duration,
        });
      return start.call(this, when, offset);
    };
  });
  const url = new URL(
    "remix.html",
    process.env.APP_URL || "http://localhost:3000/",
  );
  await page.addInitScript(() => {
    localStorage.stepsync ??= '{"terms":"2026-12-31","mode":"touch"}';
  });
  await page.goto(url.href);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  // Everything about own music, including the import worker, works offline.
  await page.context().setOffline(true);
  const choose = async (file) => {
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.click("#add"),
    ]);
    await picker.setFiles(file);
  };
  const jump = (t) => page.evaluate((x) => window.skipTo(x), t);
  const score = () => page.innerText("#score");
  const starts = async (n) => {
    await page.waitForFunction((n) => window.plays.length === n, n);
    return page.evaluate(() => window.plays.at(-1));
  };
  const near = (value, goal, by = 0.01) =>
    assert.ok(Math.abs(value - goal) < by, value + " is not " + goal);
  await choose(silent);
  await page.getByText("This video has no sound").waitFor();
  await choose(clip);
  await page.locator(".own", { hasText: "pulse" }).waitFor();
  assert.match(await page.innerText(".own"), /Your music, 120 BPM/);
  await starts(1); // the preview
  // A plain song works as well, and both are still there after a reload.
  await choose(song);
  await page.locator(".own", { hasText: "My song" }).waitFor();
  assert.match(
    await page.innerText(".own >> nth=0"),
    /My song\s+Your music, 120 BPM/,
  );
  await starts(2);
  await page.reload();
  await page.locator(".own", { hasText: "My song" }).waitFor();
  assert.equal(await page.locator(".own").count(), 2);
  await page.click('.song:has-text("pulse")');
  await starts(1);
  await page.click("#playOwn");
  await page.waitForSelector("#play:visible");
  const first = await starts(2);
  near(first.duration, 8, 0.08);
  near(first.wait, 2);
  assert.equal(first.offset, 0);
  await jump(first.at + one.at / 1000);
  await page.touchscreen.tap(sides[one.lane], 570);
  assert.equal(await score(), "100");
  // A paused song goes on from the very spot the player last heard.
  const stopped = await page.evaluate(() => {
    document.getElementById("pause").click();
    return window.clock() - 0.03;
  });
  await jump(first.at + 5);
  await page.click("#resume");
  const second = await starts(3);
  near(second.offset, stopped - first.at - 2, 0.02);
  await jump(second.at + two.at / 1000 - 2 - second.offset);
  await page.touchscreen.tap(sides[two.lane], 570);
  assert.equal(await score(), "205");
  await jump(second.at + 9);
  await page.waitForSelector("#results:visible");
  assert.equal(await page.innerText("#played"), "pulse");
  await page.click("#again");
  near((await starts(4)).wait, 2);
  assert.equal(await score(), "0");
  await page.click("#pause");
  await page.click("#quit");
  // The very same song must also be playable by camera.
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 384;
      c.height = 512;
      const ctx = c.getContext("2d");
      window.paint = (lift = 0, lane) => {
        ctx.fillStyle = "#c9a46c";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#503424";
        for (let i = 0; i < 180; i++)
          ctx.fillRect((i * 97) % 380, (i * 53) % 400, 4, 4);
        for (const x of [96, 294]) {
          ctx.fillStyle = "#242127";
          ctx.beginPath();
          const up = (x === 96) === (lane === 0) ? lift : 0;
          ctx.roundRect(x - 32, 220 - up, 64, 245, 32);
          ctx.fill();
        }
      };
      window.paint();
      setInterval(() => ctx.drawImage(c, 0, 0), 34);
      return c.captureStream(30);
    };
  });
  await page.click("#mode");
  await page.click("#begin");
  await page.waitForSelector("#start:enabled");
  await page.click("#start");
  const third = await starts(5);
  near(third.wait, 2);
  // Lift the correct foot and land it right on the first beat.
  await page.evaluate(
    ([beat, lane]) => {
      const step = setInterval(() => {
        const t = (window.clock() - beat) / 0.3 + 1;
        window.paint(t > 0 && t < 1 ? 46 * Math.sin(t * Math.PI) : 0, lane);
        if (t > 1) clearInterval(step);
      }, 15);
    },
    [third.at + one.at / 1000 + 0.03, one.lane],
  );
  await page.waitForFunction(
    () => document.getElementById("score").textContent === "100",
  );
  await page.click("#pause");
  await page.click("#quit");
  await page.click("#home [data-go=mine]");
  await page.click('[aria-label="Remove pulse"]');
  await page.click('[aria-label="Remove pulse"]');
  assert.equal(await page.locator(".own").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Offline import of a video and a song, rejection without sound, 120 BPM, keeping and removing them, audio scheduling, score, pause, replay and camera passed",
  );
} finally {
  await browser.close();
  rmSync(directory, { recursive: true, force: true });
}
