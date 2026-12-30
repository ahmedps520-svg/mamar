// End-to-end import and audio-clock test. Requires ffmpeg and the built preview.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const directory = mkdtempSync(join(tmpdir(), "stepsync-test-"));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const clip = join(directory, "pulse.mov"),
    silent = join(directory, "silent.mp4");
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
  const page = await browser.newPage({
    viewport: { width: 390, height: 740 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.clock = 0;
    window.plays = [];
    window.AudioContext = class extends AudioContext {
      get currentTime() {
        return window.clock;
      }
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0) {
      if (this.buffer.duration > 1)
        window.plays.push({ when, offset, duration: this.buffer.duration });
      return start.call(this, when, offset);
    };
  });
  const url = new URL(
    "remix.html",
    process.env.APP_URL || "http://localhost:3000/",
  );
  await page.goto(url.href);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  // All video handling, including the import worker, should work offline.
  await page.context().setOffline(true);
  const choose = async (file) => {
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.click("#pickVideo"),
    ]);
    await picker.setFiles(file);
    await page.waitForSelector("#begin:enabled");
  };
  const jump = (t) => page.evaluate((x) => (window.clock = x), t);
  await choose(silent);
  assert.match(await page.innerText("#trackMessage"), /no audio/);
  await choose(clip);
  assert.equal(
    await page.innerText("#trackName"),
    "pulse",
    await page.innerText("#trackMessage"),
  );
  assert.match(await page.innerText("#trackTime"), /120 BPM/);
  assert.match(await page.innerText("#chartInfo"), /^16 notes/);
  await page.click('[value="easy"]');
  assert.match(await page.innerText("#chartInfo"), /^8 notes/);
  await page.click('[value="normal"]');
  await page.click('[value="touch"]');
  await page.click("#begin");
  await page.waitForSelector("#hud:visible");
  const playback = () => page.evaluate(() => window.plays.at(-1));
  const first = await playback();
  assert.ok(Math.abs(first.duration - 8) < 0.08);
  assert.equal(first.when, 2);
  assert.equal(first.offset, 0);
  await jump(2.25);
  await page.touchscreen.tap(80, 570);
  assert.equal(await page.innerText("#score"), "000100");
  await page.click("#pauseBtn");
  await jump(5);
  await page.click("#resume");
  await page.waitForFunction(() => window.plays.length === 2);
  assert.ok(Math.abs((await playback()).offset - 0.25) < 0.01);
  await jump(5.5);
  await page.touchscreen.tap(305, 570);
  assert.equal(await page.innerText("#score"), "000205");
  await jump(14);
  await page.waitForSelector("#results:visible");
  await page.click("#replay");
  assert.equal((await playback()).when, 16);
  assert.equal(await page.innerText("#score"), "000000");
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
  await page.click("[data-open=setup]");
  // The very same imported soundtrack must also be playable by camera.
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 384;
      c.height = 512;
      const ctx = c.getContext("2d");
      window.paint = (lift = 0) => {
        ctx.fillStyle = "#c9a46c";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#503424";
        for (let i = 0; i < 180; i++)
          ctx.fillRect((i * 97) % 380, (i * 53) % 400, 4, 4);
        for (const x of [96, 294]) {
          ctx.fillStyle = "#242127";
          ctx.beginPath();
          ctx.roundRect(x - 32, 220 - (x === 96 ? lift : 0), 64, 245, 32);
          ctx.fill();
        }
      };
      window.paint();
      setInterval(() => ctx.drawImage(c, 0, 0), 34);
      return c.captureStream(30);
    };
  });
  await page.click('[value="camera"]');
  await page.click("#begin");
  await page.waitForSelector("#cameraPlay:enabled");
  await page.click("#cameraPlay");
  await page.waitForTimeout(600);
  assert.equal((await playback()).when, 16);
  await jump(16.29);
  await page.evaluate(() => window.paint(12));
  await page.waitForTimeout(260);
  await page.evaluate(() => window.paint());
  await page.waitForFunction(
    () => document.getElementById("score").textContent === "000100",
  );
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
  await page.click("[data-open=setup]");
  await page.click("#restore");
  assert.match(await page.innerText("#chartInfo"), /^72 notes/);
  assert.deepEqual(errors, []);
  console.log(
    "Offline MOV import, no-audio rejection, detection at 120 BPM, chart difficulty, audio scheduling, score, pause, replay and restore passed",
  );
} finally {
  await browser.close();
  rmSync(directory, { recursive: true, force: true });
}
