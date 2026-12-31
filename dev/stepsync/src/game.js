export const duration = 52000;
// 16 subdivisions per four-second phrase. Adjacent notes are eighth notes
// and alternate feet so rapid pairs are playable with a single toe per lane.
const charts = {
  easy: [
    "L...R...L...R...",
    "R...L...R...L...",
    "L...R...L.....R.",
    "L...R...L...R...",
    "L...R...l.......",
    "R...L...r.......",
  ],
  normal: [
    "L...R...L.R.L...",
    "R.L.R...L.R.L...",
    "L.R...L.R.L...R.",
    "R.L...R.L.R...L.",
    "L.R.L.R.l.....R.",
    "R.L.R.L.r.....L.",
    "L.R.R.L.R.L...R.",
    "R.L.L.R.L.R.L...",
  ],
  hard: [
    "L.R.L.R.R.L.R.L.",
    "R.L.R.L.RL..L.R.",
    "L.R.R.L.R.L.RL..",
    "R.L.L.R.LR..L.R.",
    "L.R.LR..l.....R.",
    "R.L.RL..r.....L.",
    "L.RL..R.L.R.L.R.",
    "R.L.R.LR..L.R.L.",
  ],
  expert: [
    "L.R.LR..R.L.RL..",
    "R.LR.L.RL.R.L.R.",
    "L.R.LR.L.R.L.RL.",
    "R.L.RLR.L.R.LR..",
    "L.RL.R.Lr.....L.",
    "R.LR.L.Rl.....R.",
    "L.R.L.RLR.LR.L.R",
    "L.RL.R.L.RL.R.L.",
    "R.L.RL.R.LR.L.R.",
    "L.RLR.L.R.LRL.R.",
    "L.RL.R.LR.L.RL.R",
    "L.R.LR.L.R.LRLR.",
  ],
};
export const levels = {
  easy: { window: 225, perfect: 105, travel: 2150 },
  normal: { window: 165, perfect: 80, travel: 1790 },
  hard: { window: 129, perfect: 62, travel: 1540 },
  expert: { window: 107, perfect: 48, travel: 1380 },
};
export function makeChart(level) {
  const notes = [];
  const patterns = charts[level];
  for (let bar = 0; bar < 12; bar++) {
    for (const [j, key] of [...patterns[bar % patterns.length]].entries()) {
      if (key === ".") continue;
      notes.push({
        at: 2000 + (16 * bar + j) * 250,
        lane: key.toUpperCase() === "L" ? 0 : 1,
        hold: key === key.toLowerCase() ? 1000 : 0,
        active: false,
        done: false,
      });
    }
  }
  return notes;
}

export class Round {
  constructor(
    level,
    report,
    chart = makeChart(level),
    length = duration,
    camera = false,
  ) {
    this.duration = length;
    // The camera follows movement. It cannot see a foot being held up, so
    // every block is a step there.
    this.notes = camera ? chart.map((n) => ({ ...n, hold: 0 })) : chart;
    this.level = level;
    this.camera = camera;
    this.window = levels[level].window;
    this.travel = levels[level].travel;
    this.report = report;
    this.score =
      this.combo =
      this.longest =
      this.perfect =
      this.good =
      this.missed =
      this.extras =
        0;
  }
  nearest(time, lane) {
    let best = null;
    for (const n of this.notes) {
      if (n.at > time + this.window) break;
      if (n.done || n.active || n.lane !== lane) continue;
      const gap = Math.abs(n.at - time);
      if (gap <= this.window && !(best && Math.abs(best.at - time) <= gap))
        best = n;
    }
    return best;
  }
  // Touch and keyboard.
  press(lane, time) {
    const n = this.nearest(time, lane);
    if (!n) {
      this.stray(lane, time, !!this.nearest(time, 1 - lane));
      return false;
    }
    n.offset = time - n.at;
    n.perfect = Math.abs(n.offset) <= levels[this.level].perfect;
    if (n.hold) {
      n.active = true;
      this.report("HOLD", lane);
    } else this.finish(n, true);
    return true;
  }
  // Camera. A step counts by the moment the foot starts to move or the moment
  // it lands, whichever is closer to the beat. Movement without a block costs
  // nothing. Returns the block it belongs to.
  step(lane, time, landing) {
    const n = this.nearest(time, lane);
    if (!n) return null;
    const offset = time - n.at;
    if (!(Math.abs(offset) >= Math.abs(n.offset))) {
      n.offset = offset;
      n.hint = landing;
      n.perfect = Math.abs(offset) <= levels[this.level].perfect;
    }
    // An early step can still get better, a late one cannot.
    if (n.perfect || offset > 0) this.finish(n, true);
    return n;
  }
  // A foot that is on the move while its block arrives has made that step,
  // however long the movement takes.
  moving(lane, time) {
    for (const n of this.notes) {
      if (n.at > time) break;
      if (n.done || n.lane !== lane || time > n.at + this.window) continue;
      n.offset ??= this.window;
    }
  }
  // The block for the other foot stays in play, so stepping with the correct
  // foot right after still counts.
  stray(lane, time, wrong) {
    const strict =
      this.level !== "easy" &&
      time >= this.notes[0].at - this.window &&
      time < this.notes.at(-1).at + this.window;
    if (strict) {
      this.combo = 0;
      this.extras++;
      this.score = Math.max(0, this.score - 40);
    }
    if (strict || wrong) this.report(wrong ? "WRONG FOOT" : "EXTRA", lane);
  }
  update(time, down, frameGrace = 0) {
    for (const n of this.notes) {
      if (n.at > time + this.window) break;
      if (n.done) continue;
      if (n.active) {
        if (time >= n.at + n.hold - 90) this.finish(n, true);
        else if (down[n.lane]) n.released = null;
        else {
          n.released ??= time;
          if (time - n.released >= frameGrace) this.finish(n, false);
        }
      } else if (this.camera && n.offset !== undefined) {
        // Wait for the landing, which may turn a good step into a perfect one.
        if (time > n.at + levels[this.level].perfect + frameGrace)
          this.finish(n, true);
      } else if (time > n.at + this.window + frameGrace) this.finish(n, false);
    }
  }
  finish(note, hit) {
    note.done = true;
    if (!hit) {
      this.combo = 0;
      this.missed++;
      this.report("MISS", note.lane);
      return;
    }
    this.combo++;
    this.longest = Math.max(this.longest, this.combo);
    if (note.perfect) this.perfect++;
    else this.good++;
    this.score +=
      (note.perfect ? 100 : 60) +
      (note.hold ? 50 : 0) +
      Math.min(10, this.combo - 1) * 5;
    const late = this.camera && !note.hint ? 0 : note.offset;
    this.report(note.perfect ? "PERFECT" : "GOOD", note.lane, late);
  }
}
