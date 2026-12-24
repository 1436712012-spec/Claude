#!/bin/bash
# look.sh "ROOM:z,z ROOM:z,z" [width] [samples]   quick looks at several rooms, side by side in time
cd "$(dirname "$0")"; P=${BL:-/tmp/claude-0/s/533012288091/scratchpad/bl/bin/python}; n=$(echo $1 | wc -w); th=$(( n > 1 ? 2 : 4 ))
for q in $1; do timeout ${LIMIT:-110} $P plates.py ${q%%:*} look --w ${2:-216} --spp ${3:-12} --z ${q##*:} --threads $th 2>&1 | grep -v "Fra:\|Warn\|WARN\|^$\|cycles  \|Saved\|use_nodes\|^  *[a-z].*;" | tail -9 & done; wait
