import "./style.css";
import { initScene, render, setWorld, stamp, clearPrints } from "./scene.js";
import { Round } from "./game.js";

import { leadIn, videoChart } from "./beats.js";
import { importSong } from "./import-song.js";
import { cameraIssue, looksFront } from "./capture.js";
import { Camera } from "./camera.js";
import { Timing } from "./timing.js";
import { Picker, clock } from "./picker.js";
import {
  songs,
  findSong,
  songChart,
  songLength,
  timeOf,
  rank,
  better,
} from "./songs.js";
import { songUrl, worldUrl } from "./media.js";
import { Plan, FREE_GAMES, COUNTS_AFTER, freeSongs } from "./plan.js";
import { Share } from "./share.js";
import * as audio from "./audio.js";
const $ = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const panel = $("panel");
const TERMS = "2026-12-31"; // ask again after a change that matters
const inApp = import.meta.env.VITE_APP === "1";
const plan = new Plan(inApp, localStorage);
const share = new Share(import.meta.env.VITE_SYNC_URL || "", localStorage);
const options = {
  rearCamera: true,
  best: 0,
  mode: "camera",
  level: "normal",
  song: "step-sync",
  scores: {}, // the best result for every song and difficulty
  terms: "", // the version of the terms the player agreed to
  chartVersion: 2,
  sensitivity: "normal",
  frontCamera: false,
  delay: 0, // ms between the music and the player's steps on the camera
  music: true,
  effects: true,
  muted: false,
};
try {
  const saved = JSON.parse(localStorage.getItem("stepsync"));
  Object.assign(options, saved);
  delete options.timing; // from the old toe tracker
  if (!saved?.rearCamera) options.mode = "camera";
  if (!saved?.chartVersion && options.level === "easy")
    options.level = "normal";
} catch {}
const digits = (n) => String(n).padStart(6, "0");
let upload = null, // the music of a video
  tune = null, // the decoded audio of the chosen song
  importing = null,
  trackError = "";
const picked = () => findSong(options.song);
const chart = () =>
  upload
    ? videoChart(upload.analysis, options.level)
    : songChart(picked(), options.level);
const roundLength = () =>
  upload
    ? upload.leadIn + Math.ceil(upload.buffer.duration * 1000) + 500
    : songLength(picked());
