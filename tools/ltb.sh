#!/bin/sh
# 编译光点渲染器
cd "$(dirname "$0")/.." && mkdir -p out/light && g++ -std=c++17 -O3 -march=native -ffast-math -fopenmp -Wno-unused-result -o out/light/light.new src/light/main.cpp 2>&1 | grep -E "error|undefined" | head -20; [ -f out/light/light.new ] && mv out/light/light.new out/light/light && echo 编译通过
