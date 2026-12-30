import "./style.css";
import { initScene, render } from "./scene.js";
import { Round, duration, makeChart } from "./game.js";

import { leadIn, videoChart } from "./beats.js";
import { importSong } from "./import-song.js";
import { cameraIssue } from "./capture.js";
import { Camera } from "./camera.js";
import * as audio from "./audio.js";
const $ = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const panel = $("panel");
const options = {
  rearCamera: true,
  best: 0,
  mode: "camera",
  level: "normal",
  chartVersion: 2,
  sensitivity: "normal",
  music: true,
  effects: true,
  muted: false,
};
try {
  const saved = JSON.parse(localStorage.getItem("stepsync"));
  Object.assign(options, saved);
  if (!saved?.rearCamera) options.mode = "camera";
  if (!saved?.chartVersion && options.level === "easy")
    options.level = "normal";
} catch {}
const digits = (n) => String(n).padStart(6, "0");
let song = null,
  importing = null,
  importError = "";
const chart = () =>
  song ? videoChart(song.analysis, options.level) : makeChart(options.level);
const roundLength = () =>
  song ? song.leadIn + Math.ceil(song.buffer.duration * 1000) + 500 : duration;
function updateTrack() {
  const seconds = Math.round(song?.buffer.duration ?? duration / 1000);
  const tempo = song ? song.analysis.bpm : 120;
  $("trackName").textContent = song
    ? song.name.replace(/\.[^.]+$/, "")
    : "Step Sync";
  $("trackTime").textContent =
    Math.floor(seconds / 60) +
    ":" +
    String(seconds % 60).padStart(2, "0") +
    (tempo ? " · " + tempo + " BPM" : " · Free rhythm");
  $("pickVideo").textContent = importing
    ? "Cancel"
    : song
      ? "Change"
      : "Upload video";
  $("restore").hidden = !song || !!importing;
  $("trackRow").classList.toggle("busy", !!importing);
  $("trackMessage").classList.toggle("error", !!importError);
  if (!importing)
    $("trackMessage").textContent =
      importError ||
      (song
        ? options.muted || !options.music
          ? "Music is off in Settings."
          : ""
        : "Turn a video’s audio into playable beats.");
  $("begin").disabled = !!importing;
}
function cancelImport() {
  importing?.abort();
  importing = null;
  importError = "";
  updateTrack();
}
$("pickVideo").onclick = () => {
  if (importing) cancelImport();
  else $("videoFile").click();
};
$("restore").onclick = () => {
  song = null;
  importError = "";
  save();
};
$("videoFile").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file || state !== "setup") return;
  cancelImport();
  const task = (importing = new AbortController());
  const setStatus = (text) => {
    if (importing === task) $("trackMessage").textContent = text;
  };
  updateTrack();
  setStatus("Reading audio…");
  try {
    const result = await importSong(file, setStatus, task.signal);
    if (importing === task) song = { ...result, leadIn };
  } catch (error) {
    if (importing === task) importError = error.message;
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
  flashes = [-999, -999];
let holdInput = [false, false];
const isCamera = () => options.mode === "camera";
const headings = {
  setup: "Play mode",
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
    chart().length + " notes · " + (song ? "From video" : difficulty);
  updateTrack();
  $("quickSense").textContent =
    "Sensitivity · " +
    options.sensitivity[0].toUpperCase() +
    options.sensitivity.slice(1);
  $("begin").textContent = isCamera() ? "Enable camera" : "Play now";
  $("hint").textContent = isCamera()
    ? "Aim the rear camera at both feet. Keep your heels down and tap your toes to the beat."
    : "Tap the matching side when a block reaches a shoe. You can also use the left and right arrow keys.";
  $("privacy").textContent = isCamera()
    ? "Video stays on this device. Nothing is recorded."
    : "Videos stay on your device.";
  $("sense").textContent = {
    low: "Use a bigger toe tap. Helps if your hands shake.",
    normal: "Keep your heels down and tap your toes.",
    high: "Pick up smaller toe taps. Hold your phone steady.",
  }[options.sensitivity];
}
function openPanel(id) {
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
  flashes = [-999, -999];
  holdInput = [false, false];
  pointers.clear();
}
function home() {
  cancelImport();
  session++;
  camera.stop();
  release();
  audio.stop();
  round = null;
  resetInput();
  panel.close();
  state = "home";
  $("home").hidden = false;
  $("hud").hidden = true;
  $("feed").hidden = true;
}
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
  el.lastChild.textContent = ok ? " Tracking toes" : " Aim at both feet";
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
$("recenter").addEventListener("click", () => {
  $("leftCount").textContent = $("rightCount").textContent = "0";
});
$("quickSense").onclick = () => {
  options.sensitivity = { normal: "high", high: "low", low: "normal" }[
    options.sensitivity
  ];
  if (camera.tracker) {
    camera.sensitivity = options.sensitivity;
    camera.tracker.setSensitivity(options.sensitivity);
    camera.tracker.settle(performance.now());
  }
  save();
};
function setupPrompt(ready, feet, dark) {
  if (ready)
    return [
      "Ready to play",
      "Touch a toe tip to fix its ring. Test a tap to see the count below.",
    ];
  if (dark)
    return [
      "Too dark",
      camera.torch.classList.contains("unsupported")
        ? "Move somewhere brighter so your toes stand out against the floor."
        : "Turn on the flashlight or move somewhere brighter.",
    ];
  if (feet.some((f) => f.manual && !f.found))
    return [
      "Make toes stand out",
      "Try a different floor or brighter light. Spread your feet apart and tap Reset.",
    ];
  if (feet.some((f) => f.found)) {
    const side = feet[0].found ? "right" : "left";
    return [
      "Find your " + side + " foot",
      "Touch your " + side + " toe tip on the screen. Keep both feet flat.",
    ];
  }
  return [
    "Point down at both feet",
    "Keep your feet flat and apart. Touch each toe tip in the preview.",
  ];
}
function trackingFrame({ ready, feet, dark }, stamp, capture) {
  if (state === "calibrate") {
    $("cameraPlay").disabled = !ready;
    const [prompt, tip] = setupPrompt(ready, feet, dark);
    if ($("status").textContent !== prompt) {
      $("status").textContent = prompt;
      $("status").dataset.ready = String(ready);
      $("framing").textContent = tip;
    }
    // Optional practice taps give feedback, but never gate the Start button.
    if (ready)
      feet.forEach((foot, i) => {
        if (!foot.tap) return;
        const counter = $(i ? "rightCount" : "leftCount");
        counter.textContent = String(Number(counter.textContent) + 1);
        camera.tracker.learn(i, foot.peak);
        audio.blip(i ? 1.4 : 1.16);
      });
    return;
  }
  if (state !== "playing" && state !== "resuming") return;
  if (!ready) {
    if (stamp - lastSeen < 125) return;
    down = [false, false];
    lifts = [0, 0];
    return;
  }
  lastSeen = stamp;
  setLive(true);
  const beat = audio.position() - Math.min(110, performance.now() - capture);
  for (const [i, foot] of feet.entries()) {
    lifts[i] = foot.raised ? 1 : foot.motion;
    if (state === "playing") {
      if (foot.tap && !holdInput[i]) round.press(i, beat, "tap");
      if (foot.raised && !down[i])
        holdInput[i] = round.press(
          i,
          beat - Math.min(80, stamp - foot.raisedAt),
          "hold",
        );
      if (!foot.raised) holdInput[i] = false;
    }
    down[i] = foot.raised;
  }
}
$("cameraPlay").onclick = () => {
  if (state !== "calibrate" || $("cameraPlay").disabled) return;
  audio.unlock(options);
  lastSeen = performance.now();
  camera.tracker.settle(lastSeen);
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
  $("framing").textContent =
    "Allow the rear camera and point your phone down at both feet.";
  $("fallback").textContent = "Use touch instead";
  try {
    const playing = await (retryPreview
      ? camera.play()
      : camera.start(options.sensitivity));
    if (!playing || token !== session) return;
    $("cameraPlay").hidden = false;
    $("tapTest").hidden = false;
    $("cameraPlay").textContent = round ? "Resume" : "Start game";
  } catch (e) {
    if (token === session) trackingError(e);
  }
}
function begin() {
  if (importing) return;
  audio.unlock(options);
  round = null;
  elapsed = 0;
  resetInput();
  keepAwake();
  if (isCamera()) setupCamera();
  else startPlaying();
}
function startPlaying() {
  const restarting = !!round;
  panel.close();
  $("home").hidden = true;
  $("hud").hidden = false;
  $("touchpad").hidden = isCamera();
  $("live").hidden = !isCamera();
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
    round = new Round(options.level, judge, chart(), roundLength());
    $("progress").max = round.duration;
    $("score").textContent = digits(0);
    state = "playing";
    audio.play(0, song);
  }
}
function pause(reason = "") {
  if (state !== "playing" && state !== "resuming") return;
  if (state === "playing") elapsed = audio.position();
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
  audio.stop();
  camera.stop();
  release();
  const record = round.score > options.best;
  if (record) {
    options.best = round.score;
    save();
  }
  $("record").textContent = record ? "New best!" : "Final score";
  $("total").textContent = digits(round.score);
  $("stats").replaceChildren();
  for (const [label, n] of [
    [
      "Accuracy",
      Math.round(
        (100 * (round.perfect + round.good * 0.6)) /
          (round.notes.length + round.extras),
      ) + "%",
    ],
    ["Perfect", round.perfect],
    ["Good", round.good],
    ["Missed", round.missed],
    ["Extra taps", round.extras],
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
function judge(text, i) {
  const error = ["EXTRA", "WRONG", "MISS"].includes(text);
  $("score").textContent = digits(round.score);
  if (!error) {
    flashes[i] = performance.now();
    audio.blip(i ? 1.4 : 1.16);
  }
  const sub = round.combo > 1 ? round.combo + "x COMBO" : "";
  announce(
    text,
    sub,
    error ? "var(--pink)" : text === "GOOD" ? "var(--blue)" : "var(--yellow)",
  );
  announceUntil =
    elapsed + { easy: 400, normal: 245, hard: 175, expert: 130 }[options.level];
}
let lastDraw = -Infinity;
function frame(now) {
  if (state === "resuming") {
    if (now >= resumeAt) {
      audio.play(elapsed, song);
      state = "playing";
    } else announce(String(Math.ceil((resumeAt - now) / 550)));
  }
  if (state === "playing") {
    elapsed = audio.position();
    if (isCamera()) {
      if (now - lastSeen > 420) setLive(false);
      if (now - lastSeen > 1400)
        pause(
          "Point the rear camera down at both feet and resume to line up your toes.",
        );
    }
    if (state === "playing") {
      round.update(elapsed, down, isCamera() ? 115 : 0);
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
  if (!panel.open && (round || now - lastDraw >= 32)) {
    render(now, round, elapsed, lifts, flashes, isCamera());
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
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.warn);
