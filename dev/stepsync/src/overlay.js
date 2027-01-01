// Everything drawn on top of the live camera picture. The picture is split
// into a left and a right side. Whatever moves there lights up.
const lanes = [
  { color: "#ff4c8d", pale: "#ffd0e1", rgb: "255,76,141", letter: "L" },
  { color: "#22e4ff", pale: "#d3fbff", rgb: "34,228,255", letter: "R" },
];
const good = "#5dffd2";
const shines = { PERFECT: "#ffe14a", GOOD: good, HELD: good };
const FLASH = 520; // ms
const TAU = Math.PI * 2;
const ink = "#12052e";

// The sole of a right shoe, toes up, 240 units long.
let sole;
export function footprint() {
  if (!sole) {
    sole = new Path2D(
      "M-8-118C24-122 44-92 44-56C44-22 34 4 30 30C26 44-22 44-26 28C-32 0-42-24-40-60C-38-94-28-115-8-118Z",
    );
    sole.addPath(
      new Path2D(
        "M-22 58C-8 53 14 53 26 58C34 80 32 114 4 118C-24 116-30 84-22 58Z",
      ),
    );
  }
  return sole;
}

function circle(ctx, r, color, width) {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

// A soft dot in the color of a side, drawn once and then reused.
const dots = [];
function dot(lane) {
  if (dots[lane]) return dots[lane];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const fill = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, `rgba(${lanes[lane].rgb},1)`);
  fill.addColorStop(0.45, `rgba(${lanes[lane].rgb},.55)`);
  fill.addColorStop(1, `rgba(${lanes[lane].rgb},0)`);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 64, 64);
  return (dots[lane] = canvas);
}

// Light up exactly the parts of the picture that moved.
function movement(ctx, { map, place, divider, feet }) {
  if (!map) return;
  const { cols, rows, cells } = map;
  const a = place({ x: 0, y: 0 }),
    b = place({ x: 1 / cols, y: 1 / rows });
  const w = b.x - a.x,
    h = b.y - a.y;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  cells.forEach((v, i) => {
    const x = i % cols,
      lane = +((x + 0.5) / cols > divider);
    if (v < 0.25 || !feet[lane].moving) return;
    ctx.globalAlpha = Math.min(0.75, v * 0.55);
    ctx.drawImage(
      dot(lane),
      a.x + (x - 0.7) * w,
      a.y + (((i / cols) | 0) - 0.7) * h,
      2.4 * w,
      2.4 * h,
    );
  });
  ctx.restore();
}

