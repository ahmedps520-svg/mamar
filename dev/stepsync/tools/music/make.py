"""Renders the whole song library.

    python3 make.py            every song
    python3 make.py coin boss  only songs whose id contains one of the words

Needs numpy, scipy and ffmpeg. Writes media/songs/*.mp3 and src/songs.json.
"""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from compose import Song
from songs import PACKS
from styles import STYLES
from synth import SR

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "media" / "songs"


def first_sound(path):
    """Milliseconds until the first beat, measured the way the game does."""
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
        capture_output=True, check=True,
    ).stdout
    x = np.abs(np.frombuffer(raw, np.float32))
    return round(1000 * int(np.argmax(x > 0.12 * x.max())) / SR, 1), round(len(x) / SR, 2)


def render(job):
    pack, (name, bpm, key, mode, chords, seed) = job
    style = STYLES[pack]
    song = Song(dict(bpm=bpm, key=key, mode=mode, chords=chords, seed=seed), style).write()
    ident = re.sub(r"[^a-z]+", "-", name.lower())
    path = OUT / f"{ident}.mp3"
    pcm = (song.mix() * 32767).astype("<i2").tobytes()
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-",
         "-c:a", "libmp3lame", "-b:a", "112k", "-metadata", f"title={name}", "-metadata", "artist=Step Sync", str(path)],
        input=pcm, check=True,
    )
    first, length = first_sound(path)
    starts, bar = {}, 0
    for section, bars in song.sections:
        starts[section] = bar
        bar += bars
    return {
        "id": ident, "name": name, "pack": pack, "bpm": bpm, "swing": style.get("swing", 0),
        "length": length, "first": first, "start": song.lead_in * 1000, "chorus": starts["chorus"],
        "calm": [starts["break"], starts["break"] + 4],
        "chart": song.chart(),
        "holds": [[b, s, n] for (b, s), n in sorted(song.holds.items())],
    }


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    target = ROOT / "src" / "songs.json"
    words = sys.argv[1:]
    old = {s["id"]: s for s in json.loads(target.read_text())["songs"]} if words else {}
    jobs = [(pack, song) for pack, _, songs in PACKS for song in songs]
    ids = [re.sub(r"[^a-z]+", "-", s[0].lower()) for _, s in jobs]
    chosen = [j for j, i in zip(jobs, ids) if not words or any(w in i for w in words)]
    os.environ["OMP_NUM_THREADS"] = "1"
    with ProcessPoolExecutor(os.cpu_count()) as pool:
        for song in pool.map(render, chosen):
            old[song["id"]] = song
            print(song["id"], song["length"], "s, first beat at", song["first"], "ms", flush=True)
    songs = [json.dumps(old[i], separators=(",", ":")) for i in ids]
    packs = json.dumps([{"id": p, "name": n} for p, n, _ in PACKS])
    target.write_text('{\n"packs":' + packs + ',\n"songs":[\n' + ",\n".join(songs) + "\n]}\n")
