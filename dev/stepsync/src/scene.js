// Everything that moves: the floor, the tiles, the feet and their prints.
// The words on top of it are ordinary HTML.
import { Print, KIND } from "./print.js";
import { worlds, findWorld, rgb, INK } from "./worlds.js";

const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const ink = rgb(INK);
const SHOTS = ["home", "play", "check", "shoes", "mine", "results", "plain"];

// Where things are during a song, in points.
export function layout(width, height, inset = { top: 0, bottom: 0 }) {
  const column = Math.min(width, 460),
    left = (width - column) / 2;
  const w = (column - 46) / 2;
  const k = clamp(height / 844, 0.6, 1.2);
  const tall = clamp(height * 0.225, 128, 210);
  const top = height - Math.max(inset.bottom * 0.6, 0) - 88 * k - tall;
  const thick = 58 * clamp(k, 0.8, 1.1);
  return {
    column,
    lanes: [left + 18 + w / 2, left + 28 + w * 1.5], // the middle of each
    half: w / 2,
    thick, // how long a tile is
    dock: top + thick / 2, // the middle of a tile on its beat
    frame: { top, tall },
    start: inset.top + 56, // tiles fade in below this line
  };
}

export class Scene {
  constructor(canvas) {
    this.print = new Print(canvas);
    this.canvas = canvas;
    this.shot = "home";
    this.shown = Object.fromEntries(SHOTS.map((s) => [s, +(s === "home")]));
    this.look = null;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)");
    this.inset = { top: 0, bottom: 0 };
    this.clear();
  }
  clear() {
    this.prints = []; // on the floor during a song
    this.hits = [null, null];
    this.scroll = 0;
  }
  // A foot came down. `at` is where, for the camera check.
  stamp(lane, now, strength = 1, at = null) {
    if (strength > 0) this.hits[lane] = { now, strength };
    this.prints.push({ lane, now, scroll: this.scroll, strength, at });
    if (this.prints.length > 24) this.prints.shift();
  }
  // The colors glide from one floor to the next.
  dye(world, dt) {
    const goal = findWorld(world);
    const next = {
      paper: rgb(goal.paper),
      left: rgb(goal.left),
      right: rgb(goal.right),
    };
    if (!this.look) this.look = { ...next, world, tone: 1 };
    const t = 1 - Math.exp(-dt / 160);
    for (const k of ["paper", "left", "right"])
      this.look[k] = this.look[k].map((v, i) => v + (next[k][i] - v) * t);
    if (this.look.world !== world) {
      this.look.tone -= dt / 160;
      if (this.look.tone <= 0) Object.assign(this.look, { world, tone: 0 });
    } else this.look.tone = Math.min(1, this.look.tone + dt / 260);
  }
  draw(now, state) {
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight;
    if (!width || !height) return;
    const dt = clamp(now - (this.before ?? now), 0, 60);
    this.before = now;
    const { print } = this;
    print.begin(width, height, Math.min(3, Math.max(1, devicePixelRatio || 1)));
    this.dye(state.world, dt);
    for (const s of SHOTS) {
      const goal = +(s === this.shot);
      this.shown[s] = clamp(this.shown[s] + (goal ? dt : -dt) / 260);
    }
    const ease = (s) => smooth(0, 1, this.shown[s]);
    const place = layout(width, height, this.inset);
    this.place = place;
    const inks = [this.look.left, this.look.right];
    let film = null,
      middle = width / 2;
    if (state.film && ease("play") + ease("check") > 0) {
      film = this.frame(state.film, width, height, place, ease, state.low);
      middle = film.place[0] + state.film.divider * film.place[2];
      this.line = middle;
    }
    this.film = film;
    if (ease("home") > 0) this.home(now, dt, state, ease("home"), inks);
    if (ease("check") > 0)
      this.check(now, ease("check"), inks, middle, state.low);
    if (ease("play") > 0) this.play(now, dt, state, ease("play"), inks, place);
    if (ease("shoes") > 0) this.shoes(now, state, ease("shoes"), inks);
    if (ease("mine") > 0) this.mine(state, ease("mine"), inks);
    if (ease("results") > 0) this.results(state, ease("results"), inks);
    const floor = worlds.findIndex((w) => w.id === this.look.world);
    print.end({
      paper: this.look.paper,
      ink,
      left: this.look.left,
      right: this.look.right,
      pattern: floor,
      tone:
        0.11 *
        this.look.tone *
        Math.max(ease("play") * (film ? 0.35 : 1), ease("home") * 0.7),
      scroll: this.scroll,
      middle,
      film,
    });
  }
  sole(name) {
    return this.print.picture("sole-" + name);
  }
  // A walk down the page, one step every other beat.
  home(now, dt, state, alpha, inks) {
    const { width, height } = this.print;
    const { shoe, bpm } = state;
    const unit = clamp(Math.min(width / 390, (height - 250) / 594), 0.5, 1.5);
    const stride = 178 * unit,
      beat = 60000 / (bpm || 120);
    const pace = this.calm.matches ? 0 : stride / (4 * beat);
    this.scroll += pace * dt;
    const low = state.low ?? height - 270;
    const layer = this.sole(shoe);
    const first = 250 * unit;
    const newest = Math.floor(this.scroll / stride);
    for (let n = newest; n > newest - 5; n--) {
      const lane = ((n % 2) + 2) % 2;
      const gone = this.scroll - n * stride;
      const landed = pace ? smooth(0, 130 * pace, gone) : 1;
      const size = 56 * unit * (1 + 0.1 * (1 - landed));
      this.print.add(
        KIND.sole,
        width / 2 + (lane ? 75 : -75) * unit,
        first + gone,
        size,
        size * 2.6,
        inks[lane],
        alpha * landed * (0.97 - 0.07 * (gone / stride)),
        { turn: (lane ? 8 : -9) * 0.01745, extra: lane, layer, low },
      );
    }
  }
  // Puts the camera picture on the screen.
  frame(film, width, height, place, ease, low = height - 210) {
    const play = ease("play");
    // While playing, the line between the feet sits in the middle and the toes
    // where the tiles arrive.
    const cover = Math.max(width * 1.2, Math.min(height * 0.62, 560));
    const wide = cover,
      tall = cover / film.ratio;
    // For the check it sits between the buttons and the words below.
    const still = [
      (width - wide) / 2,
      Math.min(40, (low + 30 - tall) / 2 + 20),
    ];
    const slack = (wide - width) / 2;
    const x = clamp(width / 2 - film.divider * wide, -slack * 2, 0);
    const toes = place.dock + 26 - film.focus * tall;
    const y = clamp(toes, height - tall - 20, height - tall + 130);
    const at = (i, goal) => still[i] + (goal - still[i]) * play;
    return {
      ...film,
      strength: Math.max(play, ease("check")),
      place: [at(0, x), at(1, y), wide, tall],
      fade: [
        place.start + 10 * play,
        place.start + 30 + 120 * play,
        low - 34 + (height + 40 - low) * play,
        low + 2 + (height + 40 - low) * play,
      ],
    };
  }
  onScreen({ x, y }) {
    const [left, top, w, h] = this.film.place;
    return [left + x * w, top + y * h];
  }
  check(now, alpha, inks, middle, low = this.print.height - 210) {
    if (!this.film) return;
    const [, top, , tall] = this.film.place;
    const { print } = this;
    // The line between the feet, with a grip to drag it.
    const from = Math.max(top, this.place.start + 16),
      to = Math.min(top + tall, low - 22);
    const y = from + (to - from) * 0.5;
    print.add(
      KIND.box,
      middle,
      (from + to) / 2,
      1.5,
      (to - from) / 2,
      ink,
      alpha,
    );
    print.add(KIND.box, middle, y, 9, 22, ink, alpha, { radius: 5 });
    for (const p of this.prints) {
      if (!p.at) continue;
      const age = (now - p.now) / 900;
      if (age > 1) continue;
      const [x, yy] = this.onScreen(p.at);
      const size = 30 * (1 + 0.25 * smooth(0.12, 0, age));
      print.add(
        KIND.sole,
        x,
        yy,
        size,
        size * 2.6,
        inks[p.lane],
        alpha * smooth(1, 0.5, age),
        {
          extra: p.lane,
          layer: this.sole(this.shoe),
          turn: p.lane ? 0.1 : -0.1,
        },
      );
    }
  }
  play(now, dt, state, alpha, inks, place) {
    const { print } = this;
    const { round, elapsed, lifts, shoe, camera } = state;
    const { half, thick, dock, frame, lanes, start } = place;
    const travel = round?.travel ?? 1800;
    const reach = dock + thick;
    const speed = reach / travel; // points per ms
    if (state.moving) this.scroll += speed * dt;
    const seen = (y) => alpha * smooth(start, start + 70, y);

    // Prints that were left on the floor.
    const layer = this.sole(shoe);
    const size = Math.min(half * 0.62, frame.tall * 0.27);
    const foot = frame.top + frame.tall * 0.56;
    const shoeHalf = Math.min(half * 1.32, frame.tall * 0.6);
    // They show up from under the shoe, or below the frame with a camera.
    const under = camera ? frame.top + frame.tall + 2 : foot + shoeHalf - 8;
    for (const p of this.prints) {
      if (p.at || !p.strength) continue;
      const y = foot + (this.scroll - p.scroll);
      const fresh = smooth(140, 0, now - p.now);
      const s = size * (1 + 0.06 * fresh);
      print.add(
        KIND.sole,
        lanes[p.lane],
        y,
        s,
        s * 2.6,
        inks[p.lane],
        // Real feet matter more than the prints.
        alpha * p.strength * (camera ? 0.4 : 1),
        { extra: p.lane, layer, turn: p.lane ? 0.07 : -0.07, top: under },
      );
    }

    const near = [0, 0],
      held = [false, false];
    for (const n of round?.notes ?? []) {
      const gap = n.at - elapsed;
      if (gap > travel) break;
      const end = gap + n.hold;
      if (n.done || end < -260) {
        // A tile that was missed walks on as an empty shape.
        if (!(n.done && !n.hit && end > -900)) continue;
      }
      const color = inks[n.lane],
        x = lanes[n.lane];
      const late = n.done && !n.hit;
      let low = dock - gap * speed + thick / 2;
      if (n.active) {
        low = dock + thick / 2;
        held[n.lane] = true;
      } else if (!n.done) {
        if (gap > -200) near[n.lane] = Math.max(near[n.lane], 1 - gap / 420);
      }
      const length = n.active ? Math.max(0, end) : n.hold;
      const high = low - thick - length * speed;
      const y = (high + low) / 2,
        h = (low - high) / 2;
      // What reaches in from above fades by itself, line by line.
      const strength = seen(low) * (late ? smooth(-900, -100, end) : 1);
      if (late)
        print.add(KIND.frame, x, y, half, h, color, strength * 0.7, {
          radius: 6,
          extra: 2,
          enter: start,
        });
      else
        print.add(
          n.hold ? KIND.hold : KIND.box,
          x,
          y,
          half,
          h,
          color,
          strength * (gap < 0 && !n.active ? smooth(-170, -20, gap) : 1),
          { radius: 6, extra: thick, enter: start },
        );
      // Both feet at once: one bar joins the two tiles.
      if (n.pair && !n.lane && !late && !n.active)
        print.add(
          KIND.box,
          (lanes[0] + lanes[1]) / 2,
          low - thick / 2,
          (lanes[1] - lanes[0]) / 2 - half + 14,
          5,
          ink,
          strength,
          { radius: 5 },
        );
    }

    lanes.forEach((x, lane) => {
      const hit = this.hits[lane];
      const age = hit ? now - hit.now : Infinity;
      const flash = held[lane]
        ? 0.55
        : smooth(360, 40, age) * hit?.strength || 0;
      const y = frame.top + frame.tall / 2;
      const grow = clamp(near[lane]);
      if (flash)
        print.add(
          KIND.box,
          x,
          y,
          half,
          frame.tall / 2,
          inks[lane],
          alpha * flash,
          {
            radius: 6,
          },
        );
      print.add(KIND.frame, x, y, half, frame.tall / 2, inks[lane], alpha, {
        radius: 6,
        extra: 3.5 + 3.5 * grow,
      });
    });
    if (camera) return;
    const sneaker = print.picture("shoe-" + shoe);
    const stand = (color) =>
      lanes.forEach((x, lane) => {
        const lift = clamp(lifts?.[lane] ?? 0),
          big = 1 + 0.05 * lift;
        print.add(
          KIND.shoe,
          x,
          foot - 7 * lift,
          (shoeHalf / 2) * big,
          shoeHalf * big,
          color ?? inks[lane],
          alpha,
          { extra: lane, layer: sneaker },
        );
      });
    print.cover();
    stand(this.look.paper);
    print.cover();
    stand();
  }
  // The shoe from above beside what it prints.
  shoes(now, { shoe, locked }, alpha, inks) {
    const { width, height } = this.print;
    const unit = clamp(Math.min(width / 390, (height - 330) / 420), 0.45, 1.3);
    const y = 92 + 190 * unit + this.inset.top * 0.5;
    const turn = 0.05;
    this.print.add(
      KIND.shoe,
      width / 2 - 84 * unit,
      y,
      84 * unit,
      168 * unit,
      inks[0],
      alpha * (locked ? 0.45 : 1),
      { layer: this.print.picture("shoe-" + shoe), turn: -turn },
    );
    this.print.add(
      KIND.sole,
      width / 2 + 88 * unit,
      y,
      60 * unit,
      156 * unit,
      inks[1],
      alpha * (locked ? 0.3 : 1),
      { layer: this.sole(shoe), extra: 1, turn },
    );
  }
  // Two steps that are still missing.
  mine({ shoe }, alpha, inks) {
    const { width, height } = this.print;
    const unit = clamp(Math.min(width / 390, height / 844), 0.6, 1.3);
    for (const lane of [0, 1])
      this.print.add(
        KIND.sole,
        width / 2 + (lane ? 70 : -70) * unit,
        height * (lane ? 0.5 : 0.56),
        54 * unit,
        140 * unit,
        inks[lane],
        alpha * 0.3,
        { layer: this.sole(shoe), extra: lane, turn: lane ? 0.12 : -0.14 },
      );
  }
  results({ shoe }, alpha, inks) {
    const { width, height } = this.print;
    const unit = clamp(Math.min(width / 390, height / 844), 0.6, 1.4);
    const column = Math.min(width, 460);
    const s = 61 * unit;
    this.print.add(
      KIND.sole,
      (width + column) / 2 - 107 * unit,
      226 * unit,
      s,
      s * 2.6,
      inks[1],
      alpha,
      { layer: this.sole(shoe), extra: 1, turn: 0.175 },
    );
  }
}
