import { FootTracker, grayscale, WIDTH } from "./motion.js";

export class Camera {
  constructor(feed, onFrame, onError) {
    this.feed = feed;
    this.video = feed.querySelector("video");
    this.overlay = feed.querySelector("canvas");
    this.onFrame = onFrame;
    this.onError = onError;
    this.token = 0;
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
    this.tracker = new FootTracker(sensitivity);
    this.lastTap = [-1000, -1000];
    this.feed.style.setProperty("--center", "50%");
    if (!navigator.mediaDevices?.getUserMedia)
      throw new Error("Open the game over HTTPS in Safari to use the camera.");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { exact: "environment" },
          width: { ideal: 960 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
    } catch (e) {
      if (e.name === "NotAllowedError")
        throw new Error(
          "Allow camera access in your browser’s website settings, then try again.",
        );
      if (e.name === "OverconstrainedError" || e.name === "NotFoundError")
        throw new Error(
          "Open on a phone with a rear camera, or use touch mode.",
        );
      throw new Error(
        "Check that the rear camera is free to use, then try again.",
      );
    }
    if (token !== this.token) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.video.srcObject = stream;
    stream.getVideoTracks()[0].onended = () => {
      if (token === this.token)
        this.onError("Rear camera disconnected. Reconnect it and try again.");
    };
    this.feed.hidden = false;
    await this.video.play();
    if (token !== this.token) return;
    let lastTime = -1;
    const read = () => {
      if (token !== this.token) return;
      const v = this.video;
      if (v.readyState >= 2 && v.currentTime !== lastTime && v.videoWidth) {
        lastTime = v.currentTime;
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
          this.onFrame(result, now);
        } catch (e) {
          console.error(e);
          this.onError("Tracking was interrupted. Please try again.");
          return;
        }
      }
      requestAnimationFrame(read);
    };
    read();
  }
  draw({ feet, ready }, now) {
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
      if (!ready) ctx.setLineDash([w * 0.025, w * 0.016]);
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
    this.video.srcObject?.getTracks().forEach((t) => t.stop());
    this.video.srcObject = null;
    this.feed.hidden = true;
    this.overlay.width = 0;
    this.tracker = null;
  }
}
