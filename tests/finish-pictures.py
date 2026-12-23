#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Puts the pictures of the settings on the window's background and into docs/images/. finish-pictures.py FROM"""
import sys
from pathlib import Path

from PIL import Image

IMAGES = Path(__file__).resolve().parents[1] / "docs" / "images"
BACKGROUND, MARGIN = (34, 34, 38, 255), 16
for file in sorted(Path(sys.argv[1]).glob("*.png")):
    picture = Image.open(file).convert("RGBA")
    page = Image.new("RGBA", (picture.width + 2 * MARGIN, picture.height + 2 * MARGIN), BACKGROUND)
    page.alpha_composite(picture, (MARGIN, MARGIN))
    page.convert("RGB").quantize(128, dither=Image.Dither.NONE).save(IMAGES / file.name, optimize=True)
