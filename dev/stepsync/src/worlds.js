// The eight places of the game. The left foot is always red and the right foot
// always cyan, everywhere.
import list from "./worlds.json" with { type: "json" };
export const LEFT = "#f0243f",
  RIGHT = "#22d3ee";
export const worlds = list.map((w, index) => ({ ...w, index }));
export const findWorld = (id) => worlds.find((w) => w.id === id) || worlds[0];
