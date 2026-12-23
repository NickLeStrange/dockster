#!/bin/bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Joins the pictures of tests/record.sh into a GIF; each stays for as long as it was on the screen. Needs ffmpeg, so
# `just gifs` runs it in the test image. join-gif.sh PICTURES GIF
set -euo pipefail
cd "$1"
shopt -s nullglob
previous=
for file in [0-9]*.png; do
    ms=$((10#${file%.png}))
    [ -z "$previous" ] || printf "duration %d.%03d\n" $(((ms - at) / 1000)) $(((ms - at) % 1000))
    printf "file '%s'\n" "$file"; previous=$file; at=$ms
done > list.txt
printf "duration 1.2\nfile '%s'\n" "$previous" >> list.txt  # a rest before it starts again
ffmpeg -v error -y -f concat -safe 0 -i list.txt -vf "fps=${FPS:-15},split[a][b];[a]palettegen=max_colors=200:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" "$2"
