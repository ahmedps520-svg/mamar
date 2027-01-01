// Turns the strong moments of a song into steps for two feet.
//
// A song comes in phrases of a few bars. Each phrase first picks the moments
// worth a step, then strings together figures: small dance moves such as
// "hold the right foot while the left one steps three times, then swap".
// Songs, the player's own videos and every level all go through here.

// steps: how many steps per second to aim for
// gap:   the shortest time between steps of different feet, in ms
// same:  the shortest time between two steps of one foot
// both:  the time around a step with both feet
// rest:  from the end of a hold to the next step of that foot
// fine:  how loud a moment off the beat has to be: [eighths, sixteenths]
// walk:  how often feet may simply take turns before something else happens
export const styles = {
  easy: {
    steps: 1.05,
    gap: 560,
    same: 700,
    both: 800,
    rest: 420,
    fine: [6, 99],
    walk: 4,
  },
  normal: {
    steps: 1.75,
    gap: 320,
    same: 460,
    both: 460,
    rest: 300,
    fine: [1, 5],
    walk: 4,
  },
  hard: {
    steps: 2.45,
    gap: 225,
    same: 380,
    both: 390,
    rest: 240,
    fine: [1, 3],
    walk: 5,
  },
  expert: {
    steps: 3.2,
    gap: 160,
    same: 300,
    both: 320,
    rest: 200,
    fine: [1, 1],
    walk: 6,
  },
};

// A is the leading foot, B the other one, J both at once. "A[" starts a hold
// that ends at "]". "-" lets a moment pass without a step.
const figures = {
  walk: ["A B A", "A B A B"],
  twice: ["A A B B", "A A B A", "A B B A"],
  triple: ["A A A B", "A A A J", "A A A B A B"],
  gallop: ["A B B A B B", "A B B A B B J", "A B A A B A"],
  jump: ["J", "A B J", "J A B J", "J A A B B J", "J J"],
  anchor: ["A[ B B ]", "A[ B B B ]", "A[ B B B B ]", "A[ B - B B ]"],
  swap: [
    "A[ B B ] B[ A A ]",
    "A[ B B B ] B[ A A A ]",
    "A[ B - B ] B[ A - A ]",
    "A[ B B B ] B[ A A ] A[ B B ]",
  ],
  spring: ["A[ B B ] J", "A[ B B B ] J", "A[ B B ] J A[ B B ] J"],
  freeze: ["A[ - ]", "A[ - - ] B", "A[ - B ]", "J[ - ]"],
};
const moves = Object.entries(figures).flatMap(([family, list]) =>
  list.map((text) => ({ family, text, tokens: text.split(" ") })),
);
// How well each kind of figure suits a part of the song.
const moods = {
  intro: { walk: 3, twice: 1.5, anchor: 2, freeze: 1.5 },
  calm: { freeze: 3, anchor: 4, swap: 2, spring: 1, twice: 1, walk: 1 },
  verse: {
    walk: 2,
    twice: 1.5,
    triple: 0.8,
    gallop: 1.3,
    jump: 0.5,
    anchor: 2.6,
    swap: 2,
    spring: 1.5,
    freeze: 0.5,
  },
  build: { triple: 2, gallop: 2.5, twice: 1.5, spring: 2, jump: 0.8, walk: 2 },
  peak: {
    walk: 1.8,
    twice: 1.2,
    triple: 1,
    gallop: 1.8,
    jump: 1.3,
    anchor: 2,
    swap: 2.8,
    spring: 2.5,
    freeze: 0.2,
  },
};
const energy = { intro: 0.72, calm: 0.72, verse: 1, build: 1.05, peak: 1.14 };
const LONGEST = 3600; // ms, for one hold

