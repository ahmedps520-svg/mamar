"""The small pictures for the pages: icons, one cover for every song and the
portraits of the giants. extras.py giants-folder out-folder"""
import sys, json, math, random, os
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import street as st
here = st.here; worlds = json.load(open(here + "/../../src/worlds.json")); songs = json.load(open(here + "/../../src/songs.json"))
ICONS = dict(
 songs="....######..|....######..|....#....#..|....#....#..|....#....#..|....#....#..|....#....#..|..###..###..|.####.####..|.####.####..|..##...##...|............",
 mine=".....##.....|.....##.....|.....##.....|.....##.....|...##..##...|.##########.|.##########.|...##..##...|.....##.....|.....##.....|.....##.....|............",
 shoes="............|......###...|......####..|.....#####..|....######..|..########..|.#########..|###########.|###########.|............|###########.|............",
 help="...######...|..########..|..##....##..|........##..|.......###..|.....####...|.....##.....|.....##.....|............|.....##.....|.....##.....|............",
 gear="....####....|.#..####..#.|.##########.|..########..|.###....###.|####....####|####....####|.###....###.|..########..|.##########.|.#..####..#.|....####....",
 back=".....##.....|....###.....|...###......|..###.......|.##########.|###########.|.##########.|..###.......|...###......|....###.....|.....##.....|............",
 prev="......##....|.....###....|....####....|...####.....|..####......|.####.......|.####.......|..####......|...####.....|....####....|.....###....|......##....",
 next="....##......|....###.....|....####....|.....####...|......####..|.......####.|.......####.|......####..|.....####...|....####....|....###.....|....##......",
 camera="............|...####.....|.##########.|############|####....####|###..##..###|###.####.###|###..##..###|####....####|############|.##########.|............",
 touch="....##......|....##......|....##......|....####....|....######..|.#..#######.|.##.#######.|..#########.|..#########.|...#######..|...#######..|....#####...",
 pause="............|.###....###.|.###....###.|.###....###.|.###....###.|.###....###.|.###....###.|.###....###.|.###....###.|.###....###.|.###....###.|............",
 flame=".....#......|.....##.....|....###.....|....####.#..|..#.#####...|..#######.#.|.#########..|.##########.|.####.#####.|.###...####.|..###..###..|...######...",
 lock="...######...|..##....##..|..##....##..|..##....##..|.##########.|.##########.|.####..####.|.####..####.|.#####.####.|.##########.|.##########.|............",
 light=".....##.....|..#......#..|....####....|#..######..#|...######...|...######...|#..######..#|....####....|....####....|............|....####....|.....##.....",
 flip="...#####....|..#.....##..|.#.......##.|.#......####|.#.......##.|.........#..|..#.........|.##.......#.|####......#.|.##.......#.|..##.....#..|....#####...",
 star=".....##.....|.....##.....|....####....|############|.##########.|..########..|...######...|...######...|..########..|..###..###..|.##......##.|............",
 heart="............|..###..###..|.##########.|############|############|############|.##########.|..########..|...######...|....####....|.....##.....|............")
def icons():
    im = Image.new("RGBA", (12 * 10 * len(ICONS), 120))
    for i, rows in enumerate(ICONS.values()):
        for y, r in enumerate(rows.split("|")):
            assert len(r) == 12, (i, y, r)
            for x, k in enumerate(r):
                if k == "#": im.paste((255, 255, 255, 255), (120 * i + 10 * x, 10 * y, 120 * i + 10 * x + 10, 10 * y + 10))
    return im
