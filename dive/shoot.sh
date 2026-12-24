#!/bin/bash
# shoot.sh   photograph every room named in build/dive/queue, one after another, as long as the queue has names in it; a line is ROOM [SAMPLES [WIDTH]]
cd "$(dirname "$0")"; P=${BL:-/tmp/claude-0/s/533012288091/scratchpad/bl/bin/python}; Q=../build/dive/queue; TH=${1:-2}; idle=0
while [ $idle -lt ${WAIT:-90} ]; do read -r k spp w < <(head -1 $Q 2>/dev/null); if [ -z "$k" ]; then sleep 10; idle=$((idle+1)); continue; fi
  idle=0; sed -i 1d $Q; TH=$(cat ../build/dive/threads 2>/dev/null || echo $TH); nice -n 12 $P plates.py $k shoot --w ${w:-${SIZE:-1440}} --spp ${spp:-${SPP:-16}} --threads $TH 2>&1 | grep --line-buffered "^room\|rror"; done; echo "queue empty"
