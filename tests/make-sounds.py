#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Makes the sounds of the alarms, the stopwatch and the pet, all calculated here: make-sounds.py FOLDER leaves WAV files there,
which ffmpeg turns into dockster@…/sounds/*.ogg (see docs/development.md). Each is a piece that can be repeated."""
import sys
import wave
from pathlib import Path

import numpy as np

RATE = 44100
NOTE = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}


def hz(name):
    return 440 * 2 ** ((NOTE[name[:-1]] - 9) / 12 + int(name[-1]) - 4)


def tone(f, seconds, partials, decay, attack=0.004):
    """partials: [(times the pitch, how loud, how much faster it dies away)]"""
    t = np.arange(int(seconds * RATE)) / RATE
    sound = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * decay * d) for m, a, d in partials)
    return sound * np.minimum(1, t / attack) * np.minimum(1, (seconds - t) / 0.02)


BELL = [(0.5, .35, .6), (1, 1, 1), (1.19, .4, 1.3), (1.56, .3, 1.6), (2, .45, 1.8), (2.74, .25, 2.6), (3.76, .15, 3.4)]
MARIMBA = [(1, 1, 1), (3.93, .3, 3.5), (9.6, .1, 8)]
GLASS = [(1, 1, 1), (2.32, .3, 1.7), (4.25, .16, 2.8)]
SOFT = [(1, 1, 1), (2, .25, 1), (3, .08, 1)]
BUZZ = [(1, 1, 0), (3, .33, 0), (5, .2, 0), (7, .12, 0)]


def piece(length, notes):
    """notes: [(when, pitch or Hz, seconds, partials, decay, loudness, attack)]"""
    out = np.zeros(int(length * RATE))
    for when, pitch, seconds, partials, decay, loud, *attack in notes:
        note = loud * tone(hz(pitch) if isinstance(pitch, str) else pitch, seconds, partials, decay, *attack)
        at = int(when * RATE)
        end = min(len(out), at + len(note))
        out[at:end] += note[:end - at]
    return out


def whistle():
    t = np.arange(int(0.75 * RATE)) / RATE
    phase = 2 * np.pi * np.cumsum(2350 + 130 * np.sign(np.sin(2 * np.pi * 27 * t))) / RATE
    blow = np.sin(phase) * np.minimum(1, t / .03) * np.minimum(1, (0.75 - t) / .08)
    return np.concatenate([blow, np.zeros(int(.2 * RATE)), blow, np.zeros(int(.9 * RATE))])


def meow(seconds, pitch, vowel, breath=.03, flutter=0):
    """A cat's voice: overtones of a gliding pitch, through a mouth that opens and closes. pitch: [(when, Hz)];
    vowel: [(when, first resonance, second one, how open)], when: 0 to 1; flutter: how much it rolls, 0 to 1"""
    n = int(seconds * RATE)
    t, at = np.arange(n) / RATE, np.linspace(0, 1, n)

    def glide(points, k):
        line = np.interp(at, [p[0] for p in points], [p[k] for p in points])
        wide = int(.12 * RATE)
        return np.convolve(np.pad(line, wide, "edge"), np.hanning(wide) / np.hanning(wide).sum(), "same")[wide:-wide]

    f = glide(pitch, 1) * (1 + .012 * np.sin(2 * np.pi * 6.5 * t) * at)
    phase, (one, two, wide_open) = 2 * np.pi * np.cumsum(f) / RATE, (glide(vowel, k) for k in (1, 2, 3))

    def mouth(hz):
        peaks = sum(a / (1 + ((hz - c) / w) ** 2) for a, c, w in ((1, one, 260), (.65, two, 380), (.16, 4300, 700)))
        return .03 + peaks

    out = sum(np.sin(k * phase + k * k) / k ** .75 * mouth(k * f) * (k * f < 9000) for k in range(1, 16))
    noise = np.convolve(np.random.default_rng(4).standard_normal(n), np.ones(5) / 5, "same")
    out = (out + breath * noise) * wide_open * (1 - flutter * (.5 + .5 * np.sin(2 * np.pi * 27 * t)))
    return out * np.minimum(1, t / .025) * np.minimum(1, (seconds - t) / .09)


def purr():
    """Two breaths, out and in: soft thumps, some 25 a second."""
    noise, out = np.random.default_rng(7), np.zeros(int(4.6 * RATE))
    for start, length, rate, loud in ((0, 1.25, 26.5, 1), (1.33, .9, 24, .62), (2.3, 1.25, 26, 1), (3.63, .9, 23.5, .55)):
        when = 0
        while when < length:
            swell = np.sin(np.pi * min(1, max(0, when / length))) ** .55
            m = int(.034 * RATE)
            t = np.arange(m) / RATE
            thump = sum(a * np.sin(2 * np.pi * hz * t + p) * np.exp(-t * d) for hz, a, d, p in
                        ((92, 1, 70, 0), (185, .8, 95, 1), (330, .75, 120, 2), (560, .5, 150, 0), (900, .25, 200, 1)))
            hiss = np.convolve(noise.standard_normal(m), np.ones(24) / 24, "same") * np.exp(-t * 110)
            begin = int((start + when) * RATE)
            piece_ = ((thump + .5 * hiss) * loud * swell * noise.uniform(.85, 1.1) * np.minimum(1, t / .002))[:len(out) - begin]
            out[begin:begin + len(piece_)] += piece_
            when += 1 / rate * noise.uniform(.97, 1.03)
    return out


SOUNDS = {
    # Alarms
    "sunrise": lambda: piece(8, [(i * .5, n, 3.2, SOFT, 1.1, .5, .09) for i, n in enumerate("C4 E4 G4 C5 E5 G4 C5 E5 G5 E5 C5 G4".split())]),
    "bells": lambda: piece(6.4, [(i * .8, n, 3.4, BELL, 1.4, .6) for i, n in enumerate("E5 C5 D5 G4 G4 D5".split())]),
    "marimba": lambda: piece(4.8, [(i * .2, n, .9, MARIMBA, 5.5, .8) for i, n in enumerate("C5 E5 G5 E5 A5 G5 E5 C5 D5 F5 A5 F5 B5 A5 G5 D5".split())]),
    "digital": lambda: piece(2, [(i * .16, 2050, .09, BUZZ[:2], 0, .55) for i in range(4)] + [(1 + i * .16, 2050, .09, BUZZ[:2], 0, .55) for i in range(4)]),
    "classic": lambda: piece(3, [(i * .055, (1180, 1420)[i % 2], .16, BELL, 14, .6) for i in range(36)]),
    # The stopwatch
    "ding": lambda: piece(2.6, [(0, "A5", 2.5, BELL, 1.7, .8)]),
    "chime": lambda: piece(3.4, [(0, "G5", 2, GLASS, 2, .7), (.35, "E5", 2, GLASS, 2, .7), (.7, "C5", 2.6, GLASS, 1.6, .8)]),
    "whistle": whistle,
    "fanfare": lambda: piece(3, [(w, n, d, [(1, 1, 1), (2, .6, 1), (3, .45, 1), (4, .25, 1), (5, .12, 1)], .9, .4, .02)
                                 for w, n, d in ((0, "G4", .16), (.18, "C5", .16), (.36, "E5", .16), (.54, "G5", .42), (1, "E5", .2), (1.2, "G5", 1.3))]),
    # The pet
    "mew": lambda: meow(.42, [(0, 760), (.35, 980), (1, 720)], [(0, 500, 2500, .4), (.35, 1050, 2300, 1), (1, 600, 1500, .35)]),
    "meow": lambda: meow(.78, [(0, 600), (.3, 860), (.6, 800), (1, 520)],
                         [(0, 380, 2700, .35), (.18, 550, 2700, .7), (.45, 1250, 2100, 1), (.75, 950, 1400, .8), (1, 480, 900, .25)]),
    "plead": lambda: meow(1.05, [(0, 560), (.25, 700), (.6, 780), (.85, 900), (1, 860)],
                          [(0, 380, 2600, .35), (.2, 600, 2600, .7), (.5, 1200, 2000, 1), (.85, 900, 1500, .8), (1, 600, 1200, .4)]),
    "trill": lambda: meow(.42, [(0, 480), (.5, 620), (1, 940)], [(0, 420, 1500, .6), (.6, 600, 1900, 1), (1, 800, 2300, .6)], .02, .85),
    "purr": purr,
    "beeps": lambda: piece(2.4, [(i * .4, 980, .16, SOFT, 0, .6) for i in range(3)] + [(1.2, 1470, .6, SOFT, 0, .6)]),
}

GENTLE = {"mew": .34, "meow": .36, "plead": .34, "trill": .34, "purr": .7}  # how loud, if not as loud as an alarm

if __name__ == "__main__":
    for name, make in SOUNDS.items():
        sound = make()
        sound = (sound / np.abs(sound).max() * GENTLE.get(name, .82) * 32767).astype("<i2")
        with wave.open(str(Path(sys.argv[1]) / f"{name}.wav"), "wb") as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(RATE)
            f.writeframes(sound.tobytes())
