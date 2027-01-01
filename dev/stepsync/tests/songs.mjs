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
    localStorage.stepsync ??=
      '{"terms":"2026-12-31","rearCamera":true,"chartVersion":2,"mode":"touch"}';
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
  await page.click("#browse");
  assert.equal(await page.locator("#packs button").count(), 10);
  assert.equal(await page.locator(".song").count(), 6);
  await page.click('[data-pack="desert"]');
  assert.equal(await page.locator(".song").count(), 5);
  await page.click('[data-id="copper-lamp"]');
  await page.waitForFunction(() => plays.length === 1);
  const sample = await page.evaluate(() => plays[0]);
  assert.equal(sample.part, 15);
  const song = findSong("copper-lamp");
  const chorus = (song.chorus * 240) / song.bpm + 0.05;
  assert.ok(Math.abs(sample.offset - chorus) < 0.01, "starts at the chorus");
  assert.equal(await page.getAttribute("body", "data-world"), "desert");
  await snap(page, "songs");
  await page.click("#useSong");
  assert.equal(await page.innerText("#trackName"), "Copper Lamp");
  const chart = songChart(song, "normal");
  await page.getByText(`${chart.length} notes · Mixed patterns`).waitFor();
  await snap(page, "setup");
  await page.click("#begin");
  await page.waitForSelector("#hud:visible");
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
          seen.push(document.getElementById("judgment").textContent),
        ).observe(document.getElementById("judgment"), { childList: true });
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
  const points = Number(await page.innerText("#score"));
  const full = part.reduce(
    (sum, n, i) => sum + 100 + 5 * Math.min(10, i) + (n.hold ? 50 : 0),
    0,
  );
  assert.ok(!seen.includes("MISS") && !seen.includes("EXTRA"), seen.join());
  assert.ok(points > full - 100, `${points} of ${full} points`);
  await snap(page, "desert-play");
  await page.evaluate((t) => skipTo(t), zero + 200);
  await page.waitForSelector("#results:visible");
  assert.equal(await page.innerText("#played"), "Copper Lamp");
  assert.match(await page.innerText("#rank"), /^[SABCD]$/);
  await snap(page, "results");
  // The next song starts right away and brings its own world.
  await page.click("#nextSong");
  await page.waitForSelector("#hud:visible");
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
  await page.click("[data-open=setup]");
  assert.equal(await page.innerText("#trackName"), "Dancing Dunes");
  await page.click("#trackRow");
  assert.match(
    await page.innerText('[data-id="copper-lamp"] .rank'),
    /^[SABCD]$/,
  );
  // Played songs work offline, others say what is wrong.
  await context.setOffline(true);
  await page.reload();
  await page.click("[data-open=setup]");
  assert.equal(await page.innerText("#trackName"), "Dancing Dunes");
  await page.click("#begin");
  await page.waitForSelector("#hud:visible");
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
  await page.click("#browse");
  await page.click('[data-id="caravan"]');
  await page.getByText("No connection. Tap to try again").waitFor();
  await page.click("#useSong");
  await page.click("#begin");
  await page.getByText("This song could not be loaded").waitFor();
  await context.setOffline(false);
  await page.click("#begin");
  await page.waitForSelector("#hud:visible");
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
  // Every song file decodes, and its first beat is where the game expects it.
  if (process.env.EVERY_SONG) {
    const own = songs.filter((s) => !s.original);
    const names = await page.evaluate(async () => {
      const worker = await (await fetch("./sw.js")).text();
      return JSON.parse(/const media = (\[.*?\])/.exec(worker)[1]);
    });
    for (const s of own) {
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
      assert.ok(Math.abs(first - s.first) < 3, `${s.id}: ${first}`);
    }
    console.log(own.length + " song files checked");
  }
  assert.deepEqual(errors, []);
  console.log(
    `Song list, preview, worlds, ${points} of ${full} points for ${part.length} blocks, results, next song and offline play passed`,
  );
} finally {
  await browser.close();
}
