#!/usr/bin/env python3
"""Writes src/songs.json for the songs in media/songs.

songs.py songs.json beats.jsonl

The songs are prepared in the stepsync-app repository: Tools/songs.py cuts them
and writes songs.json, and `stepcli web *.beats` writes beats.jsonl, which holds
what the game hears in every song.
"""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parent.parent
heard = {h["id"]: h for h in map(json.loads, open(sys.argv[2]))}


def row(s):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", root / f"media/songs/{s['id']}.m4a", "-ac", "2", "-ar", "44100", "-f", "f32le", "-"], check=True, capture_output=True).stdout
    both = np.abs(np.frombuffer(raw, np.float32).reshape(-1, 2).sum(1))
    h = heard[s["id"]]
    return {
        "id": s["id"], "name": s["title"], "artist": s["artist"], "world": s["world"], "genre": s["genre"], "bpm": s["bpm"],
        "length": round(len(both) / 44100, 2), "hook": s["hook"],
        # Where the sound begins, to notice a decoder that adds silence.
        "first": round(float(np.argmax(both > 0.12 * both[::7].max())) / 44.1, 1),
        "credit": s["credit"], "link": s["link"], "licence": s["licence"],
        "bar": h["first"], "parts": h["parts"], "beats": h["beats"], "chart": h["chart"],
    }


with ThreadPoolExecutor() as pool:
    rows = list(pool.map(row, json.load(open(sys.argv[1]))))
(root / "src/songs.json").write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n")
print(len(rows), "songs")
