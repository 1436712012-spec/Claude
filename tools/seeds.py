#!/usr/bin/env python3
"""把渲染器要用的两份“种子”解到 out/light/：
  pix.bin    138 帧 268×201 的像素游戏画面（无损存于 src/light/pix.mkv，由 src/war 的像素模式生成）
  glyph.bin  十个大字各 6 万个散点，取自字幕层 out/light/text（先运行 PAGE=war OUT=out/light node tools/titles.mjs）
"""
import os, subprocess
import numpy as np
from PIL import Image

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
os.makedirs('out/light', exist_ok=True)
raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'src/light/pix.mkv', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
n = len(raw) // (268 * 201 * 3)
with open('out/light/pix.bin', 'wb') as f:
    np.array([n, 201, 268], np.int32).tofile(f); f.write(raw)
rng = np.random.default_rng(3)
with open('out/light/glyph.bin', 'wb') as f:
    for a in (170, 290, 430, 480, 628, 710, 800, 850, 910, 1000):
        ys, xs = np.where(np.asarray(Image.open(f'out/light/text/{a + 8:05d}.png'))[..., 3] > 150)
        k = rng.choice(len(xs), 60000)
        np.array([a, 60000], np.int32).tofile(f); np.stack([xs[k], ys[k]], 1).astype(np.uint16).tofile(f)
print(f'像素画面 {n} 帧，字形 10 个')
