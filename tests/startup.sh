#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# For the test part "startup" (shell.sh): apps that start with the session, in folders of its own, and a stand-in for
# the user's systemd.
export XDG_CONFIG_DIRS=/tmp/xdg
apps=~/.local/share/applications own=~/.config/autostart
mkdir -p "$apps" "$own" /tmp/xdg/autostart
launcher() { printf '[Desktop Entry]\nType=Application\nName=%s\nComment=%s\nIcon=%s\nExec=%s\n' "$@"; }
launcher Test 'Always there' folder "sh -c 'echo Test >> /tmp/out/started'" | tee "$apps/io.github.dockster.Test.desktop" > "$own/io.github.dockster.Test.desktop"
launcher Other 'One more' user-trash true > "$apps/io.github.dockster.Other.desktop"
launcher Quiet 'Has no window' audio-x-generic true > "$own/io.github.dockster.Quiet.desktop"
{ launcher Off 'Was switched off' text-x-generic true; echo X-GNOME-Autostart-enabled=false; } > "$own/off.desktop"
{ launcher Updates 'Looks for updates' system-software-update true; echo NoDisplay=true; } > /tmp/xdg/autostart/updates.desktop
python3 /tmp/src/tests/testsystemd.py > /tmp/out/testsystemd.log 2>&1 &
