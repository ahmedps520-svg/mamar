// The cover of a song, its rating in flames, and the pictures they come from.
import { songs } from "./songs.js";
import { worlds } from "./worlds.js";

export function number(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  a ^= a >>> 15;
  return Math.imul(a, 0x2c1b3c6d) >>> 0;
}
// The place for a song the player brought along.
export const worldOf = (song) =>
  song.world || worlds[number(song.id) % worlds.length].id;
// Eight covers in a row: 48 songs, then the portraits of the giants.
function square(n) {
  const el = document.createElement("span");
  el.className = "cover";
  el.style.backgroundPosition = `${((n % 8) / 7) * 100}% ${(Math.floor(n / 8) / 6) * 100}%`;
  return el;
}
export const portrait = (id) =>
  square(48 + worlds.findIndex((w) => w.id === id));
export function cover(song) {
  const n = songs.indexOf(song);
  return n < 0 ? portrait(worldOf(song)) : square(n);
}
export function heat(rating) {
  const el = document.createElement("span");
  el.className = "heat";
  el.dataset.n = rating;
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", `Difficulty ${rating} of 4`);
  for (let i = 0; i < 4; i++) {
    const flame = document.createElement("i");
    flame.className = "i flame" + (i < rating ? " on" : "");
    el.append(flame);
  }
  return el;
}
