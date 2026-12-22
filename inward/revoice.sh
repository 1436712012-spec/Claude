#!/bin/bash
# Lays a new mix under a finished cut without touching the picture: revoice.sh FILM.mp4 SCORE.wav START_SECONDS
set -e; F=$1; T=$3; O="${F%.mp4}.tmp.mp4"
if [ "$T" = 0 ]; then A="[1:a]anull[a]"; else A="[1:a]asplit[p][q];[p]atrim=start=$T,asetpts=PTS-STARTPTS[x];[q]atrim=end=$T,asetpts=PTS-STARTPTS[y];[x][y]concat=n=2:v=0:a=1[a]"; fi
ffmpeg -y -v error -i "$F" -i "$2" -filter_complex "$A" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 320k -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart "$O" && mv "$O" "$F"
