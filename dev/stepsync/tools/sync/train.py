"""Trains Sync and writes src/sync.json: python3 train.py

Learns from everything in data/: rendered players in data/simulated and clips
of real players in data/players. Needs numpy and jax.
"""
import argparse
import glob
import json
import os

import jax
import jax.numpy as jnp
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FEATURES, MOMENTS = 18, 10
WINDOW = 14  # moments in which a player probably stepped, about half a second
# Features that grow and shrink with the size of a movement.
SIZES = np.array([0, 1, 2, 3, 10, 11, 12])

options = argparse.ArgumentParser()
options.add_argument("--epochs", type=int, default=30)
options.add_argument("--seed", type=int, default=0)
options.add_argument("--out", default=os.path.join(HERE, "../../src/sync.json"))
options = options.parse_args()


def load(name):
    about = json.load(open(name))
    rows = np.fromfile(name[:-5] + ".f32", np.float32)
    rows = rows.reshape(-1, 2, MOMENTS * FEATURES)
    times = np.array(about["times"])
    # 1 is a step, 0 is none and -1 is unknown.
    if "steps" in about:
        target = np.zeros((len(times), 2), np.int8)
        for lane, start, land in about["steps"]:
            near = (times > start) & (times < land + 140)
            sure = (times > start + 70) & (times < land + 70)
            target[near & (target[:, lane] == 0), lane] = -1
            target[sure, lane] = 1
        return rows, target, []
    # Nobody marked the steps of this clip. The song still tells a lot: where a
    # block was hit there was a step. Far from any block and from any movement
    # there was none. A good player also stepped near the blocks that were
    # missed, but when exactly is for Sync to find out.
    target = np.full((len(times), 2), -1, np.int8)
    windows = []
    start = about["start"]
    good = about["accuracy"] >= 60
    for lane in (0, 1):
        blocks = [n for n in about["notes"] if n[1] == lane]
        quiet = np.ones(len(times), bool)
        for at, *_ in blocks:
            quiet &= np.abs(times - start - at) > 420
        for own, began, ended in about["found"]:
            quiet &= (times < began - 250) | (times > ended + 350)
            if own == lane:
                hit = any(n[2] is not None and abs(start + n[0] - ended) < 300 for n in blocks)
                if hit:
                    target[(times > began + 70) & (times < ended + 60), lane] = 1
        # Only judge stretches in which the player was playing along.
        busy = np.zeros(len(times), bool)
        for at, _, off in about["notes"]:
            if off is not None:
                busy |= np.abs(times - start - at) < 4000
        target[quiet & busy, lane] = 0
        if good:
            for at, _, off in blocks:
                i = np.searchsorted(times, start + at - 200)
                if off is None and i + WINDOW < len(times) and busy[i]:
                    windows.append((i, lane))
    return rows, target, windows


names = sorted(glob.glob(os.path.join(HERE, "data/*/*.json")))
X, Y, W, S, P = [], [], [], [], []  # rows, targets, windows, held back, player
total = 0
for name in names:
    rows, target, windows = load(name)
    player = "/players/" in name
    base = os.path.basename(name)
    # Whole sets and whole players are held back, never parts of a clip.
    key = base.split("-")[0]
    held = (int(key) % 8 == 7) if not player else (int(key[:4], 16) % 8 == 7)
    W += [[(total + i + k) * 2 + lane for k in range(WINDOW)] for i, lane in windows if not held]
    total += len(rows)
    X.append(rows.reshape(-1, MOMENTS * FEATURES))
    Y.append(target.reshape(-1))
    S.append(np.full(target.size, held))
    P.append(np.full(target.size, player))
X, Y, S, P = map(np.concatenate, (X, Y, S, P))
W = np.array(W, np.int32).reshape(-1, WINDOW)
print(f"{len(names)} clips, {P.sum()} of {len(Y)} moments from real players, {len(W)} guesses")

flat = X.reshape(-1, FEATURES)[:: 7]
mean, scale = flat.mean(0), 1 / (flat.std(0) + 1e-3)
X = ((X.reshape(-1, FEATURES) - mean) * scale).reshape(-1, MOMENTS * FEATURES).astype(np.float32)
bump = np.zeros((MOMENTS, FEATURES), np.float32)
bump[:, SIZES] = scale[SIZES]
bump = jnp.array(bump.reshape(-1))

