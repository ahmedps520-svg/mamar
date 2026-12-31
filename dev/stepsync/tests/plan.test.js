import test from "node:test";
import assert from "node:assert/strict";
import { Plan, isFree, freeSongs, FREE_GAMES } from "../src/plan.js";
import { songs, packs, findSong } from "../src/songs.js";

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
