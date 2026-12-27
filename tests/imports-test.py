#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Imports between the extension's modules: what is imported exists and is used, and each side keeps to its libraries."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "dockster@nicklestrange.github.io"
FORBIDDEN = {"dock": ("gi://Gtk", "gi://Gdk", "gi://Adw"), "prefs": ("gi://St", "gi://Clutter", "gi://Meta", "gi://Shell"),
             "window": ("gi://St", "gi://Clutter", "gi://Meta", "gi://Shell"),
             "shared": ("gi://St", "gi://Clutter", "gi://Meta", "gi://Shell", "gi://Gtk", "gi://Gdk", "gi://Adw")}
code = {path: path.read_text() for path in ROOT.rglob("*.js")}
lines = {path: text.splitlines() for path, text in code.items()}
code = {path: re.sub(r"^import \{[^}]*\}", lambda m: " ".join(m[0].split()), text, flags=re.M) for path, text in code.items()}  # each on one line
exported = {path: set(re.findall(r"^export (?:async )?(?:const|class|function\*?|let) (\w+)", text, re.M)) for path, text in code.items()}
bad, used = [], set()
for path, text in code.items():
    name, body = path.relative_to(ROOT), re.sub(r"^import .*$", "", text, flags=re.M)
    later = re.findall(r"const (\{.+?\}) = await import\('([^']+)'\);", text)
    for what, source in re.findall(r"^import (.+?) from '([^']+)';$", text, re.M) + later:
        if source.split("?")[0] in FORBIDDEN.get(name.parts[0], ()) or name.parts[0] == "shared" and source.startswith("resource:"):
            bad.append(f"{name}: {source} has no place there")
        names = re.findall(r"(\w+)(?:,|\})", what) if what.startswith("{") else [what.split()[-1]]
        bad += [f"{name}: {n} is imported but not used" for n in names if not re.search(rf"\b{n}\b", re.sub(r"//.*|/\*.*?\*/", "", body))]
        if source.startswith("."):
            target = (path.parent / source).resolve()
            if target not in code:
                bad.append(f"{name}: there is no {source}")
            elif what.startswith("{"):
                bad += [f"{name}: {source} has no {n}" for n in names if n not in exported[target]]
                used |= {(target, n) for n in names}
            else:
                used |= {(target, n) for n in re.findall(rf"\b{names[0]}\.(\w+)", body)}
TEXTS = next(path for path in code if path.name == "language.js")
for path, text in code.items():
    called = {n for n in exported[TEXTS] if re.search(rf"(?<![\w.$'])(?<!function ){n}\(", re.sub(r"//.*|/\*.*?\*/", "", text))}
    bad += [f"{path.relative_to(ROOT)}: {n} is not imported" for n in called if path != TEXTS and (TEXTS, n) not in
            {(TEXTS, m) for line in re.findall(r"^import (.+?) from '[^']*language\.js'", text, re.M) for m in re.findall(r"\w+", line)}]
tests = "".join(p.read_text() for p in Path(__file__).parent.rglob("*.js"))
bad += [f"{path.relative_to(ROOT)}: nothing else uses {n}" for path, names in exported.items() for n in names
        if (path, n) not in used and not re.search(rf"\b{n}\b", tests)]
TEXT = re.compile(r"'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`")  # texts for people stay in one piece, however long
bad += [f"{path.relative_to(ROOT)}:{i}: longer than 120" for path, all_lines in lines.items() for i, line in enumerate(all_lines, 1)
        if len(TEXT.sub("''", line)) > 120]
print("\n".join(f"FAIL {b}" for b in bad) or "imports: all as they should be")
sys.exit(bool(bad))
