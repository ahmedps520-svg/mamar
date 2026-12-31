import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Motion } from "../src/motion.js";
import { Sync, FEATURES, MOMENTS } from "../src/sync.js";
import { random } from "./support/feet.js";

const model = JSON.parse(
  readFileSync(new URL("../src/sync.json", import.meta.url)),
);
// A textured floor with a shoe on each side.
function floor(lift) {
  const rand = random(5),
    out = new Float32Array(160 * 212);
  for (let y = 0; y < 212; y++)
    for (let x = 0; x < 160; x++) out[y * 160 + x] = 110 + 50 * rand();
  for (const [x0, dy] of [
    [30, lift],
    [100, 0],
  ])
    for (let y = 90; y < 170; y++)
      for (let x = x0; x < x0 + 28; x++)
        out[Math.round(y - dy) * 160 + x] = 30 + ((x * 7 + y * 3) % 11);
  return out;
}
const lift = (t) =>
  t > 1000 && t < 1400 ? Math.sin(((t - 1000) / 400) * Math.PI) : 0;
function run(motion, height, fps = 30) {
  const out = [];
  for (let t = 0; t < 2200; t += 1000 / fps)
    out.push(motion.update(floor(height * lift(t)), t));
  return out;
}

test("the learned numbers fit the program", () => {
  assert.equal(model.mean.length, FEATURES);
  assert.equal(model.scale.length, FEATURES);
  let inputs = FEATURES * MOMENTS;
  for (const { w, b } of model.layers) {
    assert.equal(w.length, b.length);
    assert.ok(w.every((row) => row.length === inputs));
    assert.ok(w.flat().concat(b).every(Number.isFinite));
    inputs = w.length;
  }
  assert.equal(inputs, 1);
});

test("Sync can only make a step easier, never harder", () => {
  const plain = run(new Motion("normal"), 9);
  class Fixed extends Sync {
    constructor(value) {
      super(model);
      this.value = value;
    }
    judge() {
      return this.value;
    }
  }
  // Without a recognized step nothing changes at all.
  const unsure = run(new Motion("normal", new Fixed(0)), 9);
  assert.deepEqual(
    unsure.map((r) => r.feet),
    plain.map((r) => r.feet),
  );
  const sure = run(new Motion("normal", new Fixed(1)), 9);
  sure.forEach((r, i) => {
    if (i < 8) return;
    r.feet.forEach((f, side) => {
      if (!f.moving && !plain[i].feet[side].moving && i < 25)
        assert.ok(f.need <= plain[i].feet[side].need);
    });
  });
  const steps = (list) => list.filter((r) => r.feet[0].fresh).length;
  assert.equal(steps(plain), 1);
  assert.ok(steps(sure) >= 1);
});

test("Sync recognizes a step at every frame rate and stays calm otherwise", () => {
  for (const fps of [24, 30, 60]) {
    const sync = new Sync(model);
    const motion = new Motion("normal", sync);
    const best = [0, 0];
    let before = 0;
    for (let t = 0; t < 2200; t += 1000 / fps) {
      motion.update(floor(9 * lift(t)), t);
      if (t < 1000) before = Math.max(before, ...sync.sure);
      sync.sure.forEach((v, i) => (best[i] = Math.max(best[i], v)));
    }
    assert.ok(before < 0.5, `${fps}: ${before} before the step`);
    assert.ok(best[0] > 0.8, `${fps}: ${best[0]} for the foot that moved`);
    assert.ok(best[1] < 0.5, `${fps}: ${best[1]} for the other foot`);
  }
});
