// A copy of tests/support/feet.js with far more varied shoes, clothes and
// objects on the floor. Only used to train the foot finder.
// A small software renderer for two feet on a floor, filmed from a handheld
// phone. Lengths are centimetres: x right, y towards the toes, z up. Lifting
// a toe pivots the foot around its planted heel, so the picture changes the
// way it does for a real rear camera. The toe grows and drifts outward while
// it shortens. It does not simply slide up the screen.
export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Tileable value noise, the base for every surface.
function noise(rand, size, cells) {
  const grid = Float32Array.from({ length: cells * cells }, rand);
  const out = new Float32Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = (i * cells) / size,
        v = (j * cells) / size;
      const a = u | 0,
        b = v | 0,
        fx = step(0, 1, u - a),
        fy = step(0, 1, v - b);
      const g = (x, y) => grid[(y % cells) * cells + (x % cells)];
      out[j * size + i] = mix(
        mix(g(a, b), g(a + 1, b), fx),
        mix(g(a, b + 1), g(a + 1, b + 1), fx),
        fy,
      );
    }
  return out;
}
const SIZE = 512,
  SPAN = 100; // A floor tile is 100 cm wide at about 2 mm per texel.
const floors = {
  carpet: (n, k) => 0.82 + 0.2 * n[2][k] + 0.22 * n[3][k] + 0.05 * n[0][k],
  plain: (n, k) => 0.97 + 0.03 * n[1][k] + 0.012 * n[3][k],
  concrete: (n, k) => 0.8 + 0.24 * n[1][k] + 0.12 * n[2][k] + 0.06 * n[3][k],
  wood(n, k, x, y) {
    const board = Math.floor(x / 64);
    const seam = x % 64 < 2 || (y + board * 199) % 512 < 2 ? 0.55 : 1;
    const grain = n[2][((y >> 3) % SIZE) * SIZE + x];
    return seam * (0.78 + 0.09 * ((board * 37) % 5) * 0.5 + 0.22 * grain);
  },
  tile(n, k, x, y) {
    const seam = x % 170 < 3 || y % 170 < 3 ? 0.62 : 1;
    return seam * (0.93 + 0.07 * n[1][k] + 0.02 * n[3][k]);
  },
  rug(n, k, x, y) {
    const d =
      Math.abs(((x + y) % 128) - 64) + Math.abs(((x - y + 512) % 128) - 64);
    const band = d % 32 < 11 ? 0.45 : d % 64 < 32 ? 0.8 : 1;
    return band * (0.8 + 0.2 * n[3][k]);
  },
};
function floorTexture(kind, seed) {
  const rand = random(seed);
  const n = [8, 32, 128, 256].map((c) => noise(rand, SIZE, c));
  return Float32Array.from({ length: SIZE * SIZE }, (_, k) =>
    floors[kind](n, k, k % SIZE, (k / SIZE) | 0),
  );
}

// Shoe outline along its length (0 heel, 1 toe): half width, height.
const outline = (s) => {
  const end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(s - 0.5) * 2, 7)));
  return (3.5 + 1.55 * step(0.25, 0.72, s) - 0.5 * step(0.8, 1, s)) * end;
};
const rise = (s) => {
  const end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(s - 0.5) * 2, 9)));
  return (4.4 + 5.2 * (1 - step(0.18, 0.72, s))) * end;
};
const NS = 30,
  NT = 18;
function footMesh(length, bare) {
  const points = [];
  for (let i = 0; i <= NS; i++) {
    const s = i / NS;
    const w = outline(s) * (bare ? 0.92 : 1),
      h = rise(s) * (bare ? 0.75 : 1);
    for (let j = 0; j <= NT; j++) {
      const a = (j / NT) * Math.PI;
      const c = Math.cos(a),
        q = Math.sin(a);
      points.push([
        -w * Math.sign(c) * Math.pow(Math.abs(c), 0.7) + 0.7 * step(0.5, 1, s),
        s * length - length * 0.1,
        h * Math.pow(q, 0.62),
        s,
        j / NT,
      ]);
    }
  }
  return points;
}
const NL = 12,
  NR = 14;
