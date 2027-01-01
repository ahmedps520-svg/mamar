// End-to-end import and audio-clock test. Requires ffmpeg and the built preview.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyze, videoChart } from "../src/beats.js";
import { findSong, songChart } from "../src/songs.js";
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
  await page.goto(url.href);
  await page.evaluate(() =>
    localStorage.setItem(
      "stepsync",
      '{"terms":"2026-12-31","rearCamera":true,"chartVersion":2}',
    ),
  );
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  // All video handling, including the import worker, should work offline.
  await page.context().setOffline(true);
  const choose = async (file) => {
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.click("#trackRow").then(() => page.click("#pickVideo")),
    ]);
    await picker.setFiles(file);
    await page.waitForSelector("#begin:enabled");
  };
  const jump = (t) => page.evaluate((x) => window.skipTo(x), t);
  await choose(silent);
  assert.match(await page.innerText("#trackMessage"), /no audio/);
  await choose(clip);
  assert.equal(
    await page.innerText("#trackName"),
    "pulse",
    await page.innerText("#trackMessage"),
  );
  assert.match(await page.innerText("#trackTime"), /120 BPM/);
  const info = () => page.innerText("#chartInfo");
  assert.equal(await info(), chart.length + " notes · From video");
  await page.click('[value="easy"]');
  const easy = videoChart(analysis, "easy");
  assert.ok(easy.length < chart.length);
  assert.equal(await info(), easy.length + " notes · From video");
  await page.click('[value="normal"]');
  await page.click('[value="touch"]');
  await page.click("#begin");
  await page.waitForSelector("#hud:visible");
  const playback = () => page.evaluate(() => window.plays.at(-1));
  const first = await playback();
  assert.ok(Math.abs(first.duration - 8) < 0.08);
  const near = (value, goal) =>
    assert.ok(Math.abs(value - goal) < 0.01, value + " is not " + goal);
  near(first.wait, 2);
  assert.equal(first.offset, 0);
  await jump(first.at + one.at / 1000);
  await page.touchscreen.tap(sides[one.lane], 570);
  assert.equal(await page.innerText("#score"), "000100");
  // A paused song goes on from the very spot the player last heard.
  const stopped = await page.evaluate(() => {
    document.getElementById("pauseBtn").click();
    return window.clock() - 0.03;
  });
  await jump(first.at + 5);
  await page.click("#resume");
  await page.waitForFunction(() => window.plays.length === 2);
  const second = await playback();
  near(second.offset, stopped - first.at - 2);
  await jump(second.at + two.at / 1000 - 2 - second.offset);
  await page.touchscreen.tap(sides[two.lane], 570);
  assert.equal(await page.innerText("#score"), "000205");
  await jump(second.at + 9);
  await page.waitForSelector("#results:visible");
  assert.equal(await page.locator("#nextSong").isVisible(), false);
  await page.click("#replay");
  await page.waitForFunction(() => window.plays.length === 3);
  near((await playback()).wait, 2);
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
  await page.click('[value="camera"]');
  await page.click("#begin");
  await page.waitForSelector("#cameraPlay:enabled");
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  const third = await playback();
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
    () => document.getElementById("score").textContent === "000100",
  );
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
  await page.click("[data-open=setup]");
  await page.click("#restore");
  const usual = songChart(findSong("step-sync"), "normal").length;
  assert.match(await info(), new RegExp(`^${usual} notes`));
  assert.equal(await page.innerText("#trackName"), "Step Sync");
  assert.deepEqual(errors, []);
  console.log(
    "Offline MOV import, no-audio rejection, detection at 120 BPM, chart difficulty, audio scheduling, score, pause, replay and restore passed",
  );
} finally {
  await browser.close();
  rmSync(directory, { recursive: true, force: true });
}
