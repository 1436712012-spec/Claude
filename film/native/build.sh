#!/bin/sh
# Builds the two native libraries next to their sources.
cd "$(dirname "$0")" && for f in post light; do gcc -O3 -march=native -ffast-math -shared -fPIC -fopenmp -Wl,-z,nodelete -o lib$f.so $f.c -lm || exit 1; done
