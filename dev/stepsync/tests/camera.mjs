// Plays the game with rendered feet that move through a real video stream.
// Start the built preview first. The first run renders the clips (about 20 s).
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { serve, fakeCamera, blocks } from "./support/stream.mjs";
import { findSong, songChart } from "../src/songs.js";

const looks = {
  wood: {
    seed: 41,
    floor: "wood",
    floorColor: "#b98a5a",
    shoe: "#e8e6e2",
    sole: "#ffffff",
    trousers: "#26304a",
    camera: { x: 0, y: 22, z: 98, pitch: 3, roll: 0, yaw: 0 },
  },
  rug: {
    seed: 52,
    floor: "rug",
    floorColor: "#a05a4a",
    shoe: "#1c1c20",
    bare: true,
    shake: 1.4,
    sway: 1.4,
    gap: 28,
    camera: { x: 3, y: 26, z: 108, pitch: 7, roll: -3, yaw: 4 },
  },
};
const feed = await serve(looks);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const base = process.env.APP_URL || "http://localhost:3000/";
async function open(clip, path, viewport) {
  const page = await browser.newPage({
    viewport,
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(12000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      "stepsync",
      '{"terms":"2026-12-31","rearCamera":true,"chartVersion":2}',
    );
    // Some live streams deliver frames with an unchanged media clock, and
    // some stop sending frame callbacks altogether.
    const native = HTMLVideoElement.prototype.requestVideoFrameCallback;
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (callback) {
      return native.call(this, (time, meta) => {
        if (!window.stall) callback(time, { ...meta, mediaTime: 0 });
      });
    };
    // Keep every judgement for the checks below.
    window.calls = [];
    window.gains = [];
    addEventListener("DOMContentLoaded", () => {
      if (window !== top) return; // the page with the terms
      const text = document.getElementById("judgment");
      new MutationObserver(() => {
        if (/PERFECT|GOOD|MISS|EXTRA|WRONG/.test(text.textContent))
          calls.push(text.textContent);
      }).observe(text, { childList: true });
      // Two blocks at once share one word, but each adds to the score.
      const score = document.getElementById("score");
      let before = 0;
      new MutationObserver((list) => {
        for (const { addedNodes } of list) {
          const now = Number(addedNodes[0]?.data ?? before);
          if (now > before) gains.push(now - before);
          before = now;
        }
      }).observe(score, { childList: true });
    });
  });
  await page.addInitScript(fakeCamera, {
    url: feed.url,
    size: feed.size,
    clip,
  });
  await page.goto(new URL(path, base).href);
  return page;
}
const snap = async (page, label) => {
  if (process.env.SCREENSHOTS)
    await page.screenshot({
      path: process.env.SCREENSHOTS + "/" + label + ".png",
    });
};
const ready = (page) => page.waitForSelector("#cameraPlay:enabled");
const says = (page, text) =>
  page.locator("#status", { hasText: text }).waitFor();
// The player in the clip makes every step of the first ten seconds.
async function song(page, label) {
  if (process.env.SCREENSHOTS) {
    const chart = songChart(findSong("step-sync"), "normal");
    const until = (time) =>
      page.waitForFunction((t) => performance.now() - cam.since > t, time);
    const held = chart.find((n) => n.hold),
      both = chart.find((n) => n.pair);
    for (const [time, name] of [
      [held.at + 700, "hold"],
      [both.at - 260, "both"],
    ].sort((a, b) => a[0] - b[0])) {
      await until(time);
      await snap(page, name + "-" + label.split(" ")[0]);
    }
  }
  await page.waitForFunction(
    () => performance.now() - cam.since > 10350,
    null,
    { timeout: 15000 },
  );
  const { calls, gains, score } = await page.evaluate(() => ({
    calls: window.calls,
    gains: window.gains,
    score: Number(document.getElementById("score").textContent),
  }));
  const hits = gains.filter((g) => g >= 60).length,
    held = gains.filter((g) => g === 50).length;
  const stray = calls.filter((c) => /EXTRA|WRONG/.test(c)).length;
  console.log(
    `${label}: ${hits} of ${blocks} steps hit, ${held} held to the end, ${stray} extra, score ${score}`,
  );
  assert.ok(hits >= blocks - 1, calls.join(" "));
  assert.ok(held >= 1, calls.join(" "));
  assert.ok(stray <= 1, calls.join(" "));
}

