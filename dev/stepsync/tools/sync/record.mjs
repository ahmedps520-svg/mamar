// Turns rendered pictures into what Sync sees of them, with the very code of
// the game.
import { writeFileSync } from "node:fs";
import { Motion } from "../../src/motion.js";
import { Sync, FEATURES, MOMENTS } from "../../src/sync.js";

export class Recorder extends Sync {
  constructor() {
    super(null);
    this.motion = new Motion("normal", this);
    this.times = [];
    this.rows = [];
  }
  judge(input) {
    this.rows.push(input);
    return 0;
  }
  update(motion, sides, scale, time) {
    this.times.push(Math.round(time));
    return super.update(motion, sides, scale, time);
  }
  add(gray, time) {
    this.motion.update(gray, time);
  }
}
// One row per moment and side: first left, then right.
export function write(file, recorder, about) {
  const size = MOMENTS * FEATURES,
    all = new Float32Array(recorder.rows.length * size);
  recorder.rows.forEach((row, i) => all.set(row, i * size));
  writeFileSync(file + ".f32", new Uint8Array(all.buffer));
  writeFileSync(
    file + ".json",
    JSON.stringify({ ...about, times: recorder.times }),
  );
}
