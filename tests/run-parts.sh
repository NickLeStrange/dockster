#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Runs parts of the test, a line each ("host PART [SCALES]", from parts.py): two at a time, each in a folder in output/.
set -uo pipefail
cd "$(dirname "$0")/.." && mkdir -p output && out=$(mktemp -d output/test.XXXX) && echo "$out" || exit 1
export out
# shellcheck disable=SC2016  # (what is in quotes is for the inner bash)
xargs -P2 -d '\n' -I{} bash -c '
    read -r where part scales <<< "{}"; dir="$out/$where-$part-${scales:-1}"
    DOCKSTER_TEST_PART=$part DOCKSTER_TEST_SCALES=${scales:-1} tests/shell.sh $where "$dir" > "$dir.log" 2>&1; code=$?
    grep -E "^FAIL|checks passed" "$dir.log" | sed "s/^/$where $part: /" || tail -5 "$dir.log"; exit $code'