async function complete() {
  const page = await open("wood", "", { width: 390, height: 844 });
  await page.evaluate(() => act("blank"));
  await page.click("[data-open=setup]");
  const notes = (level) => songChart(findSong("step-sync"), level).length;
  await page.getByText(notes("normal") + " notes · Mixed patterns").waitFor();
  await page.click('[value="expert"]');
  await page.getByText(notes("expert") + " notes · Fast runs").waitFor();
  await snap(page, "advanced");
  await page.click('[value="normal"]');
  await page.click("#begin");
  await says(page, "Too dark");
  assert.equal(await page.locator("#cameraPlay").isDisabled(), true);
  const { video, audio } = await page.evaluate(() => window.constraints);
  assert.equal(video.facingMode.ideal, "environment");
  assert.equal(video.width.ideal / video.height.ideal, 4 / 3);
  assert.equal(audio, false);
  // Start is available as soon as there is a picture. Nothing to line up.
  await page.evaluate(() => act("idle"));
  await ready(page);
  await says(page, "One foot on each side of the line");
  await snap(page, "align");
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#leftCount").innerText(), "0");
  assert.equal(await page.locator("#rightCount").innerText(), "0");
  await page.evaluate(() => act("practice"));
  await says(page, "Now move your right foot");
  await says(page, "Ready to play");
  assert.equal(await page.locator("#leftCount").innerText(), "1");
  assert.equal(await page.locator("#rightCount").innerText(), "1");
  await snap(page, "practice");
  await page.click("#quickSense");
  assert.match(await page.locator("#quickSense").innerText(), /High/);
  await page.click("#quickSense");
  await page.click("#quickSense");
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="true"]');
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="false"]');
  await page.evaluate(() => (window.blockLight = true));
  await page.click("#torch");
  await page.waitForSelector("#lightNotice:visible");
  await page.evaluate(() => (window.blockLight = false));
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="true"]');
  await page.evaluate(() => act("idle"));
  await page.waitForTimeout(500);
  await page.click("#cameraPlay");
  await page.waitForSelector('#hud #torch[aria-pressed="true"]');
  await page.click("#torch");
  await page.waitForSelector('#hud #torch[aria-pressed="false"]');
  await page.waitForTimeout(1780);
  await snap(page, "feet");
  await page.waitForTimeout(170);
  await snap(page, "hit");
  await song(page, "Wooden floor");
  // Covering the lens pauses the round and switches the camera off.
  await page.evaluate(() => act("blank"));
  await page.waitForSelector("#paused:visible");
  assert.equal(
    await page.evaluate(() => window.stream.getVideoTracks()[0].readyState),
    "ended",
  );
  await page.evaluate(() => {
    window.noLight = true;
    cam.follow = false;
    act("idle");
  });
  await page.click("#resume");
  await ready(page);
  assert.equal(await page.locator("#torch").isDisabled(), true);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(100);
  await snap(page, "small-align");
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  assert.equal(await page.locator("#torch").isVisible(), false);
  await page.click("#pauseBtn");
  assert.deepEqual(page.errors, []);
}

// Direct camera setup, the front camera, a line dragged by hand, and a browser
// that stops sending frame callbacks.
async function manual() {
  const page = await open("rug", "camera.html", { width: 390, height: 740 });
  await page.click("#begin");
  await ready(page);
  await page.click("#flip");
  await page.waitForFunction(
    () => window.constraints.video.facingMode.ideal === "user",
  );
  await ready(page);
  await page
    .locator("#framing", { hasText: "Step back until you see both feet" })
    .waitFor();
  assert.equal(await page.locator("video.mirrored").count(), 1);
  assert.equal(await page.locator("#torch").isDisabled(), true);
  await snap(page, "front");
  await page.click("#flip");
  await page.waitForFunction(
    () => window.constraints.video.facingMode.ideal === "environment",
  );
  await ready(page);
  assert.equal(await page.locator("video.mirrored").count(), 0);
  await page.evaluate(() => (window.stall = true));
  await page.waitForTimeout(350);
  const { x, y, width, height } = await page
    .locator("#preview canvas")
    .boundingBox();
  await page.mouse.move(x + width * 0.5, y + height * 0.5);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.6, y + height * 0.5);
  await page.mouse.move(x + width * 0.52, y + height * 0.5);
  await page.mouse.up();
  await snap(page, "line");
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  await song(page, "Patterned rug, line set by hand, no frame callbacks");
  await snap(page, "rug-score");
  await page.click("#pauseBtn");
  assert.deepEqual(page.errors, []);
}
try {
  await complete();
  await manual();
  console.log(
    "Rear and front camera, setup, flashlight controls and errors, steps in time with the song, covered lens, resume and camera shutdown passed",
  );
} finally {
  await browser.close();
  feed.close();
}
