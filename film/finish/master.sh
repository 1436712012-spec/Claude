#!/bin/bash
# Renders the whole film once into a high-quality intermediate that every cut is made from.
#   master.sh 1080x1920 build/master_v.mkv      master.sh 3840x2160 build/master_h.mkv
# Long renders survive interruption: the film is shot in reels, finished reels are kept, and the last step joins them.
set -e; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; SIZE=$1; OUT=$2; FPS=30; TOTAL=2370; REEL=${REEL:-237}; DIR="${OUT%.mkv}.reels"; mkdir -p "$DIR"; export TONGCHEN_BAKE="${TONGCHEN_BAKE:-$ROOT/build/bake}"
for ((a = 0; a < TOTAL; a += REEL)); do
  b=$((a + REEL < TOTAL ? a + REEL : TOTAL)); f=$(printf "%s/%04d.mkv" "$DIR" $a); [ -s "$f" ] && continue
  "${TONGCHEN:-$ROOT/build/tongchen}" --size "$SIZE" --fps $FPS --frames $a:$b --raw - 2> "${f%.mkv}.log" | ffmpeg -hide_banner -loglevel error -y -f rawvideo -pix_fmt rgb48le -s "$SIZE" -r $FPS -i - \
    -vf "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv444p10le" -c:v libx264 -preset veryfast -crf 9 -g 15 -colorspace bt709 -color_primaries bt709 -color_trc bt709 "$f.part.mkv"
  mv "$f.part.mkv" "$f"
done
for f in "$DIR"/[0-9]*.mkv; do case "$f" in *.part.mkv) ;; *) echo "file '$f'";; esac; done > "$DIR/list.txt"
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$DIR/list.txt" -c copy "$OUT"; ffprobe -v error -select_streams v -count_packets -show_entries stream=nb_read_packets,width,height -of csv=p=0 "$OUT"