function random(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What the feet are doing. Copies of it let a figure be tried out first.
class Feet {
  constructor(from) {
    this.free = from ? [...from.free] : [-Infinity, -Infinity];
    this.last = from?.last ?? -Infinity; // the latest step of either foot
    this.ready = from?.ready ?? -Infinity; // after a step with both feet
    this.lane = from?.lane ?? 1;
    this.run = from?.run ?? 0; // steps in a row in which feet took turns
    this.same = from?.same ?? 0; // steps in a row with the same foot
    this.jump = from?.jump ?? -Infinity; // the latest step with both feet
  }
  can(lanes, at, style) {
    const gap = lanes.length > 1 ? style.both : style.gap;
    return (
      at >= Math.max(this.last + gap, this.ready) - 1 &&
      lanes.every((l) => at >= this.free[l] - 1)
    );
  }
  step(lanes, at, style) {
    for (const l of lanes) this.free[l] = at + style.same;
    this.last = at;
    if (lanes.length > 1) {
      this.run = this.same = 0;
      this.ready = at + style.both;
      this.jump = at;
      return;
    }
    const again = lanes[0] === this.lane;
    this.run = again ? 1 : this.run + 1;
    this.same = again ? this.same + 1 : 1;
    this.lane = lanes[0];
  }
  release(lane, at, style) {
    this.free[lane] = at + style.rest;
  }
}

const note = (at, lane, pair) => ({
  at,
  lane,
  hold: 0,
  pair,
  active: false,
  done: false,
});

// The loudest moments of a phrase, as many as the level and the mood want.
function choose(phrase, style, budget, feel) {
  const middle = (phrase.from + phrase.to) / 2;
  const options = phrase.moments
    .filter(({ strength, beat }) => {
      if (!(strength > 0)) return false;
      return beat > 0 || strength >= style.fine[beat < 0 ? 1 : 0];
    })
    .map((m) => {
      let weight = m.strength;
      if (feel === "off") weight += [1.6, 0.8, 2.4][m.beat] ?? 0;
      else weight += [0, 1.4, 2.2][m.beat] ?? 0;
      // Busy first and then a breath, or the other way round.
      if (feel === "front" && m.at >= middle) weight -= 3;
      if (feel === "back" && m.at < middle) weight -= 3;
      return { ...m, weight };
    })
    .sort((p, q) => q.weight - p.weight || p.at - q.at);
  const picks = [];
  for (const o of options) {
    if (picks.length >= budget) break;
    if (picks.every((p) => Math.abs(p.at - o.at) >= style.gap - 1))
      picks.push(o);
  }
  const big = picks[Math.floor(picks.length / 3)]?.weight;
  for (const p of picks) p.big = p.weight >= big;
  return picks.sort((p, q) => p.at - q.at);
}

// Dance one figure, starting at pick `i` with the foot `lead`.
function dance(move, picks, i, lead, feet, style, end) {
  const state = new Feet(feet),
    notes = [];
  const open = [null, null];
  let skipped = 0,
    strong = 1,
    jumps = 0,
    longest = state.run,
    tired = state.same,
    previous = null;
  for (let t = 0; t < move.tokens.length; t++) {
    const token = move.tokens[t];
    if (token === "]") {
      const next = picks[i]?.at ?? end;
      const held = open.flatMap((n, lane) => (n ? [{ n, lane }] : []));
      for (const { n, lane } of held) {
        // Let go shortly before the next moment, so that the foot is free.
        const until = Math.min(
          previous.at + Math.max(0.5 * (next - previous.at), 180),
          next - style.rest,
        );
        n.hold = Math.round(until - n.at);
        const least = n.pair ? 1000 : 620;
        if (n.hold < least || n.hold > LONGEST || until <= previous.at)
          return null;
        open[lane] = null;
        state.release(lane, until, style);
      }
      continue;
    }
    const letter = token[0];
    const lanes = letter === "J" ? [0, 1] : [letter === "A" ? lead : 1 - lead];
    // A moment that comes too soon for this foot passes without a step.
    let tries = 0;
    while (
      i < picks.length &&
      letter !== "-" &&
      !state.can(lanes, picks[i].at, style)
    ) {
      skipped++;
      i++;
      if (++tries > 1) return null;
    }
    const pick = picks[i++];
    if (!pick) return null;
    // Nobody wants to stand on one foot through a break in the music.
    if (previous && pick.at - previous.at > 1900) return null;
    previous = pick;
    if (letter === "-") continue;
    for (const lane of lanes) {
      const n = note(pick.at, lane, lanes.length > 1);
      notes.push(n);
      if (token[1] === "[") {
        open[lane] = n;
        if (pick.held) strong *= 1.8;
      }
    }
    if (letter === "J") {
      // Both feet are for the big moments, and only now and then.
      strong *= pick.big ? 1.5 : 0.3;
      if (!jumps++ && pick.at - feet.jump < 3200) strong *= 0.08;
    }
    state.step(lanes, pick.at, style);
    longest = Math.max(longest, state.run);
    tired = Math.max(tired, state.same);
  }
  return { move, notes, next: i, feet: state, skipped, strong, longest, tired };
}

// The same steps as in the phrase before, with left and right swapped. Only
// where the music repeats as well.
function answer(before, phrase, feet, style) {
  const state = new Feet(feet),
    notes = [];
  const near = (at) =>
    phrase.moments.find((m) => m.strength > 0 && Math.abs(m.at - at) < 40);
  for (const old of before.notes) {
    const moment = near(old.at - before.from + phrase.from);
    if (!moment) return null;
    const n = note(moment.at, 1 - old.lane, old.pair);
    n.hold = old.hold;
    if (n.at + n.hold > phrase.to) return null;
    notes.push(n);
  }
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i],
      lanes = n.pair ? [0, 1] : [n.lane];
    if (!state.can(lanes, n.at, style)) return null;
    state.step(lanes, n.at, style);
    if (state.run > style.walk + 2 || state.same > 4) return null;
    for (const k of n.pair ? [i, ++i] : [i])
      if (notes[k].hold)
        state.release(notes[k].lane, n.at + notes[k].hold, style);
  }
  return { notes, feet: state };
}

