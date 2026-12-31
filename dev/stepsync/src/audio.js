// Use the audio clock for both the backing track and the falling blocks.
let ctx, track, custom, fx, source, master, musicGain, fxGain, startTime;
let ahead = null; // Audio clock minus page clock, smoothed.
// The audio clock moves in coarse jumps. The page clock fills in between.
function clock() {
  const now = performance.now();
  if (!ctx) return now;
  const gap = ctx.currentTime * 1000 - now;
  if (ahead === null || Math.abs(gap - ahead) > 45) ahead = gap;
  else ahead += (gap - ahead) * 0.06;
  return now + ahead;
}
// Sound leaves the speaker a little after it was scheduled, and a lot later on
// Bluetooth headphones. Blocks and hits follow what the player can hear.
const delay = () =>
  Math.min(
    400,
    Math.max(0, 1000 * (ctx?.outputLatency || ctx?.baseLatency || 0)),
  );
let lag = 0;
export function position() {
  // Glide when headphones connect, so blocks never jump.
  lag += (delay() - lag) * 0.02;
  return clock() - startTime - lag;
}
export function unlock(options) {
  if (!ctx && window.AudioContext) {
    // Keep the music audible when the iPhone is switched to silent.
    try {
      if (navigator.audioSession) navigator.audioSession.type = "playback";
    } catch {}
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.connect(master);
    fxGain = ctx.createGain();
    fxGain.connect(master);
    const read = async (url) =>
      ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    read("./hit.wav")
      .then((buffer) => (fx = buffer))
      .catch(console.warn);
    read("./drive.mp3")
      .then((buffer) => {
        track = buffer;
        if (!custom && startTime !== undefined) play(position() + lag);
      })
      .catch(console.warn);
  }
  ctx?.resume().catch(console.warn);
  setSound(options);
}
export function setSound(options) {
  if (!ctx) return;
  master.gain.value = options.muted ? 0 : 1;
  musicGain.gain.value = options.music ? 0.72 : 0;
  fxGain.gain.value = options.effects ? 0.38 : 0;
}
export function stop() {
  source?.stop();
  source = null;
  startTime = undefined;
  custom = null;
}
export function play(offset, song = null) {
  stop();
  ahead = null; // It may have stood still while the page was paused.
  lag = delay();
  startTime = clock() - offset;
  custom = song;
  const buffer = song ? song.buffer : track;
  if (!ctx || !buffer) return;
  const seconds = (offset - (song?.leadIn || 0)) / 1000;
  if (seconds >= buffer.duration) return;
  source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(musicGain);
  source.start(ctx.currentTime + Math.max(0, -seconds), Math.max(0, seconds));
}
export function blip(rate = 1) {
  if (!fx) return;
  const s = ctx.createBufferSource();
  s.buffer = fx;
  s.playbackRate.value = rate;
  s.connect(fxGain);
  s.start();
}
