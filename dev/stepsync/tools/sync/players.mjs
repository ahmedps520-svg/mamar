// Turns the clips in clips/ into training material: node players.mjs
// Needs ffmpeg. Steps marked with review.mjs are used where there are any.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { grayscale, WIDTH } from "../../src/motion.js";
import { Recorder, write } from "./record.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const FPS = 30;
// The same small picture the game looks at.
export async function pictures(video, each) {
  const ffmpeg = spawn("ffmpeg", [
    ...["-v", "error", "-i", video, "-an"],
    ...["-vf", `fps=${FPS},scale=${2 * WIDTH}:-2:flags=area,format=rgba`],
    ...["-f", "image2pipe", "-c:v", "pam", "-"],
  ]);
  let rest = Buffer.alloc(0),
    count = 0,
    problem = "";
  ffmpeg.stderr.on("data", (d) => (problem += d));
  const closed = new Promise((done) => ffmpeg.on("close", done));
  for await (const chunk of ffmpeg.stdout) {
    rest = Buffer.concat([rest, chunk]);
    for (;;) {
      const end = rest.indexOf("ENDHDR\n");
      if (end < 0) break;
      const height = +/HEIGHT (\d+)/.exec(rest.toString("latin1", 0, end))[1],
        from = end + 7,
        size = 2 * WIDTH * height * 4;
      if (rest.length < from + size) break;
      each(grayscale(rest.subarray(from, from + size)), (count++ * 1000) / FPS);
      rest = rest.subarray(from + size);
    }
  }
  if (await closed) throw new Error(problem || "ffmpeg failed");
  return count;
}
export async function convert(folder = here) {
  const clips = join(folder, "clips"),
    data = join(folder, "data/players");
  mkdirSync(data, { recursive: true });
  let made = 0;
  for (const name of readdirSync(clips)) {
    if (!/\.(mp4|webm)$/.test(name)) continue;
    const id = name.replace(/\.\w+$/, ""),
      row = JSON.parse(readFileSync(join(clips, id + ".json"))),
      marks = join(clips, id + ".steps.json"),
      file = join(data, row.player.slice(0, 8) + "-" + id);
    const newest = existsSync(marks) ? statSync(marks).mtimeMs : 0;
    if (existsSync(file + ".json") && statSync(file + ".json").mtimeMs > newest)
      continue;
    const recorder = new Recorder();
    await pictures(join(clips, name), (gray, time) => recorder.add(gray, time));
    const { notes, start, accuracy } = row.details;
    write(file, recorder, {
      source: "player",
      ...(newest && { steps: JSON.parse(readFileSync(marks)) }),
      ...{ notes, start, accuracy },
    });
    made++;
  }
  return made;
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log((await convert()) + " clips prepared");
