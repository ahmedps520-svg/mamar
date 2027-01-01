// Start the built preview before running this smoke test.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { findSong, songChart } from "../src/songs.js";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    // Denied permissions must leave the touch game playable.
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
    // Expose a controllable beat clock without altering application code.
    window.testBeat = 0;
    window.AudioContext = class extends AudioContext {
      get currentTime() {
        return window.testBeat;
      }
    };
  });
  await page.goto(process.env.APP_URL || "http://localhost:3000");
  await page.evaluate(() => navigator.serviceWorker.ready);
  const click = (sel) => page.locator(sel).click();
  const jump = (time) => page.evaluate((t) => (window.testBeat = t), time);
  await click("[data-open=settings]");
  await click("[value=high]");
  await click("#settings [data-close]");
  await click("[data-open=setup]");
  await click("#begin");
  // The terms come up once, before the first game.
  await click('#welcome [data-legal="terms"]');
  await page
    .frameLocator("#legalPage")
    .getByText("We don’t record, collect or keep video of you")
    .waitFor();
  await click("#legalBack");
  await click("#agree");
  await page.getByText("Camera access blocked").waitFor();
  await click("#retry");
  await page.getByText("NotAllowedError").waitFor();
  await click("#fallback");
  await page.waitForSelector("#hud:visible");
  const chart = songChart(findSong("step-sync"), "normal");
  const [first, second] = chart;
  const sides = [80, 310],
    keys = ["ArrowLeft", "ArrowRight"];
  await jump(first.at / 1000);
  await page.touchscreen.tap(sides[first.lane], 630);
  assert.equal(await page.locator("#score").innerText(), "000100");
  await click("#pauseBtn");
  await jump(14);
  await click("#resume");
  await page.waitForTimeout(2050);
  await jump(14 + (second.at - first.at) / 1000);
  await page.keyboard.press(keys[second.lane]);
  assert.equal(await page.locator("#score").innerText(), "000205");
  await jump(65);
  await page.locator("#results").waitFor();
  assert.equal(await page.locator("#total").innerText(), "000205");
  assert.equal(await page.locator("#rank").innerText(), "D");
  await click("#replay");
  await page.waitForSelector("#hud:visible");
  assert.equal(await page.locator("#score").innerText(), "000000");
  await click("#pauseBtn");
  await click("#paused [data-close]");
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.locator("#best").innerText(), "000205");
  await click("[data-open=setup]");
  await click('#setup [value="touch"]');
  await click("#begin");
  await page.waitForSelector("#hud:visible"); // no second question
  await click("#pauseBtn");
  await click("#paused [data-close]");
  await page.evaluate(async () => {
    for (const path of ["./drive.mp3"]) {
      const response = await fetch(path);
      if (!response.ok || (await response.arrayBuffer()).byteLength < 1000000)
        throw new Error("Missing offline asset " + path);
    }
  });
  await click("[data-open=settings]");
  assert.equal(
    await page.locator("[value=high]").getAttribute("aria-pressed"),
    "true",
  );
  assert.deepEqual(errors, []);
  console.log("Browser smoke test passed");
} finally {
  await browser.close();
}
