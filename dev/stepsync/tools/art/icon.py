"""The app icon: a sneaker comes down on the two tiles. icon.py giants-folder out.png size"""
import sys, math
from PIL import Image
import numpy as np
import extras
st = extras.st
N = 96
def icon(src):
    p = st.Pic(N, N, "#2a1458"); sky = [st.rgb(c) for c in ("#1d0d47", "#3a1a78", "#6b2a9c", "#b03a9a")]
    for y in range(N):
        for x in range(N):
            a = int((math.atan2(y - 42, x - 48) + math.pi) * 9 / math.pi) % 2; d = math.hypot(x - 48, y - 42) / 68
            t = 3.1 - 3 * d + .7 * a + (st.B4[y % 4, x % 4] - .5) * .9; p.dot(x, y, sky[min(3, max(0, int(t)))])
    for side, (face, light, deep) in enumerate((("#f0243f", "#ff8a8f", "#8f0f2c"), ("#22d3ee", "#b6fbff", "#0b6f92"))):
        f = lambda *pts: [(x if side == 0 else N - 1 - x, y) for x, y in pts]
        p.poly(f((13, 59), (47, 59), (47, 96), (-8, 96)), st.LINE); p.poly(f((15, 61), (45, 61), (45, 82), (4, 82)), light)
        p.poly(f((17, 64), (42, 64), (42, 79), (9, 79)), face); p.poly(f((4, 84), (45, 84), (45, 96), (-4, 96)), deep)
    im = extras.solid(Image.open(f"{src}/side-first.png")); im = im.crop(im.getbbox()); q = st.grow(st.Pic(*im.size)); q.im.paste(im, (1, 1)); q.outline(); w, h = q.im.size
    p.oval(12, 66, 70, 9, st.LINE); extras.put(p, q.im, (N - w) // 2, 72 - h); return p.im.convert("RGB")
if __name__ == "__main__":
    im = icon(sys.argv[1])
    for a in sys.argv[2:]: path, size = a.rsplit(":", 1); size = int(size); big = im.resize((1024, 1024), Image.NEAREST); (big if size == 1024 else big.resize((size, size), Image.BOX)).save(path, optimize=True)
