export const duration = 52000;
const charts = {
  easy: [
    "L.R.L.R.",
    "R.L.R.L.",
    "L.R.L..R",
    "L.R.L.R.",
    "L.R.l...",
    "R.L.r...",
  ],
  normal: [
    "L.R.LR..",
    "R.L.RL..",
    "L.RL.RL.",
    "R.LR.LR.",
    "LRL.r...",
    "RLR.l...",
    "L.R.L.R.",
    "R.LR.L..",
  ],
  hard: [
    "LRLRLRLR",
    "RLRL.RLL",
    "RLRLR.LR",
    "LR.LRLR.",
    "LRLRl..R",
    "RLRLr..L",
    "LRRLRLLR",
    "RLR.LRL.",
  ],
};
// Each character is one 120 BPM beat. The first four beats are the count-in.
export function makeChart(level) {
  const notes = [];
  for (let bar = 0; bar < 12; bar++) {
    const patterns = charts[level];
    const pattern = patterns[bar % patterns.length];
    for (const [j, key] of [...pattern].entries()) {
      if (key === ".") continue;
      notes.push({
        at: 2000 + (8 * bar + j) * 500,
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
  constructor(level, report) {
    this.notes = makeChart(level);
    this.window = { easy: 295, normal: 235, hard: 205 }[level];
    this.travel = { easy: 2200, normal: 1850, hard: 1550 }[level];
    this.report = report;
    this.score =
      this.combo =
      this.longest =
      this.perfect =
      this.good =
      this.missed =
        0;
  }
  press(lane, time, gesture = "any") {
    const note = this.notes.find(
      (n) =>
        !n.done &&
        !n.active &&
        n.lane === lane &&
        (gesture === "any" ||
          (n.hold ? gesture === "hold" : gesture === "tap")) &&
        Math.abs(n.at - time) <= this.window,
    );
    if (!note) return;
    note.perfect = Math.abs(note.at - time) <= 125;
    if (note.hold) {
      note.active = true;
      this.report("HOLD", lane);
    } else this.finish(note, true);
  }
  update(time, down) {
    for (const n of this.notes) {
      if (n.at > time + this.window) break;
      if (n.done) continue;
      if (n.active) {
        if (time >= n.at + n.hold - 110) this.finish(n, true);
        else if (!down[n.lane]) this.finish(n, false);
      } else if (time > n.at + this.window) this.finish(n, false);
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
    this.report(note.perfect ? "PERFECT" : "GOOD", note.lane);
  }
}
