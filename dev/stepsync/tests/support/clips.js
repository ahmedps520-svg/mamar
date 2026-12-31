// Varied, repeatable clips for the tracker. Every clip has a list of steps
// with the exact moment each foot lands.
import { random } from "./feet.js";

const looks = {
  darkOnCarpet: { floor: "carpet", floorColor: "#a58f78", shoe: "#24252c" },
  whiteOnWood: {
    floor: "wood",
    floorColor: "#b98a5a",
    shoe: "#e8e6e2",
    sole: "#ffffff",
    trousers: "#20242e",
  },
  greyOnTile: { floor: "tile", floorColor: "#c9c2b4", shoe: "#7a7f8a" },
  sockOnRug: {
    floor: "rug",
    floorColor: "#a05a4a",
    shoe: "#1c1c20",
    bare: true,
  },
  barefoot: {
    floor: "plain",
    floorColor: "#d8d4cc",
    shoe: "#d9a98a",
    bare: true,
    pattern: 0.05,
  },
  blackOnBlack: {
    floor: "carpet",
    floorColor: "#4a4a50",
    shoe: "#1a1a1e",
    sole: "#222226",
    laces: false,
    noise: 4.5,
    trousers: "#22242c",
  },
  whiteSockPlain: {
    floor: "plain",
    floorColor: "#b8b0a4",
    shoe: "#ecebe6",
    bare: true,
    pattern: 0.06,
  },
  concrete: {
    floor: "concrete",
    floorColor: "#9a9a98",
    shoe: "#7c3b34",
    light: [0.7, 0.2, 0.7],
    ambient: 0.35,
  },
};
const views = {
  standing: { x: 0, y: 22, z: 100, pitch: 3, roll: 0, yaw: 0 },
  high: { x: 2, y: 28, z: 122, pitch: 8, roll: -2, yaw: 3 },
  sitting: { x: 0, y: 24, z: 72, pitch: 2, roll: 2, yaw: 0 },
  tilted: { x: -3, y: 17, z: 92, pitch: 11, roll: 4, yaw: -5 },
  offset: { x: 5, y: 20, z: 96, pitch: 4, roll: -4, yaw: 7 },
};
// beats: gaps between steps in ms. height: how far the toe tip lifts in cm.
function steps(seed, gaps, [low, high], kind = "tap", repeat = 0.15) {
  const rand = random(seed * 7 + 3);
  const events = [];
  let at = 1300,
    lane = rand() < 0.5 ? 0 : 1;
  for (let i = 0; at < 7600; i++) {
    const gap = gaps[i % gaps.length];
    events.push({
      lane,
      at,
      kind,
      height: low + (high - low) * rand(),
      rise: Math.min(190, gap * 0.42) * (0.8 + 0.4 * rand()),
      fall: 60 + 45 * rand(),
      hold: Math.max(0, Math.min(90, gap * 0.12)) * rand(),
    });
    at += gap * (0.96 + 0.08 * rand());
    if (gap < 400 || rand() > repeat) lane = 1 - lane;
  }
  return events;
}
const make = (name, look, view, seed, extra = {}, events = []) => ({
  name,
  options: { ...looks[look], camera: views[view], seed, events, ...extra },
});
const walk = [500, 500, 1000, 500];
const quick = [250, 250, 500, 250, 250, 500, 500];
const rhythm = [500, 500, 500, 1000, 250, 250];
const held = (events) =>
  events
    .filter((_, i) => i % 2 === 0)
    .map((e, i) => (i % 2 ? e : { ...e, at: e.at + 500, hold: 700 }));
const slid = (events) =>
  events.map((e, i) => ({ ...e, slide: [0.3, -0.4, 0.5, -0.25][i % 4] }));
