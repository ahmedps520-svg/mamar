"""Draws the other nine worlds in the style of world.py: python3 art/worlds.py

Every world is 480 pixels high with the horizon at 212, where the road starts.
"""
import sys
from math import ceil, cos, hypot, pi, sin, sqrt
from random import choice, randint, random, randrange, seed, uniform

import numpy as np
from PIL import Image, ImageDraw

import world as w

HORIZON = 212
_rect = w.rect


def _safe(x, y, width, height, color):
    if width >= 1 and height >= 1:
        _rect(x, y, width, height, color)


w.rect = _safe


def start(width, sky, number, glows=()):
    seed(number)
    w.W, w.X = width, width // 2
    Y, A = np.mgrid[0:480, 0:width]
    g = w.grad(Y, sky)
    for x, y, r, color, power in glows:
        near = np.clip(1 - np.hypot(A - w.X - x, Y - y) / r, 0, 1)
        g += near[:, :, None] ** 2 * np.array(list(bytes.fromhex(color))) * power
    w.I = Image.fromarray(np.uint8(g.clip(0, 255)))
    w.d = ImageDraw.Draw(w.I)


def stars(colors, amount=1.6, low=150):
    for i in range(int(w.W * amount)):
        x, y = randrange(w.W), randrange(low)
        if i % 29 == 0:
            w.spark(x, y, choice([1, 2]), choice(colors))
        else:
            w.rect(x, y, 1, 1, choice(colors))


def disc(x, y, r, color):
    w.d.ellipse((x - r, y - r, x + r, y + r), "#" + color)


def crescent(x, y, r, color, dx, dy, r2):
    for j in range(-r, r + 1):
        for i in range(-r, r + 1):
            if i * i + j * j <= r * r and (i - dx) ** 2 + (j - dy) ** 2 > r2 * r2:
                w.rect(x + i, y + j, 1, 1, color)


def ridge(base, height, bumps, color, edge=None, gap=0, rough=0):
    """A row of hills, lower towards the middle when there is a gap."""
    waves = [(uniform(0.5, 1), uniform(40, 170), uniform(0, 7)) for _ in range(bumps)]
    total = sum(a for a, _, _ in waves)
    for x in range(w.W):
        v = sum(a * (0.5 + 0.5 * sin(x / l * 2 * pi + p)) for a, l, p in waves) / total
        if gap:
            v *= min(1, max(0.05, (abs(x - w.X) - gap * 0.4) / gap))
        y = round(base - height * v) + (randint(-rough, rough) if rough else 0)
        w.rect(x, y, 1, max(1, base + 1 - y), color)
        if edge:
            w.rect(x, y, 1, 1, edge)


def towers(base, colors, lights, tall, wide=(6, 18), gap=30, density=0.4, roof=None):
    x = -8
    while x < w.W:
        size = min(1, max(0.06, (abs(x - w.X) - gap) / 90))
        width = randint(*wide)
        h = round(size * uniform(0.35, 1) * tall)
        if h > 3:
            y = base - h
            body, side = choice(colors)
            w.rect(x, y, width, h, body)
            w.rect(x if x > w.X else x + width - 3, y, 3, h, side)
            if roof and random() < 0.5:
                roof(x, y, width, body)
            glow = choice(lights)
            for j in range(y + 3, base - 2, randint(3, 5)):
                for i in range(x + 2, x + width - 2, 3):
                    if random() < density:
                        w.rect(i, j, 2, randint(1, 2), glow if random() < 0.8 else choice(lights))
        x += width + randint(-1, 4)


def water(colors, shine, low=280, reach=80):
    for _ in range(w.W * 3):
        x, y = randrange(w.W), randint(HORIZON + 1, low)
        near = abs(x - w.X) < reach and y < low - 20
        w.rect(x, y, randint(1, 14), 1, choice(shine if near and random() < 0.6 else colors))


def ground(spacing, color, blade=None, lift=0):
    """The dark verge left and right of the road."""
    for side in (-1, 1):
        for i in range(w.X - spacing + 54):
            x = w.X + side * (spacing - 54 + i)
            y = round(284 - lift - min(i, 180) * 0.25 + 6 * sin(i * 0.17)) + randint(-1, 1)
            w.rect(x, y, 1, 360 - y, color)
            if blade:
                blade(x, y, i)


