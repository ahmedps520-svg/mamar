import "./style.css";
import { Scene } from "./scene.js";
import { worlds, findWorld } from "./worlds.js";
import { shoes, findShoe } from "./shoes.js";
import { Round } from "./game.js";
import { leadIn, videoChart } from "./beats.js";
import { rating } from "./rating.js";
import { importSong } from "./import-song.js";
import { cameraIssue } from "./capture.js";
import { Camera } from "./camera.js";
import { Timing } from "./timing.js";
import { songs, findSong, songChart, songLength, rhythm } from "./songs.js";
import { songUrl } from "./media.js";
import { ownSongs, addSong, removeSong, soundOf } from "./library.js";
import { cover, portrait, heat, worldOf } from "./cover.js";
import * as audio from "./audio.js";

const $ = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const TERMS = "2026-12-31"; // ask again after a change that matters
const LEVELS = ["easy", "normal", "hard", "expert"];

// What the player chose and reached.
const options = {
  mode: "camera",
  level: "normal",
  song: "place-on-fire",
  shoe: "first",
  steps: 0,
  results: {}, // the best score for every song and level
  continued: "", // the day of the last free continue
  terms: "", // the version of the terms the player agreed to
  sensitivity: "normal",
  frontCamera: false,
  delay: 0, // ms between the music and the player's steps on the camera
  music: true,
  effects: true,
};
try {
  const saved = JSON.parse(localStorage.getItem("stepsync")) ?? {};
  for (const key of Object.keys(options))
    if (typeof saved[key] === typeof options[key]) options[key] = saved[key];
} catch {}
function save() {
  try {
    localStorage.setItem("stepsync", JSON.stringify(options));
  } catch {}
  audio.setSound(options);
  show();
}
let own = []; // the player's songs, newest first
const picked = () =>
  own.find((s) => s.id === options.song) ?? findSong(options.song);
const isOwn = (song) => !!song.analysis;
const chart = (song) =>
  isOwn(song)
    ? videoChart(song.analysis, options.level)
    : songChart(song, options.level);
const by = (song) =>
  [isOwn(song) ? "Your music" : song.artist, song.bpm && song.bpm + " BPM"]
    .filter(Boolean)
    .join(", ");
// Songs the player brought along are rated by the same rules as the others.
const rated = (song) =>
  (song.rating ??= rating((level) => videoChart(song.analysis, level)));
const resultKey = (song) => song.id + ":" + options.level;
const isCamera = () => options.mode === "camera";

let scene;
try {
  scene = new Scene($("stage"));
} catch {
  document.body.textContent =
    "This browser is too old for Step Sync. Update it, or try Safari or Chrome.";
  throw new Error("No WebGL 2");
}
const points = new Intl.NumberFormat("en-US");

// ------------------------------------------------------------------ Pages

let state = "home",
  trail = []; // where Back leads
function go(page) {
  if ((state === "songs" || state === "mine") && page !== state)
    audio.stopPreview();
  if (page !== "home") clearTimeout(hear);
  state = page;
  for (const el of all(".page")) el.hidden = el.id !== page;
  scene.shot =
    { paused: "play", lost: "play", mine: own.length ? "plain" : "results" }[
      page
    ] ?? (page in scene.shown ? page : "plain");
  $(page).querySelector(".scroll")?.scrollTo(0, 0);
  show();
}
function open(page) {
  trail.push(state);
  enter(page);
}
function enter(page) {
  if (page === "songs") listSongs();
  if (page === "mine") listOwn();
  if (page === "credits") listCredits();
  if (page === "shoes") rack(options.shoe);
  go(page);
  if (page === "songs")
    $("list")
      .querySelector("[aria-pressed=true]")
      ?.scrollIntoView({ block: "center" });
}
function home() {
  leave();
  trail = [];
  go("home");
}
function back() {
  const page = trail.pop() ?? "home";
  cancelImport();
  if (["check", "trouble", "home", "play"].includes(page)) home();
  else enter(page);
}
for (const b of all("[data-go]"))
  b.onclick = () => (b.dataset.go === "home" ? home() : open(b.dataset.go));
for (const b of all(".back")) b.onclick = back;
for (const b of all("[data-legal]"))
  b.onclick = () => {
    $("legalPage").src = "./" + b.dataset.legal + ".html";
    $("legalName").textContent = b.textContent.trim();
    open("legal");
  };

