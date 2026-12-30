// Use the audio clock for both the backing track and the falling blocks.
let ctx, track, fx, source, master, musicGain, fxGain, startTime;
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
        if (startTime !== undefined) play(position());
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
}
export function play(offset) {
  stop();
  startTime = clock() - offset;
  if (!track) return;
  source = ctx.createBufferSource();
  source.buffer = track;
  source.connect(musicGain);
  source.start(0, Math.max(0, offset / 1000));
}
export function blip(rate = 1) {
  if (!fx) return;
  const s = ctx.createBufferSource();
  s.buffer = fx;
  s.playbackRate.value = rate;
  s.connect(fxGain);
  s.start();
}
