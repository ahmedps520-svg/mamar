// Web addresses of the songs. The build adds a fingerprint to every name, so a
// changed file is never mixed up with a saved one.
const files = import.meta.glob("../media/songs/*.m4a", {
  query: "?url",
  import: "default",
  eager: true,
});
export const songUrl = (song) => files[`../media/songs/${song.id}.m4a`];