// Where the music is between two beats, from 0 to 1.
function beat(time) {
  if (upload) return 1;
  const song = picked(),
    length = 60000 / song.bpm;
  const since = song.original ? time : time - leadIn - timeOf(song, 0, 0);
  return since < 0 ? 1 : (since % length) / length;
}
async function loadTune() {
  if (upload) return (tune = upload);
  const song = picked();
  tune = null;
  const result = await audio.load(song, songUrl(song), leadIn);
  if (!upload && song === picked()) tune = result;
  return result;
}
function dress() {
  const pack = upload ? "neon" : picked().pack;
  if (document.body.dataset.world === pack) return;
  document.body.dataset.world = pack;
  for (const size of ["narrow", "mid", "wide"]) {
    const url = worldUrl(pack, size);
    const name = "--world-" + size;
    if (url)
      document.body.style.setProperty(
        name,
        `url("${new URL(url, document.baseURI)}")`,
      );
    else document.body.style.removeProperty(name);
  }
  setWorld(pack);
}
function updateTrack() {
  const song = picked();
  const tempo = upload ? upload.analysis.bpm : song.bpm;
  $("trackName").textContent = upload
    ? upload.name.replace(/\.[^.]+$/, "")
    : song.name;
  $("trackTime").textContent =
    clock(upload ? Math.round(upload.buffer.duration) : song.length) +
    (tempo ? " · " + tempo + " BPM" : " · Free rhythm");
  $("trackRow").querySelector(".pill").textContent = importing
    ? "Cancel"
    : "Change";
  $("restore").hidden = !upload || !!importing;
  $("trackRow").classList.toggle("busy", !!importing);
  $("trackMessage").classList.toggle("error", !!trackError);
  if (!importing)
    $("trackMessage").textContent =
      trackError ||
      (options.muted || !options.music ? "Music is off in Settings." : "");
  $("begin").disabled = !!importing;
}
function cancelImport() {
  importing?.abort();
  importing = null;
  trackError = "";
  updateTrack();
}
$("pickVideo").onclick = () => {
  if (plan.block(null)) openPro("video");
  else $("videoFile").click();
};
$("trackRow").onclick = () => {
  if (importing) cancelImport();
  else openSongs();
};
$("restore").onclick = () => {
  upload = null;
  trackError = "";
  save();
};
const picker = new Picker($("packs"), $("songList"), {
  status: (song) => ({
    rank: ["expert", "hard", "normal", "easy"]
      .map((level) => options.scores[song.id + ":" + level]?.rank)
      .reduce((a, b) => (b && (!a || better(b, a)) ? b : a), undefined),
    locked: plan.block(song) === "song",
    limited: !plan.open,
  }),
  onPick: async (song) => {
    options.song = song.id;
    upload = null;
    trackError = "";
    save();
    audio.unlock(options);
    audio.stopPreview();
    $("useSong").textContent = "Loading…";
    try {
      const result = await loadTune();
      if (state !== "songs" || picked() !== song) return;
      const from = song.original ? 16000 : timeOf(song, song.chorus, 0);
      if (!options.muted) audio.preview(result, from / 1000);
    } catch {
      if (state === "songs" && picked() === song)
        $("useSong").textContent = "No connection. Tap to try again";
      return;
    }
    $("useSong").textContent = "Play this song";
  },
});
function openSongs() {
  $("useSong").textContent = "Play this song";
  openPanel("songs");
  picker.show(picked().pack, upload ? "" : picked().id);
  picker.list
    .querySelector("[aria-pressed=true]")
    ?.scrollIntoView({ block: "nearest" });
}
$("browse").onclick = $("otherSong").onclick = openSongs;
$("useSong").onclick = () => {
  audio.stopPreview();
  openPanel("setup");
};
$("videoFile").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file || !["setup", "songs"].includes(state)) return;
  cancelImport();
  audio.stopPreview();
  openPanel("setup");
  const task = (importing = new AbortController());
  const setStatus = (text) => {
    if (importing === task) $("trackMessage").textContent = text;
  };
  updateTrack();
  setStatus("Reading audio…");
  try {
    const result = await importSong(file, setStatus, task.signal);
    if (importing === task) upload = { ...result, leadIn };
  } catch (error) {
    if (importing === task) trackError = error.message;
  } finally {
    if (importing === task) {
      importing = null;
      save();
    }
  }
};
let state = "home",
  round,
  elapsed = 0,
  lastSeen,
  announceUntil,
  resumeAt,
  wakeLock,
  session = 0;
let down = [false, false],
  lifts = [0, 0],
  flashes = [-999, -999],
  steps = [null, null]; // the block each moving foot has already reached
