"""把 d3-celestial（BSD-3-Clause, Copyright (c) 2015 Olaf Frohn）的星表与银河轮廓转成影片用的小数据文件。

用法：python3 tools/prepare_sky.py <d3-celestial/data 目录> film/data/sky.npz
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1].rstrip("/"), sys.argv[2]
rows = []
for f in json.load(open(src + "/stars.6.json"))["features"]:
    ra, dec = f["geometry"]["coordinates"]
    try:
        bv = float(f["properties"]["bv"])
    except (TypeError, ValueError):
        bv = 0.6
    rows.append((ra % 360, dec, f["properties"]["mag"], bv))
stars = np.array(rows, np.float32)

W, H = 1440, 720
# 外层微光：由银纬解析计算（最外圈轮廓绕天球一周，不能直接填充）
ra, dec = np.meshgrid((np.arange(W) + 0.5) / W * 2 * np.pi, np.pi / 2 - (np.arange(H) + 0.5) / H * np.pi)
ra0, dec0, l0 = np.radians([192.859, 27.128, 122.932])  # 北银极
b = np.arcsin(np.sin(dec) * np.sin(dec0) + np.cos(dec) * np.cos(dec0) * np.cos(ra - ra0))
l = l0 - np.arctan2(np.cos(dec) * np.sin(ra - ra0), np.sin(dec) * np.cos(dec0) - np.cos(dec) * np.sin(dec0) * np.cos(ra - ra0))
mw = 0.30 * np.exp(-(np.abs(np.degrees(b)) / 9.5) ** 1.25) * (0.75 + 0.35 * np.cos(l))
# 内层结构：真实的亮度轮廓
for k, f in enumerate(json.load(open(src + "/mw.json"))["features"]):
    if k == 0:
        continue
    im = np.zeros((H, W), np.uint8)
    for poly in f["geometry"]["coordinates"]:
        for ring in poly:
            a = np.array(ring)
            x = np.degrees(np.unwrap(np.radians(a[:, 0])))
            if abs(x[-1] - x[0]) > 180:
                continue
            layer = Image.new("L", (W * 3, H))
            ImageDraw.Draw(layer).polygon([((u / 360 + 1) * W, (90 - v) / 180 * H) for u, v in zip(x, a[:, 1])], fill=255)
            im = np.maximum(im, np.asarray(layer).reshape(H, 3, W).max(1))
    blur = Image.fromarray(im).filter(ImageFilter.GaussianBlur(4 + 1.5 * (4 - k)))
    print("  层", k, "覆盖 %.3f" % (im.mean() / 255))
    mw += np.asarray(blur, np.float32) / 255 * (0.10 + 0.08 * k)
mw = (np.clip(mw / mw.max(), 0, 1) * 255).astype(np.uint8)
np.savez_compressed(out, stars=stars, milkyway=mw)
print("星", stars.shape, "银河", mw.shape, mw.mean())
