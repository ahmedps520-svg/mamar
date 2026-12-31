// Draws random feet on random floors, with the spot of each toe tip.
//   node generate.js <part> <count> <output name> <seed>
// Writes <name>.rgb (96 x 128 pictures) and <name>.lab (visible, x, y per foot).
import { Scene, random, floorTexture, hex } from "./feet.js";
import { writeFileSync } from "node:fs";
const part = +process.argv[2],
  count = +process.argv[3],
  out = process.argv[4],
  seed0 = +(process.argv[5] || 1);
const GW = 192,
  GH = 256,
  W = 96,
  H = 128;
const rand = random(seed0 * 1000 + part);
const span = (a, b) => a + (b - a) * rand(),
  pick = (l) => l[(rand() * l.length) | 0],
  chance = (p) => rand() < p;
const toHex = (r, g, b) =>
  "#" +
  [r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, v | 0))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
const hsv = (h, s, v) => {
  const f = (n) => {
    const k = (n + h * 6) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return toHex(f(5), f(3), f(1));
};
const color = () => {
  const k = rand();
  if (k < 0.25) return hsv(0, 0, span(0.04, 0.25));
  if (k < 0.42) return hsv(rand(), span(0, 0.1), span(0.7, 1));
  if (k < 0.6) return hsv(rand(), span(0, 0.2), span(0.2, 0.8));
  return hsv(rand(), span(0.3, 1), span(0.2, 1));
};
const skin = () => {
  const d = rand();
  return hsv(
    span(0.04, 0.09),
    span(0.25, 0.6),
    1 - 0.72 * d * d - span(0, 0.15),
  );
};
const floorColor = () =>
  chance(0.45)
    ? hsv(span(0.05, 0.12), span(0.1, 0.65), span(0.2, 0.95))
    : chance(0.3)
      ? hsv(span(0.2, 0.35), span(0.3, 0.8), span(0.2, 0.7))
      : chance(0.5)
        ? hsv(rand(), span(0, 0.12), span(0.1, 0.95))
        : color();
const textures = [];
const kinds = ["carpet", "plain", "concrete", "wood", "tile", "rug"];
for (let i = 0; i < 16; i++)
  textures.push(floorTexture(kinds[i % 6], part * 100 + i + seed0 * 7919));
const data = new Uint8Array(count * W * H * 3),
  labels = new Float32Array(count * 6);
let done = 0,
  tries = 0;
const N = 4;
while (done < count) {
  tries++;
  const kind = rand();
  const bare = kind < 0.3;
  const toes = bare && chance(0.6),
    sandal = toes && chance(0.4);
  const sk = skin();
  const tr = color();
  const shorts = chance(0.3),
    hem = shorts ? span(0.5, 1.2) : chance(0.35) ? span(0.05, 0.3) : 0;
  const sit = chance(0.3);
  const mats = [];
  const m = chance(0.4) ? 0 : 1 + ((rand() * 7) | 0);
  for (let i = 0; i < m; i++) {
    const a = rand() * 6.28;
    const big = chance(0.3);
    mats.push({
      x: span(-50, 50),
      y: chance(0.6) ? span(18, 55) : span(-10, 75),
      w: big ? span(15, 60) : span(1.5, 14),
      h: big ? span(10, 60) : span(1.5, 22),
      c: Math.cos(a),
      s: Math.sin(a),
      round: chance(0.45),
      col: hex(color()),
      flat: rand(),
      stripe: chance(0.35) ? span(0.1, 0.9) : 0,
      checker: chance(0.5),
      t: span(0.2, 0.8),
    });
  }
  const scene = new Scene({
    seed: (rand() * 1e9) | 0,
    width: GW,
    height: GH,
    texture: pick(textures),
    floorColor: floorColor(),
    shoe: bare && !sandal ? (toes ? sk : color()) : color(),
    sole: color(),
    trousers: tr,
    skin: sk,
    nail: chance(0.4) ? color() : sk,
    panel: color(),
    lace: color(),
    laces: chance(0.6),
    pattern: span(0.02, 0.35),
    bare,
    length: span(24, 31),
    gap: chance(0.15) ? span(11, 16) : span(14, 46),
    splay: span(-6, 30),
    stagger: span(-9, 9),
    mats,
    knee: [span(-2, 4), span(0, 9), span(42, 50)],
    hip: sit
      ? [span(-2, 6), -45, span(44, 54)]
      : [span(-3, 3), span(-12, 2), span(78, 92)],
    legR: shorts || bare ? span(4.5, 7) : span(5, 10.5),
    light: [span(-1.4, 1.4), span(-1.2, 1.2), span(0.6, 1)],
    ambient: span(0.25, 0.8),
    noise: 0,
    samples: 1,
    shutter: 0,
    flicker: 0,
    camera: { x: 0, y: 20, z: 90, pitch: 0, roll: 0, yaw: 0 },
    look: {
      hem,
      folds: span(0, 0.25),
      foldf: span(15, 45),
      pinstripe: chance(0.12) ? span(8, 30) : 0,
      toes,
      toen: span(4.6, 5.4),
      sandal,
      strap: span(1, 3.2),
      sock: chance(0.2) ? span(0.7, 0.85) : 0,
      edge: pick([0, 0.06, 0.1, 0.14, 0.2]),
      tongue: chance(0.4),
      lacef: span(12, 28),
      cross: chance(0.5),
      cap: chance(0.3) ? span(0.72, 0.9) : 0,
      panel: chance(0.45) ? span(0.2, 0.7) : 0,
      pv: span(1, 5),
      ps: span(-6, 6),
      pin: span(0, 0.3),
      open: chance(0.18) ? span(0.45, 0.75) : 0,
      seam: span(0.7, 0.86),
      gloss: chance(0.3) ? span(0.1, 0.8) : 0,
    },
  });
  // clothes and floor stay, the view and lifts change
  for (let n = 0; n < N && done < count; n++) {
    const none = chance(0.05);
    const one = !none && chance(0.06);
    const z = sit ? span(68, 112) : span(88, 150),
      yaw = chance(0.12) ? span(-40, 40) : span(-14, 14);
    scene.o.focal = chance(0.3) ? span(1.35, 2.3) : span(0.85, 1.35);
    const target = span(0.18, 0.88),
      cy = span(sit ? 6 : 14, 40),
      pitch =
        ((Math.atan((21 - cy) / z) +
          Math.atan(((target - 0.5) * (GH / GW)) / scene.o.focal)) *
          180) /
        Math.PI;
    if (pitch < -22 || pitch > 36) continue;
    scene.o.camera = {
      x: (span(-13, 13) * z) / 90,
      y: cy,
      z,
      pitch,
      roll: span(-9, 9),
      yaw,
    };
    scene.o.events = [0, 1]
      .filter(() => chance(0.25))
      .map((l) => ({
        lane: l,
        at: 120,
        rise: 100,
        fall: 60,
        hold: 20,
        height: span(1, 8),
        kind: "tap",
      }));
    const feet = scene.feet;
    if (none) scene.feet = [];
    else if (one) scene.feet = [pick(feet)];
    scene.o.exposure = 1;
    scene.sum.fill(0);
    let img, toesAt;
    scene.expose(60, 0.5, 0.5);
    toesAt = scene.toes(60);
    if (
      toesAt.some((t) => {
        const X = Math.round(t.x * GW),
          Y = Math.round(t.y * GH);
        return (
          X >= 0 &&
          Y >= 0 &&
          X < GW &&
          Y < GH &&
          scene.depth[Y * GW + X] < t.d - 7
        );
      })
    ) {
      scene.feet = feet;
      continue;
    }
    const kept = scene.feet;
    scene.feet = feet;
    // tone: exposure, white balance, contrast, blur
    const g = Math.exp(span(-0.9, 0.7)),
      wb = [Math.exp(span(-0.2, 0.2)), 1, Math.exp(span(-0.25, 0.25))],
      gam = span(0.36, 0.6),
      nz = span(0, 9),
      sum = scene.sum;
    const small = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        for (let c = 0; c < 3; c++) {
          const a = (2 * y * GW + 2 * x) * 3 + c,
            b = a + GW * 3;
          let v = ((sum[a] + sum[a + 3] + sum[b] + sum[b + 3]) / 4) * g * wb[c];
          small[(y * W + x) * 3 + c] =
            255 * Math.min(1, Math.max(0, v / (1 + 0.12 * v))) ** gam;
        }
    let sm = small;
    if (chance(0.4)) {
      sm = new Float32Array(small.length);
      const k = chance(0.5) ? W * 3 : 3;
      for (let i = 0; i < sm.length; i++)
        sm[i] =
          (small[Math.max(0, i - k)] +
            2 * small[i] +
            small[Math.min(sm.length - 1, i + k)]) /
          4;
    }
    const o = done * W * H * 3;
    const vig = span(0, 0.5),
      lift0 = chance(0.2) ? span(0, 40) : 0;
    for (let i = 0; i < W * H; i++) {
      const X = (i % W) / W - 0.5,
        Y = ((i / W) | 0) / H - 0.5,
        v = 1 - vig * (X * X + Y * Y) * 2;
      const e = nz * (rand() + rand() - 1);
      for (let c = 0; c < 3; c++)
        data[o + i * 3 + c] = Math.max(
          0,
          Math.min(
            255,
            sm[i * 3 + c] * v * (1 - lift0 / 255) +
              lift0 +
              e +
              nz * 0.4 * (rand() - 0.5),
          ),
        );
    }
    const L = [0, 0, 0, 0, 0, 0];
    kept.forEach((f, i) => {
      const s = f.side < 0 ? 0 : 1,
        t = toesAt[i];
      const on = t.x > 0.01 && t.x < 0.99 && t.y > 0.01 && t.y < 0.99;
      L[s * 3] = on ? 1 : 0;
      L[s * 3 + 1] = t.x;
      L[s * 3 + 2] = t.y;
    });
    // both toes should usually be visible
    if (!none && !one && !(L[0] && L[3]) && chance(0.85)) continue;
    labels.set(L, done * 6);
    done++;
  }
}
writeFileSync(out + ".rgb", data);
writeFileSync(out + ".lab", new Uint8Array(labels.buffer));