let timing = new Timing(options.delay);
const isCamera = () => options.mode === "camera";
const headings = {
  setup: "Play",
  songs: "Choose a song",
  welcome: "Before you play",
  consent: "Help train Sync?",
  pro: "Step Sync Pro",
  legal: "",
  settings: "Settings",
  guide: "How to play",
  calibrate: "Camera setup",
  paused: "Paused",
  results: "Track clear",
};
function save() {
  try {
    localStorage.setItem("stepsync", JSON.stringify(options));
  } catch {}
  $("best").textContent = digits(options.best);
  for (const k of ["music", "effects"]) {
    $(k).textContent = options[k] ? "On" : "Off";
    $(k).setAttribute("aria-pressed", options[k]);
  }
  for (const b of all(".audio")) {
    b.setAttribute("aria-label", options.muted ? "Unmute sound" : "Mute sound");
    b.querySelector("use").setAttribute(
      "href",
      options.muted ? "#muted" : "#sound",
    );
  }
  audio.setSound(options);
  for (const el of all("[data-choice] button"))
    el.setAttribute(
      "aria-pressed",
      options[el.parentElement.dataset.choice] === el.value,
    );
  const difficulty = {
    easy: "Steady beat",
    normal: "Mixed patterns",
    hard: "Quick doubles",
    expert: "Fast runs",
  }[options.level];
  $("chartInfo").textContent =
    chart().length + " notes · " + (upload ? "From video" : difficulty);
  updateTrack();
  dress();
  showPlan();
  showShare();
  $("quickSense").textContent =
    "Sensitivity · " +
    options.sensitivity[0].toUpperCase() +
    options.sensitivity.slice(1);
  $("flip").querySelector("span").textContent = options.frontCamera
    ? "Rear"
    : "Front";
  $("begin").textContent = isCamera() ? "Enable camera" : "Play now";
  $("hint").textContent = isCamera()
    ? options.frontCamera
      ? "Stand the phone on the floor with the screen facing you. Step, tap or stomp to the beat."
      : "Hold the phone above your feet with the screen up. Step, tap or stomp to the beat."
    : "Tap the matching side when a block reaches a shoe. You can also use the left and right arrow keys.";
  $("privacy").textContent = isCamera()
    ? share.on
      ? "This round’s video will be shared to train Sync."
      : "Video stays on this device. Nothing is recorded."
    : "";
  $("sense").textContent = {
    low: "Only big steps count. Helps if your hands shake.",
    normal: "Lift a foot, stomp, slide it or tap your toes.",
    high: "Picks up tiny movements. Keep the phone still.",
  }[options.sensitivity];
}
function openPanel(id) {
  if (state === "songs" && id !== "songs") audio.stopPreview();
  state = id;
  $("heading").textContent = headings[id];
  for (const el of all("#panel>section")) el.hidden = el.id !== id;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
function release() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}
function keepAwake() {
  if (!wakeLock && navigator.wakeLock)
    navigator.wakeLock
      .request("screen")
      .then((lock) => {
        if (!["calibrate", "playing", "resuming"].includes(state))
          lock.release();
        else wakeLock = lock;
      })
      .catch(() => {});
}
function resetInput() {
  lifts = [0, 0];
  down = [false, false];
  steps = [null, null];
  flashes = [-999, -999];
  pointers.clear();
}
function home() {
  cancelImport();
  share.cancel();
  audio.stopPreview();
  session++;
  camera.stop();
  release();
  audio.stop();
  round = null;
  resetInput();
  panel.close();
  state = "home";
  $("home").hidden = false;
  document.body.classList.remove("filming");
  $("hud").hidden = true;
  $("feed").hidden = true;
}
// The legal pages open on top of whatever was there before.
let behind;
for (const b of all("[data-legal]"))
  b.onclick = (e) => {
    e.preventDefault();
    behind = state;
    $("legalPage").src = "./" + b.dataset.legal + ".html";
    openPanel("legal");
    $("heading").textContent = b.textContent;
  };
$("legalBack").onclick = () => openPanel(behind);

function showPlan() {
  $("proSettings").hidden = !inApp;
  $("install").hidden = inApp;
  const left = plan.left();
  $("gamesLeft").hidden = plan.open;
  $("gamesLeft").textContent =
    left === 1
      ? "1 free game left today · Go Pro"
      : `${left} of ${FREE_GAMES} free games left today · Go Pro`;
  $("proState").textContent = plan.pro
    ? "Active. Thank you for supporting Step Sync."
    : `The free version has ${FREE_GAMES} games a day and ${freeSongs} songs.`;
  $("proAction").textContent = plan.pro ? "Manage subscription" : "See Pro";
}
let shop = null;
if (inApp)
  import("./shop.js")
    .then(({ Shop }) => {
      shop = new Shop((pro) => {
        plan.pro = pro;
        save();
        if (pro && state === "pro") openPanel("setup");
      });
      return shop.start();
    })
    .catch(console.warn);
