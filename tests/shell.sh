#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Installs Dockster with its install.sh as an ordinary user, then drives it in a headless GNOME Shell of its own.
#   shell.sh host OUTDIR       this PC's GNOME Shell, in a bubblewrap sandbox: no home folder, session or network
#   shell.sh container OUTDIR  the GNOME Shell in the test image (tests/Containerfile)
# $DOCKSTER_TEST_PART (effects, dock, drag, files, progress, widgets, weather, calendar, mindmaps, startup, motion, moving, marks, extras, desktop, sound, keys, apps, displays, hiding, hiding-more, hiding-two, start, notes, clipboard, passwords, backup, topbar, notices, alarms, screenshot, recording, stacks, taskbar, top, pip, radial, solid, flyout, grouping, settings, media, mouse, fitting, more-apps, finding, access, magnifier, music, music-more, music-bars, music-sound, updates, separators, trim, background, windows, looks, themes, themes-two, popups, language, fresh, login, login-overview, clicks, scales) and $DOCKSTER_TEST_SCALES say what to test.
set -euo pipefail
SRC=$(cd "$(dirname "$0")/.." && pwd)
PART=${DOCKSTER_TEST_PART:-dock} SCALES=${DOCKSTER_TEST_SCALES:-1,1.25}
IMAGE=${DOCKSTER_TEST_IMAGE:-localhost/dockster-test:latest}
BLUR=${HOME:-/}/.local/share/gnome-shell/extensions/blur-my-shell@aunetx  # tested with the real one, if this PC has it
case ${1:-} in
host)
    mkdir -p "${2:?}"
    A11Y=/usr/share/defaults/at-spi2/accessibility.conf  # its bus too without AppArmor (below)
    exec 9< <(sed 's|<busconfig>|&<apparmor mode="disabled"/>|' $A11Y)
    exec bwrap --ro-bind / / --dev /dev --proc /proc --tmpfs /run --tmpfs /tmp --tmpfs /home --unshare-pid \
        --unshare-net --die-with-parent --ro-bind-try "$BLUR" /tmp/blur --ro-bind "$SRC" /tmp/src \
        --ro-bind-data 9 $A11Y --bind "$2" /tmp/out --chdir /tmp --clearenv --setenv PATH /usr/bin:/bin --setenv LANG en_US.UTF-8 \
        --setenv DOCKSTER_TEST_PART "$PART" --setenv DOCKSTER_TEST_SCALES "$SCALES" \
        --setenv CLUTTER_TEXT_DIRECTION "${DOCKSTER_TEST_DIRECTION:-ltr}" bash /tmp/src/tests/shell.sh inside ;;
container)
    mkdir -p "${2:?}"
    blur=(); [ ! -d "$BLUR" ] || blur=(-v "$BLUR:/tmp/blur-as-is:ro")
    src=(); for f in install.sh dockster@nicklestrange.github.io tests; do src+=(-v "$SRC/$f:/tmp/src/$f:ro"); done
    exec podman run --rm --init --network none --security-opt label=disable "${blur[@]}" \
        --tmpfs /usr/share/gnome-shell/extensions:notmpcopyup "${src[@]}" -v "$(realpath "$2"):/tmp/out" \
        -e DOCKSTER_TEST_PART="$PART" -e DOCKSTER_TEST_SCALES="$SCALES" -e CLUTTER_TEXT_DIRECTION="${DOCKSTER_TEST_DIRECTION:-ltr}" -e LANG=en_US.UTF-8 "$IMAGE" \
        bash /tmp/src/tests/shell.sh inside ;;
inside)
    if [ "$(id -u)" = 0 ]; then  # the container: as an ordinary user, and what it leaves handed back
        chmod 777 /tmp/out
        [ ! -d /tmp/blur-as-is ] || { cp -r /tmp/blur-as-is /tmp/blur; chmod -R a+rX /tmp/blur; }
        code=0; runuser -u tester -- bash "$0" inside || code=$?
        chown -R 0:0 /tmp/out; exit $code
    fi ;;
