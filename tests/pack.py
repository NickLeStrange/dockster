#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Makes the package: pack.py FILE for releases on GitHub, pack.py --ego FILE for extensions.gnome.org.

metadata.json comes first: an update (shared/updates.js) reads it there before anything is installed. The one for
extensions.gnome.org goes without the logos of other projects, and without updating itself, which is done there."""
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CODE = ROOT / "dockster@nicklestrange.github.io"
FILES = ["stylesheet.css", "*.js", "*/*.js", "schemas/*.xml", "sounds/*", "icons/*.svg", "translations/*.json",
         "super-themes/*.xml", "super-themes/parts/*.xml", "super-themes/parts/looks/*.xml",
         "super-themes/*/theme.xml", "super-themes/*/pictures/*"]
UPDATES = {f"{f}.js" for f in ("dock/updateDialog", "dock/updateWatch", "prefs/updates", "shared/updateRing", "shared/updates", "shared/updateTexts")}


def pack(target, ego=False, **other):
    """other: what is to be different in metadata.json"""
    metadata = {**json.loads((CODE / "metadata.json").read_text()), **other}
    names = sorted(str(f.relative_to(CODE)) for pattern in FILES + ([] if ego else ["logos/*"]) for f in CODE.glob(pattern))
    if ego:
        del metadata["releases"]
        metadata["description"] = ". ".join(s for s in metadata["description"].split(". ") if "GitHub" not in s)
        names = [name for name in names if name not in UPDATES]
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as made:
        made.writestr("metadata.json", json.dumps(metadata, indent=2, ensure_ascii=False) + "\n", zipfile.ZIP_DEFLATED)
        for name in names:
            made.write(CODE / name, name)
        if (ROOT / "LICENSE").exists():  # (not in the tests' sandbox)
            made.write(ROOT / "LICENSE", "LICENSE")
        return made.namelist()


if __name__ == "__main__":
    print(*pack(sys.argv[-1], "--ego" in sys.argv))
