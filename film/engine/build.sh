#!/bin/sh
# Builds the renderer for the machine it runs on (needs AVX-512).
cd "$(dirname "$0")" && mkdir -p ../../build && exec g++ -std=c++17 -O3 -march=native -mprefer-vector-width=512 -ffast-math -fopenmp -w main.cpp -o "${1:-../../build/tongchen}"