*) echo "usage: shell.sh host|container OUTDIR" >&2; exit 2 ;;
esac

export DOCKSTER_TEST_OUT=/tmp/out HOME=/tmp/home XDG_RUNTIME_DIR=/tmp/rt XDG_CURRENT_DESKTOP=GNOME GSK_RENDERER=cairo
export GSETTINGS_BACKEND=keyfile  # a plain file: Ubuntu's dconf service can't save inside the sandbox
[ ! -e /tmp/out/results.json ] || { echo "Use an empty output folder." >&2; exit 1; }
E=$HOME/.local/share/gnome-shell/extensions
mkdir -p "$E" $XDG_RUNTIME_DIR && chmod 700 $XDG_RUNTIME_DIR
cp -r /tmp/src/tests/dockster-test@nicklestrange.github.io "$E"
cp /tmp/src/tests/testapp.py "$E/dockster-test@nicklestrange.github.io/"
[ ! -d /tmp/blur ] || cp -r /tmp/blur "$E/blur-my-shell@aunetx"
export DBUS_SYSTEM_BUS_ADDRESS=unix:path=/tmp/rt/system
# The test's own buses: the usual session bus, without asking AppArmor (Ubuntu), which the sandbox can't reach.
cat > /tmp/bus.conf <<'C'
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><include>/usr/share/dbus-1/session.conf</include><apparmor mode="disabled"/></busconfig>
C
dbus-daemon --config-file=/tmp/bus.conf --address=$DBUS_SYSTEM_BUS_ADDRESS --fork
cat > /tmp/session.sh <<'S'
gsettings set org.gnome.desktop.background picture-options none
gsettings set org.gnome.desktop.background primary-color '#ffffff'
gsettings set org.gnome.desktop.background color-shading-type solid
gsettings set org.gnome.shell enabled-extensions "['dockster-test@nicklestrange.github.io']"
/tmp/src/install.sh && /tmp/src/install.sh || exit 1  # twice: installing over itself is how it updates
# All but "fresh" start from a plain dock.
[ "$DOCKSTER_TEST_PART" = fresh ] || { gjs -m /tmp/src/tests/plain.js > "$HOME/.local/share/gnome-shell/extensions/dockster@nicklestrange.github.io/schemas/plain.gschema.override" &&
  glib-compile-schemas --strict "$HOME/.local/share/gnome-shell/extensions/dockster@nicklestrange.github.io/schemas"; } || exit 1
if [ "$DOCKSTER_TEST_PART" = updates ]; then  # its releases come from a stand-in for GitHub
  python3 /tmp/src/tests/testreleases.py > /tmp/out/releases.log 2>&1 &
  sed -i 's#"https://api.github.com[^"]*"#"http://127.0.0.1:8765/latest"#; s#"url": "[^"]*"#"url": "http://127.0.0.1:8765/dockster"#' \
    "$HOME/.local/share/gnome-shell/extensions/dockster@nicklestrange.github.io/metadata.json"
fi
echo "enabled: $(gsettings get org.gnome.shell enabled-extensions)"
gnome-shell --version
case $DOCKSTER_TEST_PART in login*)  # (Ubuntu's GNOME has a setting for this too)
  gsettings set org.gnome.shell start-in-overview true 2> /dev/null || true
  [ $DOCKSTER_TEST_PART = login ] || gsettings --schemadir "$HOME/.local/share/gnome-shell/extensions/dockster@nicklestrange.github.io/schemas" \
    set org.gnome.shell.extensions.dockster skip-overview false ;;
