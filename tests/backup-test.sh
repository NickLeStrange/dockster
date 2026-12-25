#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
#
# Runs backup-test.js with a home folder and settings of its own.
set -euo pipefail
here=$(dirname "$(realpath "$0")"); home=$(mktemp -d); trap 'rm -rf "$home"' EXIT
mkdir "$home/schemas"
cp "$here"/../dockster@nicklestrange.github.io/schemas/*.xml "$home/schemas"
cp /usr/share/glib-2.0/schemas/org.gnome.{shell,desktop.interface,desktop.a11y,desktop.enums}*.xml "$home/schemas"
gjs -m "$here/plain.js" > "$home/schemas/plain.gschema.override"
glib-compile-schemas "$home/schemas" 2>/dev/null
HOME=$home XDG_DATA_HOME=$home/data TMPDIR=$home GSETTINGS_SCHEMA_DIR=$home/schemas GSETTINGS_BACKEND=memory gjs -m "$here/backup-test.js"
