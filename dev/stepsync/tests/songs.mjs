// Chooses and plays songs from the library with a real audio clock.
// Start the built preview first.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { songChart, findSong, songs } from "../src/songs.js";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const snap = (page, name) =>
  process.env.SCREENSHOTS &&
  page.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png` });
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: process.env.SCREENSHOTS ? 2 : 1,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.stepsync ??= '{"terms":"2026-12-31","mode":"touch"}';
    // A clock that can skip ahead, and a list of everything that was played.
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
      get outputLatency() {
        return 0;
      }
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, d) {
      if (this.buffer.duration > 1)
        plays.push({ at: when, offset, length: this.buffer.duration, part: d });
      // The fake clock is ahead of the real one, so play right away.
      return start.call(this, 0, offset);
    };
  });
  await page.goto(process.env.APP_URL || "http://localhost:3000/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await snap(page, "home");
  await page.click("#home [data-go=songs]");
  assert.equal(await page.locator("#list .song").count(), 48);
  assert.equal(await page.locator("#list .floor").count(), 8);
  await page.click('[data-id="jalandhar"]');
  await page.waitForFunction(() => plays.length === 1);
  const sample = await page.evaluate(() => plays[0]);
  assert.equal(sample.part, 15);
  const song = findSong("jalandhar");
  assert.ok(Math.abs(sample.offset - song.hook) < 0.01, "starts at the hook");
  await snap(page, "songs");
  const chart = songChart(song, "normal");
  await page.click("#playSong");
  await page.waitForSelector("#play:visible");
  const play = await page.evaluate(() => plays.at(-1));
  assert.equal(play.offset, 0);
  assert.ok(Math.abs(play.length - song.length) < 0.1);
  // Press every block of the first ten seconds or so right on its beat. The game
  // has to agree with the audio about when that is.
  const zero = play.at - 2; // the song starts two seconds after the countdown
  const part = [];
  for (const n of chart) {
    // Stop where no block is being held.
    const over = part.every((m) => m.at + (m.hold || 90) < n.at - 200);
    if (n.at > 10000 && over) break;
    part.push(n);
  }
  await page.evaluate(
    ([notes, zero]) =>
      new Promise((done) => {
        window.seen = [];
        new MutationObserver(() =>
          seen.push(
            [...document.querySelectorAll(".word")]
              .map((w) => w.textContent)
              .join(),
          ),
        ).observe(document.getElementById("play"), {
          childList: true,
          subtree: true,
        });
        const keys = ["ArrowLeft", "ArrowRight"];
        const queue = notes.flatMap((n) => [
          { at: n.at, type: "keydown", code: keys[n.lane] },
          { at: n.at + (n.hold || 90), type: "keyup", code: keys[n.lane] },
        ]);
        // Let go first when the next block for a foot starts right away.
        queue.sort((a, b) => a.at - b.at || (a.type < b.type ? 1 : -1));
        const tick = () => {
          const now = (window.clock() - zero) * 1000;
          while (queue.length && queue[0].at <= now) {
            const { type, code } = queue.shift();
            dispatchEvent(new KeyboardEvent(type, { code }));
          }
          queue.length ? setTimeout(tick, 1) : done();
        };
        tick();
      }),
    [part, zero],
  );
  const seen = await page.evaluate(() => window.seen);
  // Blocks that come together, or while another one is held, can share a word.
  const points = Number((await page.innerText("#score")).replace(",", ""));
  const full = part.reduce(
    (sum, n, i) => sum + 100 + 5 * Math.min(10, i) + (n.hold ? 50 : 0),
    0,
  );
  assert.doesNotMatch(seen.join(), /Missed|Extra|Other|Let go/);
  assert.ok(points > full - 100, `${points} of ${full} points`);
  await snap(page, "desert-play");
  await page.evaluate((t) => skipTo(t), zero + 200);
  await page.waitForSelector("#results:visible");
  assert.equal(await page.innerText("#played"), "Jalandhar");
  await snap(page, "results");
  // The next song starts right away.
  await page.click("#next");
  await page.waitForSelector("#play:visible");
  await page.click("#pause");
  await page.click("#quit");
  assert.equal(await page.innerText("#song strong"), "Cut and Dry");
  // Played songs work offline, others say what is wrong.
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.innerText("#song strong"), "Cut and Dry");
  await page.click("#begin");
  await page.waitForSelector("#play:visible");
  await page.click("#pause");
  await page.click("#quit");
  await page.click("#home [data-go=songs]");
  await page.click('[data-id="metalmania"]');
  await page.getByText("Could not load. Try again").waitFor();
  await page.click("#playSong");
  await page.getByText("You are offline.").waitFor();
  await context.setOffline(false);
  await page.click("#retry");
  await page.waitForSelector("#play:visible");
  await page.click("#pause");
  await page.click("#quit");
  // Every song file decodes, and its first beat is where the game expects it.
  if (process.env.EVERY_SONG) {
    const gaps = [];
    const names = await page.evaluate(async () => {
      const worker = await (await fetch("./sw.js")).text();
      return JSON.parse(/const media = (\[.*?\])/.exec(worker)[1]);
    });
    for (const s of songs) {
      const file = names.find((n) => n.startsWith(`media/${s.id}-`));
      const [length, first] = await page.evaluate(async (file) => {
        const data = await (await fetch("./" + file)).arrayBuffer();
        const buffer = await new OfflineAudioContext(
          2,
          1,
          44100,
        ).decodeAudioData(data);
        const [a, b] = [0, 1].map((c) => buffer.getChannelData(c));
        let peak = 0;
        for (let i = 0; i < a.length; i += 7)
          peak = Math.max(peak, Math.abs(a[i] + b[i]));
        return [
          buffer.duration,
          a.findIndex((v, i) => Math.abs(v + b[i]) > 0.12 * peak) / 44.1,
        ];
      }, file);
      assert.ok(Math.abs(length - s.length) < 0.1, s.id);
      gaps.push(first - s.first);
    }
    gaps.sort((a, b) => a - b);
    // The same for every song, and the game corrects it.
    assert.ok(gaps.at(-1) - gaps[0] < 12, gaps.join());
    console.log(
      `${songs.length} song files decode, ${gaps[24].toFixed(1)} ms late`,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    `Song list, preview, ${points} of ${full} points for ${part.length} blocks, results, next song and offline play passed`,
  );
} finally {
  await browser.close();
}
