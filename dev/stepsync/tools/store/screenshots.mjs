// Takes the App Store screenshots of the built app: node screenshots.mjs
// Run `npm run build:app` first. 1320 x 2868 pixels, for the 6.9 inch display.
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { findSong, songChart } from "../../src/songs.js";

const root = fileURLToPath(new URL("../../dist-app/", import.meta.url)),
  out = fileURLToPath(new URL("./shots/", import.meta.url));
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript" };
types[".css"] = "text/css";
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  const name = pathname === "/" ? "/index.html" : normalize(pathname);
  try {
    const file = readFileSync(join(root, name));
    const type = types[extname(name)];
    res.writeHead(200, type ? { "Content-Type": type } : {}).end(file);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const page = await browser.newPage({
  viewport: { width: 440, height: 956 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
});
await page.addInitScript(() => {
  localStorage.stepsync ??= JSON.stringify({
    ...{
      terms: "2026-12-31",
      rearCamera: true,
      chartVersion: 2,
      mode: "touch",
      best: 28450,
    },
    scores: {
      "coin-rush:normal": { score: 21300, rank: "A" },
      "boss-door:normal": { score: 28450, rank: "S" },
      "bubble-castle:easy": { score: 9800, rank: "B" },
    },
  });
  let base = 0,
    since = performance.now();
  window.clock = () => base + (performance.now() - since) / 1000;
  window.skipTo = (t) => ((base = t), (since = performance.now()));
  window.AudioContext = class extends AudioContext {
    get currentTime() {
      return clock();
    }
    get outputLatency() {
      return 0;
    }
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0) {
    if (this.buffer.duration > 20 && when > clock() + 1) window.zero = when - 2;
    return start.call(this, 0, offset);
  };
  // The app has Pro, so nothing is locked on the pictures.
  const answers = { status: { pro: true }, products: { products: [] } };
  window.webkit = { messageHandlers: { bridge: {} } };
  window.Capacitor = {
    PluginHeaders: [
      {
        name: "Store",
        methods: [
          { name: "addListener" },
          ...Object.keys(answers).map((name) => ({ name, rtype: "promise" })),
        ],
      },
    ],
    nativePromise: async (_, method) => answers[method],
    nativeCallback: () => "1",
  };
});
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForTimeout(700);
const shot = (name) => page.screenshot({ path: out + name + ".png" });
await shot("1-home");
let n = 2;
for (const [pack, id] of [
  ["desert", "copper-lamp"],
  ["arcade", "boss-door"],
  ["island", null],
]) {
  await page.click("#browse");
  await page.click(`[data-pack="${pack}"]`);
  const row = id ? `[data-id="${id}"]` : ".song";
  const song = findSong(
    await page.locator(row).first().getAttribute("data-id"),
  );
  await page.locator(row).first().click();
  await page.getByText("Play this song").waitFor();
  if (pack === "arcade") await shot("5-songs");
  await page.click("#useSong");
  await page.click("#begin");
  await page.waitForSelector("#hud:visible");
  // Play perfectly up to a busy part of the song, then take the picture.
  const chart = songChart(song, "normal");
  await page.evaluate(
    (notes) =>
      new Promise((done) => {
        const keys = ["ArrowLeft", "ArrowRight"];
        const press = (type, lane) =>
          dispatchEvent(new KeyboardEvent(type, { code: keys[lane] }));
        const list = notes.filter((n) => n.at < 13500);
        const tick = () => {
          const now = (clock() - zero) * 1000;
          while (list[0]?.at <= now) {
            const { lane, hold } = list.shift();
            press("keydown", lane);
            setTimeout(() => press("keyup", lane), hold || 90);
          }
          list.length ? setTimeout(tick, 1) : setTimeout(done, 60);
        };
        tick();
      }),
    chart,
  );
  await shot(`${n++}-${pack}`);
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
}
await browser.close();
server.close();
console.log("Pictures are in " + out);
