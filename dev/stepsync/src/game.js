// `loss` is how much energy a mistake costs, `gain` what a perfect step gives
// back. Nobody survives 14, 10, 8 or 6 misses in a row, and a player who misses
// more than about every fourth, sixth, ninth or fourteenth step loses in the end.
export const levels = {
  easy: { window: 225, perfect: 105, travel: 2150, loss: 0.07, gain: 0.035 },
  normal: { window: 165, perfect: 80, travel: 1790, loss: 0.1, gain: 0.025 },
  hard: { window: 129, perfect: 62, travel: 1540, loss: 0.13, gain: 0.018 },
  expert: { window: 107, perfect: 48, travel: 1380, loss: 0.17, gain: 0.014 },
};
export class Round {
  constructor(level, report, chart, length, camera = false) {
    this.duration = length;
    this.notes = chart;
    this.level = level;
    this.camera = camera;
    this.window = levels[level].window;
    this.travel = levels[level].travel;
    this.report = report;
    this.steps = [null, null]; // the block each moving foot set off for
    this.energy = 1;
    this.failed = false;
    this.continued = 0;
    this.score =
      this.combo =
      this.longest =
      this.perfect =
      this.good =
      this.missed =
      this.extras =
        0;
  }
  // A mistake. The camera misses some steps that the player did, so there it
  // costs less.
  drain(share = 1) {
    if (this.failed) return;
    const { loss } = levels[this.level];
    this.energy -= share * loss * (this.camera ? 0.7 : 1);
    if (this.energy > 1e-9) return;
    this.energy = 0;
    this.failed = true;
    this.report("FAILED", 0);
  }
  // The song stops for a while. Nobody has to hold a block until it goes on.
  rest() {
    for (const n of this.notes) {
      if (!n.active || n.done) continue;
      if (this.camera) n.done = true;
      else this.finish(n, true);
    }
  }
  // Another chance, right where the song stopped.
  revive() {
    this.rest();
    this.failed = false;
    this.energy = 1;
    this.combo = 0;
    this.continued++;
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
    if (this.failed) return false;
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
  // Camera. Takes what both feet do in one picture. `heard` turns the moment
  // of a picture into the spot in the song that the player heard then.
  track(feet, heard, timing) {
    if (this.failed) return;
    feet.forEach((foot, lane) => {
      if (foot.level > 2 * feet[1 - lane].level)
        this.lifted(lane, heard(foot.seen) - timing.offset, foot.level);
      if (foot.started)
        this.steps[lane] = this.step(
          lane,
          heard(foot.began) - timing.offset,
          false,
        );
      if (foot.at !== null) {
        const beat = heard(foot.at),
          offset = timing.offset;
        // Learn from landings, unless this player steps off on the beat.
        if (!this.steps[lane]?.perfect) timing.learn(this.notes, lane, beat);
        this.step(lane, beat - offset, true);
        this.steps[lane] = null;
      } else if (foot.moving)
        this.moving(lane, heard(foot.seen) - timing.offset);
    });
  }
  // Is it time for a step with both feet?
  both(time) {
    for (const n of this.notes) {
      if (n.at > time + this.window + 250) return false;
      if (n.pair && n.at > time - this.window - 100) return true;
    }
    return false;
  }
  // A step counts by the moment the foot starts to move or the moment it
  // lands, whichever is closer to the beat. Movement without a block costs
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
    if (n.perfect || offset > 0) this.land(n);
    return n;
  }
  // A foot that is on the move while its block arrives has made that step,
  // however long the movement takes.
  moving(lane, time) {
    for (const n of this.notes) {
      if (n.at > time) break;
      if (n.done || n.active || n.lane !== lane || time > n.at + this.window)
        continue;
      n.offset ??= this.window;
    }
  }
  // A foot that clearly moves on its own in the middle of a long block was not
  // kept down. While the other foot steps, its movement shows on both sides.
  lifted(lane, time, level) {
    const n = this.notes.find((n) => n.active && !n.done && n.lane === lane);
    if (!n || level < 4) return;
    if (time < n.at + 450 || time > n.at + n.hold - 350) return;
    const near = (m) => m.lane !== lane && Math.abs(m.at - time) < 300;
    if (this.notes.some(near)) return;
    n.done = true;
    this.report("LET GO", lane);
    this.drain(0.5);
  }
  // The camera sees a foot land, but not how firmly it stands afterwards. So a
  // long block counts right away, and staying put until its end is a bonus.
  land(n) {
    this.finish(n, true);
    if (!n.hold) return;
    n.done = false;
    n.active = true;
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
    if (strict) this.drain(0.3);
  }
  update(time, down, frameGrace = 0) {
    for (const n of this.notes) {
      if (this.failed || n.at > time + this.window) break;
      if (n.done) continue;
      if (n.active && this.camera) {
        if (time < n.at + n.hold) continue;
        n.done = true;
        this.score += 50;
        this.report("HELD", n.lane);
      } else if (n.active) {
        if (time >= n.at + n.hold - 90) this.finish(n, true);
        else if (down[n.lane]) n.released = null;
        else {
          n.released ??= time;
          if (time - n.released >= frameGrace) this.finish(n, false);
        }
      } else if (this.camera && n.offset !== undefined) {
        // Wait for the landing, which may turn a good step into a perfect one.
        if (time > n.at + levels[this.level].perfect + frameGrace) this.land(n);
      } else if (time > n.at + this.window + frameGrace) this.finish(n, false);
    }
  }
  finish(note, hit) {
    note.done = true;
    note.hit = hit;
    if (!hit) {
      this.combo = 0;
      this.missed++;
      this.report("MISS", note.lane);
      this.drain();
      return;
    }
    const { gain } = levels[this.level];
    this.energy = Math.min(1, this.energy + gain * (note.perfect ? 1 : 0.5));
    this.combo++;
    this.longest = Math.max(this.longest, this.combo);
    if (note.perfect) this.perfect++;
    else this.good++;
    this.score +=
      (note.perfect ? 100 : 60) +
      (note.hold && !this.camera ? 50 : 0) +
      Math.min(10, this.combo - 1) * 5;
    const late = this.camera && !note.hint ? 0 : note.offset;
    this.report(note.perfect ? "PERFECT" : "GOOD", note.lane, late);
  }
}