// Writes the current choices on the page.
function show() {
  const song = picked();
  const text = document.createElement("span"),
    name = document.createElement("strong"),
    info = document.createElement("small");
  name.textContent = song.name;
  info.textContent = by(song);
  text.append(name, info, heat(rated(song)));
  $("song").replaceChildren(cover(song), text);
  const how = document.createElement("i");
  how.className = "i " + (isCamera() ? "camera" : "touch");
  $("mode").replaceChildren(how, isCamera() ? "Camera" : "Fingers");
  $("level").textContent =
    options.level[0].toUpperCase() + options.level.slice(1);
  $("level").dataset.level = options.level;
  for (const k of ["music", "effects"]) {
    $(k).querySelector("b").textContent = options[k] ? "On" : "Off";
    $(k).setAttribute("aria-pressed", options[k]);
  }
  const sense = { low: "Low", normal: "Normal", high: "High" }[
    options.sensitivity
  ];
  $("sensitivity").querySelector("b").textContent = sense;
  $("quickSense").textContent = `${sense} sensitivity`;
  $("sense").textContent = {
    low: "Only big steps count. Helps if your hands shake.",
    normal: "Lift a foot, stomp, slide it or tap your toes.",
    high: "Picks up tiny movements. Keep the phone still.",
  }[options.sensitivity];
  $("flip").textContent = options.frontCamera ? "Rear camera" : "Front camera";
}
$("mode").onclick = () => {
  options.mode = isCamera() ? "touch" : "camera";
  save();
};
$("level").onclick = () => {
  options.level = LEVELS[(LEVELS.indexOf(options.level) + 1) % LEVELS.length];
  save();
};
for (const k of ["music", "effects"])
  $(k).onclick = () => {
    options[k] = !options[k];
    save();
  };
$("sensitivity").onclick = $("quickSense").onclick = () => {
  options.sensitivity = { normal: "high", high: "low", low: "normal" }[
    options.sensitivity
  ];
  camera.sensitivity = options.sensitivity;
  camera.motion.setSensitivity(options.sensitivity);
  save();
};
$("song").onclick = () => open(isOwn(picked()) ? "mine" : "songs");
// Through the songs without leaving the street.
let hear;
function turn(by) {
  const list = isOwn(picked()) ? own : songs;
  const at = list.indexOf(picked());
  options.song = list[(at + by + list.length) % list.length].id;
  save();
  audio.unlock(options);
  audio.stopPreview();
  clearTimeout(hear);
  // Who flips through quickly does not load every song on the way.
  hear = setTimeout(() => state === "home" && pick(picked()), 420);
}
$("before").onclick = () => turn(-1);
$("after").onclick = () => turn(1);
let swipe = null;
$("home").onpointerdown = (e) => (swipe = { x: e.clientX, y: e.clientY });
$("home").onpointerup = (e) => {
  const x = e.clientX - (swipe?.x ?? e.clientX),
    y = e.clientY - (swipe?.y ?? e.clientY);
  swipe = null;
  if (Math.abs(x) > 48 && Math.abs(x) > 2 * Math.abs(y)) turn(x < 0 ? 1 : -1);
};
if (matchMedia("(display-mode: standalone)").matches || navigator.standalone)
  $("install").hidden = true;

// ------------------------------------------------------------------ Songs

function songButton(song) {
  const b = document.createElement("button");
  b.className = "song";
  b.dataset.id = song.id;
  b.setAttribute("aria-pressed", song.id === options.song);
  const text = document.createElement("span"),
    name = document.createElement("strong"),
    info = document.createElement("small"),
    best = document.createElement("em");
  name.textContent = song.name;
  info.textContent = by(song);
  text.append(name, info);
  const score = options.results[resultKey(song)];
  best.textContent = score ? points.format(score) : "";
  text.append(heat(rated(song)));
  b.append(cover(song), text, best);
  b.onclick = () => pick(song);
  return b;
}
let flames = 0; // only songs of this rating, or all
function listSongs() {
  $("filter").replaceChildren(
    ...[0, 1, 2, 3, 4].map((n) => {
      const b = document.createElement("button");
      b.className = "chip";
      b.setAttribute("aria-pressed", n === flames);
      b.append(n ? heat(n) : "All");
      b.onclick = () => {
        flames = n;
        listSongs();
        $("list").scrollTo(0, 0);
      };
      return b;
    }),
  );
  $("list").replaceChildren(
    ...worlds.flatMap((w) => {
      const list = songs.filter(
        (s) => s.world === w.id && (!flames || s.rating === flames),
      );
      if (!list.length) return [];
      const h = document.createElement("h3");
      h.className = "floor";
      h.append(portrait(w.id), w.name);
      return [h, ...list.map(songButton)];
    }),
  );
}
function listCredits() {
  $("thanks").replaceChildren(
    ...songs.map((s) => {
      const p = document.createElement("p"),
        source = document.createElement("a"),
        licence = document.createElement("a");
      p.append(s.credit, ". ");
      Object.assign(source, { href: s.link, textContent: "Source" });
      Object.assign(licence, { href: s.licence, textContent: "Licence" });
      for (const a of [source, licence])
        Object.assign(a, { target: "_blank", rel: "noopener" });
      p.append(source, ", ", licence);
      return p;
    }),
  );
}
const button = () =>
  ({ mine: $("playOwn"), songs: $("playSong") })[state] ?? $("begin");
