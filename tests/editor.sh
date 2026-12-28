#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# In the test image: draws on a screenshot in the real editor, off-screen (editor-test.js). Pictures of it go to /out.
set -euo pipefail
export HOME=/tmp/home XDG_RUNTIME_DIR=/tmp/rt GDK_BACKEND=broadway GSK_RENDERER=cairo GSETTINGS_BACKEND=memory
mkdir -p /tmp/rt /tmp/home; chmod 700 /tmp/rt
cp -r /src/dockster@nicklestrange.github.io /tmp/dockster && glib-compile-schemas /tmp/dockster/schemas
gtk4-broadwayd :5 > /dev/null 2>&1 &
sleep 1
BROADWAY_DISPLAY=:5 timeout 60 gjs -m /src/tests/editor-test.js /tmp/dockster