export const clips = [
  make(
    "carpet standing",
    "darkOnCarpet",
    "standing",
    1,
    {},
    steps(1, rhythm, [4, 6]),
  ),
  make(
    "wood standing",
    "whiteOnWood",
    "standing",
    2,
    {},
    steps(2, rhythm, [3.5, 6]),
  ),
  make(
    "tile sitting",
    "greyOnTile",
    "sitting",
    3,
    {},
    steps(3, rhythm, [3, 6]),
  ),
  make("rug high", "sockOnRug", "high", 4, {}, steps(4, rhythm, [4, 7])),
  make(
    "barefoot plain",
    "barefoot",
    "standing",
    5,
    {},
    steps(5, rhythm, [4, 6]),
  ),
  make(
    "black on dark, dim",
    "blackOnBlack",
    "standing",
    6,
    { shutter: 30 },
    steps(6, rhythm, [4, 7]),
  ),
  make(
    "white sock plain",
    "whiteSockPlain",
    "sitting",
    7,
    {},
    steps(7, rhythm, [3, 5]),
  ),
  make(
    "concrete tilted",
    "concrete",
    "tilted",
    8,
    {},
    steps(8, rhythm, [4, 6]),
  ),
  make(
    "small taps wood",
    "whiteOnWood",
    "sitting",
    9,
    {},
    steps(9, walk, [1.8, 3]),
  ),
  make(
    "small taps carpet",
    "darkOnCarpet",
    "standing",
    10,
    {},
    steps(10, walk, [2, 3]),
  ),
  make(
    "big taps tile",
    "greyOnTile",
    "standing",
    11,
    {},
    steps(11, rhythm, [7, 10]),
  ),
  make(
    "fast carpet",
    "darkOnCarpet",
    "sitting",
    12,
    {},
    steps(12, quick, [3, 6]),
  ),
  make(
    "fast wood",
    "whiteOnWood",
    "standing",
    13,
    {},
    steps(13, quick, [4, 7]),
  ),
  make("fast rug", "sockOnRug", "offset", 14, {}, steps(14, quick, [4, 7])),
  make(
    "stomps carpet",
    "darkOnCarpet",
    "standing",
    15,
    {},
    steps(15, walk, [4, 8], "stomp"),
  ),
  make(
    "shaky wood",
    "whiteOnWood",
    "offset",
    16,
    { shake: 2.4, sway: 2, thump: 2 },
    steps(16, rhythm, [4, 7]),
  ),
  make(
    "shaky plain",
    "barefoot",
    "standing",
    17,
    { shake: 2.2, sway: 1.8, thump: 2 },
    steps(17, rhythm, [4, 7]),
  ),
  make(
    "staggered feet",
    "concrete",
    "standing",
    18,
    { stagger: 6, splay: 20 },
    steps(18, rhythm, [4, 6]),
  ),
  make(
    "feet slide, wood",
    "whiteOnWood",
    "standing",
    19,
    {},
    slid(steps(19, rhythm, [3.5, 6])),
  ),
  make(
    "long holds, carpet",
    "darkOnCarpet",
    "standing",
    20,
    {},
    held(steps(20, [500, 500, 500], [4, 6])),
  ),
  make(
    "long holds, plain",
    "barefoot",
    "sitting",
    27,
    { sway: 1.5 },
    held(steps(27, [500, 500, 500], [4, 6])),
  ),
  make("still, normal hands", "darkOnCarpet", "standing", 21, {
    shake: 1.2,
    sway: 1.2,
  }),
  make("still, moving phone", "whiteOnWood", "standing", 22, {
    shake: 2.5,
    sway: 3.2,
  }),
  make("still, moving phone, rug", "sockOnRug", "tilted", 23, {
    shake: 2,
    sway: 3,
  }),
  make("still, moving phone, plain", "barefoot", "sitting", 24, {
    shake: 2.5,
    sway: 3,
  }),
  make("still, dim and noisy", "blackOnBlack", "standing", 25, {
    shake: 2,
    sway: 2,
    shutter: 30,
    flicker: 0.05,
  }),
  make("still, close phone", "greyOnTile", "sitting", 26, {
    shake: 3,
    sway: 3,
  }),
];

// Fresh combinations that were never used to tune the tracker.
export function heldOut(count, seed = 500) {
  const rand = random(seed);
  const pickOne = (list) => list[(rand() * list.length) | 0];
  const span = (a, b) => a + (b - a) * rand();
  const hexed = () =>
    "#" +
    [0, 0, 0]
      .map(() => ((30 + 210 * rand()) | 0).toString(16).padStart(2, "0"))
      .join("");
  return Array.from({ length: count }, (_, i) => {
    const still = i % 5 === 4;
    const gaps = pickOne([walk, quick, rhythm, rhythm]);
    const height = span(2.2, 6);
    const events = still
      ? []
      : steps(
          seed + i,
          gaps,
          [height, height + 2.5],
          rand() < 0.15 ? "stomp" : "tap",
        );
    const shake = span(0.7, still ? 2.6 : 1.8);
    return {
      name: (still ? "still " : "steps ") + i,
      options: {
        seed: seed + i,
        floor: pickOne(["carpet", "wood", "tile", "rug", "plain", "concrete"]),
        floorColor: hexed(),
        shoe: hexed(),
        sole: hexed(),
        trousers: hexed(),
        bare: rand() < 0.4,
        laces: rand() < 0.6,
        pattern: span(0.03, 0.2),
        gap: span(17, 32),
        splay: span(-2, 22),
        stagger: span(-4, 4),
        camera: {
          x: span(-4, 4),
          y: span(17, 29),
          z: span(72, 118),
          pitch: span(-2, 11),
          roll: span(-4, 4),
          yaw: span(-8, 8),
        },
        shake,
        sway: shake * span(0.8, 1.2),
        thump: span(0.5, 1.8),
        light: [span(-0.8, 0.8), span(-0.6, 0.6), 0.9],
        ambient: span(0.35, 0.65),
        noise: span(1.5, 4.5),
        shutter: span(8, 28),
        events,
      },
    };
  });
}
