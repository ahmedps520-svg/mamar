// Builds the street as a list of flat pieces in space: houses, signs, arches,
// tiles, the giant and the sneakers. paint.js draws the list.
//
// x points right, y up and z away from the player. The road is 2 wide and its
// lanes have their middle at -0.5 and 0.5. Tiles are due at z = 1.
export const TILE = 0.42, // half the width of a tile
  LONG = 0.4, // its length
  FAR = 4.6; // where tiles appear
export const KIND = {
  kit: 0, // from the pictures of this place
  plain: 1,
  road: 2,
  walk: 3,
  curb: 4,
  fire: 5,
  dot: 6,
  film: 7,
  ring: 8,
  rays: 9,
  wear: 10, // from the pictures of the shoes
};
const WALL = 1.5, // where the houses begin
  SLOT = 1.6, // one house
  END = 15;
const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
// The same number for the same house, every time.
export const chance = (a, b = 0) => {
  let n = Math.imul((a | 0) + 7919 * (b | 0) + 101, 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 15), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
};
export const rgb = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const WHITE = [1, 1, 1];

export class Street {
  constructor() {
    this.size = 13; // numbers for one corner
    this.data = new Float32Array(3000 * 4 * this.size);
    this.start();
  }
  start() {
    this.count = 0;
    this.cuts = []; // [name, first piece]
  }
  // Pieces of one group are drawn in the same way, see paint.js.
  group(name) {
    this.cuts.push([name, this.count]);
  }
  // width and height in pixels, horizon in pixels from the top, unit is how
  // many pixels one step to the side takes at z = 1, high is the eye's height.
  look(view, art) {
    this.view = view;
    this.art = art;
  }
  // Corners: top left, top right, bottom right, bottom left.
  piece(
    kind,
    corners,
    uv,
    tint = WHITE,
    alpha = 1,
    light = 0,
    flash = 0,
    fog = 1,
  ) {
    if (alpha <= 0.004 || (this.count + 1) * 4 * this.size > this.data.length)
      return;
    const { data, size } = this;
    let o = this.count++ * 4 * size;
    for (let i = 0; i < 4; i++, o += size) {
      data[o] = corners[3 * i];
      data[o + 1] = corners[3 * i + 1];
      data[o + 2] = corners[3 * i + 2];
      data[o + 3] = i === 1 || i === 2 ? uv[2] : uv[0];
      data[o + 4] = i > 1 ? uv[3] : uv[1];
      data[o + 5] = tint[0];
      data[o + 6] = tint[1];
      data[o + 7] = tint[2];
      data[o + 8] = alpha;
      data[o + 9] = kind;
      data[o + 10] = light;
      data[o + 11] = flash;
      data[o + 12] = fog;
    }
  }
  picture(name, flip = false) {
    const [x, y, w, h] = this.art.at[name];
    return flip ? [x + w, y, x, y + h] : [x, y, x + w, y + h];
  }
  // Something flat that faces the player. x is its middle, y its foot.
  stand(name, x, y, z, wide, tint, alpha, light, flash, flip) {
    const [, , w, h] = this.art.at[name];
    const high = (wide * h) / w;
    this.piece(
      KIND.kit,
      [
        x - wide / 2,
        y + high,
        z,
        x + wide / 2,
        y + high,
        z,
        x + wide / 2,
        y,
        z,
        x - wide / 2,
        y,
        z,
      ],
      this.picture(name, flip),
      tint,
      alpha,
      light,
      flash,
    );
  }
  // Something flat on the road, between two distances.
  lie(kind, uv, x0, x1, z0, z1, y, tint, alpha, light, flash = 0, fog = 0) {
    this.piece(
      kind,
      [x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0],
      uv,
      tint,
      alpha,
      light,
      flash,
      fog,
    );
  }
  // A rectangle in pixels of the screen, as far away as z.
  flat(kind, uv, x, y, w, h, z, tint, alpha, light, flash, fog = 0) {
    const { width, horizon, unit, high } = this.view;
    const k = z / unit;
    const l = (x - width / 2) * k,
      r = (x + w - width / 2) * k;
    const t = high - (y - horizon) * k,
      b = high - (y + h - horizon) * k;
    this.piece(
      kind,
      [l, t, z, r, t, z, r, b, z, l, b, z],
      uv,
      tint,
      alpha,
      light,
      flash,
      fog,
    );
  }

