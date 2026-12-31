// Web addresses of the songs and backgrounds. The build adds a fingerprint to
// every name, so a changed file is never mixed up with a saved one.
const files = import.meta.glob("../media/**/*.{mp3,png}", {
  query: "?url",
  import: "default",
  eager: true,
});
export const songUrl = (song) =>
  song.original ? "./drive.mp3" : files[`../media/songs/${song.id}.mp3`];
export const worldUrl = (pack, size) =>
  files[`../media/worlds/${pack}-${size}.png`];