let heard; // the song of the preview
// Selects a song and plays a few seconds of it.
async function pick(song) {
  options.song = song.id;
  save();
  for (const b of all(".song"))
    b.setAttribute("aria-pressed", b.dataset.id === song.id);
  audio.unlock(options);
  audio.stopPreview();
  const b = button(),
    page = state;
  b.textContent = "Loading";
  b.classList.remove("long");
  try {
    const tune = await sound(song);
    if (state !== page || picked().id !== song.id) return;
    heard = song;
    audio.preview(tune, song.hook ?? song.length * 0.3);
    b.textContent = "Play";
  } catch {
    if (state !== page || picked().id !== song.id) return;
    b.textContent = "Could not load. Try again";
    b.classList.add("long");
  }
}
function sound(song) {
  return audio.load(
    song,
    isOwn(song)
      ? () => soundOf(song.id).then((s) => s.slice(0))
      : songUrl(song),
    leadIn,
  );
}
$("playSong").onclick = $("playOwn").onclick = () => begin();

// --------------------------------------------------------------- My music

let importing = null;
function listOwn(message = "") {
  $("mine").classList.toggle("sheet", own.length > 0);
  if (state === "mine") scene.shot = own.length ? "plain" : "results";
  $("own").replaceChildren(
    ...own.map((song) => {
      const row = document.createElement("div"),
        remove = document.createElement("button");
      row.className = "own";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove " + song.name);
      remove.onclick = async () => {
        if (remove.textContent === "Remove") {
          remove.textContent = "Sure?";
          setTimeout(() => (remove.textContent = "Remove"), 2500);
          return;
        }
        own = own.filter((s) => s !== song);
        audio.stopPreview();
        if (options.song === song.id) options.song = own[0]?.id ?? songs[2].id;
        save();
        listOwn();
        await removeSong(song.id).catch(console.warn);
      };
      row.append(songButton(song), remove);
      return row;
    }),
  );
  $("importing").textContent = message;
  $("playOwn").hidden = !isOwn(picked());
  $("playOwn").textContent = "Play";
}
function cancelImport() {
  importing?.abort();
  importing = null;
  $("add").textContent = "Add a song or video";
}
$("add").onclick = () => {
  if (importing) {
    cancelImport();
    listOwn();
  } else $("file").click();
};
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file || state !== "mine") return;
  audio.unlock(options);
  audio.stopPreview();
  const task = (importing = new AbortController());
  $("add").textContent = "Cancel";
  $("playOwn").hidden = true;
  try {
    const { sound: bytes, ...rest } = await importSong(
      file,
      (text) => importing === task && ($("importing").textContent = text),
      task.signal,
    );
    if (importing !== task) return;
    const song = { id: "own-" + Date.now(), bpm: rest.analysis.bpm, ...rest };
    // Without room or in a private window it only lasts until the page closes.
    const stored = await addSong(song, bytes).then(
      () => true,
      () => false,
    );
    own.unshift(song);
    if (!stored) await audio.load(song, async () => bytes, leadIn);
    cancelImport();
    options.song = song.id;
    save();
    listOwn(
      stored
        ? ""
        : "There is no room to keep this song. It is here until you close the page.",
    );
    pick(song);
  } catch (error) {
    if (importing !== task) return;
    cancelImport();
    listOwn(error.message);
  }
};

// ------------------------------------------------------------------ Shoes

let tried = options.shoe;
function rack(id) {
  tried = id;
  const shoe = findShoe(id),
    missing = shoe.steps - options.steps;
  $("shoeName").textContent = shoe.name;
  $("shoeNote").textContent =
    missing > 0
      ? `${points.format(missing)} more steps and they are yours.`
      : shoe.id === options.shoe
        ? `You wear these. ${points.format(options.steps)} steps so far.`
        : "Yours.";
  $("wear").disabled = missing > 0;
  $("wear").textContent = shoe.id === options.shoe ? "Done" : "Wear these";
  if (!$("rack").children.length)
    $("rack").append(
      ...shoes.map((s) => {
        const b = document.createElement("button"),
          i = document.createElement("i"),
          n = shoes.indexOf(s);
        b.setAttribute("aria-label", s.name);
        i.style.setProperty("--c", n % 6);
        i.style.setProperty("--r", 1 + Math.floor(n / 6));
        b.append(i);
        b.onclick = () => rack(s.id);
        return b;
      }),
    );
  [...$("rack").children].forEach((b, i) => {
    b.classList.toggle("locked", shoes[i].steps > options.steps);
    b.setAttribute("aria-pressed", shoes[i].id === id);
    if (shoes[i].id === id)
      b.scrollIntoView({ block: "nearest", inline: "center" });
  });
}
$("wear").onclick = () => {
  if (options.shoe === tried) return back();
  options.shoe = tried;
  save();
  rack(tried);
};

