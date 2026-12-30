// Use the audio clock for both the backing track and the falling blocks.
let ctx, track, custom, fx, source, master, musicGain, fxGain, startTime;
const clock = () => (ctx ? ctx.currentTime * 1000 : performance.now());
export const position = () => clock() - startTime;
export function unlock(options) {
  if (!ctx && window.AudioContext) {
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
        if (!custom && startTime !== undefined) play(position());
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