  sky({ world, now, calm }) {
    const { width, height, horizon } = this.view;
    const [, , w, h] = this.art.at.sky;
    const scale = Math.max(1, (horizon + 2) / h);
    const wide = w * scale,
      high = h * scale;
    const top = horizon + 2 - high;
    for (
      let x = (width - wide) / 2 - Math.ceil(width / wide / 2) * wide, i = 0;
      x < width;
      x += wide, i++
    ) {
      if (x + wide < 0) continue;
      const uv = this.picture("sky", i % 2 === 1);
      this.flat(KIND.kit, uv, x, top, wide, high, 30);
      // Upside down below the horizon, for the wet road.
      this.flat(
        KIND.kit,
        [uv[0], uv[3], uv[2], uv[1]],
        x,
        horizon + 2,
        wide,
        high,
        30,
        WHITE,
        1,
        0,
      );
    }
    const r = Math.min(width, height * 0.5) * 0.42;
    const sway = calm ? 0 : Math.sin(now / 9000) * 3;
    this.flat(
      KIND.kit,
      this.picture("planet"),
      Math.round(width * 0.8 - r / 2 + sway),
      Math.round(horizon * 0.44 - r / 2),
      r,
      r,
      29,
    );
  }
  town({ world, scroll, pulse }) {
    const first = Math.floor((scroll + 0.2) / SLOT) - 1,
      last = Math.floor((scroll + END) / SLOT);
    const side = [0.94, 0.94, 0.97],
      end = [0.72, 0.7, 0.82];
    for (let i = last; i >= first; i--)
      for (const d of [-1, 1]) {
        const a = chance(i, d + 5),
          b = chance(i, d + 15),
          c = chance(i, d + 25);
        const z0 = i * SLOT - scroll,
          z1 = z0 + SLOT - (c > 0.6 ? 0.34 : 0.05);
        if (z1 < 0.25) continue;
        const X = WALL * d;
        if (a < (world.air === "petal" || world.air === "snow" ? 0.3 : 0.16)) {
          // A gap with something that grows there.
          const tall = ["pine", "palm", "cherry", "palmneon", "rocket"]
            .map((k) => world.props.indexOf(k))
            .find((k) => k >= 0);
          if (tall !== undefined)
            this.stand("prop" + tall, d * 2.05, 0, z0 + 0.8, 1.35);
        } else {
          const n = Math.floor(b * 5),
            high = 2.5 + 1 * c;
          this.piece(
            KIND.kit,
            d < 0
              ? [X, high, z0, X, high, z1, X, 0, z1, X, 0, z0]
              : [X, high, z1, X, high, z0, X, 0, z0, X, 0, z1],
            this.picture("side" + n),
            side,
            1,
            0,
          );
          const wide = 1.25;
          this.piece(
            KIND.kit,
            [
              d < 0 ? X - wide : X,
              high,
              z0,
              d < 0 ? X : X + wide,
              high,
              z0,
              d < 0 ? X : X + wide,
              0,
              z0,
              d < 0 ? X - wide : X,
              0,
              z0,
            ],
            this.picture("end" + (n % 3)),
            end,
            1,
            0,
          );
          // An awning above the shop window.
          const y = (36 / 112) * high,
            [rx, ry, rw, rh] = this.art.at["roof" + (n % 2)];
          const from = X,
            to = X - 0.26 * d,
            za = z0 + 0.06,
            zb = z1 - 0.06;
          this.piece(
            KIND.kit,
            d < 0
              ? [from, y, za, from, y, zb, to, y - 0.17, zb, to, y - 0.17, za]
              : [from, y, zb, from, y, za, to, y - 0.17, za, to, y - 0.17, zb],
            [rx, ry, rx + rw, ry + rh],
            WHITE,
            1,
            0,
          );
          // A sign that sticks out.
          if (a > 0.34) {
            const k = Math.floor(chance(i, d + 35) * 5),
              [, , , sh] = this.art.at["sign" + k];
            const tall = (0.34 * sh) / 16;
            this.stand(
              "sign" + k,
              X - 0.19 * d,
              Math.min(high - tall - 0.05, 1.02 + 0.3 * c),
              z0 + 0.12 + 0.3 * b,
              0.34,
              WHITE,
              1,
              0,
              0.12 * pulse,
            );
          }
        }
        const p = Math.floor(chance(i, d + 45) * 6),
          kind = world.props[p];
        if (a < 0.9) {
          const big = [
            "pine",
            "palm",
            "cherry",
            "palmneon",
            "rocket",
            "torii",
            "dish",
          ].includes(kind);
          const w = this.art.at["prop" + p][2] / (big ? 88 : 74);
          this.stand(
            "prop" + p,
            d * (1.14 + Math.min(w, 0.56) / 2),
            0,
            z0 + 0.45 + 0.7 * b,
            w,
            WHITE,
            1,
            0,
            0.1 * pulse,
            d > 0,
          );
        }
      }
  }
  arches({ world, scroll, hype, pulse }) {
    const gap = 6.4,
      colors = world.arches;
    for (let i = Math.floor((scroll + END) / gap); ; i--) {
      const z = i * gap - scroll;
      // Close to the player it dissolves, so that it never covers the street.
      const gone = Math.min(1, Math.max(0, (2.5 - z) / 0.9));
      if (gone === 1) break;
      const color = rgb(colors[((i % 3) + 3) % 3]),
        dark = color.map((c) => c * 0.45);
      const top = 2.25,
        t = 0.075,
        l = 1.13;
      // What shows of its depth: the beam from below and the posts from inside.
      const x = l - t / 2,
        back = z + 0.14;
      for (const [corners, k] of [
        [[-x, top, back, x, top, back, x, top, z, -x, top, z], 0.3],
        [[-x, top, back, -x, top, z, -x, 0, z, -x, 0, back], 0.35],
        [[x, top, back, x, top, z, x, 0, z, x, 0, back], 0.35],
      ])
        this.piece(
          KIND.plain,
          corners,
          [0, 0, 1, 1],
          color.map((c) => c * k),
          1,
          0.25,
          -gone,
          0.6,
        );
      for (const [zz, c, light] of [
        [z + 0.14, dark, 0.25],
        [z, color, 0.9 + 0.4 * pulse],
      ]) {
        const bar = (x0, x1, y0, y1, col = c, li = light) =>
          this.piece(
            KIND.plain,
            [x0, y1, zz, x1, y1, zz, x1, y0, zz, x0, y0, zz],
            [0, 0, 1, 1],
            col,
            1,
            li,
            -gone,
            0.6,
          );
        bar(-l - t, -l + t / 2, 0, top);
        bar(l - t / 2, l + t, 0, top);
        bar(-l - t, l + t, top, top + 0.15);
        if (c === color) {
          bar(-l - 0.035, -l, 0, top, WHITE, 1);
          bar(l, l + 0.035, 0, top, WHITE, 1);
          bar(-l, l, top + 0.055, top + 0.09, WHITE, 1);
        }
      }
    }
  }
  ground() {
    const full = [0, 0, 1, 1];
    this.lie(KIND.walk, full, -4, -1.12, 0.3, END, 0, WHITE, 1, 0, 0, 1);
    this.lie(KIND.walk, full, 1.12, 4, 0.3, END, 0, WHITE, 1, 0, 0, 1);
    this.lie(KIND.road, full, -1.05, 1.05, 0.3, END, 0, WHITE, 1, 0, 0, 1);
    this.lie(
      KIND.curb,
      [0, 0, 0, 1],
      -1.13,
      -1.04,
      0.3,
      END,
      0.02,
      WHITE,
      1,
      0,
      0,
      1,
    );
    this.lie(
      KIND.curb,
      [1, 0, 1, 1],
      1.04,
      1.13,
      0.3,
      END,
      0.02,
      WHITE,
      1,
      0,
      0,
      1,
    );
  }
  // pose: 0-23 a picture of the giant, near: 0-1 how far it has come in.
  giant({ pose, near, from, jump, zoom, flash, at = 0.5, foot, tint }) {
    const { width, horizon, unit, high } = this.view;
    const z = 4.7,
      y = foot ?? horizon + (high * unit) / z;
    const w = 160 * zoom,
      h = 176 * zoom;
    const x = width * at - w / 2 + (1 - near) * from * (width / 2 + w);
    const [sx, sy] = this.art.at.giant,
      c = pose % 8,
      r = pose >> 3;
    const uv = [
      sx + 160 * c,
      sy + 176 * r,
      sx + 160 * (c + 1),
      sy + 176 * (r + 1),
    ];
    const top = y - h + 3 * zoom - jump - (1 - near) * h * 0.35;
    this.body = { x: x + w / 2, top, w, h, z };
    this.flat(
      KIND.kit,
      uv,
      Math.round(x),
      Math.round(top),
      w,
      h,
      z,
      tint ?? WHITE,
      1,
      0,
      flash,
      0,
    );
  }
  power({ hype, hot, now, burst }) {
    if (!this.body || hype <= 0.01) return;
    const { x, top, w, h, z } = this.body,
      color = rgb(hot);
    const t = (now / 1000) % 1000;
    const r = h * (1.25 + 0.5 * burst);
    this.flat(
      KIND.rays,
      [-1, -1, 1, 1],
      x - r,
      top + h * 0.45 - r,
      2 * r,
      2 * r,
      z + 0.4,
      color,
      0.42 * hype,
      0.5,
      t,
    );
    const fw = w * 1.34,
      fh = h * 1.5;
    this.flat(
      KIND.fire,
      [-1, 0, 1, 1],
      x - fw / 2,
      top + h * 1.03 - fh,
      fw,
      fh,
      z + 0.1,
      color,
      hype,
      1,
      t,
    );
  }

