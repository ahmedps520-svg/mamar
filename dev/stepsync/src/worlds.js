// The eight floors of the game. Each has its own paper and its own two inks.
// The left foot is always the warm ink, the right foot the cool one.
export const INK = "#22252b";
export const worlds = [
  {
    id: "city",
    name: "Crosswalk",
    paper: "#e6e8ec",
    left: "#dd7055",
    right: "#4b73a8",
    sole: "first",
  },
  {
    id: "sunset",
    name: "Boardwalk",
    paper: "#f4e2db",
    left: "#e0654f",
    right: "#3f8390",
    sole: "ocean",
  },
  {
    id: "ice",
    name: "Ice Rink",
    paper: "#dce8ee",
    left: "#dc7a6c",
    right: "#3d6cb0",
    sole: "night",
  },
  {
    id: "sky",
    name: "Meadow",
    paper: "#dfe9d6",
    left: "#dc7a3e",
    right: "#3c7c8c",
    sole: "mint",
  },
  {
    id: "desert",
    name: "Desert",
    paper: "#eddfc4",
    left: "#c9583d",
    right: "#41717d",
    sole: "royal",
  },
  {
    id: "orbit",
    name: "Moon",
    paper: "#dbdde0",
    left: "#d86a58",
    right: "#54659c",
    sole: "court",
  },
  {
    id: "lava",
    name: "Volcano",
    paper: "#e9dad4",
    left: "#cc4b36",
    right: "#4d6178",
    sole: "magma",
  },
  {
    id: "stage",
    name: "Dance Floor",
    paper: "#f0e6c8",
    left: "#dd6238",
    right: "#2f7296",
    sole: "circuit",
  },
];
export const findWorld = (id) => worlds.find((w) => w.id === id) || worlds[0];
export const rgb = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
