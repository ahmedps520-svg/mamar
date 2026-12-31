import {
  openRearCamera,
  stopStream,
  supportsTorch,
  setTorch,
} from "./capture.js";
import { FootTracker, grayscale, WIDTH } from "./motion.js";
import { Finder } from "./locate.js";
import { drawFeet } from "./overlay.js";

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
    this.finder = new Finder();
    this.tools = feed.querySelector("#cameraTools");
    this.torch = feed.querySelector("#torch");
    this.notice = feed.querySelector("#lightNotice");
    this.torch.onclick = () => this.toggleLight();
    feed.querySelector("#recenter").onclick = () => this.restart();
    this.sample = document.createElement("canvas");
    this.sample.width = WIDTH;
    this.ctx = this.sample.getContext("2d", { willReadFrequently: true });
    this.restart();
    // Touch or drag to put a ring exactly on a toe tip.
    let lane = null;
    this.overlay.onpointerdown = (e) => {
      if (!this.tracker.height || !this.setup) return;
      const spot = this.spot(e);
      const { feet } = this.latest;
      lane =
        feet[0].found && feet[1].found
          ? +(Math.abs(feet[1].x - spot.x) < Math.abs(feet[0].x - spot.x))
          : feet[0].found || feet[1].found
            ? +feet[0].found
            : +(spot.x > 0.5);
      this.overlay.setPointerCapture?.(e.pointerId);
      this.aim(lane, spot);
    };
    this.overlay.onpointermove = (e) => {
      if (lane !== null && this.setup) this.aim(lane, this.spot(e));
    };
    this.overlay.onpointerup = this.overlay.onpointercancel = () =>
      (lane = null);
  }
  get setup() {
    return !!this.feed.closest("#preview");
  }
  restart() {
    this.tracker = new FootTracker(this.sensitivity);
    if (this.sample.height > 1 && this.lastFrame)
      this.tracker.resize(this.sample.height);
    this.finder.reset();
    this.latest = this.tracker.result();
    this.clearMarks();
    if (this.lastFrame && this.setup) this.report(this.latest);
  }
  clearMarks() {
    this.hits = [null, null];
    this.cues = [0, 0];
  }
  spot(e) {
    const box = this.overlay.getBoundingClientRect();
    return {
      x: clamp((e.clientX - box.left) / box.width, 0, 1),
      y: clamp((e.clientY - box.top) / box.height, 0, 1),
    };
  }
  // Move the ring on the exact frame the player touched. This also works when
  // the camera takes a while to send its next frame.
  aim(lane, { x, y }) {
    this.hits[lane] = null;
    this.tracker.aim(lane, x, y);
    if (this.lastFrame)
      this.report(this.tracker.update(this.lastFrame, this.stamp));
  }
  report(result) {
    this.latest = result;
    this.onFrame(result, performance.now());
  }
  // Show how a step was judged, right at the foot that made it.
  mark(lane, text) {
    this.hits[lane] = { text, at: performance.now() };
  }
  async start(sensitivity) {
    const token = ++this.token;
    this.sensitivity = sensitivity;
    this.lastFrame = null;
    this.stamp = -Infinity;
    this.zoom = null;
    this.restart();
    const policy = document.permissionsPolicy || document.featurePolicy;
    if (policy?.allowsFeature?.("camera") === false)
      throw new DOMException(
        "Camera restricted in this page",
        "EmbeddedCameraBlocked",
      );
    const stream = await openRearCamera(
      navigator.mediaDevices,
      () => this.token === token,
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
    this.tracker.settle(performance.now());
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
      if (token === this.token) this.tracker.settle(performance.now() + 200);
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
          Math.round((WIDTH * v.videoHeight) / v.videoWidth),
          100,
          570,
        );
        if (this.sample.height !== height) this.sample.height = height;
        this.ctx.drawImage(v, 0, 0, WIDTH, height);
        const pixels = this.ctx.getImageData(0, 0, WIDTH, height).data;
        const frame = grayscale(pixels);
        // On the polling path a display refresh can show the same video
        // frame twice. Never use those copies to confirm a pending lift.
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
        const result = this.tracker.update(frame, this.stamp);
        const aims = this.finder.update(
          pixels,
          WIDTH,
          height,
          result,
          now,
          this.setup ? 450 : 1000,
        );
        aims?.forEach((aim, i) => {
          if (aim) this.tracker.aim(i, aim.x, aim.y, false);
        });
        this.report(result);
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
  // During play, zoom in until both feet fill the panel, and follow them.
  frameFeet(width, height) {
    const full = width / this.ratio;
    if (this.setup) this.zoom = null;
    if (!this.setup) {
      const [a, b] = this.latest.feet;
      const goal = this.zoom ? { ...this.zoom.goal } : { x: 0.5, y: 0.5, z: 1 };
      if (a.found && b.found) {
        goal.x = (a.x + b.x) / 2;
        goal.y = (a.y + b.y) / 2 + 0.05 * this.ratio;
        goal.z = clamp(0.92 / (Math.abs(b.x - a.x) + 0.42), 1, 1.9);
        // Toes and the ring labels above them need some room as well.
        goal.z = Math.min(goal.z, height / (width * 0.5));
        goal.z = Math.max(goal.z, 1);
      }
      if (!this.zoom) this.zoom = { ...goal };
      else {
        this.zoom.x += (goal.x - this.zoom.x) * 0.1;
        this.zoom.y += (goal.y - this.zoom.y) * 0.1;
        this.zoom.z += (goal.z - this.zoom.z) * 0.03;
      }
      this.zoom.goal = goal;
    }
    const { x, y, z } = this.zoom || { x: 0.5, y: 0.5, z: 1 };
    const left = clamp(width / 2 - x * width * z, width - width * z, 0),
      top =
        full * z > height
          ? clamp(height / 2 - y * full * z, height - full * z, 0)
          : (height - full * z) / 2;
    const css = `translate(${left.toFixed(1)}px,${top.toFixed(1)}px) scale(${z.toFixed(3)})`;
    if (css !== this.css) this.view.style.transform = this.css = css;
    return {
      scale: z,
      place: (p) => ({ x: left + p.x * width * z, y: top + p.y * full * z }),
    };
  }
  // Runs on every display refresh, so rings and beats move smoothly.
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
    drawFeet(ctx, {
      ...this.frameFeet(width, height),
      width,
      feet: this.latest.feet,
      cues: this.cues,
      hits: this.hits,
      setup: this.setup,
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
    this.lastFrame = this.zoom = null;
    this.restart();
  }
}
