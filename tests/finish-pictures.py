#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Puts the pictures of the settings, on the window's background, and those of looks into docs/images/. finish-pictures.py FROM"""
import sys
from pathlib import Path

from PIL import Image

IMAGES = Path(__file__).resolve().parents[1] / "docs" / "images"
BACKGROUND, MARGIN = (34, 34, 38, 255), 16
for file in sorted(Path(sys.argv[1]).glob("*.png")):
    picture = Image.open(file).convert("RGBA")
    if file.name.startswith("dock-"):  # the widgets' looks (look-pictures.js), as they are
        picture.save(IMAGES / file.name, optimize=True)
        continue
    margin = 0 if "-page-" in file.name else MARGIN
    page = Image.new("RGBA", (picture.width + 2 * margin, picture.height + 2 * margin), BACKGROUND)
    page.alpha_composite(picture, (margin, margin))
    page = page.convert("RGB")
    if "gradient" not in file.name:  # those need all their colours
        page = page.quantize(128, dither=Image.Dither.NONE)
    page.save(IMAGES / file.name, optimize=True)
