#!/bin/bash
# A light copy of a finished film with an exact size: light.sh IN.mp4 OUT.mp4 WIDTH MEGABYTES
set -e; IN=$1; OUT=$2; W=$3; MB=$4; T=$(mktemp -d); D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN"); V=$(python3 -c "print(int($MB * 8e6 / $D - 200e3))")
F="scale=$W:-2:flags=lanczos,hqdn3d=1.2:1:2:2,format=yuv420p"; C=(-c:v libx264 -preset slow -b:v $V -maxrate $((V * 2)) -bufsize $((V * 3)) -g 90 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -passlogfile "$T/p")
ffmpeg -y -v error -i "$IN" -vf "$F" "${C[@]}" -pass 1 -an -f null - && ffmpeg -y -v error -i "$IN" -vf "$F" "${C[@]}" -pass 2 -c:a aac -b:a 192k -movflags +faststart "$T/o.mp4" && mv "$T/o.mp4" "$OUT"; rm -r "$T"
