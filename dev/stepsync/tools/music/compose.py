"""Writes and arranges a song from a short description of it."""
from functools import lru_cache

import numpy as np

import synth as s
from synth import SR

SCALES = {
    "minor": [0, 2, 3, 5, 7, 8, 10],
    "major": [0, 2, 4, 5, 7, 9, 11],
    "dorian": [0, 2, 3, 5, 7, 9, 10],
    "mixolydian": [0, 2, 4, 5, 7, 9, 10],
    "hijaz": [0, 1, 4, 5, 7, 8, 10],
    "nahawand": [0, 2, 3, 5, 7, 8, 11],
    "phrygian": [0, 1, 3, 5, 7, 8, 10],
}
VOLUME = {"X": 1.0, "x": 0.78, "o": 0.45, ".": 0}


@lru_cache(None)
def sound(name, note, length):
    """Every instrument at about the same level, so songs only set balances."""
    probe = s.play(name, 45 if "bass" in name or name in ("sub", "reese", "slap", "acid") else 69, 0.4)
    window = int(0.06 * SR)
    power = np.convolve((probe**2).mean(1), np.ones(window) / window, "valid")
    return (s.play(name, note, length) * 0.25 / np.sqrt(power.max())).astype(np.float32)


class Song:
    def __init__(self, info, style):
        self.info, self.style = info, style
        self.rng = np.random.default_rng(info["seed"])
        self.bpm = info["bpm"]
        self.step = 60 / self.bpm / 4  # a sixteenth note
        self.swing = style.get("swing", 0)
        self.scale = SCALES[info["mode"]]
        self.root = info["key"]
        self.lead_in = 0.05
        self.sections = self.arrange()
        self.bars = sum(n for _, n in self.sections)
        self.length = int((self.lead_in + self.bars * 16 * self.step + 2.6) * SR)
        self.bus = {
            k: np.zeros((self.length, 2), np.float32)
            for k in ("drums", "bass", "chords", "lead", "arp", "fx")
        }
        self.kicks = []
        self.accents = np.zeros((self.bars, 16))
        self.holds = {}

    # ------------------------------------------------------------- structure
    def arrange(self):
        """About 65 seconds, whatever the tempo."""
        bar = 240 / self.bpm
        eight = 8 if bar < 2.45 else 4
        plan = [("intro", 4 if bar < 2.45 else 2), ("verse", eight), ("chorus", 8)]
        plan += [("break", 4), ("verse2", 4), ("chorus2", 8)]
        while sum(n for _, n in plan) * bar > 74 and plan[4][0] == "verse2":
            del plan[4]
        extra = int((64 - sum(n for _, n in plan) * bar) / bar / 4) * 4
        if extra > 0:
            plan.insert(len(plan) - 1, ("verse3", min(8, extra)))
        return plan + [("end", 1)]

    def time(self, bar, step):
        late = self.swing * self.step if int(step) % 2 else 0
        return self.lead_in + (bar * 16 + step) * self.step + late

    def add(self, bus, x, when, gain=1.0):
        i = int(round(when * SR))
        x = x[: max(0, self.length - i)]
        self.bus[bus][i : i + len(x)] += x * np.float32(gain)

    # --------------------------------------------------------------- harmony
    def degree(self, d):
        """Any scale degree, also below 0 and above 6, in half tones."""
        return self.scale[d % 7] + 12 * (d // 7)

    def chord(self, bar):
        prog = self.info["chords"]
        slow = self.style.get("chordbars", 1)
        return prog[(bar // slow) % len(prog)]

    def voicing(self, d, size=3):
        """Chord notes close together around middle C."""
        notes = []
        for k in range(size):
            n = self.root + self.degree(d + 2 * k)
            while n > 67:
                n -= 12
            while n < 55:
                n += 12
            notes.append(n)
        return sorted(set(notes))

    # ---------------------------------------------------------------- melody
    def motif(self, rhythms):
        """The most singable of a few sketches."""
        return max((self.sketch(rhythms) for _ in range(16)), key=self.singable)

    @staticmethod
    def singable(shape):
        notes = [at for _, at, _ in shape]
        moves = np.abs(np.diff(notes))
        span = max(notes) - min(notes)
        score = -abs(span - 6) - 1.5 * (moves > 2).sum() - 2 * abs(len(set(notes)) - 5)
        stuck = sum(a == b == c for a, b, c in zip(notes, notes[1:], notes[2:]))
        peak = notes.count(max(notes)) == 1  # one high point to aim for
        return score - 3 * stuck + 2 * peak - 0.4 * abs(len(notes) - 10)

    def sketch(self, rhythms):
        """A rhythm over two bars with a shape that can follow any chord."""
        rng = self.rng
        a, b = (rhythms[i] for i in rng.choice(len(rhythms), 2, replace=len(rhythms) < 2))
        line = a + b
        shape, at = [], int(rng.choice([0, 2, 4]))
        for step, mark in enumerate(line):
            if mark == ".":
                continue
            strong = step % 8 == 0
            if shape:
                move = int(rng.choice([-2, -1, -1, 0, 1, 1, 2, 3], p=[0.1, 0.2, 0.15, 0.1, 0.15, 0.15, 0.1, 0.05]))
                if at > 7:
                    move = -abs(move)
                if at < -2:
                    move = abs(move)
                at += move
                if strong:  # settle on a chord note
                    at = min((0, 2, 4, 7, -3), key=lambda c: abs(c - at))
            shape.append((step, at, mark))
        return shape

    def melody(self, start, bars, motifs, octave, bus, instrument, gain, form="AABA", harmony=None):
        top = self.style.get("range", 81)
        for part in range(0, bars, 2):
            shape = motifs[form[(part // 2) % len(form)]]
            last = part + 2 >= bars
            for k, (step, at, mark) in enumerate(shape):
                bar = start + part + step // 16
                if step // 16 + part >= bars:
                    break
                following = shape[k + 1][0] if k + 1 < len(shape) else 32
                if last and following >= 32:
                    at, following = 0, 32  # come home at the end of a phrase
                base = self.chord(bar)
                base = base - 7 if base > 3 else base
                note = self.root + self.degree(base + at) + 12 * octave
                while note > top:
                    note -= 12
                while note < top - 24:
                    note += 12
                gate = self.style.get("gate", 0.85)
                long = min(following - step, 8)
                length = long * self.step * gate
                when = self.time(bar, step % 16)
                self.add(bus, sound(instrument, note, round(length, 3)), when, gain * VOLUME[mark])
                if harmony:
                    other = self.root + self.degree(base + at + harmony) + 12 * octave
                    while other > top + 4:
                        other -= 12
                    self.add(bus, sound(instrument, other, round(length, 3)), when, gain * 0.45)
                self.accents[bar, step % 16] += 2 if mark == "X" else 1.5 if mark == "x" else 0.8
                if long >= 6 and step % 4 == 0:
                    self.holds[(bar, step % 16)] = long

    # ----------------------------------------------------------------- parts
    def drums(self, start, bars, pattern, gain=1.0, fill=True, only=None):
        weight = {"kick": 1.2, "deepkick": 1.2, "chipkick": 1.2, "doum": 1.3, "snare": 1.0,
                  "bigsnare": 1.0, "clap": 1.0, "chipsnare": 1.0, "tek": 0.7, "rim": 0.5,
                  "congahigh": 0.4, "congalow": 0.4, "tomhigh": 0.5, "tomlow": 0.5}
        for bar in range(bars):
            for name, level, lines in pattern:
                if only and name not in only:
                    continue
                line = lines[bar % len(lines)]
                is_fill = fill and bar == bars - 1 and bars >= 4
                for step, mark in enumerate(line):
                    if mark == "." or (is_fill and step >= 12 and "kick" not in name):
                        continue
                    volume = VOLUME[mark] * level * gain * self.rng.uniform(0.92, 1.03)
                    when = self.time(start + bar, step)
                    self.add("drums", s.drum(name), when, volume)
                    self.accents[start + bar, step] += weight.get(name, 0) * VOLUME[mark]
                    if "kick" in name or name == "doum":
                        self.kicks.append(int(when * SR))
                if is_fill:
                    self.fill(start + bar, gain)
                    is_fill = False
                    fill = False

    def fill(self, bar, gain):
        kit = self.style["fill"]
        shapes = ["xxXx", "x.xX", "xoxX", "X.xx", "oxxX"]
        for k, mark in enumerate(shapes[self.rng.integers(len(shapes))]):
            if mark == ".":
                continue
            self.add("drums", s.drum(kit[k * len(kit) // 4]), self.time(bar, 12 + k), 0.7 * VOLUME[mark] * gain)
            self.accents[bar, 12 + k] += VOLUME[mark] * 0.8

    def bassline(self, start, bars, lines, instrument, gain):
        """Letters: r root, o octave, f fifth, s step below, l long root."""
        for bar in range(bars):
            line = lines[bar % len(lines)]
            d = self.chord(start + bar)
            root = self.root + self.degree(d)
            low = self.style.get("basslow", 33)
            while root >= low + 12:
                root -= 12
            while root < low:
                root += 12
            for step, mark in enumerate(line):
                if mark in ".-":
                    continue
                held = 1
                while step + held < 16 and line[step + held] == "-":
                    held += 1
                move = {"r": 0, "o": 12, "f": self.degree(d + 4) - self.degree(d), "s": self.degree(d - 1) - self.degree(d), "t": self.degree(d + 2) - self.degree(d)}[mark.lower()]
                length = round(held * self.step * 0.92, 3)
                self.add("bass", sound(instrument, root + move, length), self.time(start + bar, step), gain * (1 if mark.isupper() else 0.85))
                self.accents[start + bar, step] += 0.35

    def comp(self, start, bars, lines, instrument, gain, size=3):
        for bar in range(bars):
            line = lines[bar % len(lines)]
            notes = self.voicing(self.chord(start + bar), size)
            for step, mark in enumerate(line):
                if mark in ".-":
                    continue
                held = 1
                while step + held < 16 and line[step + held] == "-":
                    held += 1
                for k, note in enumerate(notes):
                    strum = 0.006 * k if self.style.get("strum") else 0
                    self.add("chords", sound(instrument, note, round(held * self.step * 0.95, 3)), self.time(start + bar, step) + strum, gain * VOLUME[mark] / np.sqrt(len(notes)))
                self.accents[start + bar, step] += 0.3

    def arpeggio(self, start, bars, shape, instrument, gain, octave=1):
        for bar in range(bars):
            notes = self.voicing(self.chord(start + bar))
            notes = notes + [n + 12 for n in notes]
            for step in range(16):
                mark = shape[step % len(shape)]
                if mark == ".":
                    continue
                note = notes[int(mark) % len(notes)] + 12 * (octave - 1)
                side = 0.5 * np.sin(step * 1.3 + bar)
                x = sound(instrument, note, round(self.step * 0.9, 3)) * np.array([1 - side, 1 + side], np.float32)
                self.add("arp", x, self.time(start + bar, step), gain * (1 if step % 4 == 0 else 0.72))

    # --------------------------------------------------------------- the song
    def write(self):
        st, info, rng = self.style, self.info, self.rng
        pick = lambda options: options[rng.integers(len(options))]
        groove, bass = pick(st["drums"]), pick(st["bass"])
        chorus_bass = pick(st["bass"])
        chords, arp = pick(st["comp"]), pick(st["arp"])
        verse = {k: self.motif(st["verse"]) for k in "AB"}
        chorus = {k: self.motif(st["chorus"]) for k in "AB"}
        verse_form, chorus_form = pick(["AABA", "ABAB", "AAAB"]), pick(["AABA", "ABAB", "ABAA"])
        lead, second = pick(st["lead"]), pick(st["second"])
        light = [d for d, _, _ in groove if not any(k in d for k in ("kick", "snare", "clap", "doum"))]
        pads = st.get("pad", "pad")
        long = ["x---------------"]
        at = 0
        for name, bars in self.sections:
            ahead = at + bars
            if name == "intro":
                half = bars // 2
                self.comp(at, bars, long, pads, 0.42)
                self.arpeggio(at, bars, arp, st["arpsound"], 0.34)
                self.drums(at, half, groove, 0.7, False, light)
                self.drums(at + half, bars - half, groove, 0.8, bars - half >= 2)
                self.bassline(at + half, bars - half, bass, st["basssound"], 0.8)
                self.add("fx", s.drum("crash"), self.time(at, 0), 0.4)
                # A clear first beat, which also marks where the song starts.
                self.add("drums", s.drum(st["fill"][-1]), self.time(at, 0), 0.8)
                self.accents[at, ::4] += 0.8
            elif name.startswith("verse"):
                self.drums(at, bars, groove, 0.92)
                self.bassline(at, bars, bass, st["basssound"], 0.95)
                self.comp(at, bars, chords, st["compsound"], 0.5)
                if name != "verse":
                    self.arpeggio(at, bars, arp, st["arpsound"], 0.3)
                self.melody(at, bars, verse, st.get("verseoctave", 0), "lead", second, 0.62, verse_form)
            elif name.startswith("chorus"):
                again = name == "chorus2"
                self.drums(at, bars, groove, 1)
                if st.get("chorusdrums"):
                    self.drums(at, bars, st["chorusdrums"], 0.85, False)
                self.bassline(at, bars, chorus_bass, st["basssound"], 1)
                self.comp(at, bars, chords, st["compsound"], 0.6)
                self.comp(at, bars, long, pads, 0.42, 4)
                self.arpeggio(at, bars, arp, st["arpsound"], 0.34 if again else 0.24)
                self.melody(at, bars, chorus, st.get("octave", 1), "lead", lead, 0.8, chorus_form, 2 if again else None)
                self.add("fx", s.drum("crash"), self.time(at, 0), 0.65)
                self.accents[at, 0] += 1
            elif name == "break":
                self.comp(at, bars, long, pads, 0.68, 4)
                self.melody(at, bars, chorus, st.get("octave", 1) - 1, "lead", st["soft"], 0.62, chorus_form)
                self.arpeggio(at, bars, arp, st["arpsound"], 0.3)
                self.drums(at, bars, groove, 0.55, False, light)
                roll = st["fill"][-1]
                for step in range(16):
                    if step % 4 == 0 or step >= 8:
                        self.add("drums", s.drum(roll), self.time(ahead - 1, step), 0.25 + 0.03 * step)
                        self.accents[ahead - 1, step] += 0.9 if step % 4 == 0 else 0.5
                self.accents[at : ahead, ::4] += 0.5
                length = 2 * 16 * self.step
                self.add("fx", s.riser(length), self.time(ahead - 2, 0), 0.5)
            elif name == "end":
                d = 0
                for note in self.voicing(d) + [self.root + 12 * k for k in (-1, 0)]:
                    self.add("chords", sound(st["endsound"], note, 0.9), self.time(at, 0), 0.4)
                low = self.root
                while low >= st.get("basslow", 33) + 12:
                    low -= 12
                self.add("bass", sound(st["basssound"], low, 0.9), self.time(at, 0), 1)
                for d in (st["kick"], "crash", st["fill"][-1]):
                    self.add("drums", s.drum(d), self.time(at, 0), 0.8)
                self.accents[at, 0] = 5
            at = ahead
        return self

    def mix(self):
        st, b = self.style, self.bus
        beat = 60 / self.bpm
        pump = s.duck(self.length, self.kicks, st.get("pump", 0.5), 0.09 if self.bpm > 105 else 0.12)
        soft = 1 - (1 - pump) * 0.55
        lead = s.echo(b["lead"], beat * st.get("echo", 0.75), 0.36, st.get("wet", 0.26))
        arp = s.echo(b["arp"], beat * 0.75, 0.4, 0.34)
        hall = st.get("hall", 1.7)
        space = s.reverb(lead * 0.8 + arp * 0.7 + b["chords"] * 0.6 + b["fx"] * 0.5, hall, st.get("space", 0.055))
        space += s.reverb(b["drums"], 0.5, st.get("drumroom", 0.018), 8000)
        level = {"drums": 0.62, "bass": 0.95, "chords": 0.75, "lead": 0.85, "arp": 0.7, "fx": 0.4}
        level.update(st.get("levels", {}))
        out = b["drums"] * level["drums"] + b["bass"] * level["bass"] * pump
        out += s.filtered(b["chords"], "highpass", 170) * level["chords"] * soft
        out += s.filtered(lead, "highpass", 180) * level["lead"] * (1 - (1 - pump) * 0.3)
        out += s.filtered(arp, "highpass", 260) * level["arp"] * soft
        out += b["fx"] * level["fx"] + space * soft
        if st.get("dust"):
            noise = np.random.default_rng(5).normal(size=(self.length, 2))
            crackle = np.where(np.random.default_rng(6).random((self.length, 2)) > 0.99985, noise * 0.5, 0)
            out += s.filtered(noise * 0.0035 + crackle * 0.08, "bandpass", [500, 6000])
            out = s.filtered(out, "lowpass", 9500, 1)
        fade = np.ones(self.length)
        tail = int(1.3 * SR)
        fade[-tail:] = np.linspace(1, 0, tail) ** 1.5
        out[: int(self.lead_in * SR) - 60] = 0
        # Dust before the first beat would hide where the song starts.
        return s.master(out * fade[:, None], st.get("loudness", -11.5))

    def chart(self):
        """One character per sixteenth note: 0 for nothing up to 9."""
        a = self.accents.copy()
        a[:, ::4] += 0.25 * (a[:, ::4] > 0)
        return ["".join(str(min(9, int(round(v * 2)))) for v in bar) for bar in a]
