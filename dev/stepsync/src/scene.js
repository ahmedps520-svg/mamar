import { footprint } from "./overlay.js";

const colors = [
  ["#ff246b", "#ff96bd", "#ad0b46", "#5c0a41", "#ffEDF7"],
  ["#00d9ff", "#87faff", "#086edc", "#052c79", "#eeffff"],
];
const load = (name) => {
  const i = new Image();
  i.src = "./" + name + ".png";
  return i;
};
const shoes = [load("left"), load("right")];
const H = 960,
  horizon = 423,
  target = 676,
  depth = target - horizon;
const still = matchMedia("(prefers-reduced-motion: reduce)");
let c, W, near, canvas, scenery;
// The ground around the road takes on the colors of the song's world.
const grounds = {
  neon: ["#33107788", "#8e32ed66", "#993cf655", "#663672"],
  arcade: ["#0c4a7a88", "#3fd0ff55", "#49b8ff44", "#2c5a78"],
  house: ["#2a147a88", "#7a5cff66", "#8a4dff55", "#4d3a8c"],
  block: ["#5a204088", "#ff8a5a55", "#ff6a4a44", "#70404a"],
  jungle: ["#0a4a3c88", "#3fe08a55", "#2fc07a44", "#2a5a50"],
  island: ["#0b5a7a88", "#3fe0d055", "#3fb0ff44", "#2f5a70"],
  lofi: ["#26307088", "#8a9cff4d", "#7a8cf040", "#3c4278"],
  desert: ["#6a2a3488", "#ffa85a55", "#ff8a4a44", "#74484a"],
  laser: ["#06406a88", "#2ff0ff66", "#2fb8ff55", "#1c4a78"],
  funk: ["#6a1a5088", "#ffb84a55", "#ff6a9a4d", "#743a60"],
};
let ground = grounds.neon;
export function setWorld(pack) {
  ground = grounds[pack] || grounds.neon;
  if (canvas) resize();
}
const frac = (x) => x - Math.floor(x);
const yAt = (z) => horizon + depth * z;
const radius = (z) => 26 + (near - 26) * z;
function gradient(y, h, ...colors) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}
function line(color, w, ...p) {
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}
function poly(color, ...p) {
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.fillStyle = color;
  c.fill();
}
function box(color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function glow(x, y, w, h, color) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function setup(ctx) {
  const scale = canvas.height / H;
  ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, 0);
  ctx.imageSmoothingEnabled = false;
}
function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio, 2, 1950 / height);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  W = (H * canvas.width) / canvas.height;
  near = Math.min(W * 0.46, 297);
  setup(c);
  scenery = document.createElement("canvas");
  scenery.width = canvas.width;
  scenery.height = canvas.height;
  c = scenery.getContext("2d");
  setup(c);
  road();
  c = canvas.getContext("2d");
}
function road() {
  const end = radius(2.2);
  // Laser grid over the shoulder of the highway
  box(
    gradient(
      505,
      335,
      ground[0].slice(0, 7) + "00",
      ground[0],
      "#160b41",
      "#090524",
    ),
    -W / 2,
    505,
    W,
    455,
  );
  for (let j = 0; j < 13; j++) {
    const y = 532 + Math.pow(j, 1.8) * 4;
    line(ground[1], 2, -W / 2, y, W / 2, y);
  }
  for (let j = -16; j <= 16; j++) line(ground[2], 2, j * 58, 529, j * 268, 960);
  for (const s of [-1, 1]) {
    const [bright, light, dark] = colors[+(s > 0)];
    c.save();
    c.scale(s, 1);
    // Asphalt, curb, guardrail
    poly(
      gradient(horizon, 510, ground[3], "#251340", "#110e32", "#0b0923"),
      0,
      horizon,
      26,
      horizon,
      end,
      yAt(2.2),
      0,
      yAt(2.2),
    );
    poly(
      gradient(horizon, 370, dark + "a5", dark + "44", dark + "00"),
      0,
      horizon,
      26,
      horizon,
      end,
      yAt(2.2),
      0,
      yAt(2.2),
    );
    for (const f of [0.18, 0.82])
      line(light + "27", 1.3, 26 * f, horizon, end * f, yAt(2.2));
    for (const [w, col] of [
      [48, bright + "19"],
      [29, bright + "22"],
      [15, bright + "33"],
      [6, bright],
      [2, light],
    ]) {
      poly(col, 25, horizon, 28, horizon, end + w, yAt(2.2), end - w, yAt(2.2));
    }
    for (let i = 0; i < 23; i++) {
      const a = (i / 16) ** 2,
        b = ((i + 0.56) / 16) ** 2;
      poly(
        i % 2 === 0 ? light : bright,
        radius(a) + a * 9,
        yAt(a),
        radius(b) + b * 9,
        yAt(b),
        radius(b) + b * 27,
        yAt(b),
        radius(a) + a * 27,
        yAt(a),
      );
    }
    poly(
      "#180b3c",
      28,
      423,
      30,
      422,
      end + 108,
      yAt(2.2) - 79,
      end + 78,
      yAt(2.2) - 40,
    );
    poly(
      bright,
      29,
      422,
      30,
      421,
      end + 104,
      yAt(2.2) - 80,
      end + 95,
      yAt(2.2) - 69,
    );
    for (const z of [0.1, 0.21, 0.37, 0.59, 0.9, 1.32, 1.9]) {
      const x = radius(z) + z * 48,
        y = yAt(z) - z * 8;
      box("#11092b", x - z * 9, y - 76 * z, 18 * z, z * 79);
      box(dark, x - z * 9, y - 64 * z, 4 * z, 60 * z);
      box(bright, x - z * 7, y - 74 * z, z * 14, z * 38);
      box("#fff", x - z * 4, y - 72 * z, z * 8, z * 33);
      glow(x, y - z * 55, z * 38, z * 54, bright + "99");
    }
    // Direction boards, stepped chevrons
    for (const z of [0.28, 0.57, 1.11]) {
      const x = radius(z) + z * 146,
        y = yAt(z) - z * 126;
      c.save();
      c.translate(x, y);
      c.scale(z, z);
      box("#100931", -9, 0, 18, 117);
      box("#432388", -5, 10, 5, 100);
      box("#0f072a", -68, -40, 136, 84);
      box(bright, -65, -37, 130, 74);
      box("#180c39", -61, -33, 122, 66);
      glow(0, 0, 96, 60, bright + "50");
      for (const offset of [-32, 0, 32]) {
        for (let j = -5; j <= 5; j++)
          box(light, offset - 18 + Math.abs(j) * 4, j * 4 - 2, 17, 4);
        for (let j = -5; j <= 5; j++)
          box("#fff", offset - 15 + Math.abs(j) * 4, j * 4 - 2, 9, 4);
      }
      c.restore();
    }
    c.restore();
  }
  line("#ae8fff77", 2, 0, horizon, 0, 910);
  glow(0, 421, 114, 38, "#ff7099aa");
  box(
    gradient(695, 241, "#0b062900", "#0c0727df", "#090520"),
    -W / 2,
    695,
    W,
    270,
  );
}
function tile(i, z, pad = false, lit = false, held = false) {
  const [bright, light, dark, shade, pale] = colors[i],
    s = i ? 1 : -1;
  const y = yAt(z),
    x = s * radius(z) * 0.5,
    k = radius(z) / near;
  const h = (pad ? 44 : 33) * k,
    w = radius(z) * (pad ? 0.435 : 0.368);
  c.save();
  c.translate(x, y);
  // shear with lane perspective
  c.transform(1, 0, (s * (near - 26)) / (depth * 2), 1, 0, 0);
  function shape(fill, inset, dy) {
    const b = w - inset,
      f = h - inset,
      r = Math.max(1, k * 10 - inset * 0.38),
      dw = ((f * (near - 26)) / depth) * 0.38;
    poly(
      fill,
      -b + dw + r,
      dy - f,
      b - dw - r,
      dy - f,
      b - dw,
      dy - f + r,
      b + dw,
      dy + f - r,
      b + dw - r,
      dy + f,
      -b - dw + r,
      dy + f,
      -b - dw,
      dy + f - r,
      -b + dw,
      dy - f + r,
    );
  }
  glow(0, 4, w * 1.65, h * 2.2, bright + (lit ? "ef" : "aa"));
  shape("#0c0729", -3 * k, 9 * k);
  shape(shade, 0, 8 * k);
  shape(dark, 0, 5 * k);
  shape(bright, 0, 2 * k);
  shape(pale, k, 0);
  shape(bright, 4 * k, 0);
  shape(
    gradient(
      -h,
      2 * h,
      ...(pad && !lit
        ? [shade, "#180e3c", shade]
        : [light, bright, i ? "#009cff" : "#ef105a"]),
    ),
    7 * k,
    0,
  );
  if (!pad) {
    box(light, -w * 0.77, -h + 7 * k, w * 1.54, k * 3);
    c.transform(1, 0, (-s * (near - 26)) / (depth * 2) - 0.06, 1, 0, 0);
    c.scale(k, k);
    const letter = held ? "HOLD" : i ? "R" : "L";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font =
      "900 " +
      (held ? Math.min(31, near * 0.17) : 48) +
      "px Barlow, sans-serif";
    c.lineJoin = "round";
    c.lineWidth = 6;
    c.strokeStyle = shade;
    c.strokeText(letter, 0, 2, (w * 1.55) / k);
    c.fillStyle = "white";
    c.fillText(letter, 0, 1, (w * 1.55) / k);
  }
  c.restore();
}
// The long part of a block: a lane of light with arrows that run toward the
// player, and a bright edge where the foot is free again.
function trail(n, a, b, now) {
  const s = n.lane ? 1 : -1,
    [bright, light, dark, , pale] = colors[n.lane];
  const band = (color, half, from, to) =>
    poly(
      color,
      s * radius(from) * (0.5 - half),
      yAt(from),
      s * radius(from) * (0.5 + half),
      yAt(from),
      s * radius(to) * (0.5 + half),
      yAt(to),
      s * radius(to) * (0.5 - half),
      yAt(to),
    );
  band(n.active ? pale : light, 0.24, a, b);
  band(n.active ? bright : dark, 0.2, a, b);
  const shift = still.matches ? 0 : frac(now / 700);
  for (let i = 0; i < 9; i++) {
    const z = (i + shift) / 8,
      end = z + 0.035 + 0.03 * z;
    if (z < a || end > b) continue;
    c.globalAlpha = n.active ? 0.95 : 0.6;
    band(n.active ? pale : light, 0.1, z, end);
    c.globalAlpha = 1;
  }
  if (a > 0) band("#fff", 0.25, a, Math.min(b, a + 0.012 + 0.03 * a));
  if (n.active) glow(s * near * 0.5, target, near * 0.62, 70, bright + "cc");
}
function beam(z) {
  const k = radius(z) / near,
    w = radius(z) * 0.95,
    y = yAt(z) + 2 * k;
  glow(0, y, w * 1.25, 74 * k, "#b56bffcc");
  for (const [color, h, half] of [
    ["#3d1496", 17, 1],
    ["#b98cff", 13, 0.99],
    ["#f8f1ff", 5, 0.97],
  ])
    box(color, -w * half, y - h * k, 2 * w * half, 2 * h * k);
}
// Every hit leaves a glowing footprint that spreads out around the shoe.
let prints = [];
const PRINT = 620; // ms
export const clearPrints = () => (prints = []);
export function stamp(lane, at, perfect) {
  prints.push({ lane, at, perfect });
}
function drawPrints(now) {
  prints = prints.filter((p) => now - p.at < PRINT);
  for (const { lane, at, perfect } of prints) {
    const age = Math.max(0, (now - at) / PRINT),
      spread = 1 - (1 - age) ** 3,
      s = lane ? 1 : -1,
      k = Math.min(1, near / 210) * (0.72 + 0.42 * spread);
    const [bright, light] = colors[lane];
    c.save();
    c.translate(s * near * 0.5, target + 4 + 16 * spread);
    c.globalAlpha = Math.min(1, 1.7 * (1 - age));
    glow(0, 0, 150 * k, 150 * k, bright + "cc");
    c.rotate(s * 0.12);
    c.scale(s * 1.24 * k, 0.94 * k);
    c.lineWidth = 15;
    c.lineJoin = "round";
    c.strokeStyle = bright;
    c.stroke(footprint());
    c.fillStyle = perfect ? "#ffec7a" : light;
    c.fill(footprint());
    c.restore();
  }
}
function shoe(i, amount, age) {
  const x = (i ? 1 : -1) * near * 0.5;
  const y = target - 8 - amount * 52;
  // Press down for a moment right after landing.
  const press = age > 0 && age < 0.4 ? Math.sin((age / 0.4) * Math.PI) : 0;
  const size = Math.min(1, near / 210) * (1 + amount * 0.13 - press * 0.07);
  glow(x, target + 6, near * (0.42 - 0.1 * amount), 32, "#000019ef");
  if (amount > 0.05) glow(x, target, near * 0.67, 91, colors[i][0] + "af");
  if (shoes[i].naturalWidth)
    c.drawImage(shoes[i], x - 52 * size, y - 74 * size, 104 * size, 148 * size);
}
function particles(now) {
  for (let i = 0; i < 28; i++) {
    const x = Math.sin(i * 175) * W * 0.49;
    const y = 45 + frac(i * 0.384 + now / 30000) * 290;
    const r = Math.max(0, Math.floor(4 * Math.sin(i + now / 640)));
    if (r && Math.abs(x) > 130) {
      box("#ffedfd", x - r, y, r * 2 + 2, 2);
      box("#ffedfd", x, y - r, 2, r * 2 + 2);
    }
  }
}
// A stationary target stays readable even when a note passes under a shoe.
function indicators(game, time, lifts, now, flashes) {
  c.save();
  for (let lane = 0; lane < 2; lane++) {
    const n = game.notes.find((n) => !n.done && n.lane === lane);
    const diff = n ? n.at - time : Infinity;
    const remaining = n?.active
      ? (n.at + n.hold - time) / n.hold
      : 1 - diff / 850;
    const lit =
      diff < game.window || lifts[lane] > 0.4 || now - flashes[lane] < 220;
    const color = colors[lane][0];
    const x = (lane ? 1 : -1) * Math.min(W * 0.323, 196),
      y = 838;
    const r = Math.min(W * 0.094, 41);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = lit ? color : "#100936";
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = color + "88";
    c.stroke();
    if (remaining > 0) {
      c.beginPath();
      c.arc(
        x,
        y,
        r,
        -Math.PI / 2,
        -Math.PI / 2 + Math.min(1, remaining) * Math.PI * 2,
      );
      c.strokeStyle = lit ? "#fff" : color;
      c.lineWidth = 6;
      c.stroke();
    }
    c.fillStyle = lit ? "white" : colors[lane][1];
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = r * 0.84 + 'px "Press Start 2P", monospace';
    c.fillText(lane ? "R" : "L", x + 1, y + 3);
  }
  c.restore();
}
const height = [0, 0];
export function initScene(el) {
  canvas = el;
  c = el.getContext("2d");
  resize();
  new ResizeObserver(resize).observe(canvas);
}
// `beat` runs from 0 to 1 between two beats of the song.
export function render(now, game, time, lifts, flashes, camera, beat = 1) {
  c.clearRect(-W * 0.5, 0, W, H);
  c.drawImage(scenery, -W * 0.5, 0, W, H);
  const idle = still.matches ? 0 : now;
  if (idle) particles(now);
  if (idle && game && beat < 1) {
    // The horizon and the edges of the road light up with the music.
    const power = (1 - beat) ** 2 * (0.5 + Math.min(0.5, game.combo / 40));
    c.globalAlpha = power;
    glow(0, horizon, 210, 64, "#fff0d0aa");
    for (const s of [-1, 1])
      line(colors[+(s > 0)][1], 5, s * 27, horizon, s * radius(2.2), yAt(2.2));
    c.globalAlpha = 1;
  }
  for (let j = 0; j < 14; j++) {
    const t = (j + frac(game ? time / 500 : idle / 2000)) / 10;
    const z = t * t;
    if (z > 1.36) continue;
    line("#bb85fb4d", 1 + z, -radius(z), yAt(z), radius(z), yAt(z));
  }
  const held = [0, 1].map((lane) =>
    game?.notes.some((n) => n.active && !n.done && n.lane === lane),
  );
  for (let i = 0; i < 2; i++) tile(i, 1, true, held[i] || lifts[i] > 0.1);
  if (game) {
    const zAt = (t) => {
      const p = 1 - (t - time) / game.travel;
      return p > 0 ? p * (0.48 + 0.52 * p) : 0;
    };
    for (let j = game.notes.length - 1; j >= 0; j--) {
      const n = game.notes[j],
        z = zAt(n.at);
      if (!z || n.done) continue;
      if (n.hold) trail(n, zAt(n.at + n.hold), Math.min(z, 1), now);
      // Two blocks at once hang on one beam of light, drawn below both.
      if (n.pair && !n.active && game.notes[j - 1]?.at === n.at) beam(z);
      if (!n.active) tile(n.lane, z, false, false, n.hold);
    }
  } else {
    const dz = idle ? Math.sin(now / 680) * 0.006 : 0;
    for (const [lane, z] of [
      [0, 0.045],
      [1, 0.117],
      [0, 0.224],
      [1, 0.388],
      [0, 0.591],
    ])
      tile(lane, z + dz);
  }
  if (game && !camera) indicators(game, time, lifts, now, flashes);
  if (game) drawPrints(now);
  for (let i = 0; i < 2; i++) {
    const age = (now - flashes[i]) / 400;
    // Ease between camera frames, so the shoes move as smoothly as the road.
    height[i] += (lifts[i] - height[i]) * (lifts[i] > height[i] ? 0.45 : 0.6);
    shoe(i, height[i], age);
    if (age >= 0 && age < 1) {
      c.globalAlpha = 1 - age;
      const x = (i ? 1 : -1) * near * 0.5;
      for (let j = 0; j < 19; j++)
        box(
          j % 3 ? colors[i][1] : "#fff",
          x + Math.sin(j * 7) * near * 0.49 * age,
          target - Math.cos(j * 7) * 70 * age - 85 * age,
          7,
          7,
        );
      c.globalAlpha = 1;
    }
  }
}
