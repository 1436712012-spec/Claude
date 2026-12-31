#!/bin/bash
# From whatever is on the shelf to the finished files, in one line that can be started again at any time:
#   negatives that are still queued -> prints -> H.264 and AV1 -> checks -> pieces and loops for the projection page
# A step is skipped when its result is newer than everything it is made from. Progress on stdout, details in $RENDER/log.
#   RENDER=... sh tools/finish.sh
set -u; cd "$(dirname "$0")/.."; : "${RENDER:?set RENDER to the work folder}"; export RENDER LP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
R=$RENDER; O=$R/out; L=$R/log; mkdir -p "$O" "$L"
say() { echo "$(date -u +%T) $*"; }
left() { ls "$R"/queue/*.job "$R"/queue/*.run 2>/dev/null | wc -l; }
stop() { say "$1"; tail -n 3 "$2" 2>/dev/null; exit 1; }

if [ "$(left)" -gt 0 ]; then
  say "negatives: $(left) pieces"; rm -f "$R/queue/STOP"; python tools/farm.py run 4 > "$L/farm.log" 2>&1 & F=$!
  while [ "$(left)" -gt 0 ] && kill -0 $F 2>/dev/null; do sleep 5; done
  touch "$R/queue/STOP"; wait $F; rm -f "$R/queue/STOP"
fi
[ "$(left)" = 0 ] && ! ls "$R"/queue/*.fail >/dev/null 2>&1 || stop "negatives are not complete" "$L/farm.log"

say "prints"; python tools/master.py print > "$L/print.log" 2>&1 || stop "prints failed" "$L/print.log"

newest=$(find "$R/print" "$R/web" "$R/mix.wav" -type f -printf '%T@\n' | sort -n | tail -n 1)
for k in h a; do
  case $k in h) f=$O/three_h264.mp4;; a) f=$O/three_av1.mp4;; esac
  if [ -f "$f.ok" ] && [ "$(echo "$(stat -c %.Y "$f") > $newest" | bc)" = 1 ]; then continue; fi       # one after the other: both want the whole machine
  rm -f "$f.ok"; say "encode $k"; python tools/master.py encode $k > "$L/encode_$k.log" 2>&1 && touch "$f.ok" || stop "encode $k failed" "$L/encode_$k.log"
done

say "checks"; for f in three_h264 three_av1; do python tools/master.py check "$O/$f.mp4" > "$L/check_$f.log" 2>&1 || stop "check of $f failed" "$L/check_$f.log"; cat "$L/check_$f.log"; done
say "pieces and loops"; { python tools/master.py split "$O/three_h264.mp4" "$O/film" h && python tools/master.py split "$O/three_av1.mp4" "$O/film" a && python tools/master.py clips "$O/three_h264.mp4" "$O/clip"; } > "$L/split.log" 2>&1 || stop "split failed" "$L/split.log"
say "all done: $O"
