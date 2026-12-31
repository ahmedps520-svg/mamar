// Every phone shows camera frames a little late, and every player steps a
// little early. Learn that constant difference from the player's own steps.
const LIMIT = 180;
const clamp = (x) => Math.max(-LIMIT, Math.min(LIMIT, x));
export class Timing {
  constructor(offset) {
    this.offset = clamp(Number(offset) || 0);
    this.recent = [];
  }
  // `time` is the moment of a step before any correction.
  learn(notes, lane, time) {
    const gaps = notes
      .filter((n) => n.lane === lane && !n.hold)
      .map((n) => time - n.at - this.offset)
      .sort((a, b) => Math.abs(a) - Math.abs(b));
    // Skip steps that could belong to either of two blocks.
    if (!gaps.length || Math.abs(gaps[0]) > 230) return;
    if (Math.abs(gaps[1]) < Math.abs(gaps[0]) * 1.8) return;
    this.recent.push(gaps[0] + this.offset);
    if (this.recent.length > 14) this.recent.shift();
    if (this.recent.length < 4) return;
    const sorted = [...this.recent].sort((a, b) => a - b);
    const goal = clamp(sorted[sorted.length >> 1]);
    this.offset += (goal - this.offset) * 0.25;
  }
}
