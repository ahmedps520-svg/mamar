"""The song list. Changing a seed writes a new melody over the same idea."""

# name, tempo, key as a MIDI note, scale, chords as scale degrees, seed
PACKS = [
    ("neon", "Neon Drive", [
        ("Midnight Coastline", 104, 57, "minor", [0, 5, 2, 6], 11),
        ("Chrome Sunset", 112, 52, "minor", [5, 6, 0, 0], 12),
        ("Turbo Boulevard", 118, 54, "minor", [0, 3, 5, 6], 13),
        ("Palm Shadow", 98, 50, "dorian", [0, 3, 0, 6], 14),
        ("Afterglow", 108, 55, "major", [0, 4, 5, 3], 15),
    ]),
    ("arcade", "Pixel Arcade", [
        ("Coin Rush", 132, 60, "major", [0, 3, 4, 0], 21),
        ("Boss Door", 144, 57, "minor", [0, 5, 6, 0], 22),
        ("Bubble Castle", 126, 55, "major", [0, 5, 3, 4], 23),
        ("Extra Life", 138, 62, "major", [3, 4, 2, 5], 24),
        ("Glitch Garden", 120, 52, "dorian", [0, 6, 3, 0], 25),
    ]),
    ("house", "House Party", [
        ("Rooftop Lights", 122, 57, "minor", [5, 6, 0, 2], 31),
        ("Back to the Floor", 124, 53, "dorian", [0, 3, 0, 3], 32),
        ("Sunday Bounce", 120, 60, "major", [0, 5, 3, 4], 33),
        ("Hands Up High", 126, 55, "minor", [0, 5, 2, 6], 34),
        ("Velvet Room", 118, 50, "minor", [0, 3, 5, 4], 35),
    ]),
    ("block", "Block Party", [
        ("Corner Store", 92, 55, "minor", [0, 5, 3, 4], 41),
        ("Heavy Pockets", 140, 50, "minor", [0, 0, 5, 6], 42),
        ("Fresh Laces", 96, 57, "dorian", [0, 3, 6, 0], 43),
        ("Night Bus", 136, 52, "phrygian", [0, 1, 0, 6], 44),
        ("Front Row", 100, 53, "minor", [5, 3, 0, 6], 45),
    ]),
    ("jungle", "Jungle Rush", [
        ("Liquid Sky", 170, 57, "minor", [5, 6, 0, 2], 51),
        ("Canopy", 172, 52, "minor", [0, 5, 3, 6], 52),
        ("Fast River", 168, 55, "dorian", [0, 3, 5, 6], 53),
        ("Night Tiger", 174, 50, "minor", [0, 6, 5, 6], 54),
        ("Green Lightning", 170, 59, "minor", [0, 2, 5, 4], 55),
    ]),
    ("island", "Island Heat", [
        ("Mango Season", 96, 57, "major", [0, 4, 5, 3], 61),
        ("Barefoot Bay", 100, 60, "major", [0, 3, 4, 3], 62),
        ("Carnival Morning", 108, 55, "mixolydian", [0, 6, 3, 0], 63),
        ("Slow Tide", 90, 52, "minor", [0, 5, 2, 6], 64),
        ("Fire on the Beach", 104, 50, "minor", [5, 6, 0, 0], 65),
    ]),
    ("lofi", "Lo-fi Nights", [
        ("Rainy Window", 82, 57, "minor", [3, 6, 2, 5], 71),
        ("Paper Lanterns", 78, 53, "major", [3, 2, 1, 0], 72),
        ("Warm Socks", 86, 55, "major", [1, 4, 0, 5], 73),
        ("Last Train Home", 80, 52, "dorian", [0, 3, 0, 4], 74),
        ("Slow Coffee", 88, 58, "major", [0, 5, 1, 4], 75),
    ]),
    ("desert", "Desert Moon", [
        ("Caravan", 100, 50, "hijaz", [0, 0, 1, 0], 81),
        ("Copper Lamp", 108, 52, "hijaz", [0, 6, 1, 0], 82),
        ("Dancing Dunes", 116, 50, "hijaz", [0, 3, 1, 0], 83),
        ("Spice Market", 104, 57, "nahawand", [0, 3, 4, 0], 84),
        ("Silver Oasis", 96, 55, "nahawand", [0, 5, 3, 4], 85),
    ]),
    ("laser", "Laser Dome", [
        ("Zero Gravity", 132, 57, "minor", [5, 6, 0, 0], 91),
        ("Pulse Engine", 128, 52, "phrygian", [0, 0, 1, 0], 92),
        ("Starlight Run", 138, 54, "minor", [0, 5, 2, 6], 93),
        ("Blue Laser", 130, 50, "minor", [0, 3, 5, 6], 94),
        ("Orbit", 134, 59, "minor", [5, 2, 6, 0], 95),
    ]),
    ("funk", "Funk Street", [
        ("Gold Sneakers", 110, 52, "dorian", [0, 3, 0, 3], 101),
        ("Disco Elevator", 118, 57, "minor", [0, 3, 6, 2], 102),
        ("Strut", 102, 55, "mixolydian", [0, 0, 3, 0], 103),
        ("Mirror Ball", 120, 53, "minor", [5, 4, 0, 0], 104),
        ("Lemon Soda", 114, 60, "major", [1, 4, 0, 5], 105),
    ]),
]
