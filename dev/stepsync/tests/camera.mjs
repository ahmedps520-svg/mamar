// Feed repeatable, synthetic foot motion through an actual HTML video stream.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.beat = 0;
    // Some live streams deliver frames with an unchanged media clock.
    const native = HTMLVideoElement.prototype.requestVideoFrameCallback;
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (callback) {
      return native.call(this, (time, meta) => {
        if (!window.stall) callback(time, { ...meta, mediaTime: 0 });
      });
    };
    window.AudioContext = class extends AudioContext {
      get currentTime() {
        return window.beat;
      }
    };
    navigator.mediaDevices.getUserMedia = async (opts) => {
      window.constraints = opts;
      const c = document.createElement("canvas");
      c.width = 576;
      c.height = 768;
      const ctx = c.getContext("2d");
      const flooring = document.createElement("canvas");
      flooring.width = c.width;
      flooring.height = c.height;
      const bg = flooring.getContext("2d");
      const wide = location.pathname.endsWith("/camera.html");
      bg.fillStyle = "#b67e36";
      bg.fillRect(0, 0, 576, 768);
      for (let j = 0; j < 70000; j++) {
        bg.fillStyle = j % 2 ? "#f8cf8166" : "#72472255";
        bg.fillRect(Math.random() * 576, Math.random() * 768, 3, 3);
      }
      if (wide) {
        // Simulate the patterned rug and the right sock near the edge.
        bg.strokeStyle = "#54484b";
        bg.lineWidth = 8;
        bg.beginPath();
        bg.moveTo(28, 328);
        bg.lineTo(256, 148);
        bg.lineTo(504, 350);
        bg.lineTo(236, 521);
        bg.closePath();
        bg.stroke();
        for (const y of [422, 440]) {
          bg.beginPath();
          bg.moveTo(0, y - 60);
          bg.lineTo(576, y + 28);
          bg.stroke();
        }
      }
      window.paint = (left = 0, right = 0, blank = false) => {
        ctx.drawImage(flooring, 0, 0);
        if (blank) {
          ctx.fillStyle = "#aaa";
          ctx.fillRect(0, 0, c.width, c.height);
          return;
        }
        for (const [i, lift] of [left, right].entries()) {
          ctx.save();
          if (wide) ctx.translate(i ? 525 : 114, (i ? 454 : 432) - lift);
          else ctx.translate(i ? 454 : 145, 327 - lift);
          ctx.fillStyle = "#232329";
          ctx.beginPath();
          ctx.roundRect(-52, 0, 104, 340, 50);
          ctx.fill();
          ctx.fillStyle = "#323235";
          for (let j = 0; j < 3; j++) ctx.fillRect(-52, 75 + 18 * j, 104, 6);
          ctx.fillStyle = "#e9dfce";
          ctx.beginPath();
          ctx.roundRect(-94, 144, 188, 322, 58);
          ctx.fill();
          ctx.restore();
        }
      };
      window.paint();
      // Repaint without moving to keep frames flowing.
      window.tick = setInterval(() => ctx.drawImage(c, 0, 0), 35);
      window.stream = c.captureStream(30);
      const track = window.stream.getVideoTracks()[0];
      let light = false;
      track.getCapabilities = () => ({ torch: !window.noLight });
      track.getSettings = () => ({ torch: light, facingMode: "environment" });
      track.applyConstraints = async ({ advanced }) => {
        if (window.blockLight)
          throw new DOMException("Busy", "NotReadableError");
        light = advanced[0].torch;
      };
      return window.stream;
    };
  });
  const snap = async (label) => {
    if (process.env.SCREENSHOTS)
      await page.screenshot({
        path: process.env.SCREENSHOTS + "/" + label + ".png",
      });
  };
  await page.goto(process.env.APP_URL || "http://localhost:3000/");
  await page.click("[data-open=setup]");
  await page.getByText("72 notes · Mixed patterns").waitFor();
  await page.click('[value="expert"]');
  await page.getByText("107 notes · Fast runs").waitFor();
  await snap("advanced");
  await page.click('[value="normal"]');
  await page.click("#begin");
  await page.waitForSelector("#cameraPlay:enabled");
  assert.equal(
    await page.evaluate(() => window.constraints.video.facingMode.ideal),
    "environment",
  );
  assert.equal(await page.evaluate(() => window.constraints.audio), false);
  // Start must be available with both feet flat and zero practice taps.
  await page.getByText("Ready to play").waitFor();
  const move = async (lane) => {
    await page.evaluate(
      (i) => window.paint(i === 0 ? 17 : 0, i === 1 ? 17 : 0),
      lane,
    );
    await page.waitForTimeout(230);
    await page.evaluate(() => window.paint());
  };
  await snap("align");
  await page.click("#quickSense");
  assert.match(await page.locator("#quickSense").innerText(), /High/);
  await page.waitForTimeout(450);
  await move(0);
  await page.waitForFunction(
    () => document.getElementById("leftCount").textContent === "1",
  );
  await page.waitForTimeout(180);
  await move(1);
  await page.waitForFunction(
    () => document.getElementById("rightCount").textContent === "1",
  );
  await page.click("#quickSense");
  await page.click("#quickSense");
  await snap("practice");
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="true"]');
  await page.waitForSelector("#cameraPlay:enabled");
  await snap("light");
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="false"]');
  await page.evaluate(() => (window.blockLight = true));
  await page.click("#torch");
  await page.waitForSelector("#lightNotice:visible");
  await page.evaluate(() => (window.blockLight = false));
  await page.click("#torch");
  await page.waitForSelector('#torch[aria-pressed="true"]');
  await page.waitForSelector("#cameraPlay:enabled");
  const preview = await page.locator("#preview canvas").boundingBox();
  await page.touchscreen.tap(
    preview.x + preview.width * 0.25,
    preview.y + preview.height * 0.43,
  );
  await page.waitForTimeout(90);
  await page.waitForSelector("#cameraPlay:enabled");
  await page.click("#recenter");
  await page.waitForTimeout(90);
  await page.waitForSelector("#cameraPlay:enabled");
  await page.click("#cameraPlay");
  await page.waitForSelector('#hud #torch[aria-pressed="true"]');
  await page.click("#torch");
  await page.waitForSelector('#hud #torch[aria-pressed="false"]');
  await page.waitForTimeout(750);
  await page.evaluate(() => (window.beat = 2.04));
  await page.waitForTimeout(250);
  assert.equal(await page.locator("#score").innerText(), "000000");
  await move(0);
  await page.waitForFunction(
    () => document.querySelector("#score").textContent === "000100",
  );
  await page.waitForTimeout(220);
  await page.evaluate(() => (window.beat = 3.04));
  await move(1);
  await page.waitForFunction(
    () => document.querySelector("#score").textContent === "000205",
  );
  await snap("feet");
  await page.evaluate(() => window.paint(0, 0, true));
  await page.waitForSelector("#paused:visible");
  assert.equal(
    await page.evaluate(() => window.stream.getVideoTracks()[0].readyState),
    "ended",
  );
  await page.evaluate(() => (window.noLight = true));
  await page.click("#resume");
  await page.waitForSelector("#cameraPlay:enabled");
  assert.equal(await page.locator("#torch").isDisabled(), true);
  await page.setViewportSize({ width: 320, height: 568 });
  await snap("small-align");
  await page.evaluate(() => window.paint(0, 0, true));
  await page.waitForSelector("#cameraPlay:disabled");
  await snap("missing");
  await page.evaluate(() => window.paint());
  await page.waitForSelector("#cameraPlay:enabled");
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  assert.equal(await page.locator("#torch").isVisible(), false);
  await page.click("#pauseBtn");
  // Direct camera setup works even after the native callback stalls.
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto(new URL("camera.html", page.url()).href);
  await page.click("#begin");
  await page.waitForSelector("#cameraPlay:enabled");
  await page.evaluate(() => (window.stall = true));
  await page.waitForTimeout(350);
  await snap("rug-auto");
  const box = await page.locator("#preview canvas").boundingBox();
  for (const [x, y] of [
    [0.2, 0.56],
    [0.91, 0.59],
  ]) {
    await page.touchscreen.tap(box.x + box.width * x, box.y + box.height * y);
    assert.equal(await page.locator("#cameraPlay").isEnabled(), true);
  }
  await snap("rug-manual");
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  await page.waitForTimeout(550);
  await page.evaluate(() => (window.beat = 2.04));
  await move(0);
  await page.waitForFunction(
    () => document.getElementById("score").textContent === "000100",
  );
  await page.waitForTimeout(250);
  await page.evaluate(() => (window.beat = 3.04));
  await move(1);
  await page.waitForFunction(
    () => document.getElementById("score").textContent === "000205",
  );
  await snap("rug-score");
  await page.click("#pauseBtn");
  assert.deepEqual(errors, []);
  console.log(
    "Rear camera, automatic setup, flashlight controls and errors, left/right hits, tracking loss, resume and camera shutdown passed",
  );
} finally {
  await browser.close();
}