def places(spacing, step=146):
    for side in (-1, 1):
        for k in range(1 + (w.X - spacing) // step + 1):
            yield side, k, w.X + side * (spacing + k * step)


# ------------------------------------------------------------------- worlds
def arcade(spacing):
    start(w.W, [(0, "061a4d"), (90, "0b4a9c"), (170, "18a0c9"), (211, "7ff0d0"), (212, "0c5a78"), (300, "0a2a5c"), (360, "0c0825"), (480, "080620")], 41, [(0, 190, 190, "f8ff9a", 0.5)])
    stars(["7fe0ff", "3f8fe0", "ffffff"], 0.7, 110)
    for y, r, c in [(0, 44, "fff7a0"), (0, 36, "ffe04d")]:
        for j in range(-r, r, 8):  # a chunky pixel sun
            half = round(sqrt(max(0, r * r - (j + 4) ** 2)) / 8) * 8
            w.rect(w.X - half, 172 + j, 2 * half, 8, c)
    for _ in range(w.W // 60):  # square clouds
        x, y = randrange(w.W), randint(40, 130)
        if abs(x - w.X) < 60:
            continue
        for k in range(3):
            w.rect(x + k * 8, y - (8 if k == 1 else 0), 24, 16 if k == 1 else 8, "d9fbff")
        w.rect(x, y + 6, 40, 3, "8fd9ec")
    for size, colors in [(12, ("1f8f8a", "35c39b")), (16, ("14607c", "1f9a94"))]:
        for x in range(0, w.W, size):
            n = round(max(0, min(1, (abs(x - w.X) - 40) / 130)) * uniform(1, 5))
            for k in range(n):
                w.rect(x, HORIZON - size * (k + 1), size, size, colors[0])
                w.rect(x, HORIZON - size * (k + 1), size - 1, 2, colors[1])
    water(["0f6d92", "1290a5", "0a4478"], ["f8f39a", "8ff5d2"])
    for side, k, x in places(spacing - 10, 120):
        y = [150, 96, 128][k % 3]
        for i in range(3):  # floating blocks with a gem on top
            a = x + (i - 1) * 17
            w.rect(a - 8, y, 16, 16, "0b1c4e")
            w.rect(a - 7, y + 1, 14, 14, "7a4df0")
            w.rect(a - 7, y + 1, 14, 2, "b79bff")
            w.rect(a - 7, y + 13, 14, 2, "4524a8")
        for j in range(-6, 7):
            w.rect(x - (6 - abs(j)), y - 14 + j, 2 * (6 - abs(j)) + 1, 1, "ff4f8d" if j > -2 else "ffa5c8")
    ground(spacing, "071539")
    for side, k, x in places(spacing + 20, 74):
        for level in range(4):  # stepped trees
            half = 6 + level * 5
            w.rect(x - half, 208 + level * 13, 2 * half, 14, "0a2350")
            w.rect(x - half, 208 + level * 13, 2 * half, 2, "1c5f86")
        w.rect(x - 3, 258, 7, 30, "071539")


def house(spacing):
    start(w.W, [(0, "060a2e"), (80, "141a5e"), (150, "3a2a9c"), (190, "b13cc0"), (211, "ff7ab0"), (212, "2a1766"), (300, "120c3f"), (360, "0a0824"), (480, "080620")], 42, [(0, 205, 210, "ff5ec0", 0.5)])
    stars(["8f8cff", "d9b6ff", "ffffff"])
    beams = Image.new("RGBA", w.I.size)
    b = ImageDraw.Draw(beams)
    for x, lean, c in [(-150, 90, "57e4ff"), (-60, -60, "ff74d0"), (60, 60, "ffe066"), (150, -90, "7d7bff")]:
        a = w.X + x
        b.polygon([(a - 2, 212), (a + 2, 212), (a + lean + 26, 0), (a + lean - 26, 0)], "#" + c + "30")
    w.I = Image.alpha_composite(w.I.convert("RGBA"), beams).convert("RGB")
    w.d = ImageDraw.Draw(w.I)
    disc(w.X, 176, 34, "ffd9f2")
    disc(w.X, 176, 30, "fff2fb")

    def mast(x, y, width, color):
        n = randint(6, 20)
        w.rect(x + width // 2, y - n, 1, n, color)
        w.rect(x + width // 2, y - n, 1, 1, "ff5a7a")

    towers(212, [("5b2ea0", "7c3bbd"), ("4d2790", "6c36b0")], ["ff9ce0", "8fd8ff"], 62, gap=26)
    towers(212, [("2a1769", "43259a"), ("231458", "3a2088")], ["ffd36b", "62e6ff", "ff74c8"], 104, (12, 26), 52, 0.45, mast)
    water(["2b1b73", "3d2a9b", "231560"], ["ff8fd0", "ffd6f0", "8a6bff"])
    ground(spacing, "0b0830", lift=6)
    for side, k, x in places(spacing + 26, 88):  # loudspeakers
        for level in range(3 if k % 2 else 2):
            y = 252 - level * 44
            w.rect(x - 19, y, 38, 43, "0b0830")
            w.rect(x - 19, y, 38, 1, "4a35a8")
            for cy, r in [(y + 12, 6), (y + 29, 11)]:
                disc(x, cy, r, "2a1d74")
                disc(x, cy, r - 2, "150f47")
                disc(x, cy, max(1, r // 3), "57e4ff" if (k + level) % 2 else "ff62c4")


def block(spacing):
    start(w.W, [(0, "1c1440"), (70, "5a2560"), (130, "c44a4c"), (180, "ff9148"), (211, "ffd078"), (212, "4a2240"), (300, "21123a"), (360, "0e0926"), (480, "080620")], 43, [(0, 200, 200, "ffb04a", 0.6)])
    disc(w.X, 186, 46, "ffe59a")
    disc(w.X, 186, 41, "fff3c4")
    for _ in range(w.W // 24):
        x, y = randrange(w.W), randint(80, 178)
        w.rect(x, y, randint(12, 60), randint(1, 3), choice(["ffb06a", "f07a58", "ffd090"]))

    def tank(x, y, width, color):  # rooftop water tank
        a = x + width // 2
        w.rect(a - 5, y - 15, 10, 9, color)
        for j in range(5):
            w.rect(a - 5 + j, y - 16 - j, 10 - 2 * j, 1, color)
        w.rect(a - 5, y - 6, 1, 6, color)
        w.rect(a + 4, y - 6, 1, 6, color)

    towers(212, [("b9513f", "d86c48"), ("a4463f", "c65c45")], ["ffd88a", "ffeab0"], 46, gap=34, density=0.3)
    towers(212, [("6d2a3c", "8d3a42"), ("5c2440", "7c3346")], ["ffcf70", "ffe9a8", "ff9a5a"], 84, (16, 30), 58, 0.35, tank)
    towers(214, [("371a3b", "4c2343")], ["ffc45e", "ffdf90"], 60, (22, 40), 84, 0.3)
    for _ in range(w.W * 2):
        x, y = randrange(w.W), randint(214, 282)
        near = abs(x - w.X) < 60 and y < 250
        w.rect(x, y, randint(1, 12), 1, choice(["ff9a5a", "e06a4c"] if near else ["5a2a48", "3a1c40", "2c1638"]))
    ground(spacing, "120a2c", lift=4)
    for side, k, x in places(spacing + 6, 128):  # street lamps
        w.rect(x - 1, 116, 4, 170, "120a2c")
        w.rect(x if side < 0 else x - 24, 114, 26, 4, "120a2c")
        a = x + 22 if side < 0 else x - 22
        w.rect(a - 6, 118, 13, 4, "120a2c")
        w.rect(a - 4, 122, 9, 2, "fff0b0")
        for j in range(26):
            if j % 2 == 0:
                w.rect(a - 4 - j // 3, 124 + j, 1, 1, "ffd98a")
                w.rect(a + 4 + j // 3, 124 + j, 1, 1, "ffd98a")
        for i in range(-3, 4):  # wire fence behind
            for j in range(4):
                w.line((x + 60 + i * 9, 244 + j * 9), (x + 69 + i * 9, 253 + j * 9), "3a1f49")
                w.line((x + 69 + i * 9, 244 + j * 9), (x + 60 + i * 9, 253 + j * 9), "3a1f49")


def leaf(x, y, length, lean, color, shade):
    """A big drooping leaf."""
    for i in range(length):
        t = i / length
        a = x + lean * t * length
        b = y - sin(t * pi * 0.8) * length * 0.45 + t * t * length * 0.5
        half = max(1, round(sin(t * pi) * length * 0.16))
        w.rect(a, b - half, 2, 2 * half, color)
        w.rect(a, b - half, 2, 1, shade)


def jungle(spacing):
    start(w.W, [(0, "031a24"), (90, "06403f"), (160, "0f7a5c"), (211, "a6e07a"), (212, "0b4a48"), (300, "062a30"), (360, "080f22"), (480, "080620")], 44, [(0, 170, 170, "e8ffb0", 0.6)])
    stars(["7fe0b0", "d8ffd0"], 0.8, 110)
    disc(w.X, 168, 45, "f4ffd0")
    disc(w.X, 168, 42, "e2f5a8")
    for x, y, r in [(-14, 156, 8), (12, 176, 11), (16, 150, 5), (-18, 182, 5)]:
        disc(w.X + x, y, r, "cde58c")
    ridge(212, 52, 3, "1f8a63", "3fb277", 60, 1)
    ridge(212, 38, 4, "12664f", "2a8f63", 80, 2)
    water(["0c5a55", "0f7763", "084044"], ["e2f5a8", "8fdc8c"])
    ground(spacing, "04141c")
    for side, k, x in places(spacing + 22, 104):
        thick = 9 + 3 * (k % 2)
        w.rect(x - thick // 2, 0, thick, 290, "04141c")
        w.rect(x - side * thick // 2, 0, 1, 280, "0f4a44")
        for j in range(0, 280, 23):
            w.rect(x - thick // 2, j + randint(0, 8), thick, 1, "0a2c31")
        for j in range(4):
            leaf(x, 10 + j * 26 + randint(-6, 6), randint(34, 62), choice([-1, 1]), "052028", "17695a")
        for v in range(3):  # vines
            a, n = x + randint(-46, 46), randint(60, 150)
            if abs(a - w.X) < spacing * 0.75:
                continue
            for j in range(n):
                w.rect(a + round(3 * sin(j / 13 + v)), j, 1, 1, "0b3b3a")
                if j % 14 == 0:
                    w.rect(a + round(3 * sin(j / 13 + v)) - 2, j, 5, 2, "11594b")
    for side in (-1, 1):
        for i in range(spacing - 30, w.X + 20, 17):
            for lean in (-1, 1):
                leaf(w.X + side * i, 274 - min(40, (i - spacing) // 4), randint(20, 36), lean, "04141c", "0f4a44")
    for _ in range(w.W // 9):  # fireflies
        x, y = randrange(w.W), randint(120, 290)
        w.rect(x, y, 2, 2, choice(["f6ff8a", "b8ff6a"]))


def island(spacing):
    start(w.W, [(0, "0a2a6b"), (80, "1270b0"), (150, "2fc4c4"), (190, "ffd58a"), (211, "ff9a6a"), (212, "0f8fa8"), (262, "0b5a86"), (320, "0a2450"), (360, "0a0f2c"), (480, "080620")], 45, [(0, 186, 190, "fff0a0", 0.6)])
    disc(w.X, 182, 40, "fff6c0")
    disc(w.X, 182, 36, "fffbe4")
    for x, y, a, b in [(90, 120, 30, 10), (150, 84, 50, 16), (240, 130, 60, 18), (340, 96, 70, 20), (480, 128, 80, 22), (620, 90, 90, 24)]:
        for s in (-1, 1):
            cx, cy = w.X + s * x, y + randint(-8, 8)
            for k in range(6):
                r = randint(b // 3, b)
                disc(cx + randint(-a, a), cy - r // 3, r, "ffe9d0")
            w.rect(cx - a - b, cy + 2, 2 * (a + b), b, "2fb9c2" if y > 110 else "1f92bb")
            w.rect(cx - a, cy + 1, 2 * a, 2, "ffb98a")
    ridge(212, 40, 2, "2a7f8f", "4fb0a0", 90)
    water(["19a5b5", "0f7fa0", "35c6c4", "0b6a94"], ["fff0a8", "ffd08a", "ffffff"], 290, 60)
    for side in (-1, 1):  # sailing boats
        x = w.X + side * 62
        w.rect(x - 9, 214, 18, 4, "7a2f3a")
        for j in range(18):
            w.rect(x - 1 if side > 0 else x - j // 2, 195 + j, j // 2 + 1, 1, "fff4e0")
    ground(spacing, "0a1434")
    for side, k, x in places(spacing):
        h = [120, 176, 130][k % 3] + randint(-8, 8)
        w.palm(x, 280 - h, h, -side)
        w.palm(x - side * round(h * 0.42), 258 - round(h * 0.5), h * 0.52, -side)
    for _ in range(w.W // 14):  # flowers
        i = randint(spacing - 50, w.X)
        x, y = w.X + choice([-1, 1]) * i, randint(262, 300)
        w.rect(x - 1, y, 3, 1, "ff6fa5")
        w.rect(x, y - 1, 1, 3, "ff6fa5")
        w.rect(x, y, 1, 1, "ffe98a")


def lofi(spacing):
    start(w.W, [(0, "0a1030"), (90, "1c2a5e"), (160, "3d4a8c"), (211, "8a7bb0"), (212, "242a5c"), (300, "141a42"), (360, "0b0c28"), (480, "080620")], 46, [(-30, 100, 150, "b8c8ff", 0.35), (0, 212, 150, "ffb88a", 0.3)])
    stars(["8fa0e0", "e0e6ff"], 0.6, 130)
    crescent(w.X - 30, 100, 23, "f2efd8", 8, -5, 20)

    def chimney(x, y, width, color):
        for j in range(width // 2):  # pitched roof
            w.rect(x + j, y - j // 2, width - 2 * j, 1, color)
        w.rect(x + width - 7, y - width // 4 - 4, 4, 9, color)

    towers(212, [("50589c", "616aae"), ("474f90", "5861a4")], ["ffdf9a", "ffcf80"], 40, (12, 24), 28, 0.25, chimney)
    towers(212, [("2b3270", "384084"), ("262c66", "333b7c")], ["ffd98a", "ffc070", "fff0c0"], 70, (18, 34), 54, 0.35, chimney)
    water(["2c3470", "39438a", "20275a"], ["ffcf90", "ffb880", "8a8fd0"])
    ground(spacing, "0c0f30", lift=8)
    for side, k, x in places(spacing + 30, 92):  # houses with warm windows
        h = [92, 128, 108][k % 3]
        w.rect(x - 32, 286 - h, 64, h, "0c0f30")
        for j in range(20):
            w.rect(x - 38 + j * 2, 286 - h - j, 76 - 4 * j, 1, "141945")
        for r in range(h // 30):
            for c in range(3):
                if random() < 0.6:
                    a, b = x - 24 + c * 18, 294 - h + r * 28
                    w.rect(a, b, 12, 15, choice(["ffcf7a", "ffb95e", "ffe2a0"]))
                    w.rect(a + 5, b, 1, 15, "0c0f30")
                    w.rect(a, b + 7, 12, 1, "0c0f30")
        w.line((x + 32, 200), (x + 60, 208), "0c0f30")
    for _ in range(w.W // 3):  # soft rain
        x, y, n = randrange(w.W), randrange(290), randint(4, 11)
        w.line((x, y), (x - n // 3, y + n), choice(["6f80c8", "5a68ac", "8f9fe0"]))


def desert(spacing):
    start(w.W, [(0, "120a3c"), (70, "3a1a6a"), (130, "93306e"), (175, "f0683c"), (211, "ffc45a"), (212, "9a4a34"), (262, "4a2038"), (330, "170d2c"), (480, "080620")], 47, [(0, 205, 200, "ff9a3c", 0.5)])
    stars(["b08fe0", "ffe0c0", "ffffff"], 1.2, 110)
    crescent(w.X, 104, 27, "fff0c8", 11, -6, 24)
    ridge(212, 34, 2, "d9623e", "ff9a58", 40)
    ridge(214, 30, 3, "a8413c", "e0703f", 70)
    for side in (-1, 1):  # tents and a caravan on the ridge
        for k, x in enumerate(range(w.X + side * 92, w.X + side * (w.X + 30), side * 118)):
            base = 214
            for j in range(20):
                w.rect(x - j, base - 20 + j, 2 * j + 1, 1, "4a1c3a" if j % 6 < 3 else "7a2c42")
            w.rect(x - 2, base - 9, 4, 9, "ffc870")
            if k % 2 == 0:
                for c in range(3):  # camels
                    a = x + side * (34 + c * 17)
                    w.rect(a - 5, base - 9, 10, 4, "3a1634")
                    w.rect(a - 2, base - 12, 4, 3, "3a1634")
                    w.rect(a - side * 7, base - 13, 2, 7, "3a1634")
                    w.rect(a - side * 9, base - 13, 3, 2, "3a1634")
                    for leg in (-4, -2, 2, 4):
                        w.rect(a + leg, base - 5, 1, 5, "3a1634")
    for y in range(216, 292, 5):
        for x in range(0, w.W, 7):
            v = sin(x / 23 + y * 0.6) + sin(x / 51 - y * 0.21)
            if v > 0.5:
                w.rect(x, y + round(v), 9, 1, choice(["c2603c", "8a3a38"] if y < 250 else ["5a2838", "421c36"]))
    ground(spacing, "150b2a", lift=4)
    for side, k, x in places(spacing + 4, 150):
        h = [104, 150, 116][k % 3]
        w.palm(x, 282 - h, h, -side)
    for side, k, x in places(spacing + 62, 150):  # lanterns on a pole
        w.rect(x, 168, 3, 118, "150b2a")
        w.rect(x - 12, 168, 27, 2, "150b2a")
        for a in (-11, 12):
            w.rect(x + a, 170, 1, 7, "150b2a")
            w.rect(x + a - 4, 177, 9, 12, "150b2a")
            w.rect(x + a - 2, 179, 5, 8, "ffb84a")
            w.rect(x + a - 1, 181, 3, 4, "fff0b0")


def laser(spacing):
    start(w.W, [(0, "02030f"), (90, "050a2c"), (160, "0a2458"), (211, "0fd0d8"), (212, "04203c"), (300, "050f2c"), (360, "070a22"), (480, "080620")], 48, [(0, 212, 180, "22e0ff", 0.45)])
    stars(["4fd8ff", "c07bff", "ffffff", "3f6fe0"], 2.2, 190)
    x, y = w.X, 118
    for j in range(-46, 47):  # a ringed planet
        half = round(sqrt(46 * 46 - j * j))
        c = ["7b3cff", "8f4dff", "6a2ee6", "a86bff", "5a22cc"][((j + 46) // 7) % 5]
        w.rect(x - half, y + j, 2 * half, 1, c)
        w.rect(x + half // 3, y + j, half - half // 3, 1, {"7b3cff": "4a1fb0", "8f4dff": "5a2cc0", "6a2ee6": "3f18a0", "a86bff": "6f3fd0", "5a22cc": "34108a"}[c])
    for r, c in [(78, "7ff6ff"), (72, "36c8f0"), (66, "7ff6ff")]:
        for k in range(720):
            t = k / 720 * 2 * pi
            a, b = r * cos(t), r * 0.2 * sin(t)
            if b > 0 or hypot(a, b) > 46:
                w.rect(x + a, y + b - a * 0.16, 1, 1, c)
    for side in (-1, 1):  # wireframe mountains
        points = [(w.X + side * (28 + i * 27), 212 - (0 if i == 0 else randint(14, 30 + min(50, i * 9)))) for i in range(2 + w.X // 27)]
        for (a, b), (c, e) in zip(points, points[1:]):
            w.poly([(a, b), (c, e), (c, 212), (a, 212)], "06163c")
            w.line((a, b), (c, e), "3df0ff")
            w.line((a, b), (c, 212), "1a7fb0")
            w.line((c, e), (a, 212), "1a7fb0")
    for y in (214, 218, 224, 233, 246, 264, 288):
        w.rect(0, y, w.W, 1, "1577a8")
    for i in range(-40, 41):
        w.line((w.X + i * 16, 213), (w.X + i * 62, 300), "125c8c")
    ground(spacing, "050a24", lift=2)
    for side, k, x in places(spacing + 10, 84):  # laser towers
        w.rect(x - 7, 176, 14, 112, "050a24")
        w.rect(x - 4, 168, 8, 8, "050a24")
        for j in range(182, 280, 12):
            w.rect(x - 4, j, 8, 3, "ff3df0" if k % 2 else "3df0ff")
        c = "ff3df0" if k % 2 else "3df0ff"
        w.line((x, 168), (x + side * 90, 0), c)
        w.line((x, 168), (x - side * 34, 0), c)


def funk(spacing):
    start(w.W, [(0, "2a0a3c"), (80, "7a1a5c"), (150, "e0486a"), (190, "ffa03c"), (211, "ffe06a"), (212, "6a1f5c"), (300, "2a0f40"), (360, "0e0926"), (480, "080620")], 49)
    rays = Image.new("RGBA", w.I.size)
    r = ImageDraw.Draw(rays)
    for k in range(20):
        a, b = k * pi / 10, (k + 0.5) * pi / 10
        c = ["ffd24a", "ff6a3c"][k % 2]
        r.polygon([(w.X, 130), (w.X + 900 * cos(a), 130 + 900 * sin(a)), (w.X + 900 * cos(b), 130 + 900 * sin(b))], "#" + c + "55")
    rays.paste((0, 0, 0, 0), (0, 212, w.W, 480))
    w.I = Image.alpha_composite(w.I.convert("RGBA"), rays).convert("RGB")
    w.d = ImageDraw.Draw(w.I)
    w.rect(w.X - 1, 0, 2, 88, "fff0c0")
    for j in range(-44, 45):  # mirror ball
        for i in range(-44, 45):
            if i * i + j * j > 44 * 44:
                continue
            row = (j + 44) // 7
            half = sqrt(max(1, 44 * 44 - (row * 7 - 41) ** 2))
            cell = int((np.arcsin(max(-1, min(1, i / half))) + 1.6) * 5)
            if (j + 44) % 7 == 0:
                c = "7a3a70"
            else:
                c = ["fff6d8", "ffd0e0", "c99ae0", "ffe08a", "9a6ac8", "ffffff", "ff9ab8"][(cell * 5 + row * 3) % 7]
            if i > 20 + j * 0.2:
                c = {"fff6d8": "c9a0b8", "ffffff": "b890c0"}.get(c, c)
            w.rect(w.X + i, 130 + j, 1, 1, c)
    for a, b in [(-18, 112), (15, 122), (-6, 150)]:
        w.spark(w.X + a, b, 7, "ffffff")
    towers(212, [("c03a5c", "dc5262"), ("aa3058", "c84560")], ["ffe08a", "fff0c0"], 40, gap=36, density=0.3)
    towers(212, [("701f58", "8c2b62"), ("5c1a50", "782658")], ["ffd35c", "ff8fb0", "fff0b0"], 80, (14, 28), 58, 0.4)
    water(["7a2460", "9a3068", "4a1850"], ["ffd35c", "ff9a5a", "fff0b0"])
    for _ in range(w.W // 5):  # reflections of the ball
        x, y = randrange(w.W), randint(10, 280)
        if hypot(x - w.X, y - 130) > 60:
            w.rect(x, y, 4, 3, choice(["ffe9a0", "ffb0c8", "ffffff"]))
    ground(spacing, "14082c", lift=4)
    for side, k, x in places(spacing + 24, 96):  # flared columns with bulbs
        for j in range(118):
            half = 10 + round(7 * (abs(j - 59) / 59) ** 3)
            w.rect(x - half, 168 + j, 2 * half, 1, "14082c")
        for j in range(8):
            c = ["ffd35c", "ff5a8a", "5ce0ff"][(j + k) % 3]
            disc(x, 178 + j * 13, 3, c)
            w.rect(x - 1, 177 + j * 13, 2, 1, "ffffff")


WORLDS = [arcade, house, block, jungle, island, lofi, desert, laser, funk]
if __name__ == "__main__":
    for draw in WORLDS:
        if sys.argv[1:] and draw.__name__ not in sys.argv[1:]:
            continue
        for size, width, spacing in [("wide", 1440, 246), ("mid", 700, 160), ("narrow", 400, 99)]:
            w.W, w.X = width, width // 2
            draw(spacing)
            flat = w.I.quantize(160, dither=Image.Dither.NONE)
            flat.save(f"media/worlds/{draw.__name__}-{size}.png", optimize=True)
