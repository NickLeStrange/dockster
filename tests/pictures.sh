#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# In the test image: takes pictures of the settings window into /out, off-screen.
set -euo pipefail
export HOME=/tmp/home XDG_RUNTIME_DIR=/tmp/rt GDK_BACKEND=broadway GSK_RENDERER=cairo GSETTINGS_BACKEND=memory
mkdir -p /tmp/rt /tmp/home; chmod 700 /tmp/rt
D=$HOME/.local/share/gnome-shell/extensions/dockster@nicklestrange.github.io  # (where it can update itself)
mkdir -p "$(dirname "$D")"
cp -r /src/dockster@nicklestrange.github.io "$D" && glib-compile-schemas "$D/schemas"
gtk4-broadwayd :5 > /dev/null 2>&1 &
sleep 1
BROADWAY_DISPLAY=:5 timeout 200 gjs -m /src/tests/pictures.js "$D"