function legMesh(knee, hip, radius) {
  const points = [];
  const path = [[0, 1.5, 5], knee, hip];
  for (let i = 0; i <= NL; i++) {
    const t = i / NL,
      q = Math.min(1.999, t * 2),
      m = q | 0,
      f = q - m;
    const p = [0, 1, 2].map((k) => mix(path[m][k], path[m + 1][k], f));
    const flat = hip[2] < 60 && t > 0.5; // sitting: the thigh lies flat
    const r = radius * (0.85 + 0.6 * t);
    for (let j = 0; j <= NR; j++) {
      const a = (j / NR) * TAU;
      points.push(
        flat
          ? [p[0] + r * Math.cos(a), p[1], p[2] + r * Math.sin(a), t, j / NR]
          : [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a), p[2], t, j / NR],
      );
    }
  }
  return points;
}
function strip(rows, cols) {
  const out = [];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j,
        b = a + cols + 1;
      out.push([a, a + 1, b], [a + 1, b + 1, b]);
    }
  return out;
}
const footFaces = strip(NS, NT),
  legFaces = strip(NL, NR);

const hex = (c) =>
  [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);

// Movement of the toe (0 to 1) around one step. The way down is quicker.
export function lift(event, t) {
  const { at, rise: up = 170, fall = 90, hold = 0 } = event;
  const top = at - fall - hold,
    start = top - up;
  if (t <= start || t >= at + 55) return 0;
  if (t < top) return 0.5 - 0.5 * Math.cos((Math.PI * (t - start)) / up);
  if (t < at - fall) return 1;
  if (t < at) return Math.cos(((t - at + fall) / fall) * (Math.PI / 2)) ** 1.2;
  // Soft landing. The shoe compresses and settles on the floor.
  return 0.05 * Math.sin(((t - at) / 55) * Math.PI);
}

