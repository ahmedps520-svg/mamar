import { measure } from "./motion.js";
let modelPromise;
async function loadPose() {
  const { PoseLandmarker, FilesetResolver } =
    await import("@mediapipe/tasks-vision");
  const wasm = await FilesetResolver.forVisionTasks(
    new URL("./wasm", document.baseURI).href,
  );
  const create = (delegate) =>
    PoseLandmarker.createFromOptions(wasm, {
      baseOptions: { modelAssetPath: "./pose.task", delegate },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  // The CPU delegate also works on devices without WebGL2.
  if (document.createElement("canvas").getContext("webgl2")) {
    try {
      return await create("GPU");
    } catch (e) {
      console.warn("Switching to CPU pose tracking", e);
    }
  }
  return create("CPU");
}

export class Camera {
  constructor(feed, onFrame, onError) {
    this.feed = feed;
    this.video = feed.querySelector("video");
    this.overlay = feed.querySelector("canvas");
    this.onFrame = onFrame;
    this.onError = onError;
    this.token = 0;
  }
  async start(loading) {
    const token = ++this.token;
    if (!navigator.mediaDevices?.getUserMedia)
      throw new Error("Open the game over HTTPS in Safari to use the camera.");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
    } catch (e) {
      if (e.name === "NotAllowedError")
        throw new Error(
          "Allow camera access in your browser’s website settings, then try again.",
        );
      throw new Error(
        "Check that a camera is connected and free to use, then try again.",
      );
    }
    if (token !== this.token) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.video.srcObject = stream;
    stream.getVideoTracks()[0].onended = () => {
      if (token === this.token)
        this.onError("Camera disconnected. Reconnect it and try again.");
    };
    this.feed.hidden = false;
    await this.video.play();
    if (token !== this.token) return;
    loading();
    try {
      modelPromise ??= loadPose();
      this.model = await modelPromise;
    } catch (e) {
      console.error(e);
      modelPromise = null;
      throw new Error(
        "Could not load the pose tracker. Check your connection and try again in an updated browser.",
      );
    }
    if (token !== this.token) return;
    let lastTime = -1,
      lastFrame = -100;
    const read = () => {
      if (token !== this.token) return;
      const now = performance.now();
      if (
        this.video.readyState >= 2 &&
        this.video.currentTime !== lastTime &&
        now - lastFrame >= 40
      ) {
        lastTime = this.video.currentTime;
        lastFrame = now;
        try {
          const result = this.model.detectForVideo(this.video, now);
          const points = result.landmarks[0];
          this.draw(points);
          const pose = measure(points);
          result.close();
          this.onFrame(pose, now);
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
  draw(points) {
    const { videoWidth: w, videoHeight: h } = this.video;
    const canvas = this.overlay;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      this.feed.style.setProperty("--ratio", w / h);
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    if (!points) return;
    for (let lane = 0; lane < 2; lane++) {
      const line = [points[23 + lane], points[25 + lane], points[27 + lane]];
      ctx.strokeStyle = lane ? "#1bdfff" : "#ff3279";
      ctx.lineWidth = h * 0.013;
      ctx.beginPath();
      line.forEach((p) => ctx.lineTo(p.x * w, p.y * h));
      ctx.stroke();
      for (const p of line) {
        ctx.fillStyle = p.visibility > 0.52 ? "white" : "#ffdb37";
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, h * 0.017, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
      }
    }
  }
  stop() {
    this.token++;
    this.video.srcObject?.getTracks().forEach((t) => t.stop());
    this.video.srcObject = null;
    this.feed.hidden = true;
    this.overlay.width = 0;
  }
}
