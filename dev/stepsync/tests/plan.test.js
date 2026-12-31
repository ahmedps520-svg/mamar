import test from "node:test";
import assert from "node:assert/strict";
import { Plan, isFree, freeSongs, FREE_GAMES } from "../src/plan.js";
import { songs, packs, findSong } from "../src/songs.js";
import { Share, CONSENT } from "../src/share.js";

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};
const day = new Date(2027, 0, 5, 12);

test("the first song of every pack is free", () => {
  assert.equal(freeSongs, 11);
  for (const p of packs)
    assert.ok(songs.some((s) => s.pack === p.id && !s.original && isFree(s)));
});

test("free players get a number of games a day", () => {
  const plan = new Plan(true, memory());
  const song = findSong("coin-rush");
  for (let i = FREE_GAMES; i > 0; i--) {
    assert.equal(plan.left(day), i);
    assert.equal(plan.block(song, day), null);
    plan.count(day);
  }
  assert.equal(plan.block(song, day), "games");
  assert.equal(plan.block(song, new Date(2027, 0, 6, 1)), null);
  assert.equal(plan.block(findSong("boss-door"), day), "song");
  assert.equal(plan.block(null, day), "video");
  plan.pro = true;
  assert.equal(plan.block(findSong("boss-door"), day), null);
  assert.equal(plan.block(null, day), null);
});

test("the website has no limits", () => {
  const plan = new Plan(false, memory());
  for (let i = 0; i < 20; i++) plan.count(day);
  assert.equal(plan.block(findSong("boss-door"), day), null);
});

test("nothing is recorded without consent", () => {
  let recorders = 0;
  const tools = {
    crypto: globalThis.crypto,
    performance,
    MediaStream: class {},
    MediaRecorder: class {
      static isTypeSupported = () => true;
      state = "inactive";
      constructor() {
        recorders++;
      }
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.onstop?.();
      }
    },
  };
  const storage = memory();
  const share = new Share("https://sync.example", storage, tools);
  assert.equal(share.on, false);
  assert.equal(share.start({}, false, {}), false);
  assert.throws(() => share.agree({ adult: true, clips: false }));
  assert.throws(() => share.agree({ adult: false, clips: true }));
  share.decline();
  assert.equal(share.start({}, false, {}), false);
  assert.equal(recorders, 0);
  share.agree({ adult: true, clips: true });
  assert.equal(share.start({}, true, {}), false, "never the front camera");
  assert.equal(recorders, 0);
  assert.equal(share.start({}, false, {}), true);
  share.cancel();
  // A changed question has to be answered again.
  const saved = JSON.parse(storage.getItem("stepsync-sync"));
  assert.equal(saved.consent, CONSENT);
  storage.setItem(
    "stepsync-sync",
    JSON.stringify({ ...saved, consent: "2020-01-01", asked: "2020-01-01" }),
  );
  const later = new Share("https://sync.example", storage, tools);
  assert.equal(later.on, false);
  assert.equal(later.asked, false);
  // A build without an address cannot share at all.
  assert.equal(new Share("", storage, tools).available, false);
});
