#!/bin/sh
# 光点片审片：tools/lt.sh <帧号,…> <输出.jpg> [宽=960] [质量=.4] [列=2]
cd "$(dirname "$0")/.." && D=$(mktemp -d) && out/light/light still "${3:-960}" "${4:-.4}" "$1" "$D/" && ffmpeg -loglevel error -y -pattern_type glob -i "$D/*.ppm" -vf "tile=${5:-2}x$(( ($(ls "$D" | wc -l) + ${5:-2} - 1) / ${5:-2} )):padding=4" -frames:v 1 -q:v 2 "$2"; rm -r "$D"
