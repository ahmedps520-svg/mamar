"""Turns the large drawings of render.mjs into pixel art: one color per pixel
from a small palette, dark lines around shapes. pixel.py in-folder out-folder"""
import sys, glob, os
import numpy as np
from PIL import Image
LINE = np.array([22, 12, 38])

def shrink(path):
    c = np.asarray(Image.open(path).convert("RGBA")).astype(float)
    i = np.asarray(Image.open(path[:-4] + "-id.png").convert("RGBA")).astype(float)
    h, w = c.shape[0] // 3, c.shape[1] // 3
    c = c.reshape(h, 3, w, 3, 4).transpose(0, 2, 1, 3, 4).reshape(h, w, 9, 4)
    i = i.reshape(h, 3, w, 3, 4).transpose(0, 2, 1, 3, 4).reshape(h, w, 9, 4)
    full = (c[..., 3] > 127).sum(-1) >= 5
    # The most common material of the nine dots decides, its middle color is taken.
    m = np.round(i[..., 0] * 32 / 255).astype(int)
    votes = np.stack([(m == k).sum(-1) for k in range(24)], -1); votes[..., 0] = 0
    best = votes.argmax(-1)
    own = m == best[..., None]
    n = np.maximum(own.sum(-1), 1)
    rgb = (c[..., :3] * own[..., None]).sum(2) / n[..., None]
    depth = (i[..., 1] * own).sum(-1) / n
    return rgb, np.where(full, best, 0), np.where(full, depth, 999)

def lines(rgb, mat, depth):
    full = mat > 0
    out = rgb.copy()
    def shift(a, dy, dx, fill):
        b = np.full_like(a, fill); h, w = a.shape[:2]
        b[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = a[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]
        return b
    ring = np.zeros_like(full)
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        o = shift(full, dy, dx, False); ring |= o & ~full
        d = shift(depth, dy, dx, 999.); k = shift(mat, dy, dx, 0)
        # Where something nearer begins, the thing behind it gets a line.
        behind = full & o & (depth - d > 4.2)
        out[behind] = out[behind] * .28 + LINE * .55
        seam = full & o & (k != mat) & ~behind & ((dy, dx) in ((0, 1), (1, 0)))
        out[seam] = out[seam] * .72
    return out, full, ring

def palette(pictures, n):
    px = np.concatenate([p[f] for p, f in pictures])
    q = Image.fromarray(px[None].astype("uint8")).quantize(n, method=Image.Quantize.MEDIANCUT, kmeans=3)
    return np.array(q.getpalette()[:3 * n]).reshape(-1, 3).astype(float)

def dress(pictures, colors):
    out = []
    for p, full, ring in pictures:
        d = ((p[:, :, None] - colors[None, None]) ** 2 * np.array([3, 4, 2])).sum(-1)
        a = np.zeros(p.shape[:2] + (4,), "uint8")
        a[full, :3] = colors[d.argmin(-1)][full]; a[full, 3] = 255
        a[ring] = (*LINE, 255)
        out.append(a)
    return out

if __name__ == "__main__":
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
    for who in range(8):
        names = [f"{src}/g{who}-{a}{k}.png" for a in (0, 1, 2) for k in range(8)]
        names = [n for n in names if os.path.exists(n)]
        if not names: continue
        pics = [lines(*shrink(n)) for n in names]
        colors = palette([(p, f) for p, f, _ in pics], 40)
        ims = dress(pics, colors)
        h, w = ims[0].shape[:2]; cols = 8
        sheet = np.zeros((h * ((len(ims) + 7) // 8), w * cols, 4), "uint8")
        for i, im in enumerate(ims): sheet[i // 8 * h:(i // 8 + 1) * h, i % 8 * w:(i % 8 + 1) * w] = im
        Image.fromarray(sheet).quantize(64, method=Image.Quantize.FASTOCTREE).save(f"{dst}/giant{who}.png", optimize=True)
    for f in sorted(glob.glob(f"{src}/top-*.png") + glob.glob(f"{src}/side-*.png")):
        if f.endswith("-id.png"): continue
        one = lines(*shrink(f)); im = dress([one], palette([one[:2]], 24))[0]
        Image.fromarray(im).save(f"{dst}/{os.path.basename(f)}", optimize=True)
