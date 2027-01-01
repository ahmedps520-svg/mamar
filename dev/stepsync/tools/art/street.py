"""Draws the eight streets in pixel art and packs them: street.py giants-folder out-folder
Everything here is drawn by this script. Alpha 255 is paint, 192 is light."""
import sys, os, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__))
LINE = (20, 10, 38)
FONT = ImageFont.truetype(here + "/fonts/press-start-2p/press-start-2p-latin-400-normal.ttf", 8)
B4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - .47

def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) if isinstance(h, str) else tuple(h[:3])
def mix(a, b, t): a, b = rgb(a), rgb(b); return tuple(int(round(x + (y - x) * t)) for x, y in zip(a, b))
def dark(c, t=.3): return mix(c, (38, 16, 84), t)
def light(c, t=.3): return mix(c, (255, 246, 226), t)
def lit(c): return (*rgb(c), 192)

class Pic:
    def __init__(self, w, h, fill=None):
        self.im = Image.new("RGBA", (w, h), (*rgb(fill), 255) if fill else (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.im); self.w, self.h = w, h
    def c(self, c): return c if len(c) == 4 else (*rgb(c), 255)
    def box(self, x, y, w, h, c):
        if w > 0 and h > 0: self.d.rectangle([x, y, x + w - 1, y + h - 1], fill=self.c(c))
        return self
    def frame(self, x, y, w, h, c): self.d.rectangle([x, y, x + w - 1, y + h - 1], outline=self.c(c)); return self
    def poly(self, pts, c): self.d.polygon(pts, fill=self.c(c)); return self
    def line(self, pts, c, w=1): self.d.line(pts, fill=self.c(c), width=w); return self
    def oval(self, x, y, w, h, c): self.d.ellipse([x, y, x + w - 1, y + h - 1], fill=self.c(c)); return self
    def dot(self, x, y, c): self.d.point((x, y), fill=self.c(c)); return self
    def text(self, x, y, s, c):
        m = Image.new("1", (8 * len(s) + 2, 9)); ImageDraw.Draw(m).text((0, 0), s, font=FONT, fill=1)
        self.im.paste(self.c(c), (x, y), m.convert("L").point(lambda v: 255 if v else 0)); return self
    def outline(self, c=LINE):
        a = np.array(self.im); f = a[..., 3] > 0; r = np.zeros_like(f)
        r[1:] |= f[:-1]; r[:-1] |= f[1:]; r[:, 1:] |= f[:, :-1]; r[:, :-1] |= f[:, 1:]
        a[r & ~f] = (*c, 255); self.im = Image.fromarray(a); self.d = ImageDraw.Draw(self.im); return self
def grow(p, n=1):
    q = Pic(p.w + 2 * n, p.h + 2 * n); q.im.paste(p.im, (n, n)); return q

# ------------------------------------------------------------------ houses
def window(p, x, y, w, h, kind, wall, W, r, on=None):
    on = r.random() < .68 if on is None else on
    glass = rgb(r.choice(W["glass"])) if on else mix(W["sky"][1], "#3a4a8a", .5)
    trim = W["trim"]
    if kind == "round":
        p.oval(x - 1, y - 1, w + 2, h + 2, LINE); p.oval(x, y, w, h, trim); p.oval(x + 1, y + 1, w - 2, h - 2, lit(glass) if on else glass)
        p.line([(x + 2, y + h - 4), (x + w - 4, y + 2)], lit(light(glass, .6)) if on else light(glass, .25)); return
    p.box(x - 1, y - 1, w + 2, h + 2, LINE); p.box(x, y, w, h, trim)
    g = lit(glass) if on else (*glass, 255)
    p.box(x + 1, y + 1, w - 2, h - 2, g)
    if on:
        p.box(x + 1, y + 1, w - 2, max(1, (h - 2) // 3), lit(light(glass, .55)))
        k = r.random()
        if k < .3: p.box(x + 1, y + 1, 2, h - 2, lit(mix(glass, "#c03a70", .55))); p.box(x + w - 3, y + 1, 2, h - 2, lit(mix(glass, "#c03a70", .55)))
        elif k < .5: p.box(x + 2, y + h - 5, 3, 4, lit(mix(glass, "#3a2050", .75))); p.box(x + 3, y + h - 6, 1, 1, lit(mix(glass, "#3a2050", .75)))
        elif k < .65: p.box(x + 1, y + 1, w - 2, (h - 2) // 2, lit(mix(glass, "#ffffff", .5))); [p.box(x + 1, y + 2 + 2 * i, w - 2, 1, lit(mix(glass, "#7a4a70", .4))) for i in range((h - 2) // 4)]
    else: p.line([(x + 2, y + h - 3), (x + w - 3, y + 2)], light(glass, .25))
    if kind != "slit":
        p.box(x + w // 2, y + 1, 1, h - 2, trim)
        if h > 9: p.box(x + 1, y + h // 2, w - 2, 1, trim)
    if kind == "arch": p.dot(x, y, wall); p.dot(x + w - 1, y, wall); p.box(x - 1, y - 1, 2, 1, wall); p.box(x + w - 1, y - 1, 2, 1, wall)
    p.box(x - 2, y + h, w + 4, 2, light(W["trim"], .2)); p.box(x - 2, y + h + 2, w + 4, 1, dark(wall, .55))
    if r.random() < .22 and h > 8: # flowers
        p.box(x - 1, y + h - 2, w + 2, 2, dark("#3a9a5a", .1)); [p.dot(x + i, y + h - 3, r.choice(["#ff6fa0", "#ffd23f", "#ffffff"])) for i in range(0, w, 2)]
KIND = dict(town="sash", beach="wide", cabin="sash", temple="grid", saloon="sash", base="round", castle="slit", club="led")
def house(W, n, w=64, h=112, end=False, seed=0):
    r = random.Random(W["id"] + str(seed) + str(end)); st = W["style"]; wall = rgb(W["walls"][n % 5])
    if end: wall = dark(wall, .22)
    hi, lo, lo2 = light(wall, .22), dark(wall, .28), dark(wall, .5)
    p = Pic(w, h, wall); base = 34; top = 8
    # what the wall is made of
    for y in range(top, h - base, 1):
        for x in range(w):
            k = None
            if st in ("town", "castle"):
                s = 8 if st == "town" else 12; t = 4 if st == "town" else 7
                if r.random() < (.05 if st == "town" else .0): continue
                if y % t == 0 and (x // s + y // t) % 3 == 0: k = lo
                if st == "castle" and ((y % t == 0) or ((x + (y // t % 2) * 6) % s == 0)): k = lo2
            elif st in ("cabin", "saloon"):
                v = y if st == "cabin" else x
                if v % 6 == 0: k = lo2
                elif v % 6 == 1: k = hi
            elif st == "beach": k = lo if y % 8 == 0 and x % 2 else None
            elif st == "temple": k = W["trim"] if x % 21 in (0, 1) else None
            elif st == "base": k = lo if (x % 16 == 0 or y % 22 == 0) else hi if (x % 16 == 1 or y % 22 == 1) else None
            elif st == "club": k = lo if (x + y) % 8 == 0 else None
            if k: p.dot(x, y, k)
    p.box(0, 0, 3, h, hi); p.box(w - 4, 0, 4, h, lo); p.box(w - 1, 0, 1, h, lo2)
    floors = 3 if h > 100 else 2; fh = (h - base - top) // floors
    for f in range(floors):
        y = top + f * fh
        if st in ("town", "beach", "temple", "castle", "saloon"): p.box(0, y, w, 1, W["trim"] if st != "castle" else lo2); p.box(0, y + 1, w, 1, hi); p.box(0, y + 2, w, 2, lo)
        k = KIND[st]; cols = (2 if end else 3) if k != "slit" else 3
        if k == "led": # a wall of lamps that shows the music
            for c in range((w - 8) // 6):
                tall = r.randint(1, 5)
                for i in range(6):
                    on = i < tall; col = W["glass"][min(2, i // 2)]
                    p.box(5 + c * 6, y + fh - 5 - i * 4, 4, 3, lit(col) if on else dark(col, .8))
            continue
        for c in range(cols):
            ww, hh = {"sash": (11, 14), "wide": (14, 11), "grid": (13, 13), "round": (13, 13), "slit": (6, 14)}[k]
            x = int((c + .5) * (w - 6) / cols + 2 - ww / 2)
            window(p, x, y + (fh - hh) // 2 + 2, ww, hh, "arch" if st in ("town", "castle") and (n + f) % 2 == 0 and k == "sash" else k, wall, W, r)
        if st == "beach" and f == floors - 1 and not end: # a balcony
            p.box(2, y + fh - 4, w - 4, 1, "#ffffff"); [p.box(x, y + fh - 4, 1, 4, "#ffffff") for x in range(3, w - 3, 3)]
    # the edge of the roof
    p.box(0, 0, w, top, W["trim"] if st in ("town", "beach", "temple") else light(wall, .12)); p.box(0, top - 3, w, 2, lo); p.box(0, top - 1, w, 1, LINE)
    [p.box(x, 2, 3, 3, lo) for x in range(2, w - 2, 7)]
    if st in ("base", "club", "castle"): [p.box(x, 2, 3, 2, lit(W["trim"])) for x in range(4, w - 4, 9)]
    # the shop
    y = h - base; shop = rgb(W["walls"][(n + 2) % 5])
    p.box(0, y, w, base, dark(shop, .25)); p.box(0, y, w, 1, LINE)
    p.box(2, y + 1, w - 4, 11, dark(shop, .6)); p.box(3, y + 2, w - 6, 9, dark(shop, .74))
    if not end:
        word = ["OPEN", "SHOP", "24H", "SALE", "HELLO"][n % 5]; neon = r.choice(W["glass"])
        x = (w - 8 * len(word)) // 2 + 1; q = Pic(64, 9); q.text(0, 0, word, lit(neon)); p.im.paste(q.im, (x, y + 3), q.im.split()[3].point(lambda v: 255 if v else 0))
    g = r.choice(W["glass"])
    gx, gw = (4, w - 24) if not end else (4, w - 8)
    p.box(gx, y + 12, gw, base - 16, LINE); p.box(gx + 1, y + 13, gw - 2, base - 18, lit(mix(g, "#ffffff", .25))); p.box(gx + 1, y + 13, gw - 2, 3, lit(light(g, .7)))
    for row in (y + 19, y + 26):
        p.box(gx + 1, row + 3, gw - 2, 1, lit(mix(g, "#5a2a50", .6)))
        for x in range(gx + 2, gx + gw - 3, 4):
            c = r.choice(["#e8283c", "#2a6ae0", "#2aa86a", "#ff8a1e", "#7a3cf0", "#ffffff"]); t = r.choice([2, 3, 3]); p.box(x, row + 3 - t, 3, t, lit(c))
    if not end:
        p.box(w - 17, y + 12, 12, base - 14, LINE); p.box(w - 16, y + 13, 10, base - 15, dark(shop, .05)); p.box(w - 14, y + 15, 6, 8, lit(g)); p.box(w - 8, y + 25, 1, 2, "#ffe08a")
    p.box(0, h - 3, w, 3, lo2); p.box(0, h - 1, w, 1, LINE); p.frame(0, 0, w, h, LINE)
    return p
def roof(W, n):
    c = rgb(W["roof"][n % 2]); p = Pic(64, 28, c); st = W["style"]
    for y in range(28):
        for x in range(64):
            if st == "cabin":
                if y > 22 + 3 * math.sin(x * .7) : p.dot(x, y, dark("#8ab8e0", .2))
                elif (x * 7 + y * 13) % 37 == 0: p.dot(x, y, "#ffffff")
            elif y % 5 == 4: p.dot(x, y, dark(c, .45))
            elif (x + (y // 5 % 2) * 4) % 8 == 0: p.dot(x, y, dark(c, .3))
            elif y % 5 == 0: p.dot(x, y, light(c, .25))
    p.box(0, 0, 64, 2, light(c, .5)); p.frame(0, 0, 64, 28, LINE); return p
def sign(word, c, W):
    n = len(word); p = Pic(16, 10 * n + 8, LINE); p.frame(1, 1, 14, 10 * n + 6, lit(c)); p.box(2, 2, 12, 10 * n + 4, mix(c, (18, 8, 34), .86))
    for i, l in enumerate(word): p.text(4, 5 + 10 * i, l, lit(light(c, .72)))
    return p

# ------------------------------------------------------------------- props
def cabinet(c, c2, kind):
    p = Pic(30, 50); d = dark(c, .4)
    p.box(4, 3, 24, 46, c); p.box(4, 3, 2, 46, light(c, .4)); p.box(25, 3, 3, 46, d); p.poly([(0, 7), (4, 3), (4, 48), (0, 44)], d)
    p.box(5, 4, 22, 9, LINE)
    q = Pic(40, 9).text(0, 0, {"vending": "FIZZ", "arcade": "STEP"}[kind], lit("#ffffff" if kind == "vending" else "#ffe03a")); m = q.im.crop((0, 0, 32, 8)).resize((20, 7), 0); p.im.paste(m, (6, 5), m.split()[3].point(lambda v: 255 if v else 0))
    if kind == "vending":
        p.box(6, 15, 14, 22, LINE); p.box(7, 16, 12, 20, lit("#dff8ff"))
        for y in range(4):
            for x in range(3): p.box(8 + 4 * x, 17 + 5 * y, 2, 3, lit(["#e8283c", "#22a8e8", "#ffb020", "#2ac07a"][(x + y) % 4]))
            p.box(7, 20 + 5 * y, 12, 1, lit("#8ab0c8"))
        p.box(21, 17, 4, 6, LINE); p.box(22, 18, 2, 2, lit("#6dff9a")); p.box(22, 21, 2, 1, lit("#ffe03a")); p.box(7, 40, 13, 5, LINE)
    else:
        p.box(6, 15, 20, 15, LINE); p.box(7, 16, 18, 13, lit("#2444c8")); p.box(8, 25, 5, 3, lit("#ff5a7a")); p.box(18, 25, 5, 3, lit("#36e0ff")); p.box(9, 18, 3, 2, lit("#ff5a7a")); p.box(19, 21, 3, 2, lit("#36e0ff"))
        p.poly([(5, 31), (27, 31), (29, 37), (4, 37)], light(c, .2)); p.box(9, 32, 2, 3, "#ffe03a"); p.box(17, 33, 2, 2, lit("#ffffff")); p.box(21, 33, 2, 2, lit("#6dff9a")); p.box(11, 41, 8, 5, LINE); p.box(13, 42, 1, 2, lit("#ffe03a"))
    return grow(p).outline()
def lamp(c, glow):
    p = Pic(18, 84); p.box(8, 20, 3, 62, c); p.box(8, 20, 1, 62, light(c, .5)); p.box(5, 78, 9, 5, c); p.box(6, 50, 7, 2, c)
    p.poly([(3, 6), (15, 6), (13, 20), (5, 20)], lit(glow)); p.box(5, 7, 3, 12, lit(light(glow, .8))); p.box(9, 6, 1, 14, c); p.box(3, 4, 13, 2, c); p.poly([(5, 4), (9, 0), (13, 4)], c); p.box(4, 19, 11, 2, c)
    return grow(p).outline()
def umbrella(a, b):
    p = Pic(52, 62); p.box(25, 14, 2, 46, "#f0e8ff"); p.box(18, 58, 16, 3, dark(a, .4))
    for i in range(6): p.poly([(26, 1), (2 + 8 * i, 18), (10 + 8 * i, 18)], a if i % 2 else b)
    for i in range(6): p.oval(2 + 8 * i, 15, 8, 6, a if i % 2 else b)
    p.box(4, 46, 44, 3, "#e8d8f8"); p.box(4, 49, 44, 1, "#8a7ab0"); p.box(12, 42, 4, 4, lit("#ff8ad0")); p.box(34, 41, 3, 5, lit("#8ff0ff"))
    return grow(p).outline()
def pole(shape, c):
    p = Pic(30, 72); p.box(14, 24, 3, 46, "#4a3a70"); p.box(14, 24, 1, 46, "#8a78c0"); p.box(10, 68, 11, 3, "#4a3a70")
    rows = {"star": ["......##......", "......##......", ".....####.....", ".....####.....", "##############", ".############.", "..##########..", "...########...", "...########...", "..####..####..", "..###....###..", ".##........##."],
            "heart": ["..###....###..", ".#####..#####.", "##############", "##############", "##############", "##############", ".############.", "..##########..", "...########...", "....######....", ".....####.....", "......##......"]}[shape]
    for y, row in enumerate(rows):
        for x, k in enumerate(row):
            if k == "#": p.box(1 + 2 * x, 1 + 2 * y, 2, 2, lit(light(c, .6) if (x < 6 and y < 5) else c if y < 8 else mix(c, "#a02060", .3)))
    return grow(p).outline()
def tree(kind):
    p = Pic(72, 96)
    if kind in ("palm", "palmneon"):
        neon = kind == "palmneon"; t = lit("#ff3da0") if neon else rgb("#8a5a4a"); lf = lit("#3dff9a") if neon else rgb("#2aa06a")
        for i in range(60): x = 34 + int(6 * math.sin(i / 38)); p.box(x, 94 - i, 5, 1, t if (i // 4) % 2 or neon else light("#8a5a4a", .25))
        cx, cy = 42, 33
        for a, L in ((-2.9, 30), (-2.35, 30), (-1.75, 26), (-1.2, 28), (-.6, 30), (-.1, 28), (.5, 20), (2.7, 20)):
            for i in range(L):
                x, y = cx + math.cos(a) * i, cy + math.sin(a) * i * .8 + (i / L) ** 2 * 16; w = 6 * math.sin(math.pi * min(1, i / L + .15)) + 1
                p.box(int(x), int(y - w / 2), 2, int(w), lf if (neon or i % 3) else light("#2aa06a", .35))
        p.oval(38, 32, 5, 5, "#6a3a30"); p.oval(43, 33, 5, 5, "#6a3a30")
    elif kind == "pine":
        p.box(33, 80, 6, 14, "#6a4030")
        for i, (y, w) in enumerate(((4, 20), (20, 32), (38, 44), (56, 56))):
            p.poly([(36, y), (36 - w // 2, y + 28), (36 + w // 2, y + 28)], "#1f6a6a"); p.poly([(36, y), (36 - w // 2, y + 28), (36 - w // 6, y + 28)], "#2f8a80")
            p.poly([(36, y), (36 - w // 4, y + 12), (36 + w // 4, y + 12)], "#f2fbff"); [p.box(36 - w // 2 + 3 + k * 7, y + 24 - (k % 2) * 3, 2, 2, lit(["#ff5a7a", "#ffe03a", "#6ff0ff"][(k + i) % 3])) for k in range(w // 7)]
        p.box(34, 0, 4, 5, lit("#ffe03a"))
    elif kind == "cherry":
        p.poly([(33, 94), (40, 94), (39, 60), (50, 42), (46, 40), (37, 54), (28, 40), (24, 42), (33, 60)], "#5a3448"); r = random.Random(4)
        for x, y, s in ((8, 22, 30), (34, 18, 32), (20, 4, 34), (2, 34, 22), (48, 32, 22), (22, 26, 26)): p.oval(x, y, s, int(s * .8), "#ff9ac8")
        for x, y, s in ((10, 20, 20), (36, 16, 22), (22, 3, 24), (4, 33, 12)): p.oval(x, y, s, int(s * .6), "#ffc4e0")
        for _ in range(70):
            x, y = r.randint(4, 66), r.randint(4, 54)
            if p.im.getpixel((x, y))[3]: p.box(x, y, 2, 2, r.choice(["#ffe4f0", "#f070a8", "#fff6fa"]))
    return grow(p).outline()
def cactus():
    p = Pic(40, 66)
    for x, y, w, h in ((15, 2, 11, 62), (2, 22, 8, 20), (2, 36, 16, 8), (30, 14, 8, 24), (24, 32, 14, 8)): p.d.rounded_rectangle([x, y, x + w, y + h], 4, fill=(*rgb("#2fa060"), 255)); p.box(x + 2, y + 3, 1, h - 5, "#7ae090"); p.box(x + w - 3, y + 3, 2, h - 5, "#1d6a50")
    p.box(17, 0, 7, 3, lit("#ff7ac0")); p.box(31, 12, 5, 3, lit("#ff7ac0")); return grow(p).outline()
def extra(kind):
    if kind == "surf":
        p = Pic(44, 74)
        for i, (c, s) in enumerate((("#36d0e8", "#ffffff"), ("#ff5a7a", "#ffe03a"), ("#ffe03a", "#ff7a1e"))): x = 2 + 14 * i; p.oval(x, 4 + 3 * i, 12, 68 - 3 * i, c); p.box(x + 5, 8 + 3 * i, 2, 60 - 3 * i, s); p.box(x, 36, 12, 4, s)
        p.box(0, 50, 44, 3, "#8a5a3a"); p.box(0, 66, 44, 3, "#8a5a3a")
    elif kind == "snowman":
        p = Pic(36, 56); p.oval(3, 26, 30, 29, "#f4fbff"); p.oval(7, 10, 22, 21, "#f4fbff"); p.oval(20, 32, 12, 20, "#bcd8f0"); p.box(9, 2, 18, 8, "#2a2440"); p.box(6, 9, 24, 3, "#2a2440"); p.box(9, 7, 18, 2, lit("#ff5a5a")); p.box(12, 17, 3, 3, "#1a1430"); p.box(20, 17, 3, 3, "#1a1430"); p.box(16, 21, 8, 2, "#ff8a1e"); p.box(7, 28, 22, 4, "#e8283c"); p.box(22, 30, 5, 10, "#e8283c"); [p.box(16, 37 + 6 * i, 3, 3, "#1a1430") for i in range(3)]
    elif kind == "lantern":
        p = Pic(30, 76); p.box(13, 4, 4, 70, "#8a2a3a"); p.box(3, 6, 24, 3, "#8a2a3a"); p.oval(4, 14, 22, 28, lit("#ff4a4a")); p.oval(8, 14, 12, 28, lit("#ff8a5a")); [p.box(5, 19 + 6 * i, 20, 1, lit("#c02a3a")) for i in range(4)]; p.box(9, 11, 12, 4, "#3a2040"); p.box(9, 41, 12, 4, "#3a2040"); p.box(14, 45, 2, 8, lit("#ffe03a")); p.box(8, 72, 14, 4, "#5a2030")
    elif kind == "torii":
        p = Pic(70, 70); p.box(12, 14, 7, 56, "#e03a3a"); p.box(51, 14, 7, 56, "#e03a3a"); p.box(12, 14, 2, 56, "#ff8a7a"); p.box(51, 14, 2, 56, "#ff8a7a"); p.poly([(0, 2), (70, 2), (66, 12), (4, 12)], "#3a2050"); p.box(4, 12, 62, 5, "#e03a3a"); p.box(8, 26, 54, 6, "#e03a3a"); p.box(8, 26, 54, 2, "#ff8a7a"); p.box(30, 16, 10, 11, "#ffe08a"); p.box(10, 64, 11, 6, "#2a1a3a"); p.box(49, 64, 11, 6, "#2a1a3a")
    elif kind == "wagon":
        p = Pic(64, 50); p.d.rounded_rectangle([6, 2, 58, 30], 12, fill=(*rgb("#f8ecd0"), 255)); [p.box(14 + 12 * i, 3, 2, 26, "#d0b890") for i in range(4)]; p.box(4, 26, 58, 8, "#9a5a34"); p.box(4, 26, 58, 2, "#d08a50")
        for x in (6, 40): p.oval(x, 28, 21, 21, "#5a3020"); p.oval(x + 3, 31, 15, 15, "#e0a860"); p.box(x + 9, 30, 3, 17, "#5a3020"); p.box(x + 2, 37, 17, 3, "#5a3020")
    elif kind == "dish":
        p = Pic(56, 66); p.poly([(24, 64), (32, 64), (30, 34), (26, 34)], "#8a94b8"); p.box(18, 60, 20, 5, "#4a5688"); p.oval(4, 4, 46, 40, "#dfe4f4"); p.oval(10, 6, 38, 32, "#9aa4cc"); p.oval(16, 8, 30, 25, "#c4cce6"); p.line([(28, 22), (48, 4)], "#4a5688", 2); p.box(46, 2, 5, 5, lit("#ff5a5a"))
    elif kind == "rocket":
        p = Pic(40, 92); p.poly([(20, 0), (32, 24), (32, 74), (8, 74), (8, 24)], "#f2f4fa"); p.poly([(20, 0), (32, 24), (8, 24)], "#ff5a3a"); p.box(26, 24, 6, 50, "#b0b8d4"); p.oval(13, 30, 14, 14, "#4a5688"); p.oval(15, 32, 10, 10, lit("#6ffcff")); p.poly([(8, 52), (0, 80), (8, 76)], "#ff5a3a"); p.poly([(32, 52), (40, 80), (32, 76)], "#c03a3a"); p.box(12, 74, 16, 5, "#4a5688"); p.poly([(13, 79), (27, 79), (20, 92)], lit("#ffb02a")); p.box(8, 56, 24, 3, "#ff5a3a")
    elif kind == "crate":
        p = Pic(44, 44); [(p.box(x, y, 21, 21, "#e08a3a"), p.frame(x, y, 21, 21, "#7a3a20"), p.line([(x + 3, y + 3), (x + 17, y + 17)], "#7a3a20", 2), p.box(x + 2, y + 2, 17, 1, "#ffc080")) for x, y in ((0, 22), (22, 22), (11, 1))]; p.box(15, 9, 12, 4, lit("#6ffcff"))
    elif kind == "torch":
        p = Pic(26, 78); p.box(10, 30, 6, 46, "#4a3048"); p.box(10, 30, 2, 46, "#8a6a80"); p.poly([(3, 24), (23, 24), (19, 34), (7, 34)], "#6a4a5c"); p.box(5, 72, 16, 5, "#4a3048"); p.poly([(4, 24), (2, 12), (8, 15), (12, 0), (17, 13), (24, 9), (22, 24)], lit("#ff6a1a")); p.poly([(8, 24), (8, 16), (13, 8), (18, 17), (18, 24)], lit("#ffd03a")); p.box(11, 17, 4, 7, lit("#fff6c0"))
    elif kind == "crystal":
        p = Pic(44, 50)
        for pts, c in (([(4, 48), (0, 30), (8, 18), (15, 32), (14, 48)], "#ff5a2a"), ([(14, 48), (12, 18), (22, 0), (32, 16), (30, 48)], "#ff8a2a"), ([(28, 48), (30, 30), (37, 20), (43, 32), (40, 48)], "#ff5a2a")): p.poly(pts, lit(c))
        p.poly([(16, 46), (15, 19), (22, 4), (21, 46)], lit("#ffe08a")); p.poly([(4, 46), (3, 30), (8, 21), (8, 46)], lit("#ffb06a")); p.box(0, 45, 44, 5, "#3a2434")
    elif kind == "skull":
        p = Pic(46, 52); p.oval(4, 2, 38, 34, "#e8dcd0"); p.box(12, 30, 22, 14, "#e8dcd0"); p.oval(26, 4, 16, 30, "#b8a4a8"); p.oval(10, 14, 11, 12, "#2a1020"); p.oval(25, 14, 11, 12, "#2a1020"); p.box(13, 18, 5, 5, lit("#ff8a1e")); p.box(28, 18, 5, 5, lit("#ff8a1e")); p.poly([(21, 30), (25, 30), (23, 25)], "#2a1020"); [p.box(13 + 5 * i, 37, 2, 7, "#2a1020") for i in range(4)]; p.box(4, 44, 38, 7, "#4a3048")
    elif kind == "speaker":
        p = Pic(44, 92); p.box(4, 0, 38, 90, "#241a40"); p.box(4, 0, 2, 90, "#5a4a90"); p.poly([(0, 4), (4, 0), (4, 90), (0, 86)], "#140c28")
        for y, c in ((3, "#ff3da0"), (47, "#36e0ff")): p.frame(6, y, 34, 41, "#4a3a80"); p.oval(10, y + 10, 26, 26, "#0e081e"); p.oval(12, y + 12, 22, 22, lit(c)); p.oval(15, y + 15, 16, 16, "#1a1030"); p.oval(20, y + 20, 6, 6, lit(light(c, .6))); p.oval(8, y + 2, 7, 7, lit(c)); p.oval(31, y + 2, 7, 7, lit(c))
    else: # laser
        p = Pic(34, 64); p.poly([(8, 62), (26, 62), (20, 40), (14, 40)], "#3a2a68"); p.oval(4, 14, 26, 26, "#5a4a98"); p.oval(8, 17, 18, 18, lit("#36e0ff")); p.oval(12, 20, 9, 9, lit("#ffffff")); p.box(2, 24, 4, 20, "#3a2a68"); p.box(28, 24, 4, 20, "#3a2a68")
    return grow(p).outline()
def prop(kind, W):
    if kind == "vending": return cabinet("#d8283c", "#ffffff", kind)
    if kind == "arcade": return cabinet("#8a2cc8", "#ffe03a", kind)
    if kind == "lamp": return lamp("#3a2c62" if W["style"] != "base" else "#8a94b8", W["lit"])
    if kind == "umbrella": return umbrella(W["glass"][2], "#ffffff" if W["id"] != "city" else "#6ff0ff")
    if kind in ("star", "heart"): return pole(kind, {"star": "#ffd82a", "heart": "#ff5aa8"}[kind])
    if kind in ("palm", "palmneon", "pine", "cherry"): return tree(kind)
    return cactus() if kind == "cactus" else extra(kind)

# --------------------------------------------------------------------- sky
def bayer(w, h): return np.tile(B4, (h // 4 + 1, w // 4 + 1))[:h, :w]
def sky(W, w=320, h=240):
    cols = np.array([rgb(c) for c in W["sky"]], float); y = np.linspace(0, 1, h)[:, None] * np.ones((1, w)); r = random.Random(W["id"]); rs = np.random.RandomState(7)
    t = np.clip(y ** 1.05, 0, 1) * (len(cols) - 1); steps = 5
    t = np.floor(t * steps + bayer(w, h) + .5) / steps; i = np.clip(t.astype(int), 0, len(cols) - 2); f = np.clip(t - i, 0, 1)[..., None]
    a = cols[i] * (1 - f) + cols[i + 1] * f
    p = Pic(w, h); p.im = Image.fromarray(np.dstack([a, np.full((h, w), 255)]).astype("uint8")); p.d = ImageDraw.Draw(p.im)
    for _ in range(int(240 * W["stars"])):
        x, yy = r.randrange(w), int(r.random() ** 1.5 * h * .8); c = r.choice(["#ffffff", "#bfe4ff", "#ffd0f0"]); p.dot(x, yy, c if r.random() < .5 else mix(c, W["sky"][1], .5))
        if r.random() < .06: [p.dot(x + dx, yy + dy, mix(c, W["sky"][1], .4)) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))]
    for _ in range(9): # clouds in flat bands
        x, yy, L = r.randint(-30, w), int(h * r.uniform(.28, .86)), r.randint(50, 130); c = mix(W["clouds"], W["sky"][min(4, int(yy / h * 5))], .35)
        for k in range(5): s = r.randint(0, L // 2); p.box(x + s, yy + 2 * k, L - s - r.randint(0, L // 3), 2, c)
    if W["planet"] == "aurora":
        for k, c in enumerate(("#4dffb0", "#36e0ff", "#b07aff")):
            for x in range(w):
                top = 50 + 26 * k + 16 * math.sin(x / 34 + k * 2) + 7 * math.sin(x / 11 + k); L = 40 + 14 * math.sin(x / 17 + k)
                for q in range(int(L)):
                    if (q / L) + B4[q % 4, x % 4] * .9 < .45: yy = int(top + q); p.dot(x, yy, mix(c, p.im.getpixel((x, yy))[:3], .25 + .5 * q / L))
    # the far end of the town
    base = h - 1
    for layer, c in enumerate(reversed(W["skyline"])):
        x = -4
        while x < w:
            bw = r.randint(12, 30); bh = r.randint(20, 62) - layer * 14; st = W["style"]
            if st in ("town", "club", "base", "beach"):
                p.box(x, base - bh, bw, bh + 1, c); p.box(x, base - bh, 1, bh, light(c, .15))
                if r.random() < .3: p.box(x + bw // 2, base - bh - 8, 1, 8, c); p.box(x + bw // 2, base - bh - 9, 1, 1, lit("#ff5a5a"))
                for yy in range(base - bh + 3, base, 4):
                    for xx in range(x + 2, x + bw - 2, 4):
                        if r.random() < .45: p.box(xx, yy, 2, 2, lit(mix(r.choice(W["glass"] + [W["lit"]]), c, .25 + .2 * (1 - layer))))
            elif st in ("cabin", "castle", "saloon"):
                if st == "saloon": p.poly([(x - 6, base), (x, base - bh), (x + bw, base - bh), (x + bw + 8, base)], c); p.box(x, base - bh, bw, 2, light(c, .25)); p.box(x - 2, base - bh // 2, bw + 4, 2, light(c, .12))
                else: p.poly([(x - 14, base), (x + bw // 2, base - bh - 14), (x + bw + 14, base)], c); p.poly([(x + bw // 2, base - bh - 14), (x + bw // 2 - 6, base - bh), (x + bw // 2 + 6, base - bh)], "#eef8ff" if st == "cabin" else lit("#ff8a2a"))
            else:
                for k in range(3): yy = base - bh + k * 14; ww = bw + 4 * k; p.poly([(x - 4 - 2 * k, yy + 6), (x + bw // 2, yy), (x + bw + 4 + 2 * k, yy + 6)], light(c, .1)); p.box(x - k, yy + 6, ww - 2 * k, 10, c)
            x += bw + r.randint(0, 5)
    return p
def planet(W):
    s = 128; k = W["planet"]; p = Pic(s, s); yy, xx = np.mgrid[0:s, 0:s]; X = (xx - 63.5) / 62; Y = (yy - 63.5) / 62; R = X * X + Y * Y; f = R < 1
    Z = np.sqrt(np.clip(1 - R, 0, 1)); b = bayer(s, s); rs = np.random.RandomState(3)
    def field(scale, seed):
        q = np.random.RandomState(seed).rand(17, 17); u = (X * 1.2 + 2 + .3 * Z) * scale; v = (Y * 1.2 + 2) * scale; i = np.floor(u).astype(int) % 16; j = np.floor(v).astype(int) % 16; a = u - np.floor(u); c = v - np.floor(v); a = a * a * (3 - 2 * a); c = c * c * (3 - 2 * c)
        return (q[j, i] * (1 - a) + q[j, i + 1] * a) * (1 - c) + (q[j + 1, i] * (1 - a) + q[j + 1, i + 1] * a) * c
    shade = np.clip((-.5 * X - .5 * Y + .75 * Z) * 1.1 + b * .28, 0, 1)
    def ramp(cols, v): cols = np.array([rgb(c) for c in cols], float); return cols[np.clip((v * len(cols)).astype(int), 0, len(cols) - 1)]
    if k in ("sun", "bigsun", "volcano"):
        cols = {"sun": ["#ff3d7f", "#ff6a5a", "#ffa04a", "#ffd86a", "#fff0a0"], "bigsun": ["#e8283c", "#ff5a2a", "#ff8a2a", "#ffc03a", "#ffe88a"], "volcano": ["#5a0a1a", "#a0181a", "#e03a1a", "#ff7a1a", "#ffc83a"]}[k]
        a = ramp(cols, np.clip(.5 - Y * .5 + b * .12, 0, .999))
        for i in range(6): y = int(66 + i * 10); f[y:y + 1 + i] = False
        glow = True
    elif k in ("earth", "moon", "blossom", "aurora"):
        sea, land = {"earth": (["#0c1a5a", "#1440a0", "#1f78e0", "#4ab8ff", "#a8ecff"], ["#14503c", "#1f8a4a", "#4ac050", "#a8e860", "#eaffb0"]), "moon": (["#5a2a7a", "#a0509a", "#e080b0", "#ffb8cc", "#ffe8e8"], ["#4a2068", "#803c88", "#c060a0", "#f098bc", "#ffd0d8"]), "aurora": (["#123a7a", "#1f6ab0", "#4aa8e0", "#9ae0f8", "#eefcff"], ["#3a6ab0", "#7ab0e0", "#b8e4f8", "#e8faff", "#ffffff"]), "blossom": (["#8a4a9a", "#d070b0", "#ffa0c8", "#ffc8dc", "#fff0f4"], ["#8a4a9a", "#c060a8", "#f088b8", "#ffb0d0", "#ffe0ec"])}[k]
        n = field(3.1, 5) * .65 + field(7, 6) * .35; on = n > .54
        a = np.where(on[..., None], ramp(land, shade * .999), ramp(sea, shade * .999))
        if k == "earth": cl = field(5, 9) * .6 + field(11, 10) * .4 + .12 * np.sin(Y * 9 + X * 4); a = np.where((cl > .64)[..., None], ramp(["#3a4a8a", "#8aa0d8", "#d8e8ff", "#ffffff"], shade * .999), a)
        glow = False
    else:
        q = np.arctan2(X, Z + 1e-3) * 6.2; v = np.arcsin(np.clip(Y, -1, 1)) * 7.5; cell = np.random.RandomState(8).rand(40, 40)[(np.floor(v).astype(int) + 20) % 40, (np.floor(q).astype(int) + 20) % 40]
        a = ramp(["#2a1a5a", "#5a3ab0", "#9a7ae8", "#ff7ac8", "#8ff0ff", "#ffffff"] , np.clip(shade * .55 + cell * .45, 0, .999)); a[(np.abs(q - np.round(q)) < .1) | (np.abs(v - np.round(v)) < .1)] *= .5; glow = k == "ball"
    al = np.where(f, 192 if glow else 255, 0); p.im = Image.fromarray(np.dstack([a, al]).clip(0, 255).astype("uint8")); p.d = ImageDraw.Draw(p.im); return p

# --------------------------------------------------------- tiles and sparks
def tiles():
    out = {}
    sole = ["....####....", "..########..", ".##########.", ".#........#.", ".##########.", ".#........#.", ".##########.", ".#........#.", ".##########.", "..########..", "...######...", "............", "...######...", "..########..", "..########..", "..########..", "...######..."]
    for name, c in (("left", "#f0243f"), ("right", "#22d3ee")):
        d, l = mix(c, (30, 10, 70), .42), light(c, .42); icon = mix(c, (40, 10, 50), .62)
        p = Pic(64, 48, c); p.box(0, 0, 64, 48, LINE); p.box(2, 2, 60, 44, c); p.box(2, 2, 60, 3, light(c, .65)); p.box(2, 2, 3, 44, l); p.box(59, 5, 3, 41, d); p.box(2, 42, 60, 4, d); p.box(8, 8, 48, 31, mix(c, (30, 10, 70), .12)); p.box(8, 8, 48, 1, d); p.box(8, 8, 1, 31, d); p.box(9, 38, 47, 1, l); p.box(55, 9, 1, 30, l)
        for y, row in enumerate(sole):
            for x, k in enumerate(row):
                xx = (x if name == "right" else 11 - x) + (.5 if name == "right" else -.5) * (y < 11)
                if k == "#": p.box(int(20 + 2 * xx), 10 + int(y * 1.7), 2, 2, icon)
        out["top-" + name] = p
        q = Pic(64, 20, LINE); q.box(2, 0, 60, 18, d); q.box(2, 0, 60, 5, c); q.box(2, 0, 60, 1, l); q.box(2, 13, 60, 5, mix(c, (30, 10, 70), .66)); q.box(6, 7, 52, 1, mix(c, (30, 10, 70), .25)); out["front-" + name] = q
        q = Pic(32, 20, mix(c, (30, 10, 70), .62)); q.frame(0, 0, 32, 20, LINE); q.box(1, 1, 30, 2, d); out["side-" + name] = q
        q = Pic(64, 32)
        for x in range(64):
            k = abs(x - 31.5) / 32; cc = light(c, .85) if .1 < x / 64 < .2 or .62 < x / 64 < .67 else mix(light(c, .5), mix(c, (30, 30, 120), .25), k); q.box(x, 0, 1, 32, lit(cc))
        q.box(0, 0, 2, 32, LINE); q.box(62, 0, 2, 32, LINE); out["hold-" + name] = q
    y = Pic(32, 16, LINE); y.box(0, 2, 32, 12, lit("#fff0a0")); y.box(0, 2, 32, 2, lit("#ffffff")); y.box(0, 11, 32, 3, lit("#f0c040")); out["pair"] = y
    g = Pic(32, 32); yy, xx = np.mgrid[0:32, 0:32]; r = np.hypot(xx - 15.5, yy - 15.5) / 15.5; v = np.clip(1 - r, 0, 1) ** 1.7; g.im = Image.fromarray(np.dstack([np.full((32, 32, 3), 255), v * 255]).astype("uint8")); out["glow"] = g
    s = Pic(17, 17); s.box(8, 0, 1, 17, lit("#ffffff")); s.box(0, 8, 17, 1, lit("#ffffff")); s.box(7, 4, 3, 9, lit("#ffffff")); s.box(4, 7, 9, 3, lit("#ffffff")); out["spark"] = s
    out["white"] = Pic(4, 4, "#ffffff"); w = Pic(4, 4); w.box(0, 0, 4, 4, lit("#ffffff")); out["light"] = w
    c = Pic(6, 6, LINE); c.box(1, 1, 4, 4, lit("#ffffff")); out["bit"] = c
    f = Pic(5, 5); [f.box(*b, lit("#ffffff")) for b in ((1, 0, 2, 2), (3, 1, 2, 2), (2, 3, 2, 2), (0, 2, 2, 2))]; out["petal"] = f
    return out

def pack(pics, width):
    """Shelves, tallest first. Each picture gets a border of its own edge."""
    names = sorted(pics, key=lambda n: -pics[n].im.height); x = y = row = 0; spots = {}
    for n in names:
        w, h = pics[n].im.size
        if x + w + 2 > width: x = 0; y += row; row = 0
        spots[n] = (x + 1, y + 1, w, h); x += w + 2; row = max(row, h + 2)
    tall = (y + row + 3) // 4 * 4; a = np.zeros((tall, width, 4), "uint8")
    for n, (x, y, w, h) in spots.items(): a[y - 1:y + h + 1, x - 1:x + w + 1] = np.pad(np.array(pics[n].im), ((1, 1), (1, 1), (0, 0)), mode="edge")
    return a, {n: list(s) for n, s in spots.items()}

def wear(src):
    ids = [s["id"] for s in json.load(open(here + "/inks.json"))["shoes"]]; p = Image.new("RGBA", (832, 384))
    for i, s in enumerate(ids): p.paste(Image.open(f"{src}/top-{s}.png"), (64 * i, 0)); p.paste(Image.open(f"{src}/side-{s}.png"), (128 * (i % 6), 96 * (1 + i // 6)))
    return p

if __name__ == "__main__":
    src, dst = sys.argv[1:3]; only = sys.argv[3:]; os.makedirs(dst, exist_ok=True)
    if not only or "city" in only: wear(src).save(f"{dst}/wear.png", optimize=True)
    for n, W in enumerate(json.load(open(here + "/../../src/worlds.json"))):
        if only and W["id"] not in only: continue
        pics = {"giant": Pic(1, 1), "sky": sky(W), "planet": planet(W)}; pics["giant"].im = Image.open(f"{src}/giant{n}.png").convert("RGBA")
        for i in range(5): pics[f"side{i}"] = house(W, i, seed=i)
        for i in range(3): pics[f"end{i}"] = house(W, i, w=48, end=True, seed=i)
        for i in range(2): pics[f"roof{i}"] = roof(W, i)
        for i, word in enumerate(W["words"]): pics[f"sign{i}"] = sign(word.replace(" ", ""), (W["glass"] + [W["lit"], "#ff5a7a"])[i], W)
        for i, k in enumerate(W["props"]): pics[f"prop{i}"] = prop(k, W)
        pics.update(tiles())
        a, spots = pack(pics, 1284); Image.fromarray(a).save(f"{dst}/{W['id']}.png", optimize=True)
        json.dump(dict(size=[a.shape[1], a.shape[0]], at=spots), open(f"{dst}/{W['id']}.json", "w"), separators=(",", ":")); print(W["id"], a.shape, os.path.getsize(f"{dst}/{W['id']}.png") // 1024, "KB")
