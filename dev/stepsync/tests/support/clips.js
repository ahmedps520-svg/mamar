// Rendered players for the movement detector. Every clip lists its steps with
// the moment each one starts and lands.
import { random } from "./feet.js";

// height in cm, rise and fall in ms, gap between two steps in ms.
export const kinds = {
  "foot lift": { kind: "stomp", height: 8, rise: 220, fall: 140, gap: 700 },
  "high lift": { kind: "stomp", height: 18, rise: 260, fall: 160, gap: 800 },
  "slow lift": { kind: "stomp", height: 13, rise: 420, fall: 280, gap: 900 },
  "quick march": { kind: "stomp", height: 6, rise: 130, fall: 90, gap: 300 },
  "side step": {
    kind: "stomp",
    height: 4,
    rise: 220,
    fall: 140,
    gap: 750,
    slide: 9,
  },
  "one foot fast": {
    kind: "stomp",
    height: 6,
    rise: 130,
    fall: 90,
    gap: 420,
    same: true,
  },
  "toe tap": { kind: "tap", height: 5.5, rise: 160, fall: 80, gap: 500 },
  "slow toe tap": { kind: "tap", height: 6, rise: 340, fall: 200, gap: 800 },
  // Feet far from the middle of the picture, or slowly leaving it.
  "off center": {
    kind: "stomp",
    height: 8,
    rise: 220,
    fall: 140,
    gap: 700,
    aside: 13,
  },
  "drifting phone": {
    kind: "stomp",
    height: 8,
    rise: 220,
    fall: 140,
    gap: 700,
    drift: 3,
  },
  still: null,
};
const LENGTH = 7000;
function steps(kind, rand) {
  if (!kind) return [];
  const list = [];
  let lane = +(rand() < 0.5);
  for (let i = 0, at = 1500; at < LENGTH - 300; i++) {
    const vary = () => 0.8 + 0.4 * rand();
    const rise = kind.rise * vary(),
      fall = kind.fall * vary();
    list.push({
      ...kind,
      lane,
      at,
      from: at - rise - fall,
      height: kind.height * vary(),
      rise,
      fall,
      hold: 0,
      slide: kind.slide ? (i % 4 < 2 ? 1 : -1) * kind.slide * vary() : 0,
    });
    if (!kind.same) lane = 1 - lane;
    at += kind.gap * (0.95 + 0.1 * rand());
  }
  return list;
}
// Random floors, clothes, camera positions and hands.
export function makeClips(seed = 1, each = 3) {
  const list = [];
  Object.entries(kinds).forEach(([name, kind], k) => {
    for (let n = 0; n < (kind ? each : 2 * each); n++) {
      const own = seed * 1000 + k * 20 + n,
        rand = random(own),
        span = (a, b) => a + (b - a) * rand(),
        pick = (options) => options[(rand() * options.length) | 0],
        color = () =>
          "#" +
          [0, 0, 0]
            .map(() => (span(30, 235) | 0).toString(16).padStart(2, "0"))
            .join("");
      const shake = kind ? span(0.6, 1.8) : span(0.8, 3);
      list.push({
        name: name + " " + (n + 1),
        kind: name,
        length: LENGTH,
        options: {
          seed: own,
          width: 160,
          height: 214,
          samples: 2,
          floor: pick(["carpet", "wood", "tile", "rug", "plain", "concrete"]),
          floorColor: color(),
          shoe: color(),
          sole: color(),
          trousers: color(),
          bare: rand() < 0.35,
          laces: rand() < 0.6,
          pattern: span(0.03, 0.2),
          gap: span(18, 32),
          splay: span(-2, 22),
          stagger: span(-4, 4),
          camera: {
            x: span(-5, 5) + (kind?.aside || 0) * (n % 2 ? 1 : -1),
            y: span(14, 30),
            z: span(72, 120),
            pitch: span(-3, 13),
            roll: span(-5, 5),
            yaw: span(-8, 8),
          },
          shake,
          drift: (kind?.drift || 0) * (n % 2 ? 1 : -1),
          sway: shake * span(0.8, 1.2),
          thump: span(0.5, 1.8),
          light: [span(-0.8, 0.8), span(-0.6, 0.6), 0.9],
          ambient: span(0.35, 0.65),
          noise: span(0.6, 2),
          shutter: span(8, 28),
          events: steps(kind, rand),
        },
      });
    }
  });
  return list;
}
