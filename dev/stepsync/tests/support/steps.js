// What a chart asks of two feet.
import assert from "node:assert/strict";
import { styles } from "../../src/choreo.js";

// Every step has to be possible: enough time for each foot, and never a step
// with a foot that is being held.
export function playable(chart, level, where) {
  const style = styles[level];
  const free = [-Infinity, -Infinity];
  let last = -Infinity,
    jump = -Infinity;
  for (let i = 0; i < chart.length; i++) {
    const at = chart[i].at,
      both = chart[i + 1]?.at === at;
    const notes = both ? [chart[i], chart[++i]] : [chart[i]];
    const name = `${where} ${level} at ${at}`;
    assert.ok(at - last >= (both ? style.both : style.gap) - 2, name);
    assert.ok(at - jump >= style.both - 2, name);
    if (both) assert.notEqual(notes[0].lane, notes[1].lane, name);
    for (const n of notes) {
      assert.equal(n.pair, both, name);
      assert.ok(at >= free[n.lane] - 2, name + " comes too soon for its foot");
      assert.ok(!n.hold || (n.hold >= 600 && n.hold <= 3600), name);
      free[n.lane] = n.hold ? at + n.hold + style.rest : at + style.same;
    }
    last = at;
    if (both) jump = at;
  }
}
// How varied it is.
export function variety(chart) {
  const seen = { moments: 0, turns: 0, longest: 1, both: 0, holds: 0 };
  seen.during = 0; // steps of one foot while the other one is held
  seen.again = 0; // the same foot twice
  const until = [-Infinity, -Infinity];
  let run = 1,
    before = null;
  for (const n of chart) {
    if (n.pair && before?.at === n.at) {
      until[n.lane] = n.at + n.hold;
      continue;
    }
    seen.moments++;
    const turn = before && !before.pair && !n.pair && before.lane !== n.lane;
    run = turn ? run + 1 : 1;
    seen.turns += !!turn;
    seen.longest = Math.max(seen.longest, run);
    seen.both += n.pair;
    seen.holds += !!n.hold;
    seen.during += !n.pair && until[1 - n.lane] > n.at;
    seen.again += !!before && !turn && !n.pair && !before.pair;
    until[n.lane] = n.at + n.hold;
    before = n;
  }
  return seen;
}