const periods = { monthly: "Monthly", yearly: "Yearly", lifetime: "Lifetime" };
async function openPro(reason) {
  $("proReason").textContent =
    {
      song: `“${picked().name}” is a Pro song. The first song of every pack is free.`,
      games: `That was your last free game today. You get ${FREE_GAMES} new ones tomorrow.`,
      video: "Playing to the music of your own videos is part of Pro.",
    }[reason] || "Everything in the game, without limits.";
  $("proSongs").textContent = `All ${songs.length} songs`;
  openPanel("pro");
  const note = $("proMessage");
  note.textContent = "Loading prices…";
  $("products").replaceChildren();
  try {
    const products = await shop.load();
    note.textContent = products.length
      ? ""
      : "The App Store has no prices right now. Try again later.";
    for (const p of products) {
      const b = document.createElement("button"),
        name = document.createElement("strong"),
        price = document.createElement("span");
      name.textContent = periods[p.id.split(".").at(-1)] || p.name;
      price.textContent = p.price + (p.period ? " / " + p.period : " once");
      b.append(name, price);
      b.onclick = async () => {
        note.textContent = "";
        try {
          if ((await shop.buy(p.id)) === "pending")
            note.textContent = "Waiting for approval.";
        } catch (e) {
          note.textContent =
            "The purchase didn’t go through. " + (e.message || "");
        }
      };
      $("products").append(b);
    }
  } catch {
    note.textContent = "Couldn’t reach the App Store. Check your connection.";
  }
}
$("gamesLeft").onclick = () => openPro();
$("proAction").onclick = () => (plan.pro ? shop.manage() : openPro());
$("restorePro").onclick = async () => {
  $("proMessage").textContent = "Looking for your purchases…";
  try {
    if (!(await shop.restore()))
      $("proMessage").textContent =
        "No purchases found for this Apple Account.";
  } catch {
    $("proMessage").textContent =
      "Couldn’t reach the App Store. Try again later.";
  }
};

function showShare(message) {
  $("shareNote").hidden = $("shareSettings").hidden = !share.available;
  $("share").textContent = share.on ? "On" : "Off";
  $("share").setAttribute("aria-pressed", share.on);
  $("shareInfo").textContent =
    message ||
    (share.on
      ? "Clips from the rear camera are sent after every round. Turning this off deletes all of them."
      : share.undeleted
        ? "Sharing is off, but your clips could not be deleted yet. Tap the switch to try again."
        : "Off. No video leaves this device.");
}
async function stopSharing() {
  showShare("Deleting your clips…");
  try {
    await share.withdraw();
    save();
    showShare("Sharing is off and your clips are deleted.");
  } catch {
    save();
  }
}
$("share").onclick = () => {
  if (share.on || share.undeleted) stopSharing();
  else openConsent("settings");
};
let afterConsent;
function openConsent(next) {
  afterConsent = next;
  $("adult").checked = $("clips").checked = false;
  $("shareYes").disabled = true;
  openPanel("consent");
}
$("adult").onchange = $("clips").onchange = () =>
  ($("shareYes").disabled = !($("adult").checked && $("clips").checked));
const answered = () => {
  save();
  if (afterConsent === "settings") openPanel("settings");
  else begin();
};
$("shareYes").onclick = () => {
  share.agree({ adult: $("adult").checked, clips: $("clips").checked });
  answered();
};
$("shareNo").onclick = () => {
  share.decline();
  answered();
};
$("agree").onclick = () => {
  options.terms = TERMS;
  save();
  begin();
};
for (const b of all("[data-open]")) b.onclick = () => openPanel(b.dataset.open);
for (const b of all("[data-close],.close")) b.onclick = home;
panel.oncancel = (e) => {
  e.preventDefault();
  if (state === "paused") resume();
  else home();
};
panel.onclick = (e) => {
  if (e.target !== panel || state === "paused") return;
  const r = panel.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    home();
};
for (const b of all(".audio"))
  b.onclick = () => {
    options.muted = !options.muted;
    save();
    audio.unlock(options);
    audio.blip();
  };
for (const k of ["music", "effects"])
  $(k).onclick = () => {
    options[k] = !options[k];
    if (options[k]) options.muted = false;
    save();
  };
for (const b of all("[data-choice] button"))
  b.onclick = () => {
    options[b.parentElement.dataset.choice] = b.value;
    save();
  };
