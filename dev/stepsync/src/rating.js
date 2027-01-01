// How demanding a song is, from 1 to 4. The number comes from its steps: how
// many there are, how dense the busiest eight seconds get, and how often one
// foot stays down, jumps or has to go twice in a row.
function effort(chart) {
  if (chart.length < 2) return 0;
  const span = (chart.at(-1).at - chart[0].at) / 1000;
  let dense = 0,
    busy = 0,
    twice = 0,
    from = 0;
  chart.forEach((n, i) => {
    while (n.at - chart[from].at > 8000) from++;
    dense = Math.max(dense, (i - from + 1) / 8);
    if (i && chart[i - 1].lane === n.lane && n.at - chart[i - 1].at < 700)
      twice++;
    if (n.hold)
      for (let k = i + 1; chart[k]?.at < n.at + n.hold; k++)
        if (chart[k].lane !== n.lane) busy++;
  });
  const pairs = chart.filter((n) => n.pair).length / 2;
  return (
    chart.length / span +
    0.5 * dense +
    (0.5 * busy + 0.5 * pairs + 0.3 * twice) / span
  );
}
// `chartOf` gives the steps for a level.
export const demand = (chartOf) =>
  (effort(chartOf("normal")) + effort(chartOf("expert"))) / 2;
const EDGES = [4.035, 4.142, 4.28];
export const rating = (chartOf) => {
  const d = demand(chartOf);
  return 1 + EDGES.filter((e) => d >= e).length;
};