// ------------------------------------------------------------------- Game

let round, // the song being played
  tune = null, // its decoded audio
  elapsed = 0,
  lastSeen,
  resumeAt = 0,
  running = false,
  wakeLock,
  session = 0;
let down = [false, false],
  lifts = [0, 0];
const pointers = new Map();
const timing = new Timing(options.delay);

function keepAwake() {
  if (!wakeLock && navigator.wakeLock)
    navigator.wakeLock
      .request("screen")
      .then((lock) => {
        if (state !== "play" && state !== "check") lock.release();
        else wakeLock = lock;
      })
      .catch(() => {});
}
function resetInput() {
  lifts = [0, 0];
  down = [false, false];
  pointers.clear();
}
// Stops everything that belongs to a song.
function leave() {
  session++;
  cancelImport();
  audio.stopPreview();
  audio.stop();
  camera.stop();
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  round = null;
  running = false;
  resetInput();
}
async function begin() {
  if (options.terms !== TERMS) return open("welcome");
  audio.unlock(options);
  leave();
  elapsed = 0;
  const token = session,
    song = picked(),
    from = state;
  const loading = sound(song);
  loading.catch(() => {});
  tune = null;
  const label =
    from === "mine"
      ? $("playOwn")
      : from === "songs"
        ? $("playSong")
        : $("begin");
  if (isCamera()) look();
  else label.textContent = "Loading";
  keepAwake();
  try {
    const result = await loading;
    if (token !== session) return;
    tune = result;
    if (!isCamera()) start();
  } catch (error) {
    console.warn(error);
    if (token !== session) return;
    trouble({
      title: "This song did not load",
      message: navigator.onLine
        ? "Something went wrong on the way. Try again, or choose another song."
        : "You are offline. Songs you already played still work.",
      code: error.message,
      song: true,
    });
  } finally {
    label.textContent = "Play";
    label.classList.remove("long");
  }
}
$("begin").onclick = begin;
$("agree").onclick = () => {
  options.terms = TERMS;
  save();
  const from = trail.pop();
  state = from ?? "home";
  begin();
};
// What is playing, with its loudness as a row of bars.
let wave = [],
  waved = -1;
function card(song) {
  $("disc").replaceChildren(cover(song));
  $("nowSong").textContent = song.name;
  $("nowBy").textContent = isOwn(song) ? "Your music" : song.artist;
  const beats = isOwn(song)
    ? (song.analysis.loud ?? [1])
    : song.beats.map((_, i) =>
        [...song.chart.slice(4 * i, 4 * i + 4)].reduce((a, b) => a + +b, 3),
      );
  const size = beats.length / 44;
  wave = Array.from({ length: 44 }, (_, i) => {
    const part = beats.slice(
      Math.floor(i * size),
      Math.max(Math.floor(i * size) + 1, Math.floor((i + 1) * size)),
    );
    return part.reduce((a, b) => a + b, 0) / part.length || 0;
  });
  const top = Math.max(...wave);
  wave = wave.map((v) => Math.max(1, Math.round(8 * (v / top) ** 1.6)));
  waved = -1;
}
function drawWave(share) {
  const at = Math.floor(44 * share);
  if (at === waved) return;
  waved = at;
  const c = $("wave"),
    pen = c.getContext("2d");
  c.width = 131;
  c.height = 8;
  wave.forEach((h, i) => {
    pen.fillStyle = i <= at ? "#ffd23f" : "#6b55a8";
    pen.fillRect(3 * i, 8 - h, 2, h);
  });
}
function start() {
  const again = !!round;
  trail = [];
  lastSeen = performance.now();
  say(0, "");
  say(1, "");
  $("count").textContent = "";
  delete $("play").dataset.over;
  if (!again) {
    const song = picked();
    round = new Round(
      options.level,
      judge,
      chart(song),
      isOwn(song) ? leadIn + 1000 * song.length + 300 : songLength(song),
      isCamera(),
    );
    round.song = song;
    round.id = resultKey(song);
    scene.clear();
    card(song);
    tally();
    audio.play(0, tune);
    running = true;
  } else {
    // A moment to find the rhythm again after a break.
    resumeAt = performance.now() + 1800;
    running = false;
  }
  fuel();
  go("play");
}
// The energy is gone. The picture closes, and once a day you may go on.
const LAST = 5; // seconds to decide
let lostAt = 0,
  beaten = -1;