function setLive(ok) {
  const el = $("live");
  if (el.classList.contains("lost") === !ok) return;
  el.classList.toggle("lost", !ok);
  el.lastChild.textContent = ok ? " Watching your feet" : " Too dark";
}
function trackingError(error, stage) {
  session++;
  const issue = cameraIssue(error, stage);
  if (!issue.preview) camera.stop();
  if (state === "playing") elapsed = audio.position();
  release();
  audio.stop();
  resetInput();
  openPanel("calibrate");
  $("heading").textContent = "Camera";
  $("cameraPlay").hidden = true;
  $("tapTest").hidden = true;
  $("status").dataset.ready = "false";
  $("status").textContent = issue.title;
  $("framing").textContent = issue.message;
  $("recovery").hidden = false;
  $("errorCode").textContent = error.name || "Capture failed";
  $("retry").textContent = issue.preview ? "Start preview" : "Try again";
  $("copyLink").hidden = !!issue.preview;
  $("copyLink").textContent = "Copy game link";
  $("address").hidden = true;
  $("fallback").textContent = "Play with touch";
}
$("retry").onclick = () => {
  keepAwake();
  setupCamera(!!camera.video.srcObject?.active);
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
$("flip").onclick = () => {
  if (state !== "calibrate") return;
  options.frontCamera = !options.frontCamera;
  save();
  camera.stop();
  setupCamera();
};
$("quickSense").onclick = () => {
  options.sensitivity = { normal: "high", high: "low", low: "normal" }[
    options.sensitivity
  ];
  camera.sensitivity = options.sensitivity;
  camera.motion.setSensitivity(options.sensitivity);
  save();
};
function setupPrompt({ dark, shaky }) {
  const [left, right] = ["leftCount", "rightCount"].map((id) =>
    Number($(id).textContent),
  );
  if (dark)
    return [
      "Too dark",
      options.frontCamera || camera.torch.classList.contains("unsupported")
        ? "Move somewhere brighter so the camera can see your feet."
        : "Turn on the flashlight or move somewhere brighter.",
    ];
  if (shaky)
    return [
      "Hold the phone steadier",
      options.frontCamera
        ? "The picture keeps moving. Lean the phone against something firm."
        : "Rest your elbows on your body, or tap Front and stand the phone on the floor.",
    ];
  if (left && right)
    return [
      "Ready to play",
      "Does the correct side light up? If not, move the phone or drag the line between your feet.",
    ];
  if (left || right)
    return [
      "Now move your " + (left ? "right" : "left") + " foot",
      "Lift it, stomp, slide it or tap your toes.",
    ];
  return [
    "One foot on each side of the line",
    options.frontCamera
      ? "Step back until you see both feet. Then move each foot. Its side lights up."
      : "Point the phone down at both feet. Then move each foot. Its side lights up.",
  ];
}
function trackingFrame(result, now) {
  const { ready, feet } = result;
  if (state === "calibrate") {
    // Trying it out gives feedback, but never gates the Start button.
    feet.forEach((foot, i) => {
      if (!foot.fresh) return;
      const counter = $(i ? "rightCount" : "leftCount");
      counter.textContent = String(Number(counter.textContent) + 1);
      camera.mark(i, "GOOD");
      audio.blip(i ? 1.4 : 1.16);
    });
    if (ready && tune) $("cameraPlay").disabled = false;
    const [prompt, tip] = setupPrompt(result);
    if ($("status").textContent !== prompt) {
      $("status").textContent = prompt;
      $("status").dataset.ready = String(prompt === "Ready to play");
    }
    if ($("framing").textContent !== tip) $("framing").textContent = tip;
    return;
  }
  if (state !== "playing" && state !== "resuming") return;
  if (ready) {
    lastSeen = now;
    setLive(true);
  }
  // Where the music was when the camera saw something happen.
  const heard = (time) => audio.position() - (performance.now() - time);
  for (const [i, foot] of feet.entries()) {
    // The shoe on the road lifts as soon as the foot moves.
    lifts[i] = foot.moving
      ? Math.max(0.4, Math.min(1, foot.level / 9))
      : Math.min(0.12, foot.level / 20);
    down[i] = foot.moving;
    if (state !== "playing") continue;
    if (foot.fresh) share.step(i, foot.began);
    if (foot.started)
      steps[i] = round.step(i, heard(foot.began) - timing.offset, false);
    if (foot.at !== null) {
      const beat = heard(foot.at),
        offset = timing.offset;
      // Learn from landings, unless this player steps off on the beat.
      if (!steps[i]?.perfect) timing.learn(round.notes, i, beat);
      round.step(i, beat - offset, true);
      steps[i] = null;
    } else if (foot.moving) round.moving(i, heard(foot.seen) - timing.offset);
  }
}
$("cameraPlay").onclick = () => {
  if (state !== "calibrate" || $("cameraPlay").disabled) return;
  audio.unlock(options);
  lastSeen = performance.now();
  camera.motion.settle(lastSeen);
  startPlaying();
};
const camera = new Camera($("feed"), trackingFrame, trackingError);
async function setupCamera(retryPreview = false) {
  $("recovery").hidden = true;
  const token = ++session;
  $("cameraPlay").hidden = true;
  $("cameraPlay").disabled = true;
  $("tapTest").hidden = true;
  $("leftCount").textContent = $("rightCount").textContent = "0";
  openPanel("calibrate");
  $("preview").append($("feed"));
  $("status").dataset.ready = "false";
  $("status").textContent = "Waiting for camera";
  $("framing").textContent = "Choose Allow if your phone asks for the camera.";
  $("fallback").textContent = "Use touch instead";
  if (!tune) loadTune().catch(() => {});
  try {
    const playing = await (retryPreview
      ? camera.play()
      : camera.start(options.sensitivity, options.frontCamera));
    if (!playing || token !== session) return;
    $("cameraPlay").hidden = false;
    $("tapTest").hidden = false;
    $("cameraPlay").textContent = round ? "Resume" : "Start game";
  } catch (e) {
    if (token === session) trackingError(e);
  }
}
async function begin() {
  if (importing || state === "loading") return;
  if (options.terms !== TERMS) return openPanel("welcome");
  const reason = plan.block(upload ? null : picked());
  if (reason) return openPro(reason);
  if (isCamera() && share.available && !share.asked) return openConsent("game");
  audio.unlock(options);
  audio.stop();
  audio.stopPreview();
  round = null;
  elapsed = 0;
  resetInput();
  keepAwake();
  trackError = "";
  const loading = loadTune();
  if (isCamera()) setupCamera();
  else {
    openPanel("setup");
    state = "loading";
    $("begin").disabled = true;
    $("begin").textContent = "Loading…";
  }
  const token = session;
  try {
    await loading;
    if (state === "loading") startPlaying();
  } catch {
    if (state !== "loading" && (state !== "calibrate" || token !== session))
      return;
    camera.stop();
    release();
    trackError = "This song could not be loaded. Check your connection.";
    openPanel("setup");
  } finally {
    $("begin").disabled = !!importing;
    save();
  }
}
function startPlaying() {
  const restarting = !!round;
  panel.close();
  $("home").hidden = true;
  $("hud").hidden = false;
  $("touchpad").hidden = isCamera();
  $("live").hidden = !isCamera();
  document.body.classList.toggle("filming", isCamera());
  $("hud").append($("feed"));
  // Safari can pause inline video when it moves out of the setup dialog.
  if (isCamera()) {
    const video = camera.video;
    const token = session;
    video.play().catch(() => {
      if (token === session && (state === "playing" || state === "resuming"))
        pause("Camera interrupted. Resume to reconnect.");
    });
  }
  setLive(true);
  announceUntil = 0;
  if (restarting) {
    resumeAt = performance.now() + 1600;
    state = "resuming";
  } else {
    round = new Round(options.level, judge, chart(), roundLength(), isCamera());
    round.song = upload ? "video" : picked().id;
    clearPrints();
    const track = camera.video.srcObject?.getVideoTracks()[0];
    const filming =
      isCamera() &&
      share.start(track, options.frontCamera || (track && looksFront(track)), {
        song: round.song,
        level: options.level,
        sensitivity: options.sensitivity,
      });
    $("recording").hidden = !filming;
    $("progress").max = round.duration;
    $("score").textContent = digits(0);
    state = "playing";
    audio.play(0, tune);
  }
}
function pause(reason = "") {
  if (state !== "playing" && state !== "resuming") return;
  if (state === "playing") elapsed = audio.position();
  // Only complete rounds are worth sharing.
  share.cancel();
  $("recording").hidden = true;
  audio.stop();
  camera.stop();
  release();
  resetInput();
  $("reason").textContent = reason;
  openPanel("paused");
}
function resume() {
  audio.unlock(options);
  keepAwake();
  if (isCamera()) setupCamera();
  else startPlaying();
}
function finish() {
  const accuracy = Math.round(
    (100 * (round.perfect + round.good * 0.6)) /
      (round.notes.length + round.extras),
  );
  const letter = rank(accuracy, round.missed);
  sendClip(accuracy);
  audio.stop();
  camera.stop();
  release();
  if (isCamera()) options.delay = Math.round(timing.offset);
  const key = round.song + ":" + options.level;
  const before = upload ? null : options.scores[key];
  const record = round.score > (before?.score ?? 0);
  if (!upload)
    options.scores[key] = {
      score: Math.max(round.score, before?.score ?? 0),
      rank: before && !better(letter, before.rank) ? before.rank : letter,
    };
  options.best = Math.max(options.best, round.score);
  save();
  $("rank").textContent = letter;
  $("rank").className = "rank rank" + letter;
  $("played").textContent = $("trackName").textContent;
  $("record").textContent = record ? "New best!" : "Final score";
  $("total").textContent = digits(round.score);
  $("nextSong").hidden = !!upload;
  $("stats").replaceChildren();
  for (const [label, n] of [
    ["Accuracy", accuracy + "%"],
    ["Perfect", round.perfect],
    ["Good", round.good],
    ["Missed", round.missed],
    ...(isCamera() ? [] : [["Extra taps", round.extras]]),
    ["Max combo", round.longest],
  ]) {
    const row = document.createElement("div"),
      value = document.createElement("b");
    value.textContent = n;
    row.append(label, value);
    $("stats").append(row);
  }
  openPanel("results");
}
// Runs only for players who agreed to share their clips.
async function sendClip(accuracy) {
  const box = $("shared"),
    text = $("sharedText"),
    remove = $("unshare");
  box.hidden = !share.recording;
  $("recording").hidden = remove.hidden = true;
  if (box.hidden) return;
  text.textContent = "Sending this round to Sync…";
  const token = (box.token = {});
  const say = (message) => box.token === token && (text.textContent = message);
  try {
    const id = await share.finish(performance.now() - audio.position(), {
      accuracy,
      delay: Math.round(timing.offset),
      notes: round.notes.map((n) => [
        Math.round(n.at),
        n.lane,
        n.offset === undefined ? null : Math.round(n.offset),
      ]),
    });
    if (box.token !== token) return;
    if (!id) return (box.hidden = true);
    say("This round was shared to train Sync.");
    remove.hidden = false;
    remove.onclick = async () => {
      remove.hidden = true;
      try {
        await share.remove(id);
        say("Clip deleted.");
      } catch {
        say("Not deleted yet. Check your connection.");
        remove.hidden = false;
      }
    };
  } catch {
    say("This round was not shared. No connection to Sync.");
  }
}
$("nextSong").onclick = () => {
  // The next song this player can play, in the order of the list.
  const at = songs.indexOf(picked());
  for (let i = 1; i <= songs.length; i++) {
    const song = songs[(at + i) % songs.length];
    if (plan.block(song) === "song") continue;
    options.song = song.id;
    break;
  }
  save();
  begin();
};
$("begin").onclick = begin;
$("resume").onclick = resume;
$("pauseBtn").onclick = () => pause();
$("replay").onclick = begin;
$("fallback").onclick = () => {
  session++;
  camera.stop();
  options.mode = "touch";
  save();
  if (round) resume();
  else begin();
};
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  if (state === "calibrate") home();
  else pause();
});
window.addEventListener("pagehide", () => {
  camera.stop();
  release();
});
const pointers = new Map();
function input(i, on) {
  if (isCamera() || !["playing", "resuming"].includes(state)) return;
  if (state === "playing" && on && !down[i]) round.press(i, audio.position());
  down[i] = on;
  lifts[i] = on ? 1 : 0;
}
all("#touchpad button").forEach((b, i) => {
  b.onpointerdown = (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, i);
    input(i, true);
  };
  b.onlostpointercapture =
    b.onpointerup =
    b.onpointercancel =
      (e) => {
        if (pointers.delete(e.pointerId) && ![...pointers.values()].includes(i))
          input(i, false);
      };
});
const keys = { ArrowLeft: 0, ArrowRight: 1, KeyA: 0, KeyD: 1 };
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (e.code === "Escape" && !panel.open) {
    e.preventDefault();
    pause();
  }
  if (keys[e.code] != null) input(keys[e.code], true);
});
window.addEventListener("keyup", (e) => {
  if (keys[e.code] != null) input(keys[e.code], false);
});
function announce(text, sub = "", color = "var(--yellow)") {
  if ($("judgment").textContent !== text) $("judgment").textContent = text;
  $("judgment").style.color = color;
  if ($("streak").textContent !== sub) $("streak").textContent = sub;
}
function judge(text, i, offset = 0) {
  const error = ["EXTRA", "WRONG FOOT", "MISS"].includes(text);
  $("score").textContent = digits(round.score);
  if (text !== "MISS") camera.mark(i, text);
  if (!error) {
    flashes[i] = performance.now();
    stamp(i, flashes[i], text === "PERFECT");
    audio.blip(i ? 1.4 : 1.16);
  }
  const combo = round.combo > 1 ? round.combo + "x COMBO" : "";
  // Say which way to correct a step that was only good.
  const hint =
    text !== "GOOD" || !offset ? "" : offset < 0 ? "A BIT EARLY" : "A BIT LATE";
  announce(
    text,
    hint || combo,
    error ? "var(--pink)" : text === "GOOD" ? "var(--blue)" : "var(--yellow)",
  );
  announceUntil =
    elapsed + { easy: 460, normal: 330, hard: 220, expert: 160 }[options.level];
}
// How close the next block for each foot is, for the circles on the live feed.
function cues() {
  return [0, 1].map((lane) => {
    const n = round.notes.find((n) => !n.done && n.lane === lane);
    if (!n) return 0;
    if (n.active) return 1 + Math.max(0, (elapsed - n.at) / n.hold);
    return Math.max(0, Math.min(0.999, 1 - (n.at - elapsed) / 900));
  });
}
let lastDraw = -Infinity;
function frame(now) {
  if (state === "resuming") {
    if (now >= resumeAt) {
      audio.play(elapsed, tune);
      state = "playing";
    } else announce(String(Math.ceil((resumeAt - now) / 550)));
  }
  if (state === "playing") {
    elapsed = audio.position();
    if (isCamera()) {
      if (now - lastSeen > 420) setLive(false);
      if (now - lastSeen > 1400)
        pause(
          "The camera can’t see enough. Check the light and that nothing covers the lens.",
        );
    }
    if (elapsed > COUNTS_AFTER && !round.counted) {
      round.counted = true;
      plan.count();
    }
    if (state === "playing") {
      // Camera steps arrive a little after they happen.
      round.update(
        elapsed,
        down,
        isCamera() ? 160 + Math.max(0, timing.offset) : 0,
      );
      $("progress").value = elapsed;
      if (elapsed >= round.duration) finish();
      else if (elapsed >= announceUntil) {
        if (elapsed < 1500) announce(String(3 - Math.floor(elapsed / 500)));
        else if (!isCamera() && elapsed < 1970) announce("GO!");
        else if (round.notes.some((n) => n.active && !n.done)) announce("HOLD");
        else {
          const next = round.notes.find((n) => !n.done);
          const cue = isCamera() && next && next.at - elapsed < 850;
          const direction = cue ? (next.lane ? "RIGHT" : "LEFT") : "";
          announce(
            direction,
            round.combo > 1 ? round.combo + "x COMBO" : "",
            next?.lane ? "#73f8ff" : "#ff77b0",
          );
        }
      }
    }
  }
  camera.cues = state === "playing" ? cues() : [0, 0];
  camera.paint(performance.now());
  if (!panel.open && (round || now - lastDraw >= 32)) {
    render(
      now,
      round,
      elapsed,
      lifts,
      flashes,
      isCamera(),
      round && state === "playing" ? beat(elapsed) : 1,
    );
    lastDraw = now;
  }
  requestAnimationFrame(frame);
}
initScene($("stage"));
if (
  location.pathname.endsWith("/camera.html") ||
  location.pathname.endsWith("/remix.html")
) {
  options.mode = "camera";
  openPanel("setup");
}
save();
requestAnimationFrame(frame);
if (import.meta.env.PROD && !inApp && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.warn);
