import {
  openRearCamera,
  stopStream,
  supportsTorch,
  setTorch,
} from "./capture.js";
import { FootTracker, grayscale, WIDTH } from "./motion.js";

export class Camera {
  constructor(feed, onFrame, onError) {
    this.feed = feed;
    this.video = feed.querySelector("video");
    this.overlay = feed.querySelector("canvas");
    this.onFrame = onFrame;
    this.onError = onError;
    this.token = 0;
    this.tools = feed.querySelector("#cameraTools");
    this.torch = feed.querySelector("#torch");
    this.notice = feed.querySelector("#lightNotice");
    this.torch.onclick = () => this.toggleLight();
    feed.querySelector("#recenter").onclick = () => {
      this.tracker = new FootTracker(this.sensitivity);
      this.lastTap = [-1000, -1000];
    };
    this.sample = document.createElement("canvas");
    this.sample.width = WIDTH;
    this.ctx = this.sample.getContext("2d", { willReadFrequently: true });
    this.overlay.onpointerdown = (e) => {
      if (!this.tracker?.height || !feed.closest("#preview")) return;
      const box = this.overlay.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width,
        y = (e.clientY - box.top) / box.height;
      this.tracker.aim(x < 0.5 ? 0 : 1, x, y);
      this.lastTap = [0, 0];
    };
  }
  async start(sensitivity) {
    const token = ++this.token;
    this.sensitivity = sensitivity;
    this.tracker = new FootTracker(sensitivity);
    this.lastTap = [-1000, -1000];
    this.feed.style.setProperty("--center", "50%");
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
    let lastTime = -1;
    // Process each captured frame once; RAF can repeat frames on 120 Hz phones.
    const schedule =
      this.video.requestVideoFrameCallback?.bind(this.video) ??
      requestAnimationFrame;
    const read = (_, metadata) => {
      if (token !== this.token) return;
      const v = this.video;
      const frameTime = metadata?.mediaTime ?? v.currentTime;
      if (v.readyState >= 2 && frameTime !== lastTime && v.videoWidth) {
        lastTime = frameTime;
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
        const now = performance.now();
        try {
          const height = Math.max(
            100,
            Math.min(320, Math.round((WIDTH * v.videoHeight) / v.videoWidth)),
          );
          if (this.sample.height !== height) this.sample.height = height;
          this.ctx.drawImage(v, 0, 0, WIDTH, height);
          const frame = grayscale(
            this.ctx.getImageData(0, 0, WIDTH, height).data,
          );
          const result = this.tracker.update(frame, now);
          this.draw(result, now);
          const capture = metadata?.captureTime;
          this.onFrame(
            result,
            now,
            Number.isFinite(capture) && now >= capture && now - capture < 130
              ? capture
              : now - 42,
          );
        } catch (e) {
          console.error(e);
          this.onError(e, "tracking");
          return;
        }
      }
      schedule(read);
    };
    schedule(read);
    return true;
  }
  draw({ feet }, now) {
    const { videoWidth: w, videoHeight: h } = this.video;
    const canvas = this.overlay;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      this.feed.style.setProperty("--ratio", w / h);
    }
    // Keep the live strip centered on the toe tips while the phone moves.
    const middle = (feet[0].y + feet[1].y) / 2;
    this.feed.style.setProperty("--center", middle * 100 + "%");
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    for (const [i, p] of feet.entries()) {
      if (p.tap) this.lastTap[i] = now;
      const x = p.x * w,
        y = p.y * h,
        r = w * 0.088;
      const lit = now - this.lastTap[i] < 230;
      const color = lit ? "#55ffd4" : i ? "#23eaff" : "#ff4284";
      ctx.save();
      ctx.translate(x, y);
      ctx.shadowColor = "#140535";
      ctx.shadowBlur = w * 0.012;
      ctx.strokeStyle = color;
      ctx.lineWidth = w * 0.009;
      if (!p.found) ctx.setLineDash([w * 0.025, w * 0.016]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (lit || p.raised) {
        ctx.fillStyle = color + "66";
        ctx.fill();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.012, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(0, -r);
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.041, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#0e0824";
      ctx.font = "900 " + w * 0.054 + "px Barlow,sans-serif";
      ctx.fillText(lit ? "✓" : i ? "R" : "L", 0, 0);
      ctx.restore();
    }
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
    this.tracker = null;
  }
}
