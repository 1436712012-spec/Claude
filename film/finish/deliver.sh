#!/bin/bash
# Makes every delivery file from the two masters. Cuts are encoded side by side; finished files are kept.
#   deliver.sh v|h SCORE.wav OUTDIR
set -e; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; eval "$("$ROOT/film/finish/fonts.sh")"; export PYTHONPATH="$ROOT/film/finish"; WAV=$2; OUT=$3; mkdir -p "$OUT"
one() { [ -s "$2" ] && return; python3 "$ROOT/film/finish/finish.py" "$1" "$WAV" "$OUT/.part_$(basename "$2")" "${@:3}" 2> "$OUT/.$(basename "$2" .mp4).log" && mv "$OUT/.part_$(basename "$2")" "$2"; }
if [ "$1" = v ]; then
  one "$ROOT/build/master_v.mkv" "$OUT/tongchen_A_9x16.mp4" --cut A & one "$ROOT/build/master_v.mkv" "$OUT/tongchen_B_9x16.mp4" --cut B & one "$ROOT/build/master_v.mkv" "$OUT/tongchen_C_9x16.mp4" --cut C & wait
else
  one "$ROOT/build/master_h.mkv" "$OUT/tongchen_A_16x9_4K.mp4" --cut A --crf 17 --maxrate 80M
fi
