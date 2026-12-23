#!/bin/bash
# reel.sh DIR SIZE SET [PROCS] [extra fly.py options]   fly the whole road, one second to a file, several seconds at a time; run it again and it goes on where it stopped
cd "$(dirname "$0")"; D=$1; S=$2; SET=$3; J=${4:-4}; shift 4; export D S SET X="$*"; mkdir -p "$D"; T=$(python3 -c "import route; print(route.Route().dur)")
one(){ f=$(printf "$D/%03d.mkv" $1); [ -s "$f" ] && exit 0; b=$(python3 -c "print(min($1+1,$T))"); LP_NUM_THREADS=${LP:-1} nice -n 6 python3 fly.py film "$D/.part_$1.mkv" --size $S --set $SET --from $1 --to $b $X 2>&1 | grep -i "error" ; mv "$D/.part_$1.mkv" "$f"; }; export -f one; export T
seq ${FROM:-0} ${TO:-$(python3 -c "import math; print(math.ceil($T)-1)")} | xargs -P $J -I{} bash -c 'one {}'
for f in "$D"/[0-9]*.mkv; do echo "file '$(basename $f)'"; done > "$D/list.txt"; ffmpeg -y -v error -f concat -safe 0 -i "$D/list.txt" -c copy "$D/film.mkv"; ffprobe -v error -count_packets -show_entries stream=nb_read_packets,width,height -of csv=p=0 "$D/film.mkv"