const today = () => new Date().toLocaleDateString("en-CA");
function lose() {
  lostAt = performance.now();
  elapsed = audio.position();
  running = false;
  audio.wind();
  navigator.vibrate?.([90, 60, 220]);
  resetInput();
  fuel();
  $("play").dataset.over = "";
  $("count").textContent = $("tip").textContent = "";
}
function offer() {
  const share = Math.round((100 * elapsed) / round.duration);
  $("reached").textContent =
    `You made it through ${share}% of ${round.song.name}.`;
  go("lost");
}
$("goOn").onclick = () => {
  if (state !== "lost") return;
  options.continued = today();
  save();
  audio.unlock(options);
  round.revive();
  tally();
  start();
};
$("notNow").onclick = () => state === "lost" && finish();
function pause(reason = "") {
  if (state !== "play" || round.failed) return;
  if (running) elapsed = audio.position();
  running = false;
  round.rest();
  audio.stop();
  camera.stop();
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  resetInput();
  $("reason").textContent = reason;
  go("paused");
}
function resume() {
  audio.unlock(options);
  keepAwake();
  if (isCamera()) look();
  else start();
}
$("pause").onclick = () => pause();
$("resume").onclick = resume;
$("quit").onclick = home;
function finish() {
  const { score, missed, perfect, good, longest, id, song, failed } = round;
  const steps = perfect + good,
    share = steps / round.notes.length,
    reached = Math.round((100 * elapsed) / round.duration);
  if (isCamera()) options.delay = Math.round(timing.offset);
  const before = options.results[id] ?? 0;
  const had = options.steps;
  leave();
  if (!failed) options.results[id] = Math.max(score, before);
  options.steps += steps;
  save();
  $("played").textContent = song.name;
  $("verdict").textContent = failed
    ? "Failed"
    : !missed
      ? "Not one missed"
      : share > 0.95
        ? "So close"
        : share > 0.8
          ? "Well stepped"
          : share > 0.5
            ? "Good start"
            : "Warming up";
  $("total").textContent = points.format(score);
  $("record").textContent = failed
    ? `You made it through ${reached}% of the song`
    : !before
      ? `Your longest streak was ${longest} ${longest === 1 ? "step" : "steps"}`
      : score > before
        ? `Your best so far, by ${points.format(score - before)}`
        : `Your best is ${points.format(before)}`;
  const clean = perfect / Math.max(1, steps);
  triumph = !failed && share > 0.8;
  scene.sore = failed;
  $("again").className = failed ? "main" : "line";
  $("next").className = failed ? "line" : "main";
  $("rank").textContent =
    !failed && share > 0.97 && clean > 0.55
      ? "S"
      : !failed && share > 0.92
        ? "A"
        : !failed && share > 0.8
          ? "B"
          : !failed && share > 0.6
            ? "C"
            : "D";
  $("bars").replaceChildren(
    ...[
      ["Perfect", perfect],
      ["Good", good],
      ["Missed", missed],
    ].map(([name, n]) => {
      const box = document.createElement("div"),
        label = document.createElement("span"),
        count = document.createElement("b");
      label.textContent = name;
      count.textContent = n;
      box.append(count, label);
      return box;
    }),
  );
  const earned = shoes.findLast(
    (s) => s.steps > had && s.steps <= options.steps,
  );
  $("news").textContent = earned ? `New shoes: ${earned.name}` : "";
  go("results");
}
$("again").onclick = begin;
$("next").onclick = () => {
  const list = isOwn(picked()) ? own : songs;
  const at = list.findIndex((s) => s.id === picked().id);
  options.song = list[(at + 1) % list.length].id;
  save();
  begin();
};

// -------------------------------------------------------- Camera and light

