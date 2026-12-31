#!/bin/sh
# Builds the native libraries next to their sources.
cd "$(dirname "$0")" && for f in post light gallery; do gcc -O3 -march=native -ffast-math -shared -fPIC -fopenmp -Wl,-z,nodelete -o lib$f.so $f.c -lm || exit 1; done
