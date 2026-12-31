// Compare the movements the detector reports with the steps that were made.
export function match(steps, moves) {
  const during = (m, s) => m.to > s.from + 40 && m.from < s.at + 120;
  const result = { steps: steps.length, hits: 0, missed: [], late: [] };
  for (const s of steps) {
    const own = moves.filter((m) => m.lane === s.lane && during(m, s));
    if (!own.length) {
      result.missed.push(s);
      continue;
    }
    result.hits++;
    const off = own.map((m) => m.to - s.at);
    result.late.push(off.sort((a, b) => Math.abs(a) - Math.abs(b))[0]);
  }
  const near = (m, s) => m.to > s.from - 150 && m.from < s.at + 350;
  // Movement on the side of the foot that stood still.
  result.wrong = moves.filter(
    (m) =>
      steps.some((s) => near(m, s)) &&
      !steps.some((s) => s.lane === m.lane && near(m, s)),
  ).length;
  // Movement while nobody moved.
  result.phantom = moves.filter((m) => !steps.some((s) => near(m, s))).length;
  return result;
}
