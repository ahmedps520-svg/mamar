// Plays with fingers, without a camera and without a network. Start the built
// preview first.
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
      get outputLatency() {
        return 0;
      }
    };
  });
  await page.goto(process.env.APP_URL || "http://localhost:3000");
  await page.evaluate(() => navigator.serviceWorker.ready);
  const click = (sel) => page.locator(sel).click();
  const jump = (time) => page.evaluate((t) => (window.testBeat = t), time);
  const score = () => page.locator("#score").innerText();
  const playing = () => page.waitForSelector("#play:visible");

  // Nothing zooms, and no page is wider than the screen.
  const zoomed = () => page.evaluate(() => visualViewport.scale);
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(195, 300);
  await page.locator("#stage").dispatchEvent("dblclick");
  assert.equal(await zoomed(), 1);
  assert.match(
    await page.evaluate(() => getComputedStyle(document.body).touchAction),
    /manipulation/,
  );

  await click("#home [data-go=settings]");
  await click("#sensitivity");
  assert.match(await page.locator("#sensitivity").innerText(), /High/);
  await click("#settings [data-go=credits]");
  assert.equal(await page.locator("#thanks p").count(), 48);
  await click("#credits .back");
  await click("#settings .back");
  await click("#begin");
  // The terms come up once, before the first game.
  await click('#welcome [data-legal="terms"]');
  await page
    .frameLocator("#legalPage")
    .getByText("We don’t record, collect or keep video of you")
    .waitFor();
  await click("#legal .back");
  await click("#agree");
  await page.getByText("Camera access blocked").waitFor();
  await click("#retry");
  await page.getByText("NotAllowedError").waitFor();
  await click("#fallback");
  await playing();
  const song = findSong("place-on-fire");
  const chart = songChart(song, "normal"),
    [first, second] = chart;
  const sides = [80, 310],
    keys = ["ArrowLeft", "ArrowRight"];
  await jump(first.at / 1000);
  await page.touchscreen.tap(sides[first.lane], 630);
  assert.equal(await score(), "100");
  assert.equal(
    await page.locator(".word").nth(first.lane).innerText(),
    "Perfect",
  );
  await click("#pause");
  await jump(14);
  await click("#resume");
  await page.waitForTimeout(2300);
  await jump(14 + (second.at - first.at) / 1000);
  await page.keyboard.press(keys[second.lane]);
  assert.equal(await score(), "205");
  // Plays the rest of the song on the keyboard. The clock goes ahead from one
  // moment to the next, with a picture in between.
  const moments = chart
    .slice(2)
    .flatMap((n) => [
      { at: n.at, lane: n.lane, type: "keydown" },
      { at: n.at + Math.max(60, n.hold), lane: n.lane, type: "keyup" },
    ])
    .sort((a, b) => a.at - b.at);
  await page.evaluate(
    async ([moments, keys, first]) => {
      for (const { at, lane, type } of moments) {
        window.testBeat = 14 + (at - first) / 1000;
        dispatchEvent(new KeyboardEvent(type, { code: keys[lane] }));
        await new Promise(requestAnimationFrame);
      }
    },
    [moments, keys, first.at],
  );
  const total = await score();
  assert.equal(
    await page.locator("#energy").getAttribute("aria-valuenow"),
    "100",
  );
  await jump(14 + song.length + 5);
  await page.locator("#results").waitFor();
  assert.equal(await page.locator("#total").innerText(), total);
  assert.equal(await page.locator("#verdict").innerText(), "Not one missed");
  await click("#again");
  await playing();
  assert.equal(await score(), "0");
  await click("#pause");
  await click("#quit");

  // The best score, the steps and the song itself survive without a network.
  await context.setOffline(true);
  await page.reload();
  await click("#home [data-go=songs]");
  assert.ok(
    (await page.locator('[data-id="place-on-fire"]').innerText()).includes(
      total,
    ),
  );
  await click("#songs .back");
  await click("#home [data-go=shoes]");
  await page
    .getByText(`You wear these. ${chart.length} steps so far.`)
    .waitFor();
  await click('#rack [aria-label="Magma"]');
  const more = (4500 - chart.length).toLocaleString("en-US");
  await page.getByText(`${more} more steps and they are yours.`).waitFor();
  assert.ok(await page.locator("#wear").isDisabled());
  await click("#shoes .back");
  await click("#begin"); // no second question, and still with fingers
  await playing();
  await click("#pause");
  await click("#quit");
  await click("#home [data-go=settings]");
  assert.match(await page.locator("#sensitivity").innerText(), /High/);
  for (const size of [
    { width: 320, height: 568 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    for (const id of [
      "songs",
      "mine",
      "shoes",
      "settings",
      "guide",
      "results",
      "lost",
    ]) {
      const wide = await page.evaluate((id) => {
        for (const p of document.querySelectorAll(".page"))
          p.hidden = p.id !== id;
        const main = document.querySelector(`#${id} .main:not([hidden])`);
        const low = main?.getBoundingClientRect().bottom ?? 0;
        return [
          document.documentElement.scrollWidth > innerWidth,
          low > innerHeight,
        ];
      }, id);
      assert.deepEqual(wide, [false, false], `${id} fits ${size.width}`);
    }
  }
  assert.deepEqual(errors, []);
  console.log("Browser smoke test passed");
} finally {
  await browser.close();
}
