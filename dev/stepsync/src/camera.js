import {
  openCamera,
  looksFront,
  stopStream,
  supportsTorch,
  setTorch,
} from "./capture.js";
import { Motion, grayscale, WIDTH } from "./motion.js";
import { Sync } from "./sync.js";
import knowledge from "./sync.json";
import { drawSides } from "./overlay.js";

// near: how close the next block is. held: how much of a long one is over.
const idle = [0, 1].map(() => ({ near: 0, held: null, pair: false }));
const SAMPLE = 2 * WIDTH;
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

export class Camera {
  constructor(feed, onFrame, onError) {
    this.sensitivity = "normal";
    this.feed = feed;
    this.view = feed.querySelector("#view");
    this.video = feed.querySelector("video");
    this.overlay = feed.querySelector("canvas");
    this.onFrame = onFrame;
    this.onError = onError;
    this.token = 0;
    this.tools = feed.querySelector("#cameraTools");
    this.torch = feed.querySelector("#torch");
    this.notice = feed.querySelector("#lightNotice");
    this.torch.onclick = () => this.toggleLight();
    this.sample = document.createElement("canvas");
    this.sample.width = SAMPLE;
    this.ctx = this.sample.getContext("2d", { willReadFrequently: true });
    this.fixed = null; // where the player dragged the line to
    this.front = false;
    this.restart();
    // Drag the line between the feet.
    let dragging = false;
    const drag = (e) => {
      if (!dragging || !this.setup) return;
      const box = this.overlay.getBoundingClientRect();
      this.split(clamp((e.clientX - box.left) / box.width, 0.2, 0.8));
    };
    this.overlay.onpointerdown = (e) => {
      const box = this.overlay.getBoundingClientRect();
      const away = e.clientX - box.left - this.motion.divider * box.width;
      if (!this.setup || Math.abs(away) > 40) return;
      dragging = true;
      this.overlay.setPointerCapture?.(e.pointerId);
      drag(e);
    };
    this.overlay.onpointermove = drag;
    this.overlay.onpointerup = this.overlay.onpointercancel = () =>
      (dragging = false);
  }
  get setup() {
    return !!this.feed.closest("#preview");
  }
  split(x) {
    this.fixed = this.motion.divider = x;
    this.motion.auto = false;
  }
  restart() {
    this.motion = new Motion(this.sensitivity, new Sync(knowledge));
    if (this.fixed !== null) this.split(this.fixed);
    this.latest = this.motion.result();
    this.glow = [0, 0];
    this.toes = [0.25, 0.75].map((x) => ({ x, y: 0.5 }));
    this.hits = [null, null];
    this.cues = idle;
  }
  // The far end of what moves on one side. That is where the toes are, while
  // most of the movement comes from the leg.
  findToes(lane) {
    const { cols, rows, cells } = this.latest.map;
    const spots = [];
    cells.forEach((v, i) => {
      const x = ((i % cols) + 0.5) / cols,
        y = (((i / cols) | 0) + 0.5) / rows;
      if (v > 0.3 && +(x > this.motion.divider) === lane) spots.push([x, y]);
    });
    if (spots.length < 2) return;
    const far = this.front ? -1 : 1;
    spots.sort((a, b) => far * (a[1] - b[1]));
    const end = spots.slice(0, Math.ceil(spots.length / 3));
    const mean = (k) => end.reduce((s, p) => s + p[k], 0) / end.length;
    const toes = this.toes[lane];
    toes.x += (mean(0) - toes.x) * 0.3;
    toes.y += (mean(1) + 0.04 * far - toes.y) * 0.3;
  }
  // Show how a step was judged, right at the foot that made it.
  mark(lane, text) {
    this.hits[lane] = { ...this.toes[lane], text, at: performance.now() };
  }
  async start(sensitivity, front = false) {
    const token = ++this.token;
    if (front !== this.front) this.fixed = null;
    this.front = front;
    this.sensitivity = sensitivity;
    this.lastFrame = null;
    this.stamp = -Infinity;
    this.focus = 0.5;
    this.restart();
    const policy = document.permissionsPolicy || document.featurePolicy;
    if (policy?.allowsFeature?.("camera") === false)
      throw new DOMException(
        "Camera restricted in this page",
        "EmbeddedCameraBlocked",
      );
    const stream = await openCamera(
      navigator.mediaDevices,
      () => this.token === token,
      front,
    );
    if (!stream || token !== this.token) {
      stopStream(stream);
      return false;
    }
    const video = this.video;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("webkit-playsinline", "");
    this.feed.hidden = false;
    this.tools.hidden = true;
    // Show the front camera like a mirror, so left stays left.
    const [track] = stream.getVideoTracks();
    this.mirrored =
      front && (looksFront(track) || !track.getSettings?.().facingMode);
    video.classList.toggle("mirrored", this.mirrored);
    stream.getVideoTracks()[0].onended = () => {
      if (token === this.token)
        this.onError(new DOMException("Camera stopped", "AbortError"));
    };
    video.srcObject = stream;
    return this.play();
  }
  showLight(enabled, supported = true) {
    this.torch.classList.toggle("unsupported", !supported);
    this.torch.disabled = !supported;
    this.torch.setAttribute("aria-pressed", String(enabled));
    this.torch.querySelector("span").textContent = supported
      ? enabled
        ? "Light on"
        : "Light off"
      : "Light unavailable";
  }
  async toggleLight() {
    const token = this.token;
    const track = this.video.srcObject?.getVideoTracks()[0];
    if (!track || this.torch.disabled) return;
    const enabled = this.torch.getAttribute("aria-pressed") !== "true";
    this.torch.disabled = true;
    this.notice.hidden = true;
    clearTimeout(this.noticeTimer);
    this.motion.settle(performance.now());
    try {
      await setTorch(track, enabled);
      if (token === this.token) this.showLight(enabled);
    } catch {
      if (token !== this.token) return;
      this.showLight(track.getSettings?.().torch ?? !enabled);
      this.notice.textContent = enabled
        ? "Flashlight unavailable. Try a brighter spot."
        : "Couldn’t turn off the light. Close the camera to stop it.";
      this.notice.hidden = false;
      this.noticeTimer = setTimeout(() => (this.notice.hidden = true), 3200);
    } finally {
      // Give auto-exposure time to adapt before looking for foot motion.
      if (token === this.token) this.motion.settle(performance.now() + 200);
    }
  }
  async play() {
    const token = this.token;
    let received = false;
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => {
      if (token === this.token && !received)
        this.onError(new DOMException("Video stalled", "NoFrames"));
    }, 8000);
    try {
      await this.video.play();
    } catch (error) {
      if (token !== this.token) return false;
      clearTimeout(this.watchdog);
      if (error.name === "NotAllowedError" && this.video.srcObject?.active) {
        this.onError(error, "preview");
        return false;
      }
      throw error;
    }
    if (token !== this.token) return false;
    const v = this.video;
    let lastSample = -Infinity,
      lastCallback = -Infinity,
      lastCount;
    const read = (now, metadata) => {
      if (v.readyState < 2 || !v.videoWidth) return;
      lastSample = now;
      if (!received) {
        received = true;
        const track = v.srcObject.getVideoTracks()[0];
        this.showLight(
          track.getSettings?.().torch === true,
          supportsTorch(track),
        );
        this.tools.hidden = false;
        clearTimeout(this.watchdog);
      }
      try {
        const height = clamp(
          2 * Math.round((WIDTH * v.videoHeight) / v.videoWidth),
          160,
          640,
        );
        if (this.sample.height !== height) this.sample.height = height;
        this.ctx.setTransform(
          ...(this.mirrored ? [-1, 0, 0, 1, SAMPLE, 0] : [1, 0, 0, 1, 0, 0]),
        );
        this.ctx.drawImage(v, 0, 0, SAMPLE, height);
        const pixels = this.ctx.getImageData(0, 0, SAMPLE, height).data;
        const frame = grayscale(pixels);
        // On the polling path a display refresh can show the same video
        // frame twice. Such a copy says nothing about movement.
        const count = v.getVideoPlaybackQuality?.().totalVideoFrames;
        if (
          !metadata &&
          count === lastCount &&
          this.lastFrame?.length === frame.length &&
          frame.every((value, i) => value === this.lastFrame[i])
        )
          return;
        lastCount = count;
        this.lastFrame = frame;
        // Work with the moment the picture was taken, not when it arrived.
        const taken = metadata?.captureTime;
        const stamp =
          Number.isFinite(taken) && now >= taken && now - taken < 200
            ? taken
            : now - 45;
        this.stamp = Math.max(this.stamp + 1, stamp);
        this.setRatio(v.videoWidth / v.videoHeight);
        this.brighten(frame);
        this.latest = this.motion.update(frame, this.stamp);
        this.latest.feet.forEach((foot, i) => foot.moving && this.findToes(i));
        this.onFrame(this.latest, performance.now());
      } catch (e) {
        console.error(e);
        this.onError(e, "tracking");
        return;
      }
    };
    // At 60 frames a second a slower phone can skip every other one.
    let cost = 0,
      skip = false;
    // Live streams can repeat mediaTime on WebKit. Each native callback
    // already represents a new presented frame, even with a frozen clock.
    if (v.requestVideoFrameCallback) {
      lastCallback = performance.now();
      const presented = (_, metadata) => {
        if (token !== this.token) return;
        const gap = performance.now() - lastCallback;
        lastCallback += gap;
        skip = !skip && cost > 7.5 && gap < 24;
        if (!skip) {
          read(lastCallback, metadata);
          cost += (performance.now() - lastCallback - cost) * 0.05;
        }
        if (token === this.token) v.requestVideoFrameCallback(presented);
      };
      v.requestVideoFrameCallback(presented);
    }
    // A live preview can keep advancing after Safari stops sending callbacks.
    const poll = () => {
      if (token !== this.token) return;
      const now = performance.now();
      if (now - lastCallback > 210 && now - lastSample >= 30) read(now, null);
      requestAnimationFrame(poll);
    };
    requestAnimationFrame(poll);
    return true;
  }
  setRatio(ratio) {
    if (this.ratio === ratio) return;
    this.ratio = ratio;
    this.feed.style.setProperty("--ratio", ratio);
  }
  // Lift the picture in a dim room. Only the view changes, not the tracking.
  brighten(frame) {
    let sum = 0,
      n = 0;
    for (let i = 0; i < frame.length; i += 211, n++) sum += frame[i];
    const goal = clamp(118 / (sum / n + 1), 1, 2.1);
    this.gain = this.gain ? this.gain + (goal - this.gain) * 0.05 : goal;
    const text = this.gain < 1.04 ? "" : this.gain.toFixed(2);
    if (text === this.shownGain) return;
    this.shownGain = text;
    this.video.style.filter = text && `brightness(${text})`;
  }
  // The panel is wider than the picture during play. Follow the feet up and
  // down, so that they stay in view.
  frameFeet(width, height) {
    const full = width / this.ratio;
    this.latest.feet.forEach((foot, i) => {
      if (foot.moving) this.focus += (this.toes[i].y - this.focus) * 0.03;
    });
    const top =
      full > height
        ? clamp(height / 2 - this.focus * full, height - full, 0)
        : (height - full) / 2;
    const css = `translateY(${top.toFixed(1)}px)`;
    if (css !== this.css) this.view.style.transform = this.css = css;
    return (p) => ({ x: p.x * width, y: top + p.y * full });
  }
  // Runs on every display refresh, so lights and beats move smoothly.
  paint(now) {
    if (this.feed.hidden || !this.lastFrame || !this.ratio) return;
    const width = this.feed.clientWidth,
      height = this.feed.clientHeight;
    if (!width || !height) return;
    const density = Math.min(2, devicePixelRatio || 1);
    const canvas = this.overlay;
    const w = Math.round(width * density),
      h = Math.round(height * density);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, width, height);
    this.latest.feet.forEach((foot, i) => {
      const goal = foot.moving ? clamp(0.45 + foot.level / 14, 0, 1) : 0;
      this.glow[i] +=
        (goal - this.glow[i]) * (goal > this.glow[i] ? 0.5 : 0.16);
    });
    drawSides(ctx, {
      width,
      height,
      place: this.frameFeet(width, height),
      divider: this.motion.divider,
      feet: this.latest.feet,
      map: this.latest.map,
      glow: this.glow,
      cues: this.cues,
      hits: this.hits,
      setup: this.setup,
      toes: this.front ? -1 : 1,
      now,
    });
  }
  stop() {
    this.token++;
    clearTimeout(this.watchdog);
    clearTimeout(this.noticeTimer);
    this.notice.hidden = this.tools.hidden = true;
    stopStream(this.video.srcObject);
    this.video.srcObject = null;
    this.feed.hidden = true;
    this.overlay.width = 0;
    this.lastFrame = null;
    this.restart();
  }
}