  // ------------------------------------------------------------ The game
  film(film, k) {
    const [x, y, w, h] = film.place.map((v) => v * k);
    const from = Math.max(y, film.fade[0] * k),
      to = Math.min(y + h, film.fade[3] * k);
    if (to <= from) return;
    const uv = [
      film.flip ? 1 : 0,
      (from - y) / h,
      film.flip ? 0 : 1,
      (to - y) / h,
    ];
    this.flat(
      KIND.film,
      uv,
      x,
      from,
      w,
      to - from,
      0.5,
      WHITE,
      film.strength,
      0,
      0,
      0,
    );
  }
  frame(lane, color, { near, fill, flash }) {
    const x = lane ? 0.5 : -0.5,
      z0 = 1 - LONG / 2,
      z1 = 1 + LONG / 2;
    const w = TILE + 0.025,
      t = 0.032 + 0.02 * near,
      full = [0, 0, 1, 1];
    this.lie(
      KIND.plain,
      full,
      x - w,
      x + w,
      z0,
      z1,
      0.004,
      color,
      0.16 + 0.24 * near + 0.5 * fill,
      0.2 + 0.5 * fill,
      0.75 * flash,
    );
    const line = (x0, x1, za, zb, c, a, l) =>
      this.lie(KIND.plain, full, x0, x1, za, zb, 0.006, c, a, l, flash);
    for (const [o, c, l] of [
      [t, color, 1],
      [t * 0.28, WHITE, 1],
    ]) {
      const s = o === t ? 0 : t * 0.36;
      line(x - w - t + s, x - w - t + s + o, z0 - t + s, z1 + t - s, c, 1, l);
      line(x + w + t - s - o, x + w + t - s, z0 - t + s, z1 + t - s, c, 1, l);
      line(x - w - t + s, x + w + t - s, z0 - t + s, z0 - t + s + o, c, 1, l);
      line(x - w - t + s, x + w + t - s, z1 + t - s - o, z1 + t - s, c, 1, l);
    }
  }
  tile(lane, z, { high = 0.13, tint = WHITE, alpha = 1, flash = 0 }) {
    const name = lane ? "right" : "left",
      x = lane ? 0.5 : -0.5;
    const x0 = x - TILE,
      x1 = x + TILE,
      z0 = z - LONG / 2,
      z1 = z + LONG / 2;
    // Shadow, side to the middle of the road, front and top.
    this.lie(
      KIND.plain,
      [0, 0, 1, 1],
      x0 - 0.02,
      x1 + 0.02,
      z0 - 0.03,
      z1 + 0.02,
      0.003,
      [0.03, 0.01, 0.1],
      0.5 * alpha,
      0,
    );
    const xi = lane ? x0 : x1,
      side = this.picture("side-" + name);
    this.piece(
      KIND.kit,
      lane
        ? [xi, high, z1, xi, high, z0, xi, 0, z0, xi, 0, z1]
        : [xi, high, z0, xi, high, z1, xi, 0, z1, xi, 0, z0],
      side,
      tint,
      alpha,
      0,
      flash,
      0,
    );
    this.piece(
      KIND.kit,
      [x0, high, z0, x1, high, z0, x1, 0, z0, x0, 0, z0],
      this.picture("front-" + name),
      tint,
      alpha,
      0,
      flash,
      0,
    );
    this.lie(
      KIND.kit,
      this.picture("top-" + name),
      x0,
      x1,
      z0,
      z1,
      high,
      tint,
      alpha,
      0,
      flash,
    );
  }
  strip(lane, z0, z1, { tint = WHITE, alpha = 1, flash = 0 }) {
    const x = lane ? 0.5 : -0.5,
      w = TILE * 0.86;
    this.lie(
      KIND.kit,
      this.picture("hold-" + (lane ? "right" : "left")),
      x - w,
      x + w,
      Math.max(0.3, z0),
      z1,
      0.03,
      tint,
      alpha,
      0.25,
      flash,
    );
  }
  join(z, alpha) {
    const y = 0.07;
    this.piece(
      KIND.kit,
      [
        -0.1,
        y + 0.06,
        z,
        0.1,
        y + 0.06,
        z,
        0.1,
        y - 0.06,
        z,
        -0.1,
        y - 0.06,
        z,
      ],
      this.picture("pair"),
      WHITE,
      alpha,
      1,
      0,
      0,
    );
  }
  // Light, a ring and little squares where a foot came down well.
  splash(hit, color, now) {
    const age = (now - hit.now) / 620;
    if (age < 0 || age > 1) return;
    const x = hit.lane ? 0.5 : -0.5,
      k = hit.strength,
      fade = 1 - age;
    const s = 0.34 + 0.3 * smooth(0, 0.8, age),
      d = s * 0.62;
    this.lie(
      KIND.ring,
      [-1, -1, 1, 1],
      x - s,
      x + s,
      1 - d * 0.7,
      1 + d * 1.3,
      0.02,
      color,
      0.8 * k * fade * fade,
      1,
      age,
    );
    this.lie(
      KIND.dot,
      [-1, -1, 1, 1],
      x - 0.7,
      x + 0.7,
      0.62,
      1.6,
      0.02,
      color,
      0.9 * k * fade * fade,
      1,
    );
    const up = 1.5 * smooth(0, 0.3, age);
    this.piece(
      KIND.dot,
      [x - 0.44, up, 1, x + 0.44, up, 1, x + 0.44, -up, 1, x - 0.44, -up, 1],
      [-1, -1, 1, 1],
      color,
      0.7 * k * fade * fade,
      1,
      0,
      0,
    );
    const n = Math.round(20 * k),
      t = age * 0.62;
    for (let i = 0; i < n; i++) {
      const a = chance(hit.seed, i),
        b = chance(hit.seed, i + 50),
        c = chance(hit.seed, i + 90);
      const px = x + (a - 0.5) * (0.7 + 2.6 * t),
        py = 0.06 + (1.5 + 2.2 * b) * t - 5 * t * t;
      if (py < 0) continue;
      const pz = 1 + (c - 0.5) * 1.1 * (0.3 + t * 2),
        r = 0.018 + 0.026 * c;
      this.piece(
        KIND.plain,
        [
          px - r,
          py + r,
          pz,
          px + r,
          py + r,
          pz,
          px + r,
          py - r,
          pz,
          px - r,
          py - r,
          pz,
        ],
        [0, 0, 1, 1],
        i % 3 ? color : WHITE,
        fade > 0.25 ? 1 : 4 * fade,
        1,
        0,
        0,
      );
    }
  }
  // Snow, petals, embers: whatever floats around in this place.
  air({ world, scroll, now, hype }) {
    const kind = world.air;
    if (kind === "none") return;
    const t = now / 1000,
      count = kind === "star" ? 18 : 42;
    const rise = { ember: 0.55, star: 0.02, dust: 0.04 }[kind] ?? -0.42;
    for (let i = 0; i < count; i++) {
      const a = chance(i, 1),
        b = chance(i, 2),
        c = chance(i, 3);
      const z = 0.6 + ((((c * 7 - scroll * 0.9) % 7) + 7) % 7);
      const y = (((b * 3 + rise * t * (0.6 + a)) % 3) + 3) % 3;
      const x = (a - 0.5) * 4.4 + 0.12 * Math.sin(t * 1.7 + 9 * b);
      const r = kind === "petal" ? 0.032 : 0.014 + 0.012 * c;
      const color = {
        snow: WHITE,
        petal: [1, 0.72, 0.86],
        dust: [1, 0.8, 0.55],
        star: [0.7, 0.95, 1],
        ember: [1, 0.55 + 0.3 * c, 0.15],
        confetti: rgb(world.arches[i % 3]),
      }[kind];
      const light = { ember: 1, star: 1, confetti: 0.6 }[kind] ?? 0.1;
      const turn =
        kind === "petal" || kind === "confetti"
          ? Math.abs(Math.sin(t * 3 + 7 * a)) * 0.8 + 0.2
          : 1;
      this.piece(
        KIND.plain,
        [
          x - r,
          y + r * turn,
          z,
          x + r,
          y + r * turn,
          z,
          x + r,
          y - r * turn,
          z,
          x - r,
          y - r * turn,
          z,
        ],
        [0, 0, 1, 1],
        color,
        smooth(0.6, 1.1, z) * smooth(7.6, 6, z) * 0.9,
        light,
        0,
        0,
      );
    }
  }
  sneaker(index, x, y, scale, flip, tint = WHITE, flash = 0) {
    const u = 64 * index,
      uv = flip ? [u + 64, 0, u, 96] : [u, 0, u + 64, 96];
    this.flat(
      KIND.wear,
      uv,
      x - 32 * scale,
      y,
      64 * scale,
      96 * scale,
      0.45,
      tint,
      1,
      0,
      flash,
    );
  }
  shown(index, x, y, scale, tint = WHITE) {
    const u = 128 * (index % 6),
      v = 96 * (1 + Math.floor(index / 6));
    this.flat(
      KIND.wear,
      [u, v, u + 128, v + 96],
      x - 64 * scale,
      y,
      128 * scale,
      96 * scale,
      0.45,
      tint,
      1,
      0,
      0,
    );
  }
  shade(x, y, w, h, color, alpha) {
    this.flat(KIND.plain, [0, 0, 1, 1], x, y, w, h, 0.5, color, alpha, 0, 0);
  }
}