const camera = new Camera($("camera"), seen, (error, stage) => {
  const issue = cameraIssue(error, stage);
  if (running) elapsed = audio.position();
  running = false;
  audio.stop();
  if (!issue.preview) camera.stop();
  resetInput();
  trouble({ ...issue, code: error.name || "Capture failed" });
});
function trouble({ title, message, code, preview, song }) {
  session++;
  trail = [];
  $("issue").textContent = title;
  $("remedy").textContent = message;
  $("code").textContent = code;
  $("retry").textContent = preview ? "Start preview" : "Try again";
  $("copyLink").hidden = !!preview || !!song;
  $("copyLink").textContent = "Copy game link";
  $("address").hidden = true;
  $("fallback").textContent = song ? "Other songs" : "Use fingers";
  $("trouble").dataset.about = song ? "song" : "camera";
  go("trouble");
}
$("retry").onclick = () => {
  if ($("trouble").dataset.about === "song") return begin();
  keepAwake();
  look(!!camera.video.srcObject?.active);
};
$("fallback").onclick = () => {
  if ($("trouble").dataset.about === "song") {
    home();
    return open("songs");
  }
  options.mode = "touch";
  save();
  camera.stop();
  if (round) {
    round.camera = false;
    resume();
  } else begin();
};
$("copyLink").onclick = async () => {
  const url = new URL("./", document.baseURI).href;
  try {
    await navigator.clipboard.writeText(url);
    $("copyLink").textContent = "Link copied";
  } catch {
    $("address").hidden = false;
    $("address").value = url;
    $("address").select();
  }
};
camera.onLight = () => {
  const { on, supported } = camera.light;
  $("torch").disabled = !supported;
  $("torch").textContent = on ? "Light is on" : "Light";
  $("torch").setAttribute("aria-pressed", on);
};
let complaint = null;
$("torch").onclick = async () => {
  try {
    complaint = null;
    await camera.toggleLight();
  } catch {
    complaint = { until: performance.now() + 3200 };
  }
};
$("flip").onclick = () => {
  options.frontCamera = !options.frontCamera;
  save();
  camera.stop();
  look();
};
// Shows the camera picture, so that the player can line up both feet.
async function look(again = false) {
  const token = ++session;
  $("start").disabled = true;
  $("start").textContent = round ? "Go on" : "Start";
  $("leftCount").textContent = $("rightCount").textContent = "0";
  $("counts").hidden = true;
  $("torch").disabled = true;
  $("prompt").textContent = "Waiting for the camera";
  $("advice").textContent = "Choose Allow if your phone asks for it.";
  trail = [];
  go("check");
  if (!round) {
    // `begin` loads the song, unless the camera was opened a second time.
    sound(picked()).then(
      (result) => token === session && (tune = result),
      () => {},
    );
  }
  try {
    await (again
      ? camera.play()
      : camera.start(options.sensitivity, options.frontCamera));
    if (token === session) $("counts").hidden = false;
  } catch (error) {
    if (token === session) camera.onError(error);
  }
}
function advice({ dark, shaky }) {
  const [left, right] = ["leftCount", "rightCount"].map((id) =>
    Number($(id).textContent),
  );
  if (complaint && performance.now() < complaint.until)
    return ["The light did not switch", "Try a brighter spot instead."];
  if (dark)
    return [
      "Too dark",
      camera.light.supported
        ? "Turn on the light or move somewhere brighter."
        : "Move somewhere brighter, so the camera can see your feet.",
    ];
  if (shaky)
    return [
      "Hold the phone steadier",
      options.frontCamera
        ? "Lean it against something firm."
        : "Rest your elbows on your body, or try the front camera.",
    ];
  if (left && right)
    return [
      "Ready",
      "Did the correct side light up? If not, drag the line between your feet.",
    ];
  if (left || right)
    return [
      `Now your ${left ? "right" : "left"} foot`,
      "Lift it, stomp, slide it or tap your toes.",
    ];
  return [
    "One foot on each side",
    options.frontCamera
      ? "Step back until you see both feet. Then move one of them."
      : "Hold the phone above your feet, screen up. Then move one of them.",
  ];
}
// Every camera picture comes through here.
function seen(result, now) {
  const { ready, feet } = result;
  if (state === "check") {
    // Trying it out gives feedback, but never stands in the way of starting.
    feet.forEach((foot, lane) => {
      if (!foot.fresh) return;
      const counter = $(lane ? "rightCount" : "leftCount");
      counter.textContent = Number(counter.textContent) + 1;
      scene.stamp(lane, now, 0, { ...camera.toes[lane] });
      audio.blip(lane ? 1.4 : 1.16);
    });
    $("start").disabled = !(ready && tune);
    const [prompt, tip] = advice(result);
    if ($("prompt").textContent !== prompt) $("prompt").textContent = prompt;
    if ($("advice").textContent !== tip) $("advice").textContent = tip;
    return;
  }
  if (state !== "play") return;
  if (ready) lastSeen = now;
  // Where the music was when the camera saw something happen.
  const heard = (time) => audio.position() - (performance.now() - time);
  feet.forEach((foot, lane) => (down[lane] = foot.moving));
  if (running) round.track(feet, heard, timing);
}
$("start").onclick = () => {
  audio.unlock(options);
  camera.motion.settle(performance.now());
  start();
};
// Drag the line between the feet.
let dragging = false;
function drag(e) {
  const film = scene.film;
  if (!dragging || !film || state !== "check") return;
  const box = $("stage").getBoundingClientRect();
  camera.split((e.clientX - box.left - film.place[0]) / film.place[2]);
}
$("check").onpointerdown = (e) => {
  if (e.target.closest("button") || !scene.film) return;
  if (Math.abs(e.clientX - scene.line) > 44) return;
  dragging = true;
  $("check").setPointerCapture?.(e.pointerId);
  drag(e);
};
$("check").onpointermove = drag;
$("check").onpointerup = $("check").onpointercancel = () => (dragging = false);