sizes = [MOMENTS * FEATURES, 24, 12, 1]
key = jax.random.PRNGKey(options.seed)
params = []
for a, b in zip(sizes, sizes[1:]):
    key, k = jax.random.split(key)
    params.append([jax.random.normal(k, (b, a)) * np.sqrt(2 / a), jnp.zeros(b)])


def logits(params, x):
    for n, (w, b) in enumerate(params):
        x = x @ w.T + b
        if n < len(params) - 1:
            x = jax.nn.relu(x)
    return x[..., 0]


def loss(params, x, y, share, guess, key):
    a, b, c = jax.random.split(key, 3)
    # Other cameras and other feet move more or less than the ones seen here.
    x = x + jax.random.uniform(a, (len(x), 1), minval=-0.35, maxval=0.35) * bump
    x = x + 0.1 * jax.random.normal(b, x.shape)
    z = logits(params, x)
    each = jnp.maximum(z, 0) - z * y + jnp.log1p(jnp.exp(-jnp.abs(z)))
    value = (each * share).mean()
    if guess.shape[0]:
        best = logits(params, guess).max(1)
        value += 0.15 * jax.nn.softplus(-best).mean()
    return value + 2e-5 * sum((w**2).sum() for w, _ in params)


@jax.jit
def step(params, m, v, n, rate, *batch):
    value, grads = jax.value_and_grad(loss)(params, *batch)
    m = jax.tree.map(lambda a, g: 0.9 * a + 0.1 * g, m, grads)
    v = jax.tree.map(lambda a, g: 0.999 * a + 0.001 * g * g, v, grads)
    params = jax.tree.map(
        lambda p, a, b: p - rate * (a / (1 - 0.9**n)) / (jnp.sqrt(b / (1 - 0.999**n)) + 1e-8),
        params, m, v,
    )
    return params, m, v, value


random = np.random.default_rng(options.seed)
train, test = np.flatnonzero((Y >= 0) & ~S), np.flatnonzero((Y >= 0) & S)
# Real players count more than rendered ones.
share = np.where(P, 4.0, 1.0).astype(np.float32)
size = 1024
steps = options.epochs * (len(train) // size)
m = v = jax.tree.map(jnp.zeros_like, params)
n = 0
guess = jnp.zeros((0, WINDOW, sizes[0]))
for epoch in range(options.epochs):
    order, sum_ = random.permutation(train), 0.0
    for i in range(0, len(order) - size + 1, size):
        n += 1
        rate = 0.002 * 0.5 * (1 + np.cos(np.pi * n / steps)) + 1e-5
        rows = order[i : i + size]
        if len(W):
            guess = X[W[random.integers(0, len(W), 64)]]
        key, k = jax.random.split(key)
        params, m, v, value = step(params, m, v, n, rate, X[rows], Y[rows], share[rows], guess, k)
        sum_ += float(value)
    if epoch % 5 == 4 or epoch == options.epochs - 1:
        z = np.array(logits(params, X[test]))
        y = Y[test]
        sure = z > 0.4  # where Sync starts to help, see motion.js
        print(
            f"epoch {epoch + 1}: loss {sum_ / (len(order) // size):.3f}, new players: "
            f"{(sure & (y == 1)).sum() / (y == 1).sum():.1%} of steps, "
            f"{(sure & (y == 0)).sum() / (y == 0).sum():.2%} of the rest",
            flush=True,
        )

short = lambda a: [float(f"{x:.4g}") for x in np.array(a).ravel()]
model = {
    "clips": {"simulated": int(sum("/players/" not in n for n in names)),
              "players": int(sum("/players/" in n for n in names))},
    "mean": short(mean),
    "scale": short(scale),
    "layers": [{"w": [short(row) for row in np.array(w)], "b": short(b)} for w, b in params],
}
json.dump(model, open(options.out, "w"), separators=(",", ":"))
print("Wrote", os.path.normpath(options.out), os.path.getsize(options.out) // 1024, "KB")
