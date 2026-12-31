"""Makes the sound of a hit block, public/hit.wav: python3 hit.py

Two quick notes a fifth apart, which fits every song, with a soft click.
"""
import os
import wave

import numpy as np

RATE = 24000
t = np.arange(int(0.34 * RATE)) / RATE
out = np.zeros(len(t))
for freq, start, level in ((880.0, 0.0, 0.8), (1318.5, 0.055, 1.0)):
    s = np.maximum(0, t - start)
    wave_ = sum(np.sin(2 * np.pi * freq * k * s) / k**1.6 for k in (1, 2, 3, 5))
    out += level * wave_ * np.exp(-s / 0.075) * np.clip(s / 0.002, 0, 1)
noise = np.random.default_rng(1).normal(size=len(t))
out += 0.5 * np.diff(noise, prepend=0) * np.exp(-t / 0.006)
out *= np.clip((t[-1] - t) / 0.03, 0, 1)
out *= 0.4 / np.abs(out).max()
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/hit.wav")
with wave.open(path, "wb") as f:
    f.setnchannels(1)
    f.setsampwidth(2)
    f.setframerate(RATE)
    f.writeframes((out * 32767).astype("<i2").tobytes())
