#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Records a scene for the README (tests/dockster-demo@…) in a headless GNOME Shell of its own, sandboxed as in shell.sh.
#   record.sh SCENE OUTDIR   leaves a picture for each moment in OUTDIR, named by its time in ms; `just gifs` joins them
set -euo pipefail
SRC=$(cd "$(dirname "$0")/.." && pwd)
UUIDS="'dockster-demo@nicklestrange.github.io'"
if [ "$1" != inside ]; then
    mkdir -p "$2"; rm -f "$2"/*.png "$2/done"  # of an earlier time
    A11Y=/usr/share/defaults/at-spi2/accessibility.conf
    exec 9< <(sed 's|<busconfig>|&<apparmor mode="disabled"/>|' $A11Y)
    TOP=()  # all of this PC but its drives and the user's files, which a file manager would show
    for dir in /*; do
        case $dir in /dev|/proc|/run|/tmp|/home|/media|/mnt) continue ;; esac
        if [ -L "$dir" ]; then TOP+=(--symlink "$(readlink "$dir")" "$dir"); else TOP+=(--ro-bind-try "$dir" "$dir"); fi
    done
    BLUR=()  # the real Blur my Shell, for its own scene, if this PC has it
    [ "$1" != blur ] || BLUR=(--ro-bind-try "$HOME/.local/share/gnome-shell/extensions/blur-my-shell@aunetx" /tmp/blur)
    exec bwrap "${TOP[@]}" --dev /dev --proc /proc --tmpfs /run --tmpfs /tmp --tmpfs /home --unshare-pid --unshare-net \
        --die-with-parent --ro-bind "$SRC" /tmp/src "${BLUR[@]}" --ro-bind-data 9 $A11Y --bind "$2" /tmp/out --chdir /tmp --clearenv \
        --setenv PATH /usr/bin:/bin --setenv LANG en_GB.UTF-8 --setenv DOCKSTER_SCENE "$1" bash /tmp/src/tests/record.sh inside
fi

export HOME=/tmp/home XDG_RUNTIME_DIR=/tmp/rt XDG_CURRENT_DESKTOP=GNOME GSK_RENDERER=cairo GSETTINGS_BACKEND=keyfile
export XDG_DATA_DIRS=/usr/share DBUS_SYSTEM_BUS_ADDRESS=unix:path=/tmp/rt/system
E=$HOME/.local/share/gnome-shell/extensions
mkdir -p "$E" $XDG_RUNTIME_DIR ~/.local/share/applications ~/.config/gtk-3.0; chmod 700 $XDG_RUNTIME_DIR
cp -r /tmp/src/tests/dockster-demo@nicklestrange.github.io "$E"
[ ! -d /tmp/blur ] || cp -r /tmp/blur "$E/blur-my-shell@aunetx"
python3 /tmp/src/tests/demo-props.py "$HOME"
[ ! -e /snap/firefox/current/usr/lib/firefox/firefox ] || printf '%s\n' '[Desktop Entry]' Type=Application Name=Firefox \
    'Exec=/snap/firefox/current/usr/lib/firefox/firefox --no-remote --profile /tmp/firefox %U' Categories=WebBrowser\; \
    Icon=/snap/firefox/current/default256.png StartupWMClass=firefox > ~/.local/share/applications/firefox.desktop
case $DOCKSTER_SCENE in startkeys|startmenu|resize|top) for f in /usr/share/applications/*.desktop; do  # not all that this PC has
    case $f in *Nautilus*|*TextEditor*|*Calculator*|*Calendar*|*clocks*|*Loupe*|*Rhythmbox*|*Settings.desktop|*Characters*|*DiskUtility*|*SystemMonitor*|*Snapshot*|*Papers*|*Logs*|*font-viewer*) ;;
    *) printf '[Desktop Entry]\nType=Application\nName=-\nExec=true\nNoDisplay=true\n' > ~/.local/share/applications/"${f##*/}" ;; esac
done ;; esac
case $DOCKSTER_SCENE in
pip|playpause|nowplaying|pinned) printf '%s\n' '[Desktop Entry]' Type=Application Name=Videos "Exec=python3 /tmp/src/tests/testvideo.py $([ "$DOCKSTER_SCENE" = pinned ] && echo song || echo sound) Videos" \
    Icon="$(ls /usr/share/icons/Yaru/48x48@2x/apps/org.gnome.Totem.png 2>/dev/null || echo video-display)" > ~/.local/share/applications/io.github.dockster.Video.desktop ;;
together) printf '%s\n' '[Desktop Entry]' Type=Application Name='Extension Manager' 'Exec=python3 /tmp/src/tests/testapp.py io.github.dockster.Manager "Extension Manager"' \
    Icon=org.gnome.Extensions > ~/.local/share/applications/io.github.dockster.Manager.desktop ;;
appimage) python3 /tmp/src/tests/testappimage.py "$HOME/Downloads/Paint_Box-2.1-x86_64.AppImage" "Paint Box" ;;
esac
mkdir /tmp/firefox; echo 'user_pref("browser.startup.homepage_override.mstone", "ignore"); user_pref("datareporting.policy.firstRunURL", ""); user_pref("browser.aboutwelcome.enabled", false); user_pref("termsofuse.bypassNotification", true); user_pref("datareporting.policy.dataSubmissionPolicyBypassNotification", true);' > /tmp/firefox/user.js
cat > /tmp/bus.conf <<'C'
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><include>/usr/share/dbus-1/session.conf</include><apparmor mode="disabled"/></busconfig>
C
dbus-daemon --config-file=/tmp/bus.conf --address=$DBUS_SYSTEM_BUS_ADDRESS --fork
cat > /tmp/session.sh <<S
gsettings set org.gnome.desktop.background picture-uri "file://$HOME/wallpaper.png"
gsettings set org.gnome.desktop.background picture-uri-dark "file://$HOME/wallpaper.png"
gsettings set org.gnome.desktop.interface color-scheme prefer-dark
gsettings set org.gnome.desktop.interface enable-hot-corners false
gsettings set org.gnome.shell welcome-dialog-last-shown-version 99
gsettings set org.gnome.shell enabled-extensions "[$UUIDS]"
/tmp/src/install.sh
E="\$HOME/.local/share/gnome-shell/extensions/dockster@nicklestrange.github.io/schemas"
[ $DOCKSTER_SCENE = fresh ] || { gjs -m /tmp/src/tests/plain.js > "\$E/plain.gschema.override" && glib-compile-schemas "\$E"; } # from a plain dock
dbus-update-activation-environment --all
export WAYLAND_DISPLAY=wayland-0; dbus-update-activation-environment WAYLAND_DISPLAY; unset WAYLAND_DISPLAY
case $DOCKSTER_SCENE in mute|volume|wheel|alarm|stopwatch|pip|playpause|nowplaying|pinned) . /tmp/src/tests/sound.sh ;; esac
gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800 > /tmp/out/shell.log 2>&1 & S=\$!
for _ in \$(seq 240); do [ -e /tmp/out/done ] && break; sleep 0.5; done
kill \$S
S
dbus-run-session --config-file=/tmp/bus.conf -- bash /tmp/session.sh > /tmp/out/session.log 2>&1 || true
