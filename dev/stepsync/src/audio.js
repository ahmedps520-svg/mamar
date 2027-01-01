// Use the audio clock for both the backing track and the falling blocks.
let ctx, fx, source, master, musicGain, fxGain, startTime;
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
async function fetched(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Song not found");
  return response.arrayBuffer();
}
// Decoders differ in how much silence they leave in front of a song. Compare
// where its sound begins with what was measured, and correct the difference.
function begins(buffer) {
  const samples = buffer.getChannelData(0),
    other = buffer.getChannelData(buffer.numberOfChannels - 1);
  let peak = 0;
  for (let i = 0; i < samples.length; i += 7)
    peak = Math.max(peak, Math.abs(samples[i] + other[i]));
  const end = Math.min(samples.length, 20 * buffer.sampleRate);
  for (let i = 0; i < end; i++)
    if (Math.abs(samples[i] + other[i]) > 0.12 * peak)
      return (1000 * i) / buffer.sampleRate;
  return null;
}
// Decoded songs are large, so only the last two are kept. `source` is a web
// address, or a function that brings the file.
const loaded = new Map();
export function load(song, source, leadIn) {
  let entry = loaded.get(song.id);
  if (!entry) {
    entry = (typeof source === "string" ? fetched(source) : source())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        const found = song.first === undefined ? null : begins(buffer);
        const shift = found === null ? 0 : found - song.first;
        return { buffer, leadIn: leadIn - (Math.abs(shift) < 120 ? shift : 0) };
      });
    entry.catch(() => loaded.delete(song.id));
  }
  loaded.delete(song.id);
  loaded.set(song.id, entry);
  if (loaded.size > 2) loaded.delete(loaded.keys().next().value);
  return entry;
}
let sampler;
export function stopPreview() {
  if (!sampler) return;
  const { source, gain } = sampler;
  sampler = null;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  source.stop(ctx.currentTime + 0.3);
}
// Where the preview is in its song, in ms. Without one there is no answer.
export const previewAt = () =>
  sampler && ctx.state === "running"
    ? 1000 * (ctx.currentTime - sampler.at + sampler.from) - delay()
    : null;
// A few seconds of a song while choosing.
export function preview({ buffer }, from, seconds = 15) {
  stopPreview();
  if (!ctx) return;
  const gain = ctx.createGain(),
    source = ctx.createBufferSource(),
    now = ctx.currentTime;
  source.buffer = buffer;
  source.connect(gain).connect(musicGain);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(1, now + 0.15);
  gain.gain.setValueAtTime(1, now + seconds - 1.5);
  gain.gain.linearRampToValueAtTime(0, now + seconds);
  from = Math.min(from, Math.max(0, buffer.duration - 5));
  source.start(now, from, seconds);
  const mine = (sampler = { source, gain, at: now, from });
  source.onended = () => sampler === mine && (sampler = null);
}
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
    fetched("./hit.wav")
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => (fx = buffer))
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
}
// `song` holds the decoded audio and how long the countdown before it is.
export function play(offset, song) {
  stop();
  stopPreview();
  ahead = null; // It may have stood still while the page was paused.
  lag = delay();
  startTime = clock() - offset;
  if (!ctx || !song?.buffer) return;
  const seconds = (offset - song.leadIn) / 1000;
  if (seconds >= song.buffer.duration) return;
  source = ctx.createBufferSource();
  source.buffer = song.buffer;
  source.connect(musicGain);
  source.start(ctx.currentTime + Math.max(0, -seconds), Math.max(0, seconds));
}
// The sad end of a lost song: the record slows down.
export function wind(seconds = 1.1) {
  if (!source) return;
  const now = ctx.currentTime,
    { playbackRate } = source;
  playbackRate.setValueAtTime(1, now);
  playbackRate.linearRampToValueAtTime(0.25, now + seconds);
  source.stop(now + seconds);
  source = null;
}
// A dull heartbeat, for when the energy runs out.
export function thump(strength = 1) {
  if (!ctx) return;
  const now = ctx.currentTime,
    tone = ctx.createOscillator(),
    gain = ctx.createGain();
  tone.frequency.setValueAtTime(92, now);
  tone.frequency.exponentialRampToValueAtTime(40, now + 0.14);
  gain.gain.setValueAtTime(1.6 * strength, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
  tone.connect(gain).connect(fxGain);
  tone.start(now);
  tone.stop(now + 0.22);
}
export function blip(rate = 1) {
  if (!fx) return;
  const s = ctx.createBufferSource();
  s.buffer = fx;
  s.playbackRate.value = rate;
  s.connect(fxGain);
  s.start();
}
