// Plays the game with rendered feet that move through a real video stream.
// Start the built preview first. The first run renders the clips (about 20 s).
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { serve, fakeCamera } from "./support/stream.mjs";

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
    addEventListener("DOMContentLoaded", () => {
      const text = document.getElementById("judgment");
      new MutationObserver(() => {
        if (/PERFECT|GOOD|MISS|EXTRA|WRONG/.test(text.textContent))
          calls.push(text.textContent);
      }).observe(text, { childList: true });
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
const count = (page, id, n) =>
  page.waitForFunction(
    ([id, n]) => document.getElementById(id).textContent === n,
    [id, n],
  );
// The clip holds twelve steps in the first ten seconds of the song.
async function song(page, label) {
  await page.waitForFunction(
    () => performance.now() - cam.since > 10350,
    null,
    { timeout: 15000 },
  );
  const { calls, score } = await page.evaluate(() => ({
    calls: window.calls,
    score: Number(document.getElementById("score").textContent),
  }));
  const hits = calls.filter((c) => /PERFECT|GOOD/.test(c)).length;
  const stray = calls.filter((c) => /EXTRA|WRONG/.test(c)).length;
  console.log(
    `${label}: ${hits} of 12 steps hit, ${stray} extra, score ${score}`,
  );
  assert.ok(hits >= 11, calls.join(" "));
  assert.ok(stray <= 1, calls.join(" "));
}

async function complete() {
  const page = await open("wood", "", { width: 390, height: 844 });
  await page.evaluate(() => act("blank"));
  await page.click("[data-open=setup]");
  await page.getByText("72 notes · Mixed patterns").waitFor();
  await page.click('[value="expert"]');
  await page.getByText("107 notes · Fast runs").waitFor();
  await snap(page, "advanced");
  await page.click('[value="normal"]');
  await page.click("#begin");
  // Nothing to see yet. Two footprints show where to stand.
  await page.getByText("Point down at both feet").waitFor();
  assert.equal(await page.locator("#cameraPlay").isDisabled(), true);
  await snap(page, "guide");
  const { video, audio } = await page.evaluate(() => window.constraints);
  assert.equal(video.facingMode.ideal, "environment");
  assert.equal(video.width.ideal / video.height.ideal, 4 / 3);
  assert.equal(audio, false);
  // The rings find both feet without a touch or a practice tap.
  await page.evaluate(() => act("idle"));
  await ready(page);
  await page.getByText("Ready to play").waitFor();
  await snap(page, "align");
  await page.waitForTimeout(400);
  await page.evaluate(() => act("practice"));
  await count(page, "leftCount", "1");
  await count(page, "rightCount", "1");
  await snap(page, "practice");
  await page.click("#quickSense");
  assert.match(await page.locator("#quickSense").innerText(), /High/);
  await page.click("#quickSense");
  await page.click("#quickSense");
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="true"]');
  await ready(page);
  await snap(page, "light");
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="false"]');
  await page.evaluate(() => (window.blockLight = true));
  await page.click("#torch");
  await page.waitForSelector("#lightNotice:visible");
  await page.evaluate(() => (window.blockLight = false));
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="true"]');
  await page.click("#recenter");
  assert.equal(await page.locator("#leftCount").innerText(), "0");
  await page.evaluate(() => act("idle"));
  await ready(page);
  await page.waitForTimeout(500);
  await page.click("#cameraPlay");
  await page.waitForSelector('#hud #torch[aria-pressed="true"]');
  await page.click("#torch");
  await page.waitForSelector('#hud #torch[aria-pressed="false"]');
  await page.waitForTimeout(1950);
  await snap(page, "feet");
  await song(page, "Wooden floor, rings placed automatically");
  // Losing the feet pauses the round and switches the camera off.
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
  await snap(page, "small-align");
  await page.evaluate(() => act("blank"));
  await page.waitForSelector("#cameraPlay:disabled");
  await snap(page, "missing");
  await page.evaluate(() => act("idle"));
  await ready(page);
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  assert.equal(await page.locator("#torch").isVisible(), false);
  await page.click("#pauseBtn");
  assert.deepEqual(page.errors, []);
}

// Direct camera setup, rings placed by hand, and a browser that stops
// sending frame callbacks.
async function manual() {
  const page = await open("rug", "camera.html", { width: 390, height: 740 });
  await page.click("#begin");
  await ready(page);
  await page.evaluate(() => (window.stall = true));
  await page.waitForTimeout(350);
  await snap(page, "rug-auto");
  const { x, y, width, height } = await page
    .locator("#preview canvas")
    .boundingBox();
  const start = feed.toes("rug");
  for (const toe of start) {
    // Touch well beside the foot, then drag the ring onto the toes.
    const to = [x + width * toe.x, y + height * toe.y];
    await page.mouse.move(to[0], to[1] - 40);
    await page.mouse.down();
    await page.mouse.move(to[0], to[1] - 15);
    await page.mouse.move(to[0], to[1]);
    await page.mouse.up();
    assert.equal(await page.locator("#cameraPlay").isEnabled(), true);
  }
  await snap(page, "rug-manual");
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  await song(page, "Patterned rug, rings placed by hand");
  await snap(page, "rug-score");
  await page.click("#pauseBtn");
  assert.deepEqual(page.errors, []);
}
try {
  await complete();
  await manual();
  console.log(
    "Rear camera, automatic setup, flashlight controls and errors, steps in time with the song, tracking loss, resume and camera shutdown passed",
  );
} finally {
  await browser.close();
  feed.close();
}
