// Plays the App Store build with a pretend App Store and checks that a round on
// the camera records and sends nothing. Builds the app by itself.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { serve, fakeCamera } from "./support/stream.mjs";

const folder = mkdtempSync(join(tmpdir(), "stepsync-app-"));
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
};
const server = createServer((req, res) => {
  const url = new URL(req.url, base);
  try {
    const name = url.pathname === "/" ? "/index.html" : url.pathname;
    const file = readFileSync(join(folder, normalize(name)));
    res.writeHead(200, {
      "Content-Type": types[extname(name)] || "application/octet-stream",
    });
    res.end(file);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;
execFileSync("npx", ["vite", "build", "--outDir", folder, "--emptyOutDir"], {
  env: { ...process.env, VITE_APP: "1" },
  stdio: "pipe",
});
const feed = await serve({
  wood: {
    seed: 41,
    floor: "wood",
    floorColor: "#b98a5a",
    shoe: "#e8e6e2",
    sole: "#ffffff",
    trousers: "#26304a",
    camera: { x: 0, y: 22, z: 98, pitch: 3, roll: 0, yaw: 0 },
  },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const errors = [];
async function open(saved = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: process.env.SCREENSHOTS ? 2 : 1,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((saved) => {
    localStorage.stepsync ??= JSON.stringify({
      rearCamera: true,
      chartVersion: 2,
      ...saved,
    });
    let base = 0,
      since = performance.now();
    window.clock = () => base + (performance.now() - since) / 1000;
    window.skip = (s) => {
      base = clock() + s;
      since = performance.now();
    };
    window.AudioContext = class extends AudioContext {
      get currentTime() {
        return clock();
      }
      get outputLatency() {
        return 0;
      }
    };
    // What the Swift plugin does on a phone.
    window.owned = false;
    const products = ["monthly", "yearly", "lifetime"].map((kind, i) => ({
      id: "site.mamar.stepsync.pro." + kind,
      name: "Step Sync Pro",
      price: ["$2.99", "$14.99", "$29.99"][i],
      period: ["month", "year", ""][i],
    }));
    const answers = {
      status: async () => ({ pro: owned }),
      products: async () => ({ products }),
      restore: async () => ({ pro: owned }),
      manage: async () => {},
      buy: async ({ id }) => {
        window.bought = id;
        if (window.cancelNext) {
          window.cancelNext = false;
          return { result: "cancelled", pro: false };
        }
        owned = true;
        return { result: "bought", pro: true };
      },
    };
    // The bridge Capacitor puts into the page on an iPhone.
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
      nativePromise: (_, method, options) => answers[method](options),
      nativeCallback: (_, method, { eventName }, callback) => {
        if (eventName === "changed") window.storeChanged = callback;
        return "1";
      },
    };
  }, saved);
  await page.addInitScript(fakeCamera, {
    url: feed.url,
    size: feed.size,
    clip: "wood",
  });
  await page.goto(base);
  return page;
}
const snap = (page, name) =>
  process.env.SCREENSHOTS &&
  page.screenshot({ path: `${process.env.SCREENSHOTS}/${name}.png` });

async function plans() {
  const page = await open({ terms: "2026-12-31", mode: "touch" });
  await page.click("#browse");
  await page.click('[data-pack="arcade"]');
  await snap(page, "app-songs");
  // A song that needs Pro can be heard, and says why it cannot be played.
  await page.click('[data-id="boss-door"]');
  await page.click("#useSong");
  await page.click("#begin");
  await page.getByText("“Boss Door” is a Pro song").waitFor();
  await page.getByText("$14.99 / year").waitFor();
  await snap(page, "app-pro");
  await page.click("#panel .close");
  await page.click("#browse");
  await page.click('[data-pack="arcade"]');
  await page.click('[data-id="coin-rush"]');
  await page.click("#useSong");
  // Five games a day. A round that is left right away does not count.
  await page.click("#begin");
  await page.waitForSelector("#hud:visible");
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
  await page.click("[data-open=setup]");
  assert.match(await page.innerText("#gamesLeft"), /^5 of 5/);
  await page.click("#begin");
  for (let left = 4; left >= 0; left--) {
    await page.waitForSelector("#hud:visible");
    await page.evaluate(() => skip(30));
    await page.waitForTimeout(120);
    await page.evaluate(() => skip(200));
    await page.waitForSelector("#results:visible");
    await page.click("#replay");
  }
  await page.getByText("That was your last free game today").waitFor();
  await page.evaluate(() => (window.cancelNext = true));
  await page.click("#products button:nth-child(2)");
  assert.equal(
    await page.evaluate(() => bought),
    "site.mamar.stepsync.pro.monthly",
  );
  assert.equal(await page.locator("#pro").isVisible(), true);
  await page.click("#restorePro");
  await page.getByText("No purchases found").waitFor();
  await page.click("#products button:nth-child(1)");
  await page.waitForSelector("#setup:visible");
  assert.equal(await page.locator("#gamesLeft").isVisible(), false);
  await page.click("#begin");
  await page.waitForSelector("#hud:visible");
  // A subscription that runs out brings the limits back.
  await page.evaluate(() => storeChanged({ pro: false }));
  await page.click("#pauseBtn");
  await page.click("#paused [data-close]");
  await page.click("[data-open=setup]");
  assert.match(await page.innerText("#gamesLeft"), /^0 of 5/);
  await page.context().close();
}

async function privacy() {
  const page = await open({ mode: "camera" });
  const sent = [];
  page.on("request", (r) => {
    // The pretend camera of this test loads its picture from another address.
    if (r.url().startsWith(feed.url)) return;
    if (r.method() !== "GET" || !/^(blob:|data:)/.test(r.url()))
      if (r.method() !== "GET" || !r.url().startsWith(base + "/"))
        sent.push(r.method() + " " + r.url());
  });
  await page.evaluate(() => {
    window.recorders = 0;
    window.MediaRecorder = class {
      constructor() {
        recorders++;
      }
    };
    const beacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (...a) => (recorders++, beacon(...a));
  });
  await page.click("[data-open=setup]");
  await page.click("#begin");
  await page
    .getByText("It never records, sends or keeps the picture")
    .waitFor();
  await snap(page, "app-terms");
  await page.click("#agree");
  await page.waitForSelector("#cameraPlay:enabled");
  await page.evaluate(() => act("idle"));
  await page.waitForTimeout(1200);
  // The player practises once with each foot, so the camera really is in use.
  await page.evaluate(() => act("practice"));
  for (const id of ["#leftCount", "#rightCount"])
    await page.locator(id).getByText(/[1-9]/).waitFor();
  await page.evaluate(() => act("idle"));
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  await page.waitForTimeout(6000);
  await snap(page, "app-camera");
  await page.evaluate(() => skip(200));
  await page.waitForSelector("#results:visible");
  await snap(page, "app-results");
  await page.click("#results .more [data-close]");
  await page.click("[data-open=settings]");
  await snap(page, "app-settings");
  // Only settings and scores stay on the phone.
  const kept = await page.evaluate(async () => ({
    recorders,
    keys: Object.keys(localStorage).sort(),
    databases: (await indexedDB.databases()).length,
  }));
  assert.deepEqual(kept, {
    recorders: 0,
    keys: ["stepsync", "stepsync-games"],
    databases: 0,
  });
  assert.deepEqual(sent, [], "nothing leaves the app");
  assert.ok(!readdirSync(folder).includes("drive.mp3"), "not in the app");
  await page.context().close();
}
try {
  await Promise.all([plans(), privacy()]);
  assert.deepEqual(errors, []);
  console.log(
    "App build: free limits, purchase, restore, and a camera round that records and sends nothing passed",
  );
} finally {
  await browser.close();
  feed.close();
  server.close();
  rmSync(folder, { recursive: true, force: true });
}