// phrases: [{ from, to, mood, moments: [{ at, strength, beat, held }] }]
// strength runs from 0 to 9. beat is 2 at the start of a bar or half a bar, 1
// on any other beat, 0 half way between two beats and -1 everywhere else.
export function choreograph(phrases, level, seed) {
  const style = styles[level],
    rand = random(seed + level),
    notes = [];
  let feet = new Feet(),
    carry = 0,
    before = null;
  const recent = []; // the latest figures, newest first
  const count = [1, 1];
  const add = (list) => {
    for (const n of list) {
      notes.push(n);
      count[n.lane]++;
    }
  };
  phrases.forEach((phrase, index) => {
    if (phrase.mood === "end") {
      // Land on the last beat with both feet and stay there.
      const last = phrase.moments.reduce((a, b) =>
        b.strength > a.strength ? b : a,
      );
      if (feet.can([0, 1], last.at, style))
        add([0, 1].map((l) => ({ ...note(last.at, l, true), hold: 1200 })));
      return;
    }
    // Leave room for the landing at the very end.
    if (phrases[index + 1]?.mood === "end") {
      const until = phrase.to - Math.max(style.both, style.same);
      const moments = phrase.moments.filter((m) => m.at <= until);
      phrase = { ...phrase, moments };
    }
    const seconds = (phrase.to - phrase.from) / 1000;
    if (before && !before.answer && rand() < 0.4) {
      const echo =
        before.mood === phrase.mood && answer(before, phrase, feet, style);
      if (echo && echo.notes.length > 3) {
        add(echo.notes);
        feet = echo.feet;
        before = { ...phrase, notes: echo.notes, answer: true };
        return;
      }
    }
    const feel =
      phrase.mood === "intro"
        ? "beat"
        : ["beat", "beat", "off", "front", "back"][(rand() * 5) | 0];
    carry =
      Math.min(1, carry) + style.steps * seconds * (energy[phrase.mood] ?? 1);
    const picks = choose(phrase, style, Math.floor(carry), feel);
    carry -= picks.length;
    const own = [];
    const end = phrase.to;
    const likes = moods[phrase.mood] ?? moods.verse;
    for (let i = 0; i < picks.length;) {
      const options = [];
      for (const move of moves) {
        const like = likes[move.family];
        if (!like) continue;
        const long = move.text.includes("[");
        // Songs begin with short steps, one foot at a time.
        if (!notes.length && long) continue;
        if (phrase.mood === "intro" && move.text.includes("J")) continue;
        for (const lead of [0, 1]) {
          const made = dance(move, picks, i, lead, feet, style, end);
          if (!made) continue;
          let weight = like * made.strong * 0.55 ** made.skipped;
          const ago = recent.findIndex((m) => m.family === move.family);
          if (ago >= 0) weight *= [0.06, 0.3, 0.6][ago] ?? 1;
          if (recent.some((m) => m.text === move.text)) weight *= 0.5;
          if (made.longest > style.walk + 2) continue;
          if (made.longest > style.walk) weight *= 0.05;
          // One foot can go on for a while if the other one is held.
          if (made.tired > (long ? 4 : 3)) weight *= 0.02;
          // Use both feet about equally often.
          weight *= (count[1 - lead] / count[lead]) ** 3;
          if (lead === feet.lane) weight *= 0.7;
          options.push({ ...made, weight });
        }
      }
      let dice = rand() * options.reduce((sum, o) => sum + o.weight, 0);
      const pick = options.find((o) => (dice -= o.weight) <= 0);
      if (pick) {
        own.push(...pick.notes);
        add(pick.notes);
        feet = pick.feet;
        i = pick.next;
        recent.unshift(pick.move);
        recent.length = Math.min(recent.length, 5);
        continue;
      }
      // Too little left for a figure: one step with whichever foot is free.
      const at = picks[i++].at;
      const lane = [1 - feet.lane, feet.lane].find(
        (l) =>
          feet.can([l], at, style) &&
          (l === feet.lane ? feet.same < 3 : feet.run < style.walk),
      );
      if (lane === undefined) continue;
      const n = note(at, lane, false);
      own.push(n);
      add([n]);
      feet.step([lane], at, style);
    }
    before = { ...phrase, notes: own, answer: false };
  });
  return notes;
}
