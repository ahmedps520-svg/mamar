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

const SAMPLE = 2 * WIDTH;
const clamp = (x, min, max) => Math.max(min, Math.min(x, max));

// The brightness of the wider surroundings, as a small picture. The print
// compares every spot with it, so that shadows across the floor stay paper.
export function surroundings(gray, width, columns = 12) {
  const height = gray.length / width,
    rows = Math.max(4, Math.round((columns * height) / width));
  const sum = new Float32Array(columns * rows),
    count = new Float32Array(columns * rows);
  for (let y = 0; y < height; y += 2) {
    const row = Math.min(rows - 1, ((y * rows) / height) | 0) * columns;
    for (let x = 0; x < width; x += 2) {
      const i = row + (((x * columns) / width) | 0);
      sum[i] += gray[y * width + x];
      count[i]++;
    }
  }
  let cells = sum.map((v, i) => v / count[i]);
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(cells.length);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < columns; x++) {
        let all = 0,
          n = 0;
        for (let j = Math.max(0, y - 1); j <= Math.min(rows - 1, y + 1); j++)
          for (
            let i = Math.max(0, x - 1);
            i <= Math.min(columns - 1, x + 1);
            i++
          ) {
            all += cells[j * columns + i];
            n++;
          }
        next[y * columns + x] = all / n;
      }
    cells = next;
  }
  // How much the picture differs from it. Dull pictures are printed harder.
  let spread = 0,
    n = 0;
  for (let y = 1; y < height; y += 4)
    for (let x = 1; x < width; x += 4, n++) {
      const row = Math.min(rows - 1, ((y * rows) / height) | 0) * columns;
      spread += Math.abs(
        gray[y * width + x] - cells[row + (((x * columns) / width) | 0)],
      );
    }
  return {
    columns,
    rows,
    data: Uint8Array.from(cells),
    spread: spread / Math.max(1, n) / 255,
  };
}

export class Camera {
  constructor(video, onFrame, onError) {
    this.sensitivity = "normal";
    this.video = video;
    this.onFrame = onFrame;
    this.onError = onError;
    this.onLight = () => {};
    this.token = 0;
    this.sample = document.createElement("canvas");
    this.sample.width = SAMPLE;
    this.ctx = this.sample.getContext("2d", { willReadFrequently: true });
    this.fixed = null; // where the player dragged the line to
    this.front = false;
    this.light = { on: false, supported: false };
    this.restart();
  }
  split(x) {
    this.fixed = this.motion.divider = clamp(x, 0.2, 0.8);
    this.motion.auto = false;
  }
  restart() {
    this.motion = new Motion(this.sensitivity, new Sync(knowledge));
    if (this.fixed !== null) this.split(this.fixed);
    this.latest = this.motion.result();
    this.glow = [0, 0];
    this.toes = [0.25, 0.75].map((x) => ({ x, y: 0.5 }));
    this.focus = 0.5;
    this.around = null;
    this.gain = null;
    this.fresh = false;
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
  async start(sensitivity, front = false) {
    const token = ++this.token;
    if (front !== this.front) this.fixed = null;
    this.front = front;
    this.sensitivity = sensitivity;
    this.lastFrame = null;
    this.stamp = -Infinity;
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
    video.hidden = false;
    // Show the front camera like a mirror, so left stays left.
    const [track] = stream.getVideoTracks();
    this.mirrored =
      front && (looksFront(track) || !track.getSettings?.().facingMode);
    stream.getVideoTracks()[0].onended = () => {
      if (token === this.token)
        this.onError(new DOMException("Camera stopped", "AbortError"));
    };
    video.srcObject = stream;
    return this.play();
  }
  showLight(on, supported = true) {
    this.light = { on, supported };
    this.onLight();
  }
  // Throws if the phone refuses.
  async toggleLight() {
    const token = this.token;
    const track = this.video.srcObject?.getVideoTracks()[0];
    if (!track || !this.light.supported || this.light.busy) return;
    const on = !this.light.on;
    this.light.busy = true;
    this.motion.settle(performance.now());
    try {
      await setTorch(track, on);
      if (token === this.token) this.showLight(on);
    } catch (error) {
      if (token !== this.token) return;
      this.showLight(track.getSettings?.().torch ?? !on);
      throw error;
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
        this.ratio = v.videoWidth / v.videoHeight;
        this.look(frame);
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
  look(frame) {
    this.around = surroundings(frame, WIDTH);
    const goal = clamp(0.2 / (this.around.spread + 0.012), 1.7, 5);
    this.gain = this.gain ? this.gain + (goal - this.gain) * 0.06 : goal;
    this.fresh = true;
  }
  // What the scene needs to print the picture. Called on every refresh of the
  // display, so the color of a moving foot comes and goes smoothly.
  film() {
    if (!this.around || !this.ratio) return null;
    this.latest.feet.forEach((foot, i) => {
      const goal = foot.moving ? clamp(0.6 + foot.level / 14, 0, 1) : 0;
      this.glow[i] +=
        (goal - this.glow[i]) * (goal > this.glow[i] ? 0.5 : 0.14);
      if (foot.moving) this.focus += (this.toes[i].y - this.focus) * 0.03;
    });
    const film = {
      source: this.video,
      fresh: this.fresh,
      mean: this.around,
      gain: this.gain,
      glow: this.glow,
      flip: this.mirrored,
      ratio: this.ratio,
      divider: this.motion.divider,
      focus: this.focus,
      toes: this.toes,
      front: this.front,
    };
    this.fresh = false;
    return film;
  }
  stop() {
    this.token++;
    clearTimeout(this.watchdog);
    stopStream(this.video.srcObject);
    this.video.srcObject = null;
    this.video.hidden = true;
    this.lastFrame = null;
    this.restart();
  }
}