// ------------------------------------------------------- Fingers and keys

function input(lane, on) {
  if (isCamera() || state !== "play") return;
  if (running && on && !down[lane]) round.press(lane, audio.position());
  down[lane] = on;
}
[...$("pads").children].forEach((pad, lane) => {
  pad.onpointerdown = (e) => {
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, lane);
    input(lane, true);
  };
  pad.onlostpointercapture =
    pad.onpointerup =
    pad.onpointercancel =
      (e) => {
        if (
          pointers.delete(e.pointerId) &&
          ![...pointers.values()].includes(lane)
        )
          input(lane, false);
      };
});
const keys = { ArrowLeft: 0, ArrowRight: 1, KeyA: 0, KeyD: 1 };
addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "Escape") {
    if (state === "play") pause();
    else if (state === "lost") finish();
    else if (state === "paused") resume();
    else if (state !== "home") back();
  }
  if (keys[e.code] != null) input(keys[e.code], true);
});
addEventListener("keyup", (e) => {
  if (keys[e.code] != null) input(keys[e.code], false);
});
// A game does not zoom. Safari ignores the setting in the page itself.
for (const type of ["gesturestart", "gesturechange", "dblclick"])
  document.addEventListener(type, (e) => e.preventDefault(), {
    passive: false,
  });
document.addEventListener(
  "touchmove",
  (e) => e.touches.length > 1 && e.preventDefault(),
  { passive: false },
);
document.addEventListener("contextmenu", (e) => {
  if (!e.target.closest("a")) e.preventDefault();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  audio.stopPreview();
  if (state === "check") home();
  else pause();
});
addEventListener("pagehide", () => camera.stop());

// ------------------------------------------------------------- Feedback

const words = all(".word");
const quiet = [0, 0]; // when each word goes away
function say(lane, text, kind = "") {
  const el = words[lane];
  el.textContent = text;
  el.dataset.kind = kind;
  quiet[lane] = performance.now() + 620;
  if (!text) return;
  el.classList.remove("pop");
  void el.offsetWidth; // start the animation over
  el.classList.add("pop");
}
function tally() {
  $("score").textContent = points.format(round.score);
  const { combo } = round,
    el = $("streak");
  el.hidden = combo < 2;
  if (el.firstChild.textContent === String(combo)) return;
  el.firstChild.textContent = combo;
  el.dataset.hot = combo >= 50 ? 2 : combo >= 20 ? 1 : 0;
  el.classList.remove("pop");
  void el.offsetWidth;
  el.classList.add("pop");
}
// The bar with the heart.
let fuelled;
function fuel() {
  const el = $("energy"),
    { energy } = round,
    full = Math.round(100 * energy);
  if (full === fuelled) return;
  if (full < fuelled) {
    el.classList.remove("hurt");
    void el.offsetWidth;
    el.classList.add("hurt");
  }
  fuelled = full;
  el.ariaValueNow = full;
  el.dataset.state = energy < 0.3 ? "low" : energy < 0.55 ? "half" : "full";
  el.querySelector("b").style.width = full + "%";
}
$("energy").onanimationend = (e) =>
  e.animationName === "hurt" && e.currentTarget.classList.remove("hurt");
