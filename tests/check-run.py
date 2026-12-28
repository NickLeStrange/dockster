# SPDX-License-Identifier: GPL-2.0-or-later
"""Checks a run of tests/shell.sh: the driver's results, its pictures and the shell's log. check-run.py FOLDER"""
import json
import math
import os
import re
import sys

import gi

gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf  # noqa: E402

OUT = sys.argv[1]


def read(name):
    try:
        with open(f"{OUT}/{name}", errors="replace") as file:
            return file.read()
    except OSError:
        return ""


try:
    data = json.loads(read("results.json"))
except ValueError:
    data = {"checks": [{"name": "the dock ran", "ok": False, "detail": "no results; see shell.log"}], "shots": []}
checks = data["checks"]
for s in data["shots"]:
    img = GdkPixbuf.Pixbuf.new_from_file(f"{OUT}/{s['name']}.png")
    px, st, n = img.get_pixels(), img.get_rowstride(), img.get_n_channels()
    k = s["scale"]
    white = lambda x, y: min(px[y * st + x * n:y * st + x * n + 3]) > 215  # the plain white background
    L, T = s["x"] * k, s["y"] * k
    R, B = L + s["width"] * k, T + s["height"] * k
    r, off = s["radius"] * k, []
    # Along each corner's rows: where the dock starts, against where an arc of the dock's radius does.
    for sx, sy, x0, y0 in ((1, 1, L, T), (-1, 1, R, T), (1, -1, L, B), (-1, -1, R, B)):
        # Against a screen edge the corners there are square.
        square = {"left": sx > 0, "right": sx < 0, "bottom": sy < 0}.get(s.get("stuck"), False)
        for d in range(2, int(r), 3):
            y = math.floor(y0 + d) if sy > 0 else math.ceil(y0 - d) - 1
            depth = (y + 0.5 - y0) * sy
            arc = 0 if square else r - math.sqrt(max(0, r * r - (r - depth) ** 2))
            first = next((i for i in range(0, int(3 * r))
                          if not white(math.floor(x0 + i) if sx > 0 else math.ceil(x0 - i) - 1, y)), 3 * r)
            off.append(first - arc)
    checks.append({"name": f"{round(k * 100)}%: the dock has its {'four rounded corners' if not s.get('stuck') else 'corners square at the ' + s['stuck'] + ' edge, round elsewhere'}",
                   "ok": max(map(abs, off)) <= 2.5, "detail": f"edges {min(off):.1f} to {max(off):.1f} px off the arc"})
# The black hole: in the screenshots on the way in, the window reaches down towards the dock, thinning to a
# strand there, and nothing is drawn far off to the side.
bh = data.get("blackhole")
if bh:
    for i in (1, 2):
        name = f"black hole frame {i}: the window is drawn stretched and thinned towards its dock icon"
        try:
            img = GdkPixbuf.Pixbuf.new_from_file(f"{OUT}/blackhole-{i}.png")
            px, st, n = img.get_pixels(), img.get_rowstride(), img.get_n_channels()
            win, icon = bh["window"], bh["icon"]
            top_dock, bottom = int(icon["y"]) - 8, win["y"] + win["height"]
            seen = [(x, y) for y in range(bh["top"] + 4, top_dock, 2) for x in range(0, img.get_width(), 2)
                    if min(px[y * st + x * n:y * st + x * n + 3]) < 200]
            low = max(y for _, y in seen)
            tip = [x for x, y in seen if y >= low - 30]
            left, right = min(x for x, _ in seen), max(x for x, _ in seen)
            # (at least a third of the way to the dock: GNOME places the window higher or lower)
            ok = (low > bottom + (top_dock - bottom) / 3 and max(tip) - min(tip) < 0.4 * win["width"] and left >= win["x"] - 20 and
                  right <= max(win["x"] + win["width"], icon["x"] + icon["width"]) + 40)
            checks.append({"name": name, "ok": ok, "detail": f"down to y {low} (window bottom {bottom}, dock top "
                           f"{top_dock}), tip {max(tip) - min(tip)} px wide, drawn x {left}-{right}"})
        except Exception as e:  # noqa: BLE001
            checks.append({"name": name, "ok": False, "detail": repr(e)})
# Restoring: partway out, the window is drawn between where it was and the dock, not missing until it pops up.
if bh:
    name = "black hole restoring: the window is drawn pouring out of the icon"
    try:
        img = GdkPixbuf.Pixbuf.new_from_file(f"{OUT}/blackhole-restoring.png")
        px, st, n = img.get_pixels(), img.get_rowstride(), img.get_n_channels()
        win, icon = bh["window"], bh["icon"]
        top_dock, bottom = int(icon["y"]) - 8, win["y"] + win["height"]
        seen = [(x, y) for y in range(bh["top"] + 4, top_dock, 2) for x in range(0, img.get_width(), 2)
                if min(px[y * st + x * n:y * st + x * n + 3]) < 200]
        dark = sum(1 for x, y in seen if min(px[y * st + x * n:y * st + x * n + 3]) < 120)
        low = max((y for _, y in seen), default=0)
        p = bh.get("restoring", -1)
        checks.append({"name": name, "ok": 0 < p < 1 and low > bottom + 60 and dark > 200,
                       "detail": f"progress {p:.2f}, drawn down to y {low} (window bottom {bottom}), {dark} dark samples"})
    except Exception as e:  # noqa: BLE001
        checks.append({"name": name, "ok": False, "detail": repr(e)})
