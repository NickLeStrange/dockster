#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
#
# Runs super-pictures-test.js with a home folder of its own.
set -euo pipefail
here=$(dirname "$(realpath "$0")"); home=$(mktemp -d); trap 'rm -rf "$home"' EXIT
HOME=$home XDG_DATA_HOME=$home/data XDG_CACHE_HOME=$home/cache TMPDIR=$home gjs -m "$here/super-pictures-test.js"
