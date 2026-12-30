import "./style.css";
import { initScene, render } from "./scene.js";
import { Round, duration } from "./game.js";

import { Camera } from "./camera.js";
import * as audio from "./audio.js";
const $ = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const panel = $("panel");
const options = {
  rearCamera: true,
  best: 0,
  mode: "camera",
  level: "easy",
  sensitivity: "normal",
  music: true,
  effects: true,
  muted: false,
};
try {
  const saved = JSON.parse(localStorage.getItem("stepsync"));
  Object.assign(options, saved);
  if (!saved?.rearCamera) options.mode = "camera";
} catch {}
const digits = (n) => String(n).padStart(6, "0");
let state = "home",
  round,
  tested,
  elapsed = 0,
  lastSeen,
  announceUntil,
  resumeAt,
  wakeLock,
  session = 0;
let down = [false, false],
  lifts = [0, 0],
  flashes = [-999, -999];
const isCamera = () => options.mode === "camera";
const headings = {
  setup: "Play mode",
  settings: "Settings",
  guide: "How to play",
  calibrate: "Get ready",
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
  $("begin").textContent = isCamera() ? "Enable camera" : "Play now";
  $("hint").textContent = isCamera()
    ? "Hold your phone above your feet. Point the rear camera down and tap your toes to the beat."
    : "Tap the matching side when a block reaches a shoe. You can also use the left and right arrow keys.";
  $("privacy").textContent = isCamera()
    ? "Video stays on this device. Nothing is recorded."
    : "No camera required.";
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
  pointers.clear();
}
function home() {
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
function trackingError(message) {
  camera.stop();
  release();
  audio.stop();
  openPanel("calibrate");
  $("heading").textContent = "Camera";
  $("cameraPlay").hidden = true;
  $("status").textContent = "Camera unavailable";
  $("framing").textContent = message;
  $("fallback").textContent = "Play with touch";
}
function trackingFrame({ ready, feet }, stamp) {
  if (state === "calibrate") {
    $("cameraPlay").disabled = !ready;
    if (ready) {
      feet.forEach((foot, i) => {
        if (foot.tap) {
          tested[i] = true;
          audio.blip(i ? 1.4 : 1.16);
        }
      });
    } else tested = [false, false];
    const prompt = !ready
      ? "Line up both toes"
      : tested.every(Boolean)
        ? "Both taps detected!"
        : tested[0]
          ? "Try a right tap"
          : tested[1]
            ? "Try a left tap"
            : "Test your toe taps";
    if ($("status").textContent !== prompt) $("status").textContent = prompt;
    return;
  }
  if (state !== "playing" && state !== "resuming") return;
  if (!ready) {
    down = [false, false];
    lifts = [0, 0];
    return;
  }
  lastSeen = stamp;
  setLive(true);
  const beat = audio.position() - Math.min(100, performance.now() - stamp + 42);
  for (const [i, foot] of feet.entries()) {
    lifts[i] = foot.raised ? 1 : 0;
    if (state === "playing") {
      if (foot.tap) round.press(i, beat, "tap");
      if (foot.raised && !down[i]) round.press(i, beat, "hold");
    }
    down[i] = foot.raised;
  }
}
$("cameraPlay").onclick = () => {
  if (state !== "calibrate" || $("cameraPlay").disabled) return;
  audio.unlock(options);
  lastSeen = performance.now();
  startPlaying();
};
const camera = new Camera($("feed"), trackingFrame, trackingError);
async function setupCamera() {
  const token = ++session;
  tested = [false, false];
  $("cameraPlay").hidden = true;
  $("cameraPlay").disabled = true;
  openPanel("calibrate");
  $("preview").append($("feed"));
  $("status").textContent = "Waiting for camera";
  $("framing").textContent =
    "Allow the rear camera and point your phone down at both feet.";
  $("fallback").textContent = "Use touch instead";
  try {
    await camera.start(options.sensitivity);
    if (token !== session) return;
    $("cameraPlay").hidden = false;
    $("cameraPlay").textContent = round ? "Resume" : "Start game";
    $("framing").textContent =
      "Keep your heels down and tap your toes. To move a ring, touch a toe tip in the preview.";
  } catch (e) {
    if (token === session) trackingError(e.message);
  }
}
function begin() {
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
    const video = $("feed").querySelector("video");
    const token = session;
    video.play().catch(() => {
      if (token === session && state === "playing")
        pause("Camera interrupted. Resume to reconnect.");
    });
  }
  setLive(true);
  announceUntil = 0;
  if (restarting) {
    resumeAt = performance.now() + 1600;
    state = "resuming";
  } else {
    round = new Round(options.level, judge);
    $("score").textContent = digits(0);
    state = "playing";
    audio.play(0);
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
    ["Perfect", round.perfect],
    ["Good", round.good],
    ["Missed", round.missed],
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
  if (text !== "MISS") {
    flashes[i] = performance.now();
    audio.blip(i ? 1.4 : 1.16);
    $("score").textContent = digits(round.score);
  }
  const sub = round.combo > 1 ? round.combo + "x COMBO" : "";
  announce(
    text,
    sub,
    text === "MISS"
      ? "var(--pink)"
      : text === "GOOD"
        ? "var(--blue)"
        : "var(--yellow)",
  );
  announceUntil =
    elapsed + (isCamera() && options.level !== "easy" ? 265 : 430);
}
let lastDraw = -Infinity;
function frame(now) {
  if (state === "resuming") {
    if (now >= resumeAt) {
      audio.play(elapsed);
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
      round.update(elapsed, down);
      $("progress").value = elapsed;
      if (elapsed >= duration) finish();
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
save();
requestAnimationFrame(frame);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.warn);
