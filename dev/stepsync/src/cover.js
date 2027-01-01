// Every song gets its own cover: a sole, printed large on a colored square.
import { pictureUrl } from "./print.js";
import { shoes } from "./shoes.js";
import { findWorld, worlds, INK } from "./worlds.js";

export function number(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  a ^= a >>> 15;
  return Math.imul(a, 0x2c1b3c6d) >>> 0;
}
// The floor for a song the player brought along.
export const worldOf = (song) =>
  song.world || worlds[number(song.id) % worlds.length].id;
export function cover(song) {
  const n = number(song.id),
    world = findWorld(worldOf(song));
  const el = document.createElement("span"),
    print = document.createElement("i");
  const [ground, color] = [
    [world.left, world.paper],
    [world.right, world.paper],
    [world.left, INK],
    [INK, world.paper],
    [world.right, INK],
    [INK, world.left],
  ][n % 6];
  const sole = shoes[(n >>> 4) % shoes.length].id;
  const turn = ((n >>> 9) % 12) * 30 + 12,
    size = 0.62 + ((n >>> 14) % 5) * 0.27;
  const x = ((n >>> 18) % 5) * 5 - 10,
    y = ((n >>> 22) % 5) * 7 - 14;
  el.className = "cover";
  el.style.setProperty("--ground", ground);
  el.style.setProperty("--print", color);
  el.style.setProperty("--sole", `url("${pictureUrl("sole-" + sole)}")`);
  el.style.setProperty(
    "--lay",
    `translate(${x}px,${y}px) rotate(${turn}deg) scale(${size.toFixed(2)})`,
  );
  el.append(print);
  return el;
}
