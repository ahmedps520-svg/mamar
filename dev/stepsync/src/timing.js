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
      .filter((n) => n.lane === lane)
      .map((n) => ({ at: n.at, gap: time - n.at - this.offset }))
      .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
    // Skip steps that could belong to either of two blocks.
    if (!gaps.length || Math.abs(gaps[0].gap) > 230) return;
    if (Math.abs(gaps[1]?.gap) < Math.abs(gaps[0].gap) * 1.8) return;
    // A foot stands still for a moment at the top of a lift. What looks like a
    // landing there is corrected by the real one that follows.
    const { at, gap } = gaps[0];
    const before = this.recent.findLastIndex((r) => r.lane === lane);
    if (this.recent[before]?.at === at) this.recent.splice(before, 1);
    this.recent.push({ lane, at, gap: gap + this.offset });
    if (this.recent.length > 14) this.recent.shift();
    if (this.recent.length < 4) return;
    const sorted = this.recent.map((r) => r.gap).sort((a, b) => a - b);
    const goal = clamp(sorted[sorted.length >> 1]);
    this.offset += (goal - this.offset) * 0.25;
  }
}
