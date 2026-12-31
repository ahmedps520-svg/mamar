import test from "node:test";
import assert from "node:assert/strict";
import {
  Finder,
  frameBox,
  locate,
  shrink,
  unpack,
  SEE_W,
  SEE_H,
} from "../src/locate.js";
import weights from "../src/locate-weights.js";
import { Scene } from "./support/feet.js";

const net = unpack(weights);
const study = (rgba) => {
  const job = locate(rgba, net);
  let slice;
  while (!(slice = job.next()).done);
  return slice.value;
};
const W = 320,
  H = 427;
const looks = [
  { floor: "wood", floorColor: "#b98a5a", shoe: "#e8e6e2", sole: "#ffffff" },
  { floor: "carpet", floorColor: "#a58f78", shoe: "#24252c" },
  { floor: "tile", floorColor: "#c9c2b4", shoe: "#8a3030", gap: 32 },
  { floor: "rug", floorColor: "#a05a4a", shoe: "#1c1c20", bare: true },
  {
    floor: "concrete",
    floorColor: "#9a9a98",
    shoe: "#3c5a8b",
    camera: { x: 4, y: 20, z: 80, pitch: 5, roll: 4, yaw: -8 },
  },
];
const draw = (look, t = 0) => {
  const scene = new Scene({
    width: W,
    height: H,
    samples: 1,
    seed: 8,
    camera: { x: 0, y: 24, z: 100, pitch: 3, roll: 0, yaw: 0 },
    ...look,
  });
  return { rgba: scene.frame(t), toes: scene.toes(t) };
};
test("both toe tips are found on different floors", () => {
  for (const look of looks) {
    const { rgba, toes } = draw(look);
    study(shrink(rgba, W, H)).forEach((spot, i) => {
      const off = Math.hypot(
        (spot.x - toes[i].x) * W,
        (spot.y - toes[i].y) * H,
      );
      assert.ok(
        spot.score > 0.4 && off < 26,
        `${look.floor}: ${off.toFixed(0)} px off, score ${spot.score.toFixed(2)}`,
      );
    });
  }
});
test("an empty floor or a blank wall has no feet", () => {
  const wall = new Uint8ClampedArray(SEE_W * SEE_H * 4).fill(140);
  assert.ok(study(wall).every((s) => s.score < 0.4));
  const scene = new Scene({
    width: W,
    height: H,
    samples: 1,
    floor: "wood",
    floorColor: "#b98a5a",
  });
  scene.feet = [];
  assert.ok(study(shrink(scene.frame(0), W, H)).every((s) => s.score < 0.4));
});
test("wide and tall frames use their middle, without stretching", () => {
  assert.deepEqual(frameBox(320, 240), { x: 70, y: 0, w: 180, h: 240 });
  const tall = frameBox(320, 568);
  assert.equal(tall.w / tall.h, 0.75);
  const rgba = new Uint8ClampedArray(640 * 480 * 4).map(
    (_, i) => [10, 90, 200, 255][i % 4],
  );
  assert.deepEqual([...shrink(rgba, 640, 480).slice(0, 4)], [10, 90, 200, 255]);
});

const foot = (x, more = {}) => ({
  x,
  y: 0.6,
  found: true,
  manual: false,
  raised: false,
  ...more,
});
const spots = (left, right, score = 0.9) =>
  [left, right].map((x) => ({ x, y: 0.6, score }));
test("rings only move to feet that were seen twice", () => {
  const finder = new Finder();
  const none = [foot(0.3, { found: false }), foot(0.7, { found: false })];
  assert.deepEqual(finder.judge(spots(0.3, 0.7), none, false), [null, null]);
  assert.deepEqual(finder.judge(spots(0.5, 0.9), none, false), [null, null]);
  const aims = finder.judge(spots(0.51, 0.9), none, false);
  assert.equal(aims[0].x, 0.51);
  assert.equal(aims[1].x, 0.9);
});
test("a ring on the wrong spot is corrected, unless the player put it there", () => {
  const move = (more) => {
    const finder = new Finder();
    let aims;
    for (let i = 0; i < 4; i++)
      aims = finder.judge(spots(0.3, 0.7), [foot(0.3), foot(0.45, more)], true);
    return aims[1];
  };
  assert.equal(move({}).x, 0.7);
  assert.equal(move({ manual: true }), null);
  assert.equal(move({ raised: true }), null);
});
test("one shoe seen as both feet is ignored", () => {
  const finder = new Finder();
  const none = [foot(0.3, { found: false }), foot(0.7, { found: false })];
  finder.judge(spots(0.5, 0.52), none, false);
  assert.deepEqual(finder.judge(spots(0.5, 0.52), none, false), [null, null]);
});
