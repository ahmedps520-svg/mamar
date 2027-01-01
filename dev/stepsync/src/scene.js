// The street and everything that happens on it. The words on top of it are
// ordinary HTML.
import { Paint } from "./paint.js";
import { Street, KIND, FAR, TILE, LONG, smooth, rgb } from "./street.js";
import { findWorld, LEFT, RIGHT } from "./worlds.js";
import { shoes } from "./shoes.js";

const pictures = import.meta.glob("./art/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});
const maps = import.meta.glob("./art/*.json", {
  eager: true,
  import: "default",
});
const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
const inks = [rgb(LEFT), rgb(RIGHT)];
// Where the horizon is on every page, and how fast the street goes by.
const SHOTS = {
  home: { horizon: 0.44, speed: 0.9, giant: 1, dim: 0 },
  play: { horizon: 0.335, speed: 0, giant: 1, dim: 0 },
  check: { horizon: 0.335, speed: 0.25, giant: 0, dim: 0.35 },
  shoes: { horizon: 0.36, speed: 0.5, giant: 0, dim: 0.12 },
  results: { horizon: 0.36, speed: 0.6, giant: 1, dim: 0 },
  plain: { horizon: 0.3, speed: 0.4, giant: 0, dim: 0.5 },
};

// Where things are during a song, in points.
export function layout(width, height) {
  const column = Math.min(width, 460, height * 0.6);
  const unit = column * 0.405;
  const horizon = height * 0.335,
    dock = height * 0.655;
  const high = (dock - horizon) / unit;
  const y = (z) => horizon + (high * unit) / z;
  return {
    column,
    unit,
    horizon,
    high,
    dock, // the middle of a tile on its beat
    lanes: [width / 2 - unit / 2, width / 2 + unit / 2],
    half: TILE * unit,
    frame: { top: y(1 + LONG / 2), bottom: y(1 - LONG / 2) },
  };
}

export class Scene {
  constructor(canvas) {
    this.paint = new Paint(canvas);
    this.street = new Street();
    this.canvas = canvas;
    this.shot = "home";
    this.shown = Object.fromEntries(
      Object.keys(SHOTS).map((s) => [s, +(s === "home")]),
    );
    this.calm = matchMedia("(prefers-reduced-motion: reduce)");
    this.ride = 0; // how far the street has gone by
    this.hype = this.burst = this.near = 0;
    this.danger = 0; // 1 is the moment before the energy is gone
    this.angry = false;
    this.sore = false; // after a lost song, on the results
    this.shut = 0; // 1 leaves only the giant's face, 2 is closed
    this.veil = 1;
    this.images = {};
    this.load("wear");
    this.clear();
  }
  load(name) {
    if (this.images[name]) return;
    const image = (this.images[name] = new Image());
    image.onload = () => this.paint.sheet(name, image);
    image.onerror = () => delete this.images[name];
    image.src = pictures[`./art/${name}.png`];
  }
  clear() {
    this.hits = [];
    this.last = [null, null];
    this.near = this.hype = this.burst = this.danger = 0;
    this.angry = false;
  }
  // A foot came down. `at` is where, for the camera check.
  stamp(lane, now, strength = 1, at = null) {
    const hit = { lane, now, strength, at, seed: Math.round(now) % 9973 };
    if (strength > 0) this.last[lane] = hit;
    this.hits.push(hit);
    if (this.hits.length > 12) this.hits.shift();
  }
  // Fades to the dark and back when the song moves to another place.
  travel(id, dt) {
    this.load(id);
    this.id ??= id;
    const ready = this.paint.sheets[id] && this.paint.sheets.wear;
    if (this.id !== id || !ready) {
      this.veil = Math.min(1.01, this.veil + dt / 170);
      if (this.veil > 1 && ready) this.id = id;
    } else this.veil = Math.max(0, this.veil - dt / 320);
    return findWorld(this.id);
  }
  draw(now, state) {
    const width = this.canvas.parentElement.clientWidth,
      height = innerHeight;
    if (!width || !height) return;
    const dt = clamp(now - (this.before ?? now), 0, 60);
    this.before = now;
    const { paint, street } = this;
    const low = paint.size(width, height),
      k = low.zoom; // pixels of the game in one point
    const world = this.travel(state.world, dt);
    const place = (this.place = layout(width, height));
    let sum = 0;
    const mix = { horizon: 0, speed: 0, giant: 0, dim: 0 };
    for (const s in SHOTS) {
      const goal = +(s === this.shot);
      this.shown[s] = clamp(this.shown[s] + (goal ? dt : -dt) / 300);
      const w = smooth(0, 1, this.shown[s]);
      sum += w;
      for (const key in mix) mix[key] += w * SHOTS[s][key];
    }
    for (const key in mix) mix[key] /= sum || 1;
    const ease = (s) => smooth(0, 1, this.shown[s]);

    // The music moves everything.
    const { phase = 0, index = 0, mood = "verse", round, elapsed = 0 } = state;
    const calm = this.calm.matches;
    const pulse = calm ? 0.3 : Math.exp(-3.2 * phase);
    const peak =
      mood === "peak" &&
      (state.moving || state.lively || this.shot === "results");
    if (peak && this.hype < 0.1 && !this.peaking) this.burst = 1;
    this.peaking = peak;
    this.hype += ((peak ? 1 : 0) - this.hype) * (1 - Math.exp(-dt / 260));
    this.burst *= Math.exp(-dt / 320);
    const play = ease("play");
    // The less energy is left, the angrier the giant.
    const risk =
      this.shot === "play" && round ? smooth(0.5, 0.06, round.energy) : 0;
    this.danger += (risk - this.danger) * (1 - Math.exp(-dt / 220));
    this.angry = this.danger > (this.angry ? 0.25 : 0.42);
    const closing = this.shot === "play" && round?.failed ? 1 : 0;
    const passed = dt / (closing ? 1000 : 420);
    this.shut = closing
      ? Math.min(1, this.shut + passed)
      : Math.max(0, this.shut - passed);
    const pace = (FAR - 1) / (round?.travel ?? 1800);
    if (calm) mix.speed *= 0.3;
    this.ride +=
      dt * ((state.moving && play > 0.5 ? pace : 0) + (mix.speed * 1.5) / 1000);
    const bump =
      (0.008 + 0.014 * this.hype) * pulse * (calm ? 0 : 1) + 0.05 * this.burst;
    const view = {
      width: low.width,
      height: low.height,
      horizon: Math.round(height * mix.horizon * k),
      unit: place.unit * k * (1 + bump),
      high: place.high,
    };

    street.start();
    street.look(view, maps[`./art/${world.id}.json`]);
    const scene = {
      world,
      now,
      scroll: this.ride,
      pulse,
      calm,
      hype: this.hype,
    };
    street.group("sky");
    street.sky(scene);
    street.group("solid");
    street.town(scene);
    street.arches(scene);
    const goal =
      mix.giant > 0.5 &&
      (this.shot !== "play" || !round || mood !== "intro" || elapsed > 6500);
    this.near = clamp(
      this.near + ((goal ? 1 : -1) * dt) / (this.shot === "play" ? 1100 : 500),
    );
    street.body = null;
    if (this.near > 0) {
      const t = 1 - (1 - this.near) ** 3;
      const dance = this.dance(state, index, phase, calm);
      // It fits between the far end of the road and the words at the top.
      const over = { home: 118, play: 124 }[this.shot] ?? 40;
      const ground = view.horizon + (view.high * view.unit) / 4.7,
        room = ground - over * k;
      let zoom = clamp(Math.min(room / 176, low.width / 160), 0.5, 1.5);
      if (Math.abs(zoom - 1) < 0.09) zoom = 1;
      const closer = 0.24 * this.danger * zoom;
      const rage = calm ? 0 : this.danger;
      street.giant({
        ...dance,
        pose: this.angry ? 16 + (dance.pose % 8) : dance.pose,
        at: 0.5 + 0.008 * rage * rage * Math.sin(now / 17),
        zoom: zoom + closer, // it comes closer
        foot: ground + 176 * closer,
        near: t,
        from: world.index % 2 ? -1 : 1,
        flash: Math.max(0.7 * this.burst, (1 - t) * 0.3),
        tint: [1, 1 - 0.3 * this.danger, 1 - 0.3 * this.danger],
      });
    }
    street.group("ground");
    street.ground();
    street.group("light");
    street.power({
      hype: this.angry ? Math.max(this.hype, this.danger) : this.hype,
      hot: this.angry ? "#ff1f2e" : world.hot,
      now,
      burst: this.burst,
    });
    street.air(scene);

    // The game itself.
    let film = null,
      middle = width / 2;
    street.group("game");
    if (state.film && play + ease("check") > 0) {
      film = this.frame(state.film, width, height, place, ease, state.low);
      middle = film.place[0] + state.film.divider * film.place[2];
      this.line = middle;
      if (this.shot === "check") {
        const [x, y, w] = film.place,
          b = film.fade[3] - y;
        for (const [o, c] of [
          [7, [0.06, 0.03, 0.14]],
          [4, [1, 1, 1]],
        ])
          street.shade(
            (x - o) * k,
            (y - o) * k,
            (w + 2 * o) * k,
            (b + 2 * o) * k,
            c,
            ease("check"),
          );
      }
      street.film(film, k);
    }
    this.film = film;
    if (film && ease("check") > 0) this.check(now, ease("check"), middle, k);
    if (play > 0) this.play(now, state, play, place, k);
    street.group("front");
    if (play > 0 && !state.camera) {
      const shoe = Math.max(
        0,
        shoes.findIndex((s) => s.id === state.shoe),
      );
      const s = (place.half * 1.18 * k) / 64,
        step = (place.frame.bottom - place.frame.top) * 0.62 * k;
      place.lanes.forEach((x, lane) => {
        const hit = this.last[lane];
        const fresh = hit ? smooth(230, 60, now - hit.now) : 0;
        const up = Math.max(clamp(state.lifts?.[lane] ?? 0), fresh);
        const y =
          (place.frame.bottom + 4) * k -
          step * up +
          (1 - play) * 160 * k +
          Math.sin(now / 420 + lane * 2) * 1.2;
        street.sneaker(
          shoe,
          x * k,
          y,
          s * (1 + 0.05 * up),
          !lane,
          [1, 1, 1],
          0.25 * fresh,
        );
      });
    }
    if (ease("shoes") > 0) {
      const shoe = Math.max(
        0,
        shoes.findIndex((s) => s.id === state.shoe),
      );
      const a = ease("shoes"),
        s = Math.min((width * 0.84) / 128, (height * 0.3) / 96);
      const y = height * 0.13 + Math.sin(now / 620) * 5;
      const shade = state.locked ? [0.16, 0.12, 0.3] : [1, 1, 1];
      street.shown(
        shoe,
        (width / 2 + (1 - a) * width) * k,
        y * k,
        s * k,
        shade,
      );
    }
    const fade = film
      ? this.shot === "check"
        ? [film.place[1] * k - 2, film.place[1] * k - 1]
        : [film.fade[0] * k, film.fade[1] * k]
      : null;
    paint.draw(street, {
      view,
      world,
      sheet: world.id,
      film,
      scroll: this.ride,
      pulse,
      glow: film?.glow,
      middle: middle * k,
      fade,
      veil: this.veil,
      dim: mix.dim * (this.shot === "check" ? 0 : 1),
      rage: this.danger * (0.72 + 0.28 * pulse),
      hole: this.hole(low),
      left: inks[0],
      right: inks[1],
    });
  }
  // What is left to see while the picture closes: a circle around the face.
  hole({ width, height }) {
    if (this.shut <= 0) return null;
    const { body } = this.street;
    const x = body ? body.x : width / 2,
      y = body ? body.top + body.h * 0.27 : height * 0.3;
    const small = body ? body.h * 0.3 : width * 0.2,
      all = Math.hypot(width, height);
    return [x, y, all + (small - all) * (1 - (1 - this.shut) ** 2.4)];
  }
  // The giant shows the next step. Without a song it just dances.
  dance({ round, elapsed }, index, phase, calm) {
    if (calm) return { pose: 0, jump: 0 };
    const free = {
      pose:
        Math.floor(phase * 4) +
        (index % 2) * 4 +
        (this.shot === "results" && this.sore
          ? 16
          : this.hype > 0.5 || this.shot === "results"
            ? 8
            : 0),
      jump: 0,
    };
    if (!round || round.failed || this.shot !== "play") return free;
    const next = round.notes.find((n) => n.at > elapsed - 70);
    const gap = next ? next.at - elapsed : 1e9;
    if (gap > 420) return free;
    if (next.pair) {
      const t = clamp(1 - gap / 340);
      return { pose: 8 + (gap < 30 ? 0 : 4), jump: 46 * Math.sin(Math.PI * t) };
    }
    const step =
      gap > 300 ? 0 : gap > 210 ? 1 : gap > 90 ? 2 : gap > 20 ? 3 : 0;
    return {
      pose: (next.lane && step ? step + 4 : step) + (this.hype > 0.5 ? 8 : 0),
      jump: 0,
    };
  }
  // Where the camera picture is on the screen.
  frame(film, width, height, place, ease, low = height - 210) {
    const play = this.shot === "check" ? 0 : ease("play");
    if (film.fresh) {
      const { data } = film.mean;
      let sum = 0;
      for (let i = 0; i < data.length; i += 7) sum += data[i];
      const mean = (sum * 7) / data.length / 255;
      this.light = clamp(0.46 / Math.max(0.05, mean), 0.75, 2.1);
    }
    const cover = Math.max(width * 1.2, Math.min(height * 0.62, 560));
    const top = 80;
    const box = Math.min(width - 48, (low - top - 26) * film.ratio, 460);
    const wide = box + (cover - box) * play,
      tall = wide / film.ratio;
    const slack = (cover - width) / 2;
    const x = clamp(width / 2 - film.divider * cover, -slack * 2, 0);
    const y = clamp(
      place.dock + 14 - (film.focus * cover) / film.ratio,
      height - cover / film.ratio - 10,
      height - cover / film.ratio + 130,
    );
    const at = (a, b) => a + (b - a) * play;
    const spot = [at((width - box) / 2, x), at(top, y), wide, tall];
    return {
      ...film,
      light: this.light ?? 1,
      strength: Math.max(ease("play"), ease("check")),
      place: spot,
      fade: [
        at(spot[1], place.frame.top - 96),
        at(spot[1] + 1, place.frame.top - 6),
        0,
        at(spot[1] + tall, height),
      ],
    };
  }
  onScreen({ x, y }) {
    const [left, top, w, h] = this.film.place;
    return [left + x * w, top + y * h];
  }
  check(now, alpha, middle, k) {
    if (!this.film) return;
    const [, top, , tall] = this.film.place,
      { street } = this;
    const y = top + tall / 2;
    // The line between the feet, with a grip to drag it.
    street.shade(
      (middle - 1.5) * k,
      top * k,
      3 * k,
      tall * k,
      [1, 1, 1],
      alpha * 0.9,
    );
    street.shade(
      (middle - 13) * k,
      (y - 24) * k,
      26 * k,
      48 * k,
      [0.06, 0.03, 0.14],
      alpha,
    );
    street.shade(
      (middle - 9) * k,
      (y - 20) * k,
      18 * k,
      40 * k,
      [1, 0.82, 0.25],
      alpha,
    );
    for (const p of this.hits) {
      const age = (now - p.now) / 800;
      if (!p.at || age > 1) continue;
      const [x, yy] = this.onScreen(p.at),
        r = (26 + 46 * age) * k;
      for (const [kind, a] of [
        [KIND.ring, 1 - age],
        [KIND.dot, 0.9 * (1 - age)],
      ])
        street.flat(
          kind,
          [-1, -1, 1, 1],
          x * k - r,
          yy * k - r,
          2 * r,
          2 * r,
          0.5,
          inks[p.lane],
          alpha * a,
          0.8,
          age,
        );
    }
  }
  play(now, state, alpha, place, k) {
    const { street } = this;
    const { round, elapsed, camera } = state;
    const travel = round?.travel ?? 1800,
      pace = (FAR - 1) / travel;
    const near = [0, 0],
      held = [0, 0];
    const notes = [];
    for (const n of round?.notes ?? []) {
      const gap = n.at - elapsed;
      if (gap > travel) break;
      const end = gap + n.hold;
      if (n.done && n.hit) continue;
      if (end < -420) continue;
      if (n.active) held[n.lane] = 1;
      else if (!n.done && gap > -200)
        near[n.lane] = Math.max(near[n.lane], clamp(1 - Math.abs(gap) / 380));
      notes.push(n);
    }
    for (const lane of [0, 1]) {
      const hit = this.last[lane],
        age = hit ? now - hit.now : 1e9;
      street.frame(lane, inks[lane], {
        near: near[lane],
        fill: held[lane] ? 0.8 : 0,
        flash:
          Math.max(
            (hit?.strength ?? 0) * smooth(260, 30, age),
            held[lane] * (0.25 + 0.2 * Math.sin(now / 50)),
          ) * alpha,
      });
    }
    for (const n of notes.reverse()) {
      const gap = n.at - elapsed,
        late = n.done && !n.hit;
      const z = n.active ? 1 : 1 + gap * pace,
        tail = 1 + (gap + n.hold) * pace;
      const shade = late
        ? { tint: [0.4, 0.36, 0.5], alpha: 0.75 * smooth(0.45, 0.8, z) }
        : { alpha: smooth(FAR, FAR - 0.45, z) * alpha };
      if (n.hold)
        street.strip(n.lane, z, Math.min(tail, FAR), {
          ...shade,
          flash: n.active ? 0.15 + 0.1 * Math.sin(now / 45) : 0,
        });
      if (z < 0.42) continue;
      if (n.pair && !n.lane && !late)
        street.join(z - LONG / 2 + 0.01, shade.alpha);
      street.tile(n.lane, z, {
        ...shade,
        high: n.active ? 0.05 : 0.13,
        flash: n.active ? 0.22 + 0.1 * Math.sin(now / 45) : 0,
      });
    }
    street.group("spark");
    for (const hit of this.hits)
      if (hit.strength && !hit.at) street.splash(hit, inks[hit.lane], now);
  }
}
