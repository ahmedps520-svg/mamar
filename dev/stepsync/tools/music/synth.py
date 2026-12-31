"""Instruments, drums and effects, all calculated from scratch.

Nothing here is sampled, so every song made with it belongs to the game.
"""
from functools import lru_cache

import numpy as np
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
TABLE = 2048
LEVELS = 17  # cutoffs from the 1st to the 256th harmonic, half an octave apart


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


@lru_cache(None)
def tables(shape, resonance):
    """One cycle of a waveform behind a low-pass filter, for every cutoff."""
    h = np.arange(1, 700)
    amp = {
        "saw": 1 / h,
        "square": (h % 2) / h * 1.2,
        "pulse": np.sin(np.pi * h * 0.25) / h * 1.3,
        "thin": np.sin(np.pi * h * 0.125) / h * 1.5,
        "tri": (h % 2) * np.sin(np.pi * h / 2) / h**2 * 1.6,
        "organ": np.isin(h, [1, 2, 3, 4, 6, 8]) / h**0.6 * 0.6,
        "reed": (np.where(h % 2, 1, 0.45) / h**0.9) * (1 + 1.5 * np.exp(-((h - 5) ** 2) / 6)),
    }[shape]
    rows = []
    for level in range(LEVELS):
        cut = 2 ** (level / 2)
        response = 1 / np.sqrt(1 + (h / cut) ** 6)
        response *= 1 + resonance * np.exp(-((np.log2(h / cut) / 0.3) ** 2))
        response[h > cut * 3] = 0
        spectrum = np.zeros(TABLE // 2 + 1, complex)
        count = min(len(h), TABLE // 2)
        spectrum[1 : count + 1] = -0.5j * TABLE * (amp * response)[:count]
        rows.append(np.fft.irfft(spectrum, TABLE))
    return np.array(rows, np.float32)


def osc(freq, n, shape="saw", cutoff=8000.0, resonance=0.0, phase=0.0):
    """freq and cutoff can be single numbers or one value per sample."""
    bank = tables(shape, resonance)
    freq = np.broadcast_to(np.asarray(freq, float), n)
    top = 19000 / 3 / freq
    level = 2 * np.log2(np.clip(np.minimum(np.asarray(cutoff) / freq, top), 1, 250))
    low = np.minimum(level.astype(int), LEVELS - 2)
    mix = level - low
    at = ((np.cumsum(freq) / SR + phase) % 1) * TABLE
    i = at.astype(int)
    f = at - i
    j = (i + 1) % TABLE
    i %= TABLE
    dull = bank[low, i] * (1 - f) + bank[low, j] * f
    bright = bank[low + 1, i] * (1 - f) + bank[low + 1, j] * f
    return dull * (1 - mix) + bright * mix


def seconds(n):
    return np.arange(n) / SR


def adsr(n, attack, decay, sustain, release):
    """n counts the held part, the release comes on top."""
    a, r = max(1, int(attack * SR)), max(1, int(release * SR))
    t = np.arange(n)
    level = np.minimum(1, t / a) * (
        sustain + (1 - sustain) * np.exp(-np.maximum(0, t - a) / (decay * SR + 1))
    )
    tail = level[-1] * (1 - np.arange(r) / r) ** 2
    return np.concatenate([level, tail])


def filtered(x, kind, freq, order=2):
    return sosfilt(butter(order, np.asarray(freq) / (SR / 2), kind, output="sos"), x, axis=0)


def pan(x, position):
    """-1 is left, 1 is right."""
    angle = (position + 1) * np.pi / 4
    return np.stack([x * np.cos(angle), x * np.sin(angle)], 1) * 1.2


# ---------------------------------------------------------------- instruments
def _voices(freq, n, shape, cutoff, resonance, spread, count, seed):
    rng = np.random.default_rng(seed)
    out = np.zeros((n, 2))
    for k in range(count):
        place = 0 if count == 1 else 2 * k / (count - 1) - 1
        detune = 2 ** (spread * place / 1200)
        out += pan(osc(freq * detune, n, shape, cutoff, resonance, rng.random()), place * 0.75)
    return out / np.sqrt(count)


@lru_cache(None)
def play(name, note, length):
    """A note of the named instrument in stereo, at full velocity."""
    f, n = hz(note), max(64, int(length * SR))
    seed = note * 7 + len(name)

    def full(envelope):
        return len(envelope), envelope[:, None]

    if name == "supersaw":
        m, e = full(adsr(n, 0.008, 0.5, 0.7, 0.22))
        x = _voices(f, m, "saw", 1800 + 6500 * np.exp(-seconds(m) / 0.35), 0, 26, 7, seed)
        return x * e * 0.5
    if name == "pad":
        m, e = full(adsr(n, 0.28, 1, 0.9, 0.7))
        wave = 900 + 500 * np.sin(2 * np.pi * 0.21 * seconds(m) + note)
        return _voices(f, m, "saw", wave, 0.3, 18, 5, seed) * e * 0.5
    if name == "strings":
        m, e = full(adsr(n, 0.09, 1, 0.9, 0.4))
        vibrato = f * 2 ** (0.12 / 12 * np.sin(2 * np.pi * 5.3 * seconds(m)))
        return _voices(vibrato, m, "saw", 2600, 0, 13, 5, seed) * e * 0.42
    if name == "pluck":
        m, e = full(adsr(n, 0.002, 0.22, 0.05, 0.18))
        x = _voices(f, m, "saw", 500 + 7000 * np.exp(-seconds(m) / 0.08), 0.7, 11, 3, seed)
        return x * e * 0.75
    if name == "stab":
        m, e = full(adsr(n, 0.003, 0.16, 0.15, 0.12))
        x = _voices(f, m, "saw", 700 + 5000 * np.exp(-seconds(m) / 0.11), 0.4, 15, 5, seed)
        return x * e * 0.7
    if name in ("chip", "chipthin", "chiptri"):
        m, e = full(adsr(n, 0.001, 0.35, 0.55, 0.03))
        shape = {"chip": "pulse", "chipthin": "thin", "chiptri": "tri"}[name]
        late = np.clip((seconds(m) - 0.16) * 8, 0, 1)
        vibrato = f * 2 ** (0.28 / 12 * late * np.sin(2 * np.pi * 6 * seconds(m)))
        return pan(osc(vibrato, m, shape, 12000), 0) * e * 0.5
    if name == "lead":
        m, e = full(adsr(n, 0.006, 0.4, 0.72, 0.14))
        late = np.clip((seconds(m) - 0.18) * 5, 0, 1)
        vibrato = f * 2 ** (0.22 / 12 * late * np.sin(2 * np.pi * 5.6 * seconds(m)))
        cut = 1600 + 4200 * np.exp(-seconds(m) / 0.25)
        x = _voices(vibrato, m, "saw", cut, 0.4, 9, 3, seed)
        x += 0.5 * pan(osc(vibrato * 0.5, m, "square", 1500), 0)
        return x * e * 0.55
    if name == "whistle":
        m, e = full(adsr(n, 0.03, 0.5, 0.8, 0.12))
        slide = f * 2 ** (-1.2 / 12 * np.exp(-seconds(m) / 0.03))
        vibrato = slide * 2 ** (0.3 / 12 * np.sin(2 * np.pi * 5.8 * seconds(m)))
        air = np.random.default_rng(seed).normal(size=m) * 0.012
        return pan(osc(vibrato, m, "tri", 6000) + filtered(air, "highpass", 3000), 0) * e * 0.75
    if name == "reed":  # a mizmar-like double reed
        m, e = full(adsr(n, 0.02, 0.4, 0.85, 0.09))
        bend = 2 ** (-0.9 / 12 * np.exp(-seconds(m) / 0.045))
        late = np.clip((seconds(m) - 0.12) * 6, 0, 1)
        vibrato = f * bend * 2 ** (0.35 / 12 * late * np.sin(2 * np.pi * 6.2 * seconds(m)))
        return _voices(vibrato, m, "reed", 5200, 0.2, 7, 2, seed) * e * 0.42
    if name == "oud":  # a plucked string with a short bright start
        m, e = full(adsr(n, 0.001, 0.3, 0.02, 0.2))
        x = osc(f, m, "saw", 700 + 6000 * np.exp(-seconds(m) / 0.035), 0.3)
        x += 0.6 * osc(f * 1.003, m, "saw", 600 + 4000 * np.exp(-seconds(m) / 0.05), 0.3, 0.3)
        return pan(x, 0.1) * e * 0.85
    if name == "bell":
        m, e = full(adsr(n, 0.001, 0.5, 0.02, 0.6))
        t = seconds(m)
        x = np.sin(2 * np.pi * f * t + 2.2 * np.exp(-t / 0.25) * np.sin(2 * np.pi * 3.5 * f * t))
        x += 0.35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.2)
        return pan(x, 0) * e * 0.5
    if name == "marimba":
        m, e = full(adsr(n, 0.001, 0.16, 0.0, 0.2))
        t = seconds(m)
        x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t / 0.04)
        return pan(x, 0) * e * 0.85
    if name == "steel":  # steel drum
        m, e = full(adsr(n, 0.002, 0.28, 0.03, 0.3))
        t = seconds(m)
        x = np.sin(2 * np.pi * f * t + 1.1 * np.exp(-t / 0.09) * np.sin(2 * np.pi * 2 * f * t))
        x += 0.5 * np.sin(2 * np.pi * 2.005 * f * t) * np.exp(-t / 0.16)
        x += 0.22 * np.sin(2 * np.pi * 3.01 * f * t) * np.exp(-t / 0.1)
        return pan(x, 0) * e * 0.6
    if name == "keys":  # electric piano
        m, e = full(adsr(n, 0.002, 0.9, 0.25, 0.3))
        t = seconds(m)
        x = np.sin(2 * np.pi * f * t + 1.25 * np.exp(-t / 0.35) * np.sin(2 * np.pi * f * t))
        x += 0.16 * np.sin(2 * np.pi * 7 * f * t) * np.exp(-t / 0.03)
        sway = 0.28 * np.sin(2 * np.pi * 4.4 * t)
        return np.stack([x * (1 + sway), x * (1 - sway)], 1) * e * 0.5
    if name == "organ":
        m, e = full(adsr(n, 0.004, 0.25, 0.6, 0.06))
        return _voices(f, m, "organ", 5000, 0, 6, 2, seed) * e * 0.5
    if name == "guitar":  # muted funk guitar
        m, e = full(adsr(n, 0.001, 0.07, 0.04, 0.05))
        x = osc(f, m, "pulse", 900 + 6500 * np.exp(-seconds(m) / 0.03), 0.8)
        return pan(filtered(x, "highpass", 250), -0.35) * e * 0.95
    if name == "brass":
        m, e = full(adsr(n, 0.02, 0.25, 0.65, 0.09))
        swell = 700 + 4300 * np.minimum(1, seconds(m) / 0.045) * np.exp(-seconds(m) / 0.5)
        return _voices(f, m, "saw", swell, 0.25, 12, 4, seed) * e * 0.55
    # Basses are mono.
    if name == "sawbass":
        m, e = full(adsr(n, 0.004, 0.22, 0.45, 0.05))
        x = osc(f, m, "saw", 250 + 2300 * np.exp(-seconds(m) / 0.12), 0.6)
        x += 0.8 * np.sin(2 * np.pi * f * seconds(m))
        return pan(np.tanh(x * 1.1), 0) * e * 0.7
    if name == "housebass":
        m, e = full(adsr(n, 0.003, 0.18, 0.4, 0.05))
        t = seconds(m)
        x = np.sin(2 * np.pi * f * t + 1.9 * np.exp(-t / 0.08) * np.sin(2 * np.pi * f * t))
        return pan(np.tanh(x * 1.5), 0) * e * 0.75
    if name == "sub":  # long 808
        m, e = full(adsr(n, 0.002, 0.7, 0.35, 0.09))
        t = seconds(m)
        glide = f * (1 + 1.4 * np.exp(-t / 0.018))
        x = np.sin(2 * np.pi * np.cumsum(glide) / SR)
        return pan(np.tanh(x * 2.2), 0) * e * 0.72
    if name == "reese":
        m, e = full(adsr(n, 0.01, 0.5, 0.8, 0.07))
        x = osc(f * 1.006, m, "saw", 900) + osc(f * 0.994, m, "saw", 900, 0, 0.4)
        x = 0.5 * x + 1.1 * np.sin(2 * np.pi * f * seconds(m))
        return pan(np.tanh(x), 0) * e * 0.72
    if name == "chipbass":
        m, e = full(adsr(n, 0.001, 0.4, 0.7, 0.02))
        return pan(osc(f, m, "tri", 6000) + 0.35 * osc(f, m, "square", 1500), 0) * e * 0.9
    if name == "slap":
        m, e = full(adsr(n, 0.001, 0.2, 0.25, 0.04))
        x = osc(f, m, "saw", 300 + 5200 * np.exp(-seconds(m) / 0.035), 0.9)
        x += 0.8 * np.sin(2 * np.pi * f * seconds(m))
        return pan(np.tanh(x), 0) * e * 0.72
    if name == "softbass":
        m, e = full(adsr(n, 0.008, 0.5, 0.5, 0.08))
        t = seconds(m)
        return pan(np.sin(2 * np.pi * f * t) + 0.22 * np.sin(4 * np.pi * f * t), 0) * e * 0.8
    if name == "acid":
        m, e = full(adsr(n, 0.002, 0.2, 0.3, 0.03))
        x = osc(f, m, "saw", 300 + 2600 * np.exp(-seconds(m) / 0.07), 2.4)
        return pan(np.tanh(x * 1.3), 0) * e * 0.6
    raise KeyError(name)


