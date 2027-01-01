// The shoes, and how many steps it takes to earn each pair. The sole is what
// the player prints on the floor.
export const shoes = [
  { id: "first", name: "First Step", steps: 0 },
  { id: "night", name: "Night Shift", steps: 150 },
  { id: "court", name: "Red Court", steps: 400 },
  { id: "mint", name: "Fresh Mint", steps: 800 },
  { id: "circuit", name: "Circuit", steps: 1400 },
  { id: "sunrise", name: "Sunrise", steps: 2200 },
  { id: "ocean", name: "Deep Water", steps: 3200 },
  { id: "magma", name: "Magma", steps: 4500 },
  { id: "royal", name: "Royal", steps: 6000 },
  { id: "ghost", name: "Ghost", steps: 8000 },
  { id: "gold", name: "Solid Gold", steps: 11000 },
  { id: "prism", name: "Prism", steps: 15000 },
  { id: "legend", name: "Barefoot", steps: 20000 },
];
export const findShoe = (id) => shoes.find((s) => s.id === id) || shoes[0];