function text(ctx, value, x, y, size, color) {
  ctx.font = `900 ${size}px Barlow,sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.28;
  ctx.strokeStyle = ink + "e0";
  ctx.strokeText(value, x, y);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function side(ctx, lane, box, view) {
  const { feet, glow, cues, hits, setup, now, place, toes } = view;
  const { color, pale, rgb, letter } = lanes[lane];
  const { left, right, height } = box;
  const width = right - left,
    foot = feet[lane],
    hit = hits[lane],
    age = hit ? Math.min(1, (now - hit.at) / FLASH) : 1,
    shine = shines[hit?.text] || good,
    lit = glow[lane];
  // The whole side brightens with the movement in it.
  ctx.fillStyle = `rgba(${rgb},${(0.05 + 0.2 * lit).toFixed(3)})`;
  ctx.fillRect(left, 0, width, height);
  const border = 3 + 5 * lit;
  ctx.lineWidth = border;
  ctx.strokeStyle = `rgba(${rgb},${(0.5 + 0.5 * lit).toFixed(3)})`;
  ctx.strokeRect(
    left + border / 2,
    border / 2,
    width - border,
    height - border,
  );
  if (age < 1) {
    // Every step leaves a footprint where the foot moved.
    const spot = place(hit);
    const size = Math.min(width * 0.95, height * 0.62);
    ctx.save();
    ctx.globalAlpha = 1 - age ** 2;
    ctx.translate(
      Math.max(left + size * 0.22, Math.min(spot.x, right - size * 0.22)),
      Math.max(size * 0.5, Math.min(spot.y, height - size * 0.5)),
    );
    ctx.scale(((lane ? 1 : -1) * size) / 240, (toes * size) / 240);
    ctx.fillStyle = shine + "70";
    ctx.fill(footprint());
    ctx.lineWidth = 16;
    ctx.strokeStyle = ink + "a0";
    ctx.stroke(footprint());
    ctx.lineWidth = 9;
    ctx.strokeStyle = shine;
    ctx.stroke(footprint());
    ctx.restore();
  }
  const r = Math.min(width * 0.27, height * 0.24);
  if (!setup) {
    // Closes in on the inner circle and meets it exactly on the beat.
    const { near, held, pair } = cues[lane];
    ctx.save();
    ctx.translate((left + right) / 2, height * 0.52);
    ctx.globalAlpha = held === null ? 0.35 + 0.65 * near : 1;
    circle(ctx, r, ink + "a0", r * 0.17);
    circle(ctx, r, color, r * 0.08);
    if (held !== null) {
      // This foot stays down until the ring is empty.
      ctx.rotate(-Math.PI / 2);
      ctx.lineCap = "round";
      for (const [shade, w] of [
        [ink + "b0", 0.34],
        [pale, 0.22],
      ]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU * (1 - held));
        ctx.lineWidth = r * w;
        ctx.strokeStyle = shade;
        ctx.stroke();
      }
      ctx.rotate(Math.PI / 2);
      text(ctx, "HOLD", 0, 0, r * 0.62, pale);
    } else if (near > 0) {
      const ring = r * (1 + 1.1 * (1 - near));
      ctx.globalAlpha = Math.min(1, near * 2.2);
      circle(ctx, ring, ink + "90", r * 0.2);
      circle(ctx, ring, pair ? "#d9b8ff" : pale, r * (pair ? 0.17 : 0.11));
    }
    if (age < 1) {
      const ease = 1 - (1 - age) ** 3;
      ctx.globalAlpha = 1 - age;
      circle(ctx, r * (1 + 0.9 * ease), shine, r * 0.3 * (1 - age));
    }
    ctx.restore();
  }
  if (setup) {
    // The meter shows how strong the movement is. Past the mark it counts.
    const tall = height * 0.44,
      x = lane ? right - 19 : left + 11,
      y = (height + tall) / 2;
    ctx.fillStyle = ink + "c8";
    ctx.beginPath();
    ctx.roundRect(x - 2, y - tall - 2, 12, tall + 4, 6);
    ctx.fill();
    const level = Math.min(1, Math.sqrt(foot.level / 14));
    ctx.fillStyle = foot.moving ? good : color;
    ctx.beginPath();
    ctx.roundRect(x, y - tall * level, 8, tall * level, 4);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(
      x - 3,
      y - tall * Math.min(1, Math.sqrt(foot.need / 14)) - 1,
      14,
      2.5,
    );
  }
  const badge = Math.max(13, Math.min(20, width * 0.12));
  const bx = lane ? right - badge - 9 : left + badge + 9;
  ctx.beginPath();
  ctx.arc(bx, badge + 9, badge * (1 + 0.18 * lit), 0, TAU);
  ctx.fillStyle = foot.moving ? "#fff" : color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = ink + "d0";
  ctx.stroke();
  ctx.font = `900 ${badge * 1.3}px Barlow,sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink;
  ctx.fillText(letter, bx, badge + 10);
  if (age < 1 && !setup && hit.text in shines) {
    ctx.globalAlpha = Math.min(1, 2.4 * (1 - age));
    const size = Math.max(14, Math.min(26, width * 0.125));
    text(
      ctx,
      hit.text,
      (left + right) / 2 + (lane ? -1 : 1) * badge, // beside the letter
      height * 0.17 - 8 * age,
      size,
      shine,
    );
    ctx.globalAlpha = 1;
  }
}

// `place` turns a spot in the video (0 to 1) into a spot in the panel.
export function drawSides(ctx, view) {
  const { width, height, divider, setup } = view;
  const middle = divider * width;
  movement(ctx, view);
  side(ctx, 0, { left: 0, right: middle, height }, view);
  side(ctx, 1, { left: middle, right: width, height }, view);
  ctx.fillStyle = ink + "b0";
  ctx.fillRect(middle - 3, 0, 6, height);
  ctx.fillStyle = "#fff";
  ctx.fillRect(middle - 1.25, 0, 2.5, height);
  if (!setup) return;
  // A grip to drag the line between the feet.
  ctx.save();
  ctx.translate(middle, height / 2);
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, TAU);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = ink + "d0";
  ctx.stroke();
  ctx.beginPath();
  for (const d of [-1, 1]) {
    ctx.moveTo(d * 4, -5);
    ctx.lineTo(d * 9, 0);
    ctx.lineTo(d * 4, 5);
  }
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.restore();
}
