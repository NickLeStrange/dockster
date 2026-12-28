#!/usr/bin/python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Makes AppImages for the shell test in the home folder: a program that does nothing, then a squashfs image with an app's launcher and
its picture, linked as real ones have it. One whose links lead out of it, one with nothing in it, and one that is no AppImage at all.
With FILE NAME: only one, for a recording."""
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

HEADER = 64
SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><circle cx="64" cy="64" r="60" fill="#c01c28"/>
<path d="M44 34 L98 64 L44 94 Z" fill="#fff"/></svg>"""
ENTRY = """[Desktop Entry]
Type=Application
Name={name}
Exec=AppRun --its-own %F
Icon=someapp
Categories=Graphics;
StartupWMClass=io.github.dockster.Dropped
"""


PAINT = """<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect x="6" y="6" width="116" height="116" rx="28" fill="#f6f5f4"/>
<circle cx="44" cy="48" r="22" fill="#e01b24"/><circle cx="84" cy="48" r="22" fill="#3584e4"/><circle cx="64" cy="82" r="22" fill="#f6d32d"/></svg>"""


def make(name, icon_links_to, title="Some App Indeed", picture=SVG):
    with tempfile.TemporaryDirectory() as work:
        root = Path(work) / "root"
        icons = root / "usr/share/icons"
        icons.mkdir(parents=True)
        (icons / "someapp.svg").write_text(picture, encoding="utf-8")
        (root / "someapp.desktop").write_text(ENTRY.format(name=title), encoding="utf-8")
        (root / "someapp.svg").symlink_to(icon_links_to)
        (root / ".DirIcon").symlink_to("someapp.svg")
        (root / "AppRun").write_text("#!/bin/sh\ntouch /tmp/it-ran\n", encoding="utf-8")
        image = Path(work) / "image"
        subprocess.run(["mksquashfs", root, image, "-quiet", "-no-progress"], check=True, stdout=subprocess.DEVNULL)
        elf = bytearray(HEADER)
        elf[:11] = b"\x7fELF\x02\x01\x01\x00AI\x02"
        struct.pack_into("<Q", elf, 40, HEADER)
        out = Path.home() / name
        out.write_bytes(bytes(elf) + image.read_bytes())
        out.chmod(0o644)


if len(sys.argv) > 1:
    make(sys.argv[1], "usr/share/icons/someapp.svg", sys.argv[2], PAINT)
    sys.exit()
make("Some_App-1.0-x86_64.AppImage", "usr/share/icons/someapp.svg")
make("Sly.AppImage", "../../../../../../etc/passwd")
broken = bytearray(HEADER)  # it says what it is, and has nothing in it
broken[:11] = b"\x7fELF\x02\x01\x01\x00AI\x02"
(Path.home() / "broken-thing-2.1.AppImage").write_bytes(bytes(broken))
(Path.home() / "nothing.AppImage").write_bytes(b"nothing")