def solid(im): a = np.array(im.convert("RGBA")); a[a[..., 3] > 100, 3] = 255; a[a[..., 3] <= 100] = 0; return Image.fromarray(a)
def put(p, im, x, y): p.im.paste(im, (int(x), int(y)), im)
def back(W, r, s=48):
    """What is behind: sky, stripes, rays or checkers in the colors of the place."""
    k = r.randrange(5); a, b, c = [st.rgb(x) for x in r.sample(W["sky"][1:] + [W["hot"]], 3)]; p = st.Pic(s, s, a); cx, cy = r.choice([(24, 24), (24, 40), (10, 12)])
    for y in range(s):
        for x in range(s):
            if k == 0: t = y / s * 3 + st.B4[y % 4, x % 4]; q = (a, b, c)[min(2, max(0, int(t)))]
            elif k == 1: q = (a, b)[int((math.atan2(y - cy, x - cx) + math.pi) * 8 / math.pi) % 2]
            elif k == 2: q = (a, b)[(x + y) // 8 % 2]
            elif k == 3: d = math.hypot(x - cx, y - cy); q = (a, b, c)[int(d // 7) % 3]
            else: q = (a, b)[(x // 8 + y // 8) % 2] if y > 26 else c
            p.dot(x, y, q)
    return p
def cover(src, n, W, name, k):
    r = random.Random(name); p = back(W, r); w = worlds.index(W); sheet = Image.open(f"{src}/giant{w}.png").convert("RGBA")
    g = lambda pose: solid(sheet.crop((160 * (pose % 8), 176 * (pose // 8), 160 * (pose % 8 + 1), 176 * (pose // 8 + 1))))
    def scaled(im, f): return im.resize((int(im.width * f), int(im.height * f)), Image.NEAREST)
    if k == 0: im = g(0); put(p, im, -56 + r.randint(-3, 3), -8 - {3: 0, 4: 2, 7: 2}.get(w, 4))                      # a portrait
    elif k == 1: im = scaled(g(r.choice([10, 14])), .3); q = st.grow(st.Pic(*im.size)); q.im.paste(im, (1, 1)); q.outline(); put(p, q.im, 0, -3) # dancing
    elif k == 2: put(p, solid(st.planet(W).im).resize((40, 40), Image.NEAREST), 4, 4)
    elif k == 3: im = solid(Image.open(f"{src}/side-{r.choice([s['id'] for s in json.load(open(here + '/inks.json'))['shoes']])}.png")); im = im.crop(im.getbbox()); im = scaled(im, 42 / im.width); put(p, im, 3, 24 - im.height // 2)
    elif k == 4: # a record
        p.oval(4, 4, 40, 40, "#140a24"); p.oval(7, 7, 34, 34, "#2c1f48"); p.oval(9, 9, 30, 30, "#140a24"); p.oval(12, 12, 24, 24, "#2c1f48"); p.oval(14, 14, 20, 20, W["hot"]); p.oval(21, 21, 6, 6, "#140a24"); p.line([(10, 16), (16, 10)], "#8a7ab8")
    else: # something from the street
        kind = r.choice([x for x in W["props"] if x not in ("lamp", "star")]); im = solid(st.prop(kind, W).im); f = min(1, 44 / im.height); im = scaled(im, f) if f < 1 else im; put(p, im, 24 - im.width // 2, 46 - im.height)
    p.frame(0, 0, 48, 48, st.LINE); return p.im
if __name__ == "__main__":
    src, dst = sys.argv[1:3]; icons().save(dst + "/icons.png", optimize=True)
    sheet = Image.new("RGB", (48 * 8, 48 * 7)); turn = {w["id"]: 0 for w in worlds}
    for n, s in enumerate(songs):
        W = next(w for w in worlds if w["id"] == s["world"]); order = [0, 1, 4, 3, 2, 5]; sheet.paste(cover(src, n, W, s["id"], order[turn[W["id"]] % 6]).convert("RGB"), (48 * (n % 8), 48 * (n // 8))); turn[W["id"]] += 1
    for w, W in enumerate(worlds): sheet.paste(cover(src, w, W, "portrait" + W["id"], 0).convert("RGB"), (48 * w, 48 * 6))
    sheet.quantize(200, dither=Image.Dither.NONE).save(dst + "/covers.png", optimize=True); print(list(ICONS))
