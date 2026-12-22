#!/bin/sh
# 打包新片并做一次语法检查
cd "$(dirname "$0")/.." && node tools/build.mjs war && node -e "const h=require('fs').readFileSync('dist/war.html','utf8');new Function(h.slice(h.lastIndexOf('<script>')+8,h.lastIndexOf('</script>')));console.log('语法通过')"
