#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Installs Dockster for the current user (no root), or updates it. Settings are kept.
#   ./install.sh              install it and turn it on; or update it, leaving it on or off as it is
#   ./install.sh --uninstall  turn it off and remove it
set -euo pipefail
UUID=dockster@nicklestrange.github.io
SRC=$(cd "$(dirname "$0")" && pwd)/$UUID
EXTENSIONS=${XDG_DATA_HOME:-${HOME:?}/.local/share}/gnome-shell/extensions

[ "$(id -u)" != 0 ] || { echo "Run this as yourself, not as root." >&2; exit 1; }
for tool in gnome-shell gsettings gjs glib-compile-schemas; do
    command -v "$tool" >/dev/null || { echo "Needs $tool (glib-compile-schemas: libglib2.0-bin on Debian/Ubuntu, glib2-devel on Fedora)." >&2; exit 1; }
done

# set_enabled UUID true|false: adds it to GNOME's list of enabled extensions, or takes it off.
# (gnome-extensions enable doesn't know an extension installed since the shell started.)
set_enabled() {
    gjs -c "
        const s = new imports.gi.Gio.Settings({schema_id: 'org.gnome.shell'});
        const set = (key, on) => s.set_strv(key, [...s.get_strv(key).filter(u => u !== '$1'), ...(on ? ['$1'] : [])]);
        set('enabled-extensions', $2);
        set('disabled-extensions', false);
        imports.gi.Gio.Settings.sync();"
}

if [ "${1:-}" = --uninstall ]; then
    set_enabled "$UUID" false
    rm -rf "${EXTENSIONS:?}/${UUID:?}"
    echo "Dockster is removed."
    exit 0
fi

if [ -e "/usr/share/gnome-shell/extensions/$UUID" ]; then
    echo "Dockster is already installed for everyone on this PC. Nothing to install." >&2
    exit 1
fi
version=$(gnome-shell --version | grep -oE '[0-9]+' | head -1)
if ! grep '"shell-version"' "$SRC/metadata.json" | grep -q "\"$version\""; then
    echo "This is GNOME $version; Dockster supports: $(grep '"shell-version"' "$SRC/metadata.json" | grep -oE '[0-9]+' | tr '\n' ' ')" >&2
    exit 1
fi

glib-compile-schemas --strict --dry-run "$SRC/schemas"
mkdir -p "$EXTENSIONS"
[ -d "$EXTENSIONS/$UUID" ] && updating=1 || updating=
rm -rf "${EXTENSIONS:?}/${UUID:?}"
cp -r "$SRC" "$EXTENSIONS/$UUID"
glib-compile-schemas "$EXTENSIONS/$UUID/schemas"
if [ -n "$updating" ]; then
    echo "Dockster is updated. Log out and back in to use the new version."
    gsettings get org.gnome.shell enabled-extensions | grep -q "$UUID" ||
        echo "It is turned off. To turn it on:  gnome-extensions enable $UUID"
else
    set_enabled "$UUID" true
    echo "Dockster is installed. Log out and back in to start it."
fi

gnome-extensions list --enabled 2>/dev/null | grep -E '(^|-)(dock|panel)@' | while read -r other; do
    echo "Another dock seems to be on too. To turn it off:  gnome-extensions disable $other"
done || true