esac
second=(); case $DOCKSTER_TEST_PART in displays|hiding-two|hiding-more|fresh) second=(--virtual-monitor 1280x1000) ;; esac
case $DOCKSTER_TEST_PART in sound|recording|alarms|pip|media|music|music-more|music-bars|music-sound) . /tmp/src/tests/sound.sh ;; esac
case $DOCKSTER_TEST_PART in apps|finding) . /tmp/src/tests/stand-ins.sh ;; esac
if [ "$DOCKSTER_TEST_PART" = startup ]; then . /tmp/src/tests/startup.sh; fi
# Old apps' own pop-ups need X11, where it is there; all else does without.
x11=(--no-x11); if [ "$DOCKSTER_TEST_PART" = popups ] && command -v Xwayland > /dev/null; then x11=(); export DOCKSTER_TEST_X11=1; fi
if [ "$DOCKSTER_TEST_PART" = grouping ]; then python3 /tmp/src/tests/testappimage.py; export DOCKSTER_DRAG="$HOME/Some_App-1.0-x86_64.AppImage"; fi
# (with where each warning comes from)
SHELL_DEBUG=backtrace-warnings gnome-shell --headless --wayland "${x11[@]}" --virtual-monitor 1600x1000 "${second[@]}" > /tmp/out/shell.log 2>&1 & S=$!
for _ in $(seq 60); do [ -S "$XDG_RUNTIME_DIR/wayland-0" ] && break; sleep 0.5; done
dbus-update-activation-environment WAYLAND_DISPLAY=wayland-0  # for Files, started when it is asked to copy
case $DOCKSTER_TEST_PART in background|progress|motion|marks|sound|keys|apps|topbar|stacks|taskbar|top|radial|solid|flyout|grouping|trim|mouse|separators|fitting|super|super-more|super-brings|super-pictures|super-widgets|super-readable|super-small|super-zoom|super-stretch|super-fitting|more-apps|super-frames|super-desktop|super-desktop-back|super-apps|super-keys|mended)  # with launchers, so that they can be pinned; and a second one
  mkdir -p ~/.local/share/applications
  for n in Test Other; do printf '[Desktop Entry]\nType=Application\nName=%s\nExec=true\nIcon=%s\n' "$n" \
    "$([ $n = Test ] && echo folder || echo user-trash)" > ~/.local/share/applications/io.github.dockster.$n.desktop; done
  WAYLAND_DISPLAY=wayland-0 python3 /tmp/src/tests/testapp.py io.github.dockster.Other "Other App" > /dev/null 2>&1 & ;;
esac
case $DOCKSTER_TEST_PART in pip|media|music|music-more|music-bars|music-sound)
  mkdir -p ~/.local/share/applications
  printf '[Desktop Entry]\nType=Application\nName=Test Video\nExec=true\nIcon=video-x-generic\n%s' "$([ "$DOCKSTER_TEST_PART" = pip ] && echo 'Categories=Network;WebBrowser;')" > ~/.local/share/applications/io.github.dockster.Video.desktop
  WAYLAND_DISPLAY=wayland-0 python3 /tmp/src/tests/testvideo.py "$(case $DOCKSTER_TEST_PART in music-bars|music-sound) echo song ;; *) echo sound ;; esac)" > /tmp/out/video.log 2>&1 & ;;
esac
WAYLAND_DISPLAY=wayland-0 python3 /tmp/src/tests/testapp.py io.github.dockster.Test "Dockster Test" > /dev/null 2>&1 &
# (no results after 30 s: the driver didn't load; shell.log says why)
for i in $(seq 500); do grep -q '"done": true' /tmp/out/results.json 2>/dev/null && break
  [ "$i" -gt 60 ] && [ ! -e /tmp/out/results.json ] && break; sleep 0.5; done
kill $S 2>/dev/null; for _ in $(seq 20); do kill -0 $S 2>/dev/null || break; sleep 0.5; done
/tmp/src/install.sh --uninstall
echo "after removing: $(gsettings get org.gnome.shell enabled-extensions) $(ls "$HOME/.local/share/gnome-shell/extensions" | tr '\n' ' ')"
S
dbus-run-session --config-file=/tmp/bus.conf -- bash /tmp/session.sh > /tmp/out/session.log 2>&1 || true
python3 /tmp/src/tests/check-run.py /tmp/out