# ---------------------------------------------------------------------- drums
def _noise(n, seed):
    return np.random.default_rng(seed).normal(size=n) * 0.4


@lru_cache(None)
def drum(name):
    def t(length):
        return seconds(int(length * SR))

    def sweep(x, high, low, speed):
        return np.sin(2 * np.pi * np.cumsum(low + (high - low) * np.exp(-x / speed)) / SR)

    if name == "kick":
        x = t(0.42)
        body = sweep(x, 330, 47, 0.028) * np.exp(-x / 0.13)
        click = filtered(_noise(len(x), 1), "highpass", 2500) * np.exp(-x / 0.004)
        return pan(np.tanh(1.9 * body + 0.7 * click), 0)
    if name == "deepkick":
        x = t(0.5)
        return pan(np.tanh(1.7 * sweep(x, 190, 45, 0.035) * np.exp(-x / 0.17)), 0)
    if name == "chipkick":
        x = t(0.16)
        return pan(np.sign(sweep(x, 420, 50, 0.03)) * 0.55 * np.exp(-x / 0.06), 0)
    if name == "snare":
        x = t(0.32)
        tone = sweep(x, 290, 185, 0.02) * np.exp(-x / 0.07)
        noise = filtered(_noise(len(x), 2), "bandpass", [900, 9500]) * np.exp(-x / 0.095)
        return pan(np.tanh(0.8 * tone + 1.9 * noise), 0)
    if name == "bigsnare":
        x = t(0.7)
        tone = sweep(x, 270, 165, 0.02) * np.exp(-x / 0.1)
        gate = np.where(x < 0.24, 1, np.exp(-(x - 0.24) / 0.04))
        left, right = (
            filtered(_noise(len(x), s), "bandpass", [600, 8500]) * np.exp(-x / 0.32) * gate
            for s in (3, 4)
        )
        return np.tanh(np.stack([0.8 * tone + 1.5 * left, 0.8 * tone + 1.5 * right], 1))
    if name == "chipsnare":
        x = t(0.15)
        held = np.repeat(_noise(len(x) // 6 + 1, 5), 6)[: len(x)]
        return pan(np.sign(held) * 0.42 * np.exp(-x / 0.05), 0)
    if name == "clap":
        x = t(0.35)
        bursts = sum(np.where(x >= d, np.exp(-(x - d) / 0.008), 0) for d in (0, 0.011, 0.021))
        tail = np.where(x >= 0.03, np.exp(-(x - 0.03) / 0.085), 0)
        sides = [filtered(_noise(len(x), s), "bandpass", [850, 5500]) for s in (6, 7)]
        return np.stack(sides, 1) * (bursts + 0.9 * tail)[:, None] * 1.9
    if name == "rim":
        x = t(0.09)
        ring = np.sin(2 * np.pi * 1720 * x) + 0.7 * np.sin(2 * np.pi * 820 * x)
        return pan(ring * np.exp(-x / 0.014) * 0.6, 0.15)
    if name in ("hat", "openhat", "shaker", "chiphat"):
        length, decay = {
            "hat": (0.09, 0.022),
            "openhat": (0.36, 0.12),
            "shaker": (0.12, 0.035),
            "chiphat": (0.05, 0.014),
        }[name]
        x = t(length)
        metal = sum(np.sign(np.sin(2 * np.pi * f * x)) for f in (3170, 4210, 5330, 6470, 7890))
        source = _noise(len(x), 8) + (0.09 * metal if "hat" in name else 0)
        shape = np.exp(-x / decay) * (np.minimum(1, x / 0.018) if name == "shaker" else 1)
        side = {"hat": 0.2, "openhat": 0.25, "shaker": -0.4, "chiphat": 0}[name]
        return pan(filtered(source, "highpass", 7000, 4) * shape * 1.5, side)
    if name == "ride":
        x = t(0.6)
        metal = sum(np.sin(2 * np.pi * f * x) for f in (3410, 4623, 5871, 7213, 9127))
        body = 0.13 * metal + filtered(_noise(len(x), 9), "highpass", 8000) * 0.5
        return pan(body * np.exp(-x / 0.16), -0.3)
    if name == "crash":
        x = t(2.2)
        sides = [filtered(_noise(len(x), s), "highpass", 3800) for s in (10, 11)]
        return np.stack(sides, 1) * np.exp(-x / 0.55)[:, None] * 1.1
    if name in ("tomhigh", "tomlow", "congahigh", "congalow"):
        high, low, decay, side = {
            "tomhigh": (260, 150, 0.14, -0.4),
            "tomlow": (180, 90, 0.18, 0.4),
            "congahigh": (420, 330, 0.08, -0.35),
            "congalow": (300, 215, 0.12, 0.3),
        }[name]
        x = t(0.4)
        skin = filtered(_noise(len(x), 12), "bandpass", [500, 3000]) * np.exp(-x / 0.01)
        return pan(sweep(x, high, low, 0.03) * np.exp(-x / decay) + 0.6 * skin, side) * 0.9
    if name == "doum":  # low darbuka stroke
        x = t(0.4)
        skin = filtered(_noise(len(x), 13), "bandpass", [300, 1800]) * np.exp(-x / 0.008)
        return pan(np.tanh(1.5 * sweep(x, 210, 92, 0.025) * np.exp(-x / 0.11) + skin), 0)
    if name in ("tek", "ka"):  # rim strokes
        x = t(0.16)
        ring = np.sin(2 * np.pi * 610 * x) + 0.6 * np.sin(2 * np.pi * 1380 * x)
        snap = filtered(_noise(len(x), 14), "bandpass", [2000, 9000]) * np.exp(-x / 0.018)
        level, side = (1, 0.25) if name == "tek" else (0.55, -0.3)
        return pan((0.55 * ring * np.exp(-x / 0.03) + 1.4 * snap) * level, side)
    if name == "cowbell":
        x = t(0.25)
        ring = np.sign(np.sin(2 * np.pi * 562 * x)) + np.sign(np.sin(2 * np.pi * 845 * x))
        return pan(filtered(ring, "bandpass", [500, 4000]) * np.exp(-x / 0.05) * 0.4, 0.35)
    raise KeyError(name)


def riser(length):
    """Noise that climbs into the next section."""
    n = int(length * SR)
    x = seconds(n) / length
    out = np.zeros((n, 2))
    for side in range(2):
        noise = _noise(n, 20 + side)
        for low in (400, 1200, 3600):
            band = filtered(noise, "bandpass", [low, low * 2.4])
            place = np.log(low / 400) / np.log(9)
            out[:, side] += band * np.exp(-(((x - 0.15 - 0.85 * place) / 0.35) ** 2))
    return out * (x**1.6)[:, None] * 0.9


# -------------------------------------------------------------------- effects
def echo(x, delay, feedback=0.38, wet=0.3):
    """A delay that jumps between the left and the right side."""
    out, d = x.copy(), int(delay * SR)
    tap = filtered(x, "bandpass", [300, 5000]) * wet
    for k in range(1, 6):
        if k * d >= len(x):
            break
        tap = tap[:, ::-1]
        out[k * d :] += tap[: len(x) - k * d] * [1.25, 0.75]
        tap = tap * feedback / 0.6
        tap = tap * 0.85
    return out


@lru_cache(None)
def room(length, brightness):
    n = int(length * SR)
    decay = np.exp(-6.2 * seconds(n) / length)
    sides = [_noise(n, 30 + s) for s in range(2)]
    ir = np.stack([filtered(s, "bandpass", [260, brightness]) for s in sides], 1)
    ir *= decay[:, None]
    ir = np.concatenate([np.zeros((int(0.018 * SR), 2)), ir])
    return ir / np.sqrt((ir**2).sum(0).mean())


def reverb(x, length=1.6, wet=0.2, brightness=6500):
    ir = room(length, brightness)
    return np.stack(
        [fftconvolve(x[:, s], ir[:, s])[: len(x)] * wet for s in range(2)], 1
    )


def duck(n, kicks, depth, release):
    """Makes room for every kick, which is what makes dance music pump."""
    gain = np.ones(n)
    length = int(release * 3 * SR)
    curve = 1 - depth * np.exp(-seconds(length) / release)
    curve[: int(0.004 * SR)] = np.linspace(1, 1 - depth, int(0.004 * SR))
    for k in kicks:
        if k >= n:
            continue
        end = min(n, k + length)
        gain[k:end] = np.minimum(gain[k:end], curve[: end - k])
    return gain[:, None]


def loudness(x):
    """Integrated loudness in LUFS, as in ITU BS.1770."""
    # High shelf and high-pass of the K weighting, designed for 48 kHz and
    # close enough at 44.1 kHz to compare songs with each other.
    from scipy.signal import lfilter

    y = lfilter([1.53512486, -2.69169619, 1.19839281], [1, -1.69065929, 0.73248077], x, axis=0)
    y = lfilter([1, -2, 1], [1, -1.99004745, 0.99007225], y, axis=0)
    block, hop = int(0.4 * SR), int(0.1 * SR)
    power = np.cumsum(np.concatenate([np.zeros((1, 2)), y**2]), 0)
    starts = np.arange(0, len(y) - block, hop)
    mean = ((power[starts + block] - power[starts]) / block).sum(1) + 1e-12
    level = -0.691 + 10 * np.log10(mean)
    keep = mean[level > -70]
    gate = -0.691 + 10 * np.log10(keep.mean()) - 10
    return -0.691 + 10 * np.log10(mean[level > gate].mean())


def master(x, target=-11.5):
    """Tidies the low end, evens out the level and stops short of clipping."""
    x = filtered(x, "highpass", 32)
    # Keep everything below 130 Hz in the middle.
    low = filtered(x, "lowpass", 130)
    x = x - low + low.mean(1, keepdims=True)
    x /= np.sqrt((x**2).mean()) + 1e-9
    x *= 0.16
    level = np.sqrt(uniform_filter1d((x**2).mean(1), int(0.12 * SR)) + 1e-9)
    x *= (np.minimum(1, 0.2 / level) ** 0.4)[:, None]
    for _ in range(4):
        gain = 10 ** ((target - loudness(x)) / 20)
        x = np.tanh(x * gain * 0.92) / 0.92
        peak = maximum_filter1d(np.abs(x).max(1), int(0.006 * SR))
        limit = np.minimum(1, 0.87 / np.maximum(peak, 1e-6))
        x *= uniform_filter1d(limit, int(0.006 * SR))[:, None]
    return np.clip(x, -0.92, 0.92)