export { floorTexture, floors, hex };
export class Scene {
  constructor(options = {}) {
    const o = (this.o = {
      seed: 1,
      width: 320,
      height: 427,
      focal: 1.12, // in image widths, about a 28 mm lens
      floor: "carpet",
      floorColor: "#a58f78",
      shoe: "#24252c",
      sole: "#d8d6cf",
      laces: true,
      pattern: 0.12,
      trousers: "#33415f",
      bare: false,
      length: 28,
      gap: 24, // between the two heels
      splay: 9, // degrees each foot points outward
      stagger: 0, // how far the right foot stands ahead of the left
      camera: { x: 0, y: 30, z: 95, pitch: 8, roll: 0, yaw: 0 },
      shake: 1,
      sway: 1,
      thump: 1, // how much each step jolts the phone
      light: [-0.5, 0.35, 0.95],
      ambient: 0.5,
      exposure: 1,
      flicker: 0.02,
      noise: 2.2,
      shutter: 14, // ms
      samples: 3,
      events: [],
      ...options,
    });
    const rand = random(o.seed);
    this.rand = rand;
    this.floor = o.texture || floorTexture(o.floor, o.seed * 13 + 5);
    this.skin = noise(random(o.seed + 99), 128, 32);
    this.colors = {
      floor: hex(o.floorColor),
      shoe: hex(o.shoe),
      sole: hex(o.sole),
      trousers: hex(o.trousers),
    };
    this.skinColor = hex(o.skin);
    this.nailColor = hex(o.nail);
    this.panelColor = hex(o.panel);
    this.laceColor = hex(o.lace);
    const l = Math.hypot(...o.light);
    this.light = o.light.map((v) => v / l);
    const wave = (n, lo, hi) =>
      Array.from({ length: n }, () => [
        mix(lo, hi, rand()),
        rand() * TAU,
        0.6 + 0.8 * rand(),
      ]);
    this.waves = Array.from({ length: 6 }, () => ({
      slow: wave(3, 0.12, 0.9),
      mid: wave(2, 1.1, 2.8),
      fast: wave(3, 5, 11),
    }));
    const mesh = footMesh(o.length, o.bare);
    this.feet = [-1, 1].map((side) => ({
      side,
      mesh,
      leg: legMesh(
        [side * o.knee[0], o.knee[1], o.knee[2]],
        [side * o.hip[0], o.hip[1], o.hip[2]],
        o.legR,
      ),
      x: (side * o.gap) / 2,
      y: side > 0 ? o.stagger : 0,
      turn: (-side * o.splay * Math.PI) / 180,
    }));
    const n = o.width * o.height;
    this.sum = new Float32Array(n * 3);
    this.depth = new Float32Array(n);
    this.color = new Float32Array(n * 3);
  }
  wobble(t) {
    const { shake, sway, thump, events } = this.o;
    const get = ({ slow, mid, fast }) => {
      const f = (list) =>
        list.reduce(
          (s, [hz, p, a]) =>
            s + (a * Math.sin((t / 1000) * TAU * hz + p)) / list.length,
          0,
        );
      return sway * (f(slow) + 0.28 * f(mid)) + 0.055 * shake * f(fast);
    };
    const v = this.waves.map(get);
    let jolt = 0;
    for (const e of events) {
      const dt = t - e.at;
      if (dt > 0 && dt < 500)
        jolt += Math.exp(-dt / 90) * Math.sin((dt / 1000) * TAU * 6.5);
      // Lifting a leg leans the body and the phone with it.
      jolt += 0.35 * lift(e, t) * (e.lane ? 1 : -1);
    }
    jolt *= thump;
    return {
      x: 1.1 * v[0] + 0.1 * jolt,
      y: 1.1 * v[1] + 0.12 * jolt,
      z: 1.1 * v[2] + 0.16 * jolt,
      pitch: 1.0 * v[3] + 0.16 * jolt,
      roll: 1.0 * v[4] + 0.1 * jolt,
      yaw: 1.0 * v[5],
    };
  }
  // World position to pixels, plus distance along the optical axis.
  view(t) {
    const { camera, width, height, focal } = this.o;
    const w = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, yaw: 0 };
    const rad = (k) => ((camera[k] + w[k]) * Math.PI) / 180;
    const [cp, sp, cr, sr, cy, sy] = ["pitch", "roll", "yaw"].flatMap((k) => [
      Math.cos(rad(k)),
      Math.sin(rad(k)),
    ]);
    const base = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
    ];
    const rotate = (a, b, c, s) =>
      [0, 1, 2].forEach((k) => {
        const p = base[a][k],
          q = base[b][k];
        base[a][k] = c * p + s * q;
        base[b][k] = c * q - s * p;
      });
    rotate(2, 1, cp, sp); // look a little ahead of straight down
    rotate(0, 2, cr, sr);
    rotate(0, 1, cy, sy);
    return {
      base,
      origin: [camera.x + w.x, camera.y + w.y, camera.z + w.z],
      f: focal * width,
      cx: width / 2,
      cy: height / 2,
    };
  }
  pose(foot, lane, t) {
    let angle = 0,
      up = 0,
      slide = 0;
    for (const e of this.o.events) {
      if (e.lane !== lane) continue;
      const v = lift(e, t);
      // Some people put the foot down slightly to one side each time.
      if (e.slide) slide += e.slide * step(e.at - 260, e.at, t);
      if (e.kind === "stomp") {
        up += v * e.height;
        angle += v * 0.06;
      } else
        angle += v * Math.asin(clamp(e.height / (this.o.length * 0.9), 0, 0.7));
    }
    const drift = this.o.fidget ? this.o.fidget(lane, t) : null;
    if (drift) {
      angle += drift.angle || 0;
      slide += drift.slide || 0;
    }
    return { angle, up, slide };
  }
  place(points, foot, { angle, up, slide }, rigid) {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      ct = Math.cos(foot.turn),
      st = Math.sin(foot.turn);
    return points.map(([x, y, z, u, v]) => {
      if (!rigid) {
        const Y = y * c - z * s * 0.6;
        z = z * c + Math.max(0, y) * s;
        y = Y;
      }
      const px = x * (foot.side > 0 ? 1 : -1);
      return [
        foot.x + px * ct - y * st + slide,
        foot.y + px * st + y * ct,
        z + up,
        u,
        v,
      ];
    });
  }
  geometry(t) {
    return this.feet.map((foot, lane) => {
      const pose = this.pose(foot, lane, t);
      return {
        foot: this.place(foot.mesh, foot, pose, false),
        leg: this.place(foot.leg, foot, { ...pose, angle: 0 }, true),
      };
    });
  }
  // Soft shadows in floor space at 5 mm per cell.
  shadow(meshes) {
    const N = 224,
      half = 56;
    const cast = new Float32Array(N * N);
    const [lx, ly, lz] = this.light;
    const put = (points, faces, direct) => {
      for (const [a, b, c] of faces) {
        const q = [a, b, c].map((i) => {
          const [x, y, z] = points[i];
          const k = direct ? z / lz : 0;
          return [
            (x - lx * k + half) * (N / 112),
            (y - ly * k + half - 20) * (N / 112),
            z,
          ];
        });
        const area =
          (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) -
          (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
        if (Math.abs(area) < 1e-6) continue;
        const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0]))),
          x1 = Math.min(N - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])));
        const y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1]))),
          y1 = Math.min(N - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
        const dark = direct
          ? 0.6
          : 0.42 * Math.exp(-Math.min(q[0][2], q[1][2], q[2][2]) / 5);
        for (let j = y0; j <= y1; j++)
          for (let i = x0; i <= x1; i++) {
            const e = (m, n) =>
              ((q[n][0] - q[m][0]) * (j - q[m][1]) -
                (i - q[m][0]) * (q[n][1] - q[m][1])) /
              area;
            if (e(0, 1) >= 0 && e(1, 2) >= 0 && e(2, 0) >= 0)
              cast[j * N + i] = Math.max(cast[j * N + i], dark);
          }
      }
    };
    for (const m of meshes) {
      put(m.foot, footFaces, true);
      put(m.leg, legFaces, true);
      put(m.foot, footFaces, false);
    }
    const blur = (r) => {
      const tmp = new Float32Array(N * N);
      for (const [dst, src, d, e] of [
        [tmp, cast, 1, N],
        [cast, tmp, N, 1],
      ])
        for (let line = 0; line < N; line++) {
          let s = 0;
          for (let i = -r; i < N; i++) {
            if (i + r < N) s += src[line * e + (i + r) * d];
            if (i - r - 1 >= 0) s -= src[line * e + (i - r - 1) * d];
            if (i >= 0) dst[line * e + i * d] = s / (2 * r + 1);
          }
        }
    };
    blur(2);
    blur(2);
    return { cast, N, half };
  }
  // One instant, added into the exposure.
  expose(t, jx, jy) {
    const { width: W, height: H } = this.o;
    const { base, origin, f, cx, cy } = this.view(t);
    const meshes = this.geometry(t);
    const { cast, N, half } = this.shadow(meshes);
    const { color, depth, floor } = this;
    const [r, g, b] = this.colors.floor;
    const bright = this.o.ambient + (1 - this.o.ambient) * this.light[2];
    for (let j = 0, k = 0; j < H; j++) {
      const v = -(j + jy - cy) / f;
      for (let i = 0; i < W; i++, k++) {
        const u = (i + jx - cx) / f;
        const dz = base[2][2] + u * base[0][2] + v * base[1][2];
        const s = -origin[2] / dz;
        const x =
            origin[0] + s * (base[2][0] + u * base[0][0] + v * base[1][0]),
          y = origin[1] + s * (base[2][1] + u * base[0][1] + v * base[1][1]);
        const p = (x / SPAN + 40) * SIZE,
          q = (y / SPAN + 40) * SIZE;
        const a = p | 0,
          c = q | 0,
          fx = p - a,
          fy = q - c;
        const a0 = a & 511,
          a1 = (a + 1) & 511,
          c0 = (c & 511) * SIZE,
          c1 = ((c + 1) & 511) * SIZE;
        let value =
          (floor[c0 + a0] * (1 - fx) + floor[c0 + a1] * fx) * (1 - fy) +
          (floor[c1 + a0] * (1 - fx) + floor[c1 + a1] * fx) * fy;
        const sx = (x + half) * (N / 112),
          sy = (y + half - 20) * (N / 112);
        if (sx > 0 && sy > 0 && sx < N - 1 && sy < N - 1) {
          const m = sx | 0,
            n = sy | 0,
            gx = sx - m,
            gy = sy - n,
            o = n * N + m;
          value *=
            1 -
            ((cast[o] * (1 - gx) + cast[o + 1] * gx) * (1 - gy) +
              (cast[o + N] * (1 - gx) + cast[o + N + 1] * gx) * gy);
        }
        value *= bright;
        let cr = r,
          cg = g,
          cb = b;
        for (const m of this.o.mats) {
          const X = x - m.x,
            Y = y - m.y,
            A = X * m.c + Y * m.s,
            B = Y * m.c - X * m.s;
          const inside = m.round
            ? (A / m.w) ** 2 + (B / m.h) ** 2 < 1
            : Math.abs(A) < m.w && Math.abs(B) < m.h;
          if (inside) {
            const t =
              m.stripe &&
              ((A * m.stripe + (m.checker ? 0 : 0)) & 1 ? 1 : 0) !==
                (m.checker && (B * m.stripe) & 1 ? 1 : 0)
                ? m.t
                : 1;
            [cr, cg, cb] = m.col;
            value = value * (1 - m.flat) + m.flat * bright * 0.9;
            value *= t;
          }
        }
        color[k * 3] = value * cr;
        color[k * 3 + 1] = value * cg;
        color[k * 3 + 2] = value * cb;
        depth[k] = 1e9;
      }
    }
    const project = (p) => {
      const x = p[0] - origin[0],
        y = p[1] - origin[1],
        z = p[2] - origin[2];
      const d = x * base[2][0] + y * base[2][1] + z * base[2][2];
      return [
        cx - jx + (f * (x * base[0][0] + y * base[0][1] + z * base[0][2])) / d,
        cy - jy - (f * (x * base[1][0] + y * base[1][1] + z * base[1][2])) / d,
        d,
      ];
    };
    const { ambient, pattern, laces, bare } = this.o;
    const skin = this.skin;
    const draw = (points, faces, leg) => {
      const screen = points.map(project);
      for (const [a, b, c] of faces) {
        const A = screen[a],
          B = screen[b],
          C = screen[c];
        if (A[2] < 8 || B[2] < 8 || C[2] < 8) continue;
        const area =
          (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
        if (Math.abs(area) < 1e-4) continue;
        const P = points[a],
          Q = points[b],
          R = points[c];
        const e1 = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]],
          e2 = [R[0] - P[0], R[1] - P[1], R[2] - P[2]];
        let n = [
          e1[1] * e2[2] - e1[2] * e2[1],
          e1[2] * e2[0] - e1[0] * e2[2],
          e1[0] * e2[1] - e1[1] * e2[0],
        ];
        const len = Math.hypot(...n) || 1;
        const facing =
          n[0] * (origin[0] - P[0]) +
            n[1] * (origin[1] - P[1]) +
            n[2] * (origin[2] - P[2]) <
          0
            ? -1
            : 1;
        const lit =
          ambient * (0.8 + (0.2 * facing * n[2]) / len) +
          (1 - ambient) *
            Math.max(
              0,
              (facing *
                (n[0] * this.light[0] +
                  n[1] * this.light[1] +
                  n[2] * this.light[2])) /
                len,
            );
        const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]))),
          x1 = Math.min(W - 1, Math.floor(Math.max(A[0], B[0], C[0])));
        const y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]))),
          y1 = Math.min(H - 1, Math.floor(Math.max(A[1], B[1], C[1])));
        for (let j = y0; j <= y1; j++)
          for (let i = x0; i <= x1; i++) {
            const wb =
                ((i - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (j - A[1])) /
                area,
              wc =
                ((B[0] - A[0]) * (j - A[1]) - (i - A[0]) * (B[1] - A[1])) /
                area,
              wa = 1 - wb - wc;
            if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
            const d = wa * A[2] + wb * B[2] + wc * C[2],
              k = j * W + i;
            if (d >= depth[k]) continue;
            depth[k] = d;
            const s = wa * P[3] + wb * Q[3] + wc * R[3],
              v = wa * P[4] + wb * Q[4] + wc * R[4];
            const grain =
              skin[(((v * 150) | 0) & 127) * 128 + (((s * 190) | 0) & 127)];
            const L = this.o.look;
            let base = leg ? this.colors.trousers : this.colors.shoe;
            let tone = 1 + (leg ? 0.35 : pattern * 2) * (grain - 0.5);
            if (leg) {
              const hem = L.hem;
              if (s < hem) {
                base = this.skinColor;
                tone = 1 + 0.1 * (grain - 0.5);
              } else {
                tone *=
                  1 -
                  L.folds *
                    Math.max(0, Math.sin(s * L.foldf + 5 * Math.sin(v * 9)));
                if (s < hem + 0.035) tone *= 0.72;
                if (L.pinstripe && (v * L.pinstripe) % 1 < 0.25) tone *= 0.7;
              }
            } else if (bare === 1 || bare === true) {
              // skin or sock
              if (L.toes) {
                const q = Math.abs(v - 0.5) * 2;
                if (s > 0.86) {
                  const w = v * L.toen,
                    f = w - Math.floor(w);
                  if (Math.abs(f - 0.5) > 0.42) tone *= 0.55;
                  if (s > 0.945 && s < 0.985 && Math.abs(f - 0.5) < 0.26) {
                    base = this.nailColor;
                    tone *= 1.1;
                  }
                }
                if (L.sandal) {
                  if (
                    (s > 0.45 && s < 0.6) ||
                    (Math.abs(v - 0.5 - (0.78 - s) * L.strap) < 0.09 &&
                      s < 0.86 &&
                      s > 0.5) ||
                    (Math.abs(v - 0.5 + (0.78 - s) * L.strap) < 0.09 &&
                      s < 0.86 &&
                      s > 0.5)
                  )
                    base = this.colors.shoe;
                  else base = this.skinColor;
                }
              } else if (L.sock && s > L.sock) base = this.colors.sole;
            } else {
              const edge = L.edge;
              if (v < edge || v > 1 - edge || s > 1 - edge * 0.18)
                base = this.colors.sole;
              else if (L.tongue && s < 0.62 && Math.abs(v - 0.5) < 0.16) {
                base = this.panelColor;
                if (laces && s > 0.38 && (s * L.lacef) % 1 < 0.45)
                  base = this.laceColor;
              } else if (
                laces &&
                s > 0.4 &&
                s < 0.7 &&
                Math.abs(v - 0.5) < 0.19 &&
                (s * L.lacef + (L.cross ? Math.abs(v - 0.5) * 3 : 0)) % 1 < 0.45
              )
                base = this.laceColor;
              else if (L.cap && s > L.cap) base = this.panelColor;
              else if (
                L.panel &&
                (v * L.pv + s * L.ps) % 1 < L.panel &&
                Math.abs(v - 0.5) > L.pin
              )
                base = this.panelColor;
              else if (L.open && s < L.open && Math.abs(v - 0.5) < 0.24) {
                base = this.skinColor;
              }
              if (Math.abs(s - L.seam) < 0.012) tone *= 0.6;
              if (L.gloss)
                tone +=
                  L.gloss *
                  Math.exp(-((v - 0.42) ** 2) * 160) *
                  (s > 0.7 ? 1 : 0.3);
            }
            color[k * 3] = base[0] * tone * lit;
            color[k * 3 + 1] = base[1] * tone * lit;
            color[k * 3 + 2] = base[2] * tone * lit;
          }
      }
    };
    for (const m of meshes) {
      draw(m.foot, footFaces, false);
      draw(m.leg, legFaces, true);
    }
    const sum = this.sum;
    for (let k = 0; k < sum.length; k++) sum[k] += color[k];
  }
  // RGBA pixels as the browser would hand them over.
  frame(t) {
    const { samples, shutter, width, height, exposure, flicker, noise } =
      this.o;
    this.sum.fill(0);
    const jitter = [
      [0.25, 0.25],
      [0.75, 0.6],
      [0.4, 0.85],
      [0.85, 0.15],
    ];
    for (let i = 0; i < samples; i++)
      this.expose(t - shutter * (i / samples), ...jitter[i % 4]);
    const gain =
      (exposure *
        (1 + flicker * Math.sin(t / 530) + 0.5 * flicker * Math.sin(t / 97))) /
      samples;
    const out = new Uint8ClampedArray(width * height * 4);
    const rand = this.rand;
    for (let k = 0, j = 0; j < out.length; j += 4) {
      const n = noise ? noise * 1.7 * (rand() + rand() + rand() - 1.5) : 0;
      for (let c = 0; c < 3; c++, k++) {
        const v = this.sum[k] * gain;
        out[j + c] = 255 * Math.pow(v / (1 + 0.12 * v), 0.4545) + n;
      }
      out[j + 3] = 255;
    }
    return out;
  }
  // Where each toe tip is in the picture, as a fraction of its size.
  toes(t) {
    const { base, origin, f, cx, cy } = this.view(t);
    return this.geometry(t).map(({ foot }) => {
      const at = Math.round(NS * 0.86) * (NT + 1) + NT / 2;
      const p = foot[at];
      const [x, y, z] = [0, 1, 2].map((k) => p[k] - origin[k]);
      const dot = (k) => x * base[k][0] + y * base[k][1] + z * base[k][2];
      return {
        x: (cx + (f * dot(0)) / dot(2)) / this.o.width,
        y: (cy - (f * dot(1)) / dot(2)) / this.o.height,
        d: dot(2),
      };
    });
  }
}
