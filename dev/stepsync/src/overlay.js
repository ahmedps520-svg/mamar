// Everything drawn on top of the live camera picture. Rings sit around the
// toes and labels above them, so the feet themselves always stay visible.
const lanes = [
  { color: "#ff4c8d", pale: "#ffd0e1", letter: "L" },
  { color: "#22e4ff", pale: "#d3fbff", letter: "R" },
];
const good = "#5dffd2";
const results = {
  PERFECT: ["PERFECT", "#ffe14a"],
  GOOD: ["GOOD", good],
  HOLD: ["HOLD", good],
  EXTRA: ["EXTRA", "#ff9a5c"],
  "WRONG FOOT": ["OTHER FOOT", "#ff9a5c"],
};
const FLASH = 460; // ms
const TAU = Math.PI * 2;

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

// Shows where to put a foot that has not been found yet.
function outline(ctx, lane, x, y, size, now) {
  const { color, letter } = lanes[lane];
  ctx.save();
  ctx.translate(x, y + size * 0.42);
  ctx.scale(((lane ? 1 : -1) * size) / 240, size / 240);
  ctx.rotate(0.09);
  ctx.globalAlpha = 0.72 + 0.28 * Math.sin(now / 260);
  ctx.fillStyle = color + "38";
  ctx.fill(footprint());
  ctx.lineWidth = 7;
  ctx.setLineDash([20, 12]);
  ctx.lineCap = "round";
  ctx.strokeStyle = "#12052eb0";
  ctx.stroke(footprint());
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = color;
  ctx.stroke(footprint());
  ctx.restore();
  ctx.save();
  ctx.font = `900 ${size * 0.2}px Barlow,sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#12052ecc";
  ctx.strokeText(letter, x, y + size * 0.22);
  ctx.fillStyle = "#fff";
  ctx.fillText(letter, x, y + size * 0.22);
  ctx.restore();
}

function circle(ctx, r, color, width, from = 0, to = TAU) {
  ctx.beginPath();
  ctx.arc(0, 0, r, from, to);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

// `cue` tells when the next block for this foot lands, from 0 (far) to 1.
function ring(ctx, lane, foot, r, { cue, hit, now, setup }) {
  const { color, pale, letter } = lanes[lane];
  const age = hit ? (now - hit.at) / FLASH : 1;
  const lit = age < 1;
  const [label, shine] = (lit && results[hit.text]) || ["", good];
  const lift = foot.raised ? Math.max(0.55, foot.motion) : foot.motion * 0.6;
  ctx.save();
  if (lit) {
    // A step throws two waves outward from the toes.
    const ease = 1 - (1 - age) ** 3;
    ctx.globalAlpha = 1 - age;
    circle(ctx, r * (1 + 1.25 * ease), shine, r * 0.24 * (1 - age));
    circle(ctx, r * (1 + 0.6 * ease), "#ffffff", r * 0.13 * (1 - age));
    ctx.globalAlpha = 0.42 * (1 - age) ** 2;
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.1, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (cue > 0 && cue < 1) {
    // Closes in on the ring and meets it exactly on the beat.
    ctx.globalAlpha = Math.min(1, cue * 2.2);
    circle(ctx, r * (1 + 1.5 * (1 - cue)), "#12052e88", r * 0.17);
    circle(ctx, r * (1 + 1.5 * (1 - cue)), pale, r * 0.085);
    ctx.globalAlpha = 1;
  }
  const size = r * (1 + 0.16 * lift + (lit ? 0.12 * (1 - age) : 0));
  const tint = lit ? shine : color;
  circle(ctx, size, "#12052eb8", r * (0.2 + 0.12 * lift));
  circle(ctx, size, tint, r * (0.1 + 0.13 * lift));
  if (foot.raised && !lit) circle(ctx, size, "#ffffff", r * 0.07);
  if (cue >= 1) {
    // Holding: the white arc runs out when the toes may come down.
    const left = Math.max(0, 2 - cue);
    circle(
      ctx,
      size,
      "#ffffff",
      r * 0.16,
      -Math.PI / 2,
      -Math.PI / 2 + TAU * left,
    );
  }
  if (setup && !foot.raised && !lit) {
    // A fine cross makes it easy to see whether the ring is on the toe tip.
    ctx.strokeStyle = color + "c0";
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.beginPath();
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      ctx.moveTo(x * r * 0.72, y * r * 0.72);
      ctx.lineTo(x * r * 0.42, y * r * 0.42);
    }
    ctx.stroke();
  }
  const badge = r * 0.36;
  ctx.translate(0, -size - badge * 0.55);
  ctx.beginPath();
  ctx.arc(0, 0, badge, 0, TAU);
  ctx.fillStyle = tint;
  ctx.fill();
  ctx.lineWidth = r * 0.06;
  ctx.strokeStyle = "#12052ed0";
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#12052e";
  ctx.font = `900 ${badge * 1.35}px Barlow,sans-serif`;
  ctx.fillText(lit ? "✓" : letter, 0, badge * 0.08);
  if (label && !setup) {
    ctx.globalAlpha = Math.min(1, 2.4 * (1 - age));
    ctx.translate(0, -badge * 1.75 - r * 0.3 * age);
    ctx.font = `900 ${Math.max(13, r * 0.46)}px Barlow,sans-serif`;
    ctx.lineJoin = "round";
    ctx.lineWidth = r * 0.16;
    ctx.strokeStyle = "#12052ee0";
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = shine;
    ctx.fillText(label, 0, 0);
  }
  ctx.restore();
}

// `place` turns a spot in the video (0 to 1) into a spot in the panel.
export function drawFeet(
  ctx,
  { width, feet, place, scale, cues, hits, now, setup },
) {
  const r = Math.max(21, width * scale * 0.088);
  feet.forEach((foot, lane) => {
    if (!foot.found) {
      if (!setup) return;
      const other = feet[1 - lane];
      const spot = place({
        x: lane ? 0.7 : 0.3,
        y: other.found ? other.y : 0.5,
      });
      outline(ctx, lane, spot.x, spot.y, width * 0.52, now);
      return;
    }
    const spot = place(foot);
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ring(ctx, lane, foot, r, { cue: cues[lane], hit: hits[lane], now, setup });
    ctx.restore();
  });
}
