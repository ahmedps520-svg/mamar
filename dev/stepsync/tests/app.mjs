// Plays the App Store build with a pretend App Store and the real backend code
// for shared clips. Builds the app by itself.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { createHandler } from "../server/supabase/functions/sync/handler.js";
import { memoryStore } from "./support/clip-store.js";
import { songs, songChart } from "../src/songs.js";
import { convert } from "../tools/sync/players.mjs";
import { serve, fakeCamera } from "./support/stream.mjs";

const folder = mkdtempSync(join(tmpdir(), "stepsync-app-"));
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
};
let down = false; // the backend cannot be reached
const requests = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  if (url.pathname.startsWith("/functions/") || req.method === "PUT") {
    requests.push(req.method + " " + url.pathname);
    if (down) return req.socket.destroy();
  }
  if (req.method === "PUT") {
    store.files.set(url.pathname.slice("/upload/".length), {
      size: body.length,
      at: Date.now(),
      body,
    });
    return res.writeHead(200).end();
  }
  if (url.pathname.startsWith("/functions/")) {
    const answer = await handle(
      new Request(url, {
        method: req.method,
        headers: req.headers,
        body: body.length ? body : undefined,
      }),
    );
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    return res.end(Buffer.from(await answer.arrayBuffer()));
  }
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
const store = memoryStore((path) => base + "/upload/" + path);
const handle = createHandler({ store, cleanupKey: "x", origins: [base] });
execFileSync("npx", ["vite", "build", "--outDir", folder, "--emptyOutDir"], {
  env: {
    ...process.env,
    VITE_APP: "1",
    VITE_SYNC_URL: base + "/functions/v1/sync",
  },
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

async function sharing() {
  const page = await open({ mode: "camera" });
  await page.click("[data-open=setup]");
  await page.click("#begin");
  await page.waitForSelector("#welcome:visible");
  await snap(page, "app-terms");
  await page.click("#agree");
  // Agreeing to the terms shares nothing. This is a question of its own.
  await page.waitForSelector("#consent:visible");
  assert.equal(await page.isChecked("#adult"), false);
  assert.equal(await page.isChecked("#clips"), false);
  assert.equal(await page.isDisabled("#shareYes"), true);
  // Yes and no are both on the screen, even on a small phone.
  for (const [width, height] of [
    [320, 568],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    for (const id of ["#shareNo", "#shareYes"]) {
      const box = await page.locator(id).boundingBox();
      assert.ok(box.y > 0 && box.y + box.height <= height, id);
    }
    await snap(page, "app-consent" + width);
  }
  await page.click("#shareNo");
  await page.waitForSelector("#cameraPlay:enabled");
  await page.evaluate(() => act("idle"));
  await page.click("#cameraPlay");
  await page.waitForSelector("#hud:visible");
  assert.equal(await page.locator("#recording").isVisible(), false);
  await page.waitForTimeout(600);
  await page.evaluate(() => skip(200));
  await page.waitForSelector("#results:visible");
  assert.equal(await page.locator("#shared").isVisible(), false);
  assert.deepEqual(requests, [], "a no sends nothing at all");

  // Turning it on later in the settings.
  await page.click("#results .more [data-close]");
  await page.click("[data-open=settings]");
  await page.click("#share");
  await page.check("#adult");
  assert.equal(await page.isDisabled("#shareYes"), true, "both boxes");
  await page.check("#clips");
  await page.click("#shareYes");
  await page.waitForSelector("#settings:visible");
  assert.equal(await page.innerText("#share"), "On");
  await snap(page, "app-settings");
  await page.click("#settings [data-close]");
  await page.click("[data-open=setup]");
  const round = async (seconds) => {
    await page.waitForSelector("#cameraPlay:enabled");
    await page.evaluate(() => act("idle"));
    await page.click("#cameraPlay");
    await page.waitForSelector("#hud:visible");
    assert.equal(await page.locator("#recording").isVisible(), true);
    await page.waitForTimeout(seconds * 1000);
  };
  await page.click("#begin");
  await round(6);
  await snap(page, "app-recording");
  await page.evaluate(() => skip(200));
  await page.getByText("This round was shared to train Sync").waitFor();
  await snap(page, "app-shared");
  const [row] = store.rows.values();
  const [[, video]] = store.files;
  assert.equal(row.status, "stored");
  assert.equal(row.consent, "2026-12-31");
  assert.equal(row.details.song, songs[1].id);
  assert.ok(row.details.steps.length >= 4, "the noticed steps come along");
  assert.equal(row.details.notes.length, songChart(songs[1], "normal").length);
  assert.ok(!readdirSync(folder).includes("drive.mp3"), "not in the app");
  const file = join(folder, "clip");
  writeFileSync(file, video.body);
  const probe = JSON.parse(
    execFileSync("ffprobe", [
      ...["-v", "error", "-count_packets", "-show_streams"],
      ...["-of", "json", file],
    ]),
  ).streams;
  assert.deepEqual(
    probe.map((s) => s.codec_type),
    ["video"],
    "a picture without sound",
  );
  assert.ok(Number(probe[0].nb_read_packets) > 60, "a video that moves");
  // The training tools see the same steps at the same moments as the game did.
  const training = join(folder, "training");
  mkdirSync(join(training, "clips"), { recursive: true });
  const kept = join(training, "clips", row.id);
  writeFileSync(kept + "." + row.path.split(".")[1], video.body);
  writeFileSync(kept + ".json", JSON.stringify(row));
  assert.equal(await convert(training), 1);
  const players = join(training, "data/players");
  const made = readdirSync(players).find((f) => f.endsWith(".json"));
  const seen = JSON.parse(readFileSync(join(players, made))).found;
  const { steps } = row.details;
  const off = steps.map(([lane, at]) =>
    Math.min(
      ...seen.filter((s) => s[0] === lane).map((s) => Math.abs(s[1] - at)),
    ),
  );
  const same = off.filter((d) => d < 120).length;
  assert.ok(same >= steps.length - 1, `${off} ms between game and training`);
  await page.click("#unshare");
  await page.getByText("Clip deleted").waitFor();
  assert.equal(store.rows.size + store.files.size, 0);

  // A round that is left early is not sent, one without a connection says so.
  await page.click("#replay");
  await round(0.5);
  await page.click("#pauseBtn");
  assert.equal(await page.locator("#recording").isVisible(), false);
  await page.click("#paused [data-close]");
  assert.equal(store.rows.size, 0);
  await page.click("[data-open=setup]");
  await page.click("#begin");
  await round(1);
  down = true;
  await page.evaluate(() => skip(200));
  await page.getByText("This round was not shared").waitFor();
  down = false;
  await page.click("#replay");
  await round(1);
  await page.evaluate(() => skip(200));
  await page.getByText("This round was shared to train Sync").waitFor();
  assert.equal(store.rows.size, 1);

  // Off means off at once, and everything is deleted, if need be later.
  await page.click("#results .more [data-close]");
  await page.click("[data-open=settings]");
  down = true;
  await page.click("#share");
  await page.getByText("could not be deleted yet").waitFor();
  assert.equal(await page.innerText("#share"), "Off");
  assert.equal(store.rows.size, 1);
  down = false;
  await page.click("#share");
  await page.getByText("Sharing is off and your clips are deleted").waitFor();
  assert.equal(store.rows.size + store.files.size, 0);
  const saved = await page.evaluate(() => localStorage["stepsync-sync"]);
  assert.equal(JSON.parse(saved).key, undefined);
  await page.context().close();
}
try {
  await Promise.all([plans(), sharing()]);
  assert.deepEqual(errors, []);
  console.log(
    "App build: free limits, purchase, restore, consent, clip upload, deletion and withdrawal passed",
  );
} finally {
  await browser.close();
  feed.close();
  server.close();
  rmSync(folder, { recursive: true, force: true });
}
