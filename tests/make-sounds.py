#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Makes the sounds of the alarms and the stopwatch, all calculated here: make-sounds.py FOLDER leaves WAV files there,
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
    "beeps": lambda: piece(2.4, [(i * .4, 980, .16, SOFT, 0, .6) for i in range(3)] + [(1.2, 1470, .6, SOFT, 0, .6)]),
}

if __name__ == "__main__":
    for name, make in SOUNDS.items():
        sound = make()
        sound = (sound / np.abs(sound).max() * .82 * 32767).astype("<i2")
        with wave.open(str(Path(sys.argv[1]) / f"{name}.wav"), "wb") as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(RATE)
            f.writeframes(sound.tobytes())