# The other effects: partway in, something of the window is drawn (the screen is plain white behind it).
for effect, e in data.get("effects", {}).items():
    name = f"{effect}: the window is drawn on its way in"
    try:
        # (some are small early on, or little more than a line)
        least = {"hop": (300, 60), "stunt": (300, 60), "television": (0, 0)}.get(effect, (500, 60))
        dark = []
        for i in range(1, 4):
            img = GdkPixbuf.Pixbuf.new_from_file(f"{OUT}/effect-{effect}-{i}.png")
            px, st, n = img.get_pixels(), img.get_rowstride(), img.get_n_channels()
            dark.append(sum(min(px[y * st + x * n:y * st + x * n + 3]) < 200
                            for y in range(bh["top"] + 4, int(bh["icon"]["y"]) - 8, 4) for x in range(0, img.get_width(), 4)))
        checks.append({"name": name, "ok": dark[0] > least[0] and dark[1] > least[1], "detail": f"dark samples {dark} at {e['shots']}"})
    except Exception as x:  # noqa: BLE001
        checks.append({"name": name, "ok": False, "detail": repr(x)})
# The gradients: along the middle of the dock, near its start, at its middle and near its end; which colour leads there.
if "fills" in data:
    f = data["fills"]
    for style, want in {"linear": "RGB", "reflected": "BRB", "radial": "?R?", "diamond": "?R?", "sweep": "???", "bands": "RGB"}.items():
        img = GdkPixbuf.Pixbuf.new_from_file(f"{OUT}/extras-fill-{style}.png")
        px, st, n = img.get_pixels(), img.get_rowstride(), img.get_n_channels()
        y, seen = int(f["y"]) + 3, ""  # above the icons
        for part in (0.06, 0.5, 0.94):
            x = int(f["x"] + f["width"] * part)
            rgb = px[y * st + x * n:y * st + x * n + 3]
            seen += "RGB"[rgb.index(max(rgb))]
        # (at the top edge an oval and a diamond are part of the way to their last colour)
        ok = all(w in ("?", s) for w, s in zip(want, seen)) if "R" != want[1] or style == "reflected" else seen[0] == seen[2] != seen[1]
        checks.append({"name": f"{style} gradient: its colours are where they should be", "ok": ok, "detail": f"{seen}, wanted {want}"})
uuid = "dockster@nicklestrange.github.io"
session, log = read("session.log"), read("shell.log")
line = lambda start: next((s for s in session.splitlines() if s.startswith(start)), "")
add = lambda name, ok, detail="": checks.append({"name": name, "ok": bool(ok), "detail": detail})
add("the installer turns the dock on, once, and keeps the other extensions",
    line("enabled:").count(uuid) == 1 and "dockster-test" in line("enabled:"), line("enabled:"))
add("the installer removes it again, and only it",
    uuid not in line("after removing:") and line("after removing:").count("dockster-test") == 2, line("after removing:"))
# Each error with its trace; not those Blur my Shell raises in its own code (the innermost frame), nor GNOME's: about the
# sandbox, test windows made without a click, any text entry that is first shown with something in it, and the pictures of
# its icons (without a name) as the display's scale changes.
GNOME = re.compile(r"colord|experimental feature|Tried to ping window|accountsservice|Set global engine|clutter_input_focus_set_\w+: assertion|"
                   r"update stage views actor unnamed \[ClutterActor\]|"
                   r"no more input formats|"  # (its recorder tries what needs a graphics card first)
                   r"D-Bus client with active sessions vanished|"  # (the test ends it on purpose)
                   r"can't save index: Error creating directory /proc/nowhere")  # (the last: a full disk, as the tests have it)
# The part "keys" chooses a picture that isn't there. The dock tries it before the disk has answered; GNOME says so, once.
missing = next((i for i, s in enumerate(log.splitlines()) if "Could not load a pixbuf from icon theme" in s), None) if any(
    "or GNOME’s own if it is gone" in c["name"] for c in data["checks"]) else None
lines, errors = log.splitlines(), []
for i, s in enumerate(lines):
    if i != missing and not GNOME.search(s) and re.search(r"JS ERROR|-CRITICAL|(Clutter|St|Gjs|mutter|GLib(-GObject)?)-WARNING|uncatchable|Unhandled promise|not in the stage|dockster.*[Ee]rror", s):
        inner = next((t for t in lines[i + 1:i + 4] if t.startswith("#0") or "@file:" in t), "")
        if "blur-my-shell@aunetx" not in inner:
            errors.append(f"{s[:200]} {inner[-90:]}")
add("no errors or warnings", log and not errors, " | ".join(errors[:4]))
add("the test finished", data.get("done"))
for c in checks:
    print("PASS" if c["ok"] else "FAIL", c["name"], "" if c["ok"] else f"-- {c.get('detail', '')}")
bad = sum(not c["ok"] for c in checks)
version = line("GNOME Shell") or "GNOME Shell ?"
print(f"{version}, {os.environ.get('DOCKSTER_TEST_PART', 'dock')}: {len(checks) - bad}/{len(checks)} checks passed")
sys.exit(bad > 0)