function judge(result, lane, offset = 0) {
  tally();
  if (result === "FAILED") return lose();
  const now = performance.now();
  if (["PERFECT", "GOOD", "HOLD"].includes(result)) {
    scene.stamp(lane, now, result === "GOOD" ? 0.6 : 0.95);
    audio.blip(lane ? 1.4 : 1.16);
  }
  say(
    lane,
    {
      PERFECT: "Perfect",
      GOOD: !offset ? "Good" : offset < 0 ? "A bit early" : "A bit late",
      HOLD: "Stay",
      HELD: "Held",
      MISS: "Missed",
      EXTRA: "Extra tap",
      "WRONG FOOT": "Other foot",
      "LET GO": "Let go",
    }[result],
    { PERFECT: "best", HELD: "best", GOOD: "", HOLD: "" }[result] ?? "bad",
  );
}
let placed;
function placeWords() {
  const { place } = scene;
  if (!place) return;
  const key = [...place.lanes, place.frame.top, place.half].join();
  if (key === placed) return;
  placed = key;
  words.forEach((el, lane) => {
    el.style.left = place.lanes[lane] - place.half + "px";
    el.style.width = 2 * place.half + "px";
    el.style.top = place.frame.top - 26 + "px";
  });
}
function hint() {
  const song = options.steps === 0 && elapsed > 1900 && elapsed < 9000;
  if (isCamera() && performance.now() - lastSeen > 500)
    return "The camera can’t see your feet";
  return song
    ? isCamera()
      ? "Step when a tile lands in the frame"
      : "Tap a side when its tile lands in the frame"
    : "";
}
// Where the words at the bottom of a page begin.
function lowest() {
  const el = { check: $("prompt") }[state];
  return el ? el.getBoundingClientRect().top - 4 : undefined;
}
let lastDraw = -Infinity;
function frame(now) {
  requestAnimationFrame(frame);
  if (state === "play" && round.failed) {
    if (now - lostAt > 1900) options.continued === today() ? finish() : offer();
  } else if (state === "lost") {
    const left = String(LAST - Math.floor((now - lostAt - 1900) / 1000)),
      el = $("left");
    if (left <= 0) finish();
    else if (el.textContent !== left) {
      el.textContent = left;
      el.classList.remove("pop");
      void el.offsetWidth;
      el.classList.add("pop");
      audio.blip(0.7);
    }
  } else if (state === "play") {
    let count = "";
    if (!running) {
      count = String(Math.max(1, Math.ceil((resumeAt - now) / 600)));
      if (now >= resumeAt) {
        audio.play(elapsed, tune);
        running = true;
        count = "";
      }
    } else {
      elapsed = audio.position();
      if (isCamera() && performance.now() - lastSeen > 1600)
        pause("The camera can’t see enough. Check the light and the lens.");
      else {
        // Camera steps arrive a little after they happen.
        round.update(
          elapsed,
          down,
          isCamera() ? 160 + Math.max(0, timing.offset) : 0,
        );
        if (elapsed < 1500) count = String(3 - Math.floor(elapsed / 500));
        if (!round.failed && elapsed >= round.duration) finish();
      }
    }
    if (state === "play" && !round.failed) {
      fuel();
      if ($("count").textContent !== count) $("count").textContent = count;
      const tip = hint();
      if ($("tip").textContent !== tip) $("tip").textContent = tip;
      drawWave(Math.min(1, elapsed / round.duration));
      words.forEach((el, lane) => {
        if (el.textContent && performance.now() > quiet[lane])
          el.textContent = "";
        // A foot in the air, for the drawn shoes.
        lifts[lane] += ((down[lane] ? 1 : 0) - lifts[lane]) * 0.4;
      });
      placeWords();
    }
    if (round && isCamera())
      camera.motion.both = running && round.both(elapsed - timing.offset);
  }
  // Behind a list, the street does not need every refresh.
  const busy = ["play", "check", "home", "results", "shoes"].includes(state);
  if (!busy && scene.shown[scene.shot] >= 1 && now - lastDraw < 45) return;
  lastDraw = now;
  const song = picked(),
    beat = music(song, now);
  if (running && scene.danger > 0.45 && beat.index !== beaten)
    audio.thump(scene.danger);
  beaten = beat.index;
  scene.draw(now, {
    ...beat,
    world: worldOf(song),
    low: lowest(),
    shoe: state === "shoes" ? tried : options.shoe,
    locked: state === "shoes" && findShoe(tried).steps > options.steps,
    round,
    elapsed,
    lifts,
    camera: isCamera(),
    moving: running,
    film: isCamera() ? camera.film() : null,
  });
}
let triumph = false; // the giant celebrates a good round
// Where the music is: which beat, how far into it, and the mood of this part.
let beats = {};
function music(song, now) {
  if (beats.id !== song.id) beats = { id: song.id, ...rhythm(song) };
  const sample = heard === song ? audio.previewAt() : null;
  const at =
    round && !round.failed ? elapsed : sample === null ? null : leadIn + sample;
  if (at === null) {
    const t = now / (60000 / (song.bpm || 120));
    return {
      index: Math.floor(t),
      phase: t % 1,
      mood: state === "results" && triumph ? "peak" : "verse",
    };
  }
  const list = beats.beats;
  let low = 0,
    high = list.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (list[mid] <= at) low = mid;
    else high = mid - 1;
  }
  const length = (list[low + 1] ?? list[low] + 500) - list[low];
  return {
    index: low,
    phase: Math.max(0, Math.min(1, (at - list[low]) / length)) % 1,
    mood: beats.moods.findLast((m) => m.from <= at)?.mood ?? "intro",
    lively: !round,
  };
}

ownSongs()
  .then((list) => {
    own = list.sort((a, b) => (a.id < b.id ? 1 : -1));
    show();
    if (state === "mine" && !importing) listOwn();
  })
  .catch(() => {});
save();
if (location.pathname.endsWith("/remix.html")) open("mine");
requestAnimationFrame(frame);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.warn);
