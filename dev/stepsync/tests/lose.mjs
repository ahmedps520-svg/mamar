// Loses a song on purpose: the energy drains, the picture closes, and the one
// free continue of the day goes on at the same spot. Start the built preview
// first. Set SCREENSHOTS to a folder to keep pictures.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { findSong, songChart } from "../src/songs.js";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const folder = process.env.SCREENSHOTS;
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: folder ? 2 : 1,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    window.testBeat = 0; // the clock of the song
    window.AudioContext = class extends AudioContext {
      get currentTime() {
        return window.testBeat;
      }
      get outputLatency() {
        return 0;
      }
    };
    if (!localStorage.stepsync)
      localStorage.stepsync = JSON.stringify({
        mode: "touch",
        terms: "2026-12-31",
        steps: 9,
      });
  });
  await page.goto(process.env.APP_URL || "http://localhost:3000");
  const click = (sel) => page.locator(sel).click();
  const jump = (ms) => page.evaluate((t) => (window.testBeat = t), ms / 1000);
  const wait = (ms) => page.waitForTimeout(ms);
  const shoot = async (name) =>
    folder && page.screenshot({ path: `${folder}/lose-${name}.png` });
  const energy = async () =>
    Number(await page.locator("#energy").getAttribute("aria-valuenow"));
  const chart = songChart(findSong("place-on-fire"), "normal");
  const until = (misses) => chart[misses - 1].at + 170;
  // Blocks of both feet at once are two misses.
  const gone = (at) => chart.filter((n) => n.at + 165 < at).length;
  const sides = [80, 310];

  await click("#begin");
  await page.waitForSelector("#play:visible");
  await wait(200);
  assert.equal(await energy(), 100);

  let missed = 0;
  const miss = async (n, pause = 450) => {
    while (missed < n) {
      missed++;
      await jump(until(missed));
      await wait(40);
    }
    await wait(pause);
  };
  // The giant has to be there before it can get angry.
  await wait(folder ? 900 : 0);
  for (const n of [3, 6, 8, 9]) {
    await miss(n, folder ? 900 : 200);
    const left = 100 - 10 * gone(until(n));
    assert.equal(await energy(), left);
    await shoot(`energy-${left}`);
  }
  // A good step gives a little back.
  const low = await energy(),
    done = gone(until(9)),
    next = chart[done];
  await jump(next.at);
  await wait(60);
  await page.touchscreen.tap(sides[next.lane], 630);
  await wait(100);
  assert.ok((await energy()) > low);
  missed = done + 1;
  while (await page.locator("#over").isHidden()) await miss(missed + 1, 0);
  await page.locator("#over").waitFor();
  if (folder)
    for (const t of [200, 350, 500]) {
      await wait(t);
      await shoot(`closing-${t}`);
    }
  assert.equal(await energy(), 0);

  await page.locator("#lost").waitFor();
  assert.match(await page.locator("#reached").innerText(), /You made it/);
  const first = Number(await page.locator("#left").innerText());
  assert.ok(first >= 4, `starts at five, shows ${first}`);
  await wait(1500);
  await shoot("offer");
  assert.ok(Number(await page.locator("#left").innerText()) < first);
  await click("#goOn");
  await page.waitForSelector("#play:visible");
  await wait(2300); // finds the rhythm again
  assert.equal(await energy(), 100);
  assert.ok(await page.locator("#over").isHidden());
  // Every block up to here is over, the next one counts as usual.
  const now = await page.evaluate(() => window.testBeat * 1000);
  const then = chart.find((n) => n.at > until(missed) + 400);
  await jump(now + then.at - until(missed));
  await wait(60);
  const points = async () =>
    Number((await page.locator("#score").innerText()).replace(",", ""));
  const before = await points();
  await page.touchscreen.tap(sides[then.lane], 630);
  await wait(60);
  assert.ok((await points()) > before, "the step after the break counts");
  await shoot("continued");

  // The second time, there is no free continue left.
  await jump(now + then.at - until(missed) + 15000);
  await page.locator("#over").waitFor();
  await page.locator("#results").waitFor();
  assert.ok(await page.locator("#lost").isHidden());
  assert.equal(await page.locator("#verdict").innerText(), "Failed");
  assert.equal(await page.locator("#rank").innerText(), "D");
  await wait(folder ? 900 : 0);
  await shoot("results");
  const saved = await page.evaluate(() => JSON.parse(localStorage.stepsync));
  assert.deepEqual(saved.results, {}, "a lost song is no record");
  assert.match(saved.continued, /^\d{4}-\d\d-\d\d$/);

  // Tomorrow there is another one, and doing nothing means no.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.stepsync);
    localStorage.stepsync = JSON.stringify({ ...s, continued: "2020-01-01" });
    window.testBeat = 0;
  });
  await page.reload();
  await click("#begin");
  await page.waitForSelector("#play:visible");
  await wait(200);
  await jump(15000);
  await page.locator("#lost").waitFor();
  await page.locator("#results").waitFor();
  assert.equal(await page.locator("#verdict").innerText(), "Failed");
  await click("#again");
  await page.waitForSelector("#play:visible");
  assert.equal(await energy(), 100);
  assert.deepEqual(errors, []);
  console.log("Losing and going on passed");
} finally {
  await browser.close();
}
