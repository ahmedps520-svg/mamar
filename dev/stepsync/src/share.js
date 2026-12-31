// Sends camera clips to train Sync, but only for players who said yes.
//
// Nothing is recorded without that yes. Only the rear camera is recorded, as
// it points at the floor, and never any sound. The yes can be taken back at any
// time, which also deletes every clip that was sent.
export const CONSENT = "2026-12-31"; // change it whenever the question changes
const KEY = "stepsync-sync";
const MOST = 12e6; // bytes
const LONGEST = 110000; // ms
const kinds = [
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
  "video/webm;codecs=vp8",
  "video/webm",
];

const hex = (bytes) =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export class Share {
  constructor(url, storage, tools = globalThis) {
    this.url = url;
    this.storage = storage;
    this.tools = tools;
    this.recording = null;
    try {
      this.saved = JSON.parse(storage.getItem(KEY)) || {};
    } catch {
      this.saved = {};
    }
  }
  get available() {
    return !!this.url && !!this.tools.MediaRecorder;
  }
  get on() {
    return this.available && this.saved.consent === CONSENT;
  }
  // Ask once, and again only when the question itself has changed.
  get asked() {
    return this.saved.asked === CONSENT;
  }
  save() {
    try {
      this.storage.setItem(KEY, JSON.stringify(this.saved));
    } catch {}
  }
  agree({ adult, clips }) {
    if (adult !== true || clips !== true)
      throw new Error("Both boxes have to be ticked");
    // A random key instead of a name. It is the only way to find, and to
    // delete, the clips of this player.
    this.saved.key ||= hex(
      this.tools.crypto.getRandomValues(new Uint8Array(32)),
    );
    Object.assign(this.saved, {
      consent: CONSENT,
      asked: CONSENT,
      at: new Date().toISOString(),
    });
    this.save();
  }
  decline() {
    this.saved.asked = CONSENT;
    this.save();
  }
  async call(method, path, body) {
    const response = await this.tools.fetch(this.url + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + this.saved.key,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error("Sync answered " + response.status);
    return response.status === 204 ? null : response.json();
  }
  // Stop at once, then delete what was sent. Without a connection the key is
  // kept, so that the deletion can be tried again.
  async withdraw() {
    this.cancel();
    delete this.saved.consent;
    this.save();
    if (!this.saved.key) return;
    await this.call("DELETE", "/clips");
    delete this.saved.key;
    this.save();
  }
  get undeleted() {
    return !this.saved.consent && !!this.saved.key;
  }
  remove(id) {
    return this.call("DELETE", "/clips/" + id);
  }

  start(track, front, details) {
    this.cancel();
    if (!this.on || front || !track) return false;
    const { MediaRecorder, MediaStream, performance } = this.tools;
    const type = kinds.find((k) => MediaRecorder.isTypeSupported(k));
    if (!type) return false;
    try {
      // A new stream with the picture only, so sound can never slip in.
      const recorder = new MediaRecorder(new MediaStream([track]), {
        mimeType: type,
        videoBitsPerSecond: 450000,
      });
      const clip = (this.recording = {
        recorder,
        parts: [],
        steps: [],
        type: type.split(";")[0],
        details,
        size: 0,
      });
      clip.done = new Promise((done) => {
        recorder.onstop = () => done(true);
        recorder.onerror = () => done(false);
      });
      recorder.ondataavailable = (e) => {
        clip.parts.push(e.data);
        clip.size += e.data.size;
      };
      recorder.onstart = () => (clip.from = performance.now());
      clip.from = performance.now();
      clip.timer = setTimeout(() => this.cancel(), LONGEST);
      recorder.start(4000);
      return true;
    } catch {
      this.recording = null;
      return false;
    }
  }
  // What the game itself noticed, to line the video up with the song.
  step(lane, time) {
    const clip = this.recording;
    if (clip && clip.steps.length < 2000)
      clip.steps.push([lane, Math.round(time - clip.from)]);
  }
  cancel() {
    const clip = this.recording;
    this.recording = null;
    if (!clip) return;
    clearTimeout(clip.timer);
    clip.parts.length = 0;
    if (clip.recorder.state !== "inactive") clip.recorder.stop();
  }
  // `songStart` is when the song began on the clock of the page.
  async finish(songStart, result) {
    const clip = this.recording;
    this.recording = null;
    if (!clip) return null;
    clearTimeout(clip.timer);
    if (clip.recorder.state !== "inactive") clip.recorder.stop();
    if (!(await clip.done) || !this.on) return null;
    const file = new Blob(clip.parts, { type: clip.type });
    if (!file.size || file.size > MOST) return null;
    const { id, upload } = await this.call("POST", "/clips", {
      consent: CONSENT,
      agreed: this.saved.at,
      adult: true,
      type: clip.type,
      size: file.size,
      details: {
        ...clip.details,
        ...result,
        song: clip.details.song,
        start: Math.round(songStart - clip.from),
        steps: clip.steps,
      },
    });
    const sent = await this.tools.fetch(upload, {
      method: "PUT",
      headers: { "Content-Type": clip.type },
      body: file,
      signal: AbortSignal.timeout(180000),
    });
    if (!sent.ok) throw new Error("Upload answered " + sent.status);
    await this.call("POST", `/clips/${id}/done`);
    return id;
  }
}
