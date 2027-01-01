// Turns the blocks of a song into the movements of a player with rendered
// feet, who hits every block like a decent player: up to 40 ms off the beat,
// and with a different kind of step each time.
import { random } from "./feet.js";

const styles = [
  { kind: "stomp", height: 7, rise: 200, fall: 120 },
  { kind: "stomp", height: 12, rise: 240, fall: 150 },
  { kind: "stomp", height: 4, rise: 200, fall: 130, slide: 7 },
  { kind: "tap", height: 9, rise: 190, fall: 90 },
  { kind: "stomp", height: 8, rise: 200, fall: 120 },
  { kind: "stomp", height: 4, rise: 200, fall: 130, slide: -7 },
];
export function dancer(chart, seed) {
  const rand = random(seed);
  const made = [0, 0],
    free = [-Infinity, -Infinity];
  let jump = null;
  return chart.map((n) => {
    // Both feet of a small hop leave and land almost together.
    const style = n.pair
      ? { kind: "stomp", height: 6, rise: 170, fall: 120 }
      : styles[made[n.lane]++ % styles.length];
    if (!n.pair || jump?.for !== n.at)
      jump = { for: n.at, off: 80 * (rand() - 0.5) };
    const at = n.at + jump.off + (n.pair ? 30 * (rand() - 0.5) : 0);
    let hold = 10 * rand(),
      { rise, fall } = style;
    // Quick steps of one foot are smaller and faster.
    const room = at - free[n.lane] - 50;
    const k = Math.min(1, room / (rise + hold + fall));
    rise *= k;
    hold *= k;
    fall *= k;
    free[n.lane] = at + n.hold;
    return {
      ...style,
      lane: n.lane,
      at,
      from: at - rise - hold - fall,
      hold,
      rise,
      fall,
      height: style.height * Math.max(0.5, k),
    };
  });
}
