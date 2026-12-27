# SPDX-License-Identifier: GPL-2.0-or-later
"""What the README's recordings show: a wallpaper in few colours (GIFs stay small), and some files. demo-props.py HOME"""
import math
import os
import sys
import wave
from pathlib import Path

from PIL import Image, ImageDraw

home = Path(sys.argv[1])


def hills(size, sky, sun, layers):
    """A sun over rolling hills, each layer in one colour."""
    w, h = size[0] * 2, size[1] * 2
    img = Image.new("RGB", (w, h), sky)
    draw = ImageDraw.Draw(img)
    r = h // 7
    draw.ellipse([w * 0.7 - r, h * 0.24 - r, w * 0.7 + r, h * 0.24 + r], fill=sun)
    for i, colour in enumerate(layers):
        base = h * (0.46 + 0.13 * i)
        line = [(x, base + h * 0.05 * math.sin(x / w * (5 + i) + i * 2) + h * 0.025 * math.sin(x / w * (13 - i) + i))
                for x in range(0, w + 8, 8)]
        draw.polygon([*line, (w, h), (0, h)], fill=colour)
    return img.resize(size, Image.LANCZOS)


with wave.open(str(home / "sound.wav"), "wb") as sound:  # nobody hears it, so it needn't be anything
    sound.setparams((1, 2, 8000, 0, "NONE", ""))
    sound.writeframes(bytes(2 * 8000 * 120))


def balloons(size):
    """Something to see through frosted glass: balloons in many colours, all over."""
    w, h = size[0] * 2, size[1] * 2
    img = Image.new("RGB", (w, h), "#2b2f5b")
    draw = ImageDraw.Draw(img)
    colours = ["#f6b26b", "#e8637a", "#5bc0be", "#8e7cc3", "#ffe08a", "#4aa3c7", "#7bc47f"]
    for i in range(84):
        x, y, r = (i % 14 + 0.5 + i // 14 % 2 / 2) * w / 14, (i // 14 + 0.5) * h / 6, 62 + i * 37 % 44
        draw.ellipse([x - r, y - r * 1.15, x + r, y + r * 1.15], fill=colours[i * 5 % 7])
        draw.ellipse([x - r * 0.55, y - r * 0.75, x - r * 0.2, y - r * 0.3], fill="#ffffff")
    return img.resize(size, Image.LANCZOS)


hills((1280, 800), "#2b2f5b", "#f6b26b", ["#3f4a85", "#35618f", "#2a7a8c", "#1f5f73"]).save(home / "wallpaper.png")
if os.environ.get("DOCKSTER_SCENE") == "blur":
    balloons((1280, 800)).save(home / "wallpaper.png")
for folder in ("Documents", "Pictures", "Holiday", "Downloads"):
    (home / folder).mkdir(exist_ok=True)
(home / "Documents/Ideas.txt").write_text("Ideas for the weekend\n\n- Bake bread\n- Walk along the river\n- Call Grandma\n- Fix the bike\n")
for name in ("Recipes.txt", "Shopping list.txt", "Budget.txt"):
    (home / "Documents" / name).write_text(name)
LOOKS = {"Beach": ("#8fd3f4", "#fff3b0", ["#4aa3c7", "#2f86ad", "#f2d9a0", "#e8c480"]),
         "Forest": ("#d7ecd9", "#ffffff", ["#8fbf8f", "#5f9f6a", "#3c7a4c", "#245a36"]),
         "Sunset": ("#f7a072", "#ffe08a", ["#c8553d", "#93385a", "#5b2a5e", "#2f1b41"]),
         "Lake": ("#cfe8ff", "#ffffff", ["#7ea9d8", "#5486bd", "#2f6299", "#1d4473"])}
for name, look in LOOKS.items():
    hills((640, 480), *look).save(home / ("Holiday" if name != "Lake" else "Pictures") / f"{name}.png")
