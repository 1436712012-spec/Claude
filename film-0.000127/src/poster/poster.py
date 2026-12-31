#!/usr/bin/env python3
"""The poster and the covers, put together from frames of the film itself.

  film cuts.txt at 30 14.55 2640 title.ppm      the eight objects on the water
  film cuts.txt at 29 14.2  4600 wings.ppm      two histories, 0.000127 apart
  film cuts.txt at 30 33.5  4600 sky.ppm        the sky over 35N 105E, 2022-12-18 17:44 UTC
  still title 2160x3840 title_v.ppm 18 37 b0=1 b1=1.5 b2=2 b3=3 b4=4 n1=5 n2=9 n7=13 up=40      the upright title with all three sentences
  film cuts.txt at 30 33.5 2160x3840 sky_v.ppm
  poster.py <dir with the frames> <fonts dir> <out dir> [line]      each picture is made when its frames are there; line: the sentence under the title
For the ninety-second film the two title frames are made with plate=1 (the fourth sign is the dish) and the line is 再小的零头，都算数。"""
import os, sys, cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
D, FD, OUT = sys.argv[1:4]; LINE = sys.argv[4] if len(sys.argv) > 4 else '未来，是从被舍掉的那一位，开始不同的。'; Image.MAX_IMAGE_PIXELS = None
lin = lambda n: (np.asarray(Image.open(f'{D}/{n}.ppm').convert('RGB'), np.float32) / 255) ** 2.2
def font(size, w=400): f = ImageFont.truetype(f'{FD}/NotoSerifSC%5Bwght%5D.ttf', size); f.set_variation_by_axes([w]); return f
def text(A, s, cx, y, size, w=400, track=.12, a=.9, rgb=(.97, .94, .88)):
    f = font(size, w); L = [f.getlength(c) for c in s]; tr = track * size; squeeze = {'，': .55, '。': .5, '、': .55, '·': .6}
    adv = [l * squeeze.get(c, 1) + tr for c, l in zip(s, L)]; x = cx - (sum(adv) - tr) / 2; m = Image.new('L', (A.shape[1], A.shape[0])); d = ImageDraw.Draw(m)
    for c, v in zip(s, adv): d.text((x, y), c, font=f, fill=255, anchor='ls'); x += v
    m = np.asarray(m, np.float32)[..., None] / 255; A[:] = A * (1 - m * a) + np.array(rgb, np.float32) ** 2.2 * m * a
def put(A, B, cx, cy, sx, sy, gain=1., fade=None):
    """add B so that its point (sx, sy) lands on (cx, cy)"""
    x0, y0 = int(cx - sx), int(cy - sy); X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(A.shape[1], x0 + B.shape[1]), min(A.shape[0], y0 + B.shape[0]); b = B[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0] * gain
    if fade is not None: b = b * np.interp(np.arange(Y0, Y1), *fade)[:, None, None].astype(np.float32)
    A[Y0:Y1, X0:X1] += b
def scale(B, k): h, w = B.shape[:2]; return np.stack([np.asarray(Image.fromarray(B[..., c]).resize((round(w * k), round(h * k)), Image.LANCZOS)) for c in range(3)], -1).clip(0)
def thread(A, P, k=1.):
    """one thread from the storm down to the wing: the storm's two colours, then the wing's"""
    P = np.array(P, np.float64); t = np.linspace(0, 1, 6000)[:, None]; q = (1 - t) ** 3 * P[0] + 3 * (1 - t) ** 2 * t * P[1] + 3 * (1 - t) * t ** 2 * P[2] + t ** 3 * P[3]; r = np.random.default_rng(127); L = np.zeros(A.shape, np.float32)
    for n in range(7):
        w = (n - 3) * 9. * k * np.sin(np.pi * t[:, 0]) ** 1.3 * (1 + .55 * np.sin(8 * t[:, 0] + n * 1.7)); d = np.gradient(q, axis=0); nrm = np.stack([-d[:, 1], d[:, 0]], 1) / np.hypot(*d.T)[:, None]; p = q + nrm * w[:, None] + r.normal(0, .22, q.shape)
        s = np.clip((t - .30) / .5, 0, 1); c = (np.array([[1., .55, .20]]) if n % 2 else np.array([[.30, .58, 1.]])) * (1 - s) + np.array([[.16, .92, .86]]) * s
        x, y = p[:, 0], p[:, 1]; xi, yi = x.astype(int), y.astype(int); fx, fy = x - xi, y - yi; e = (.10 + .30 * t[:, 0] ** 2)[:, None] * c * np.sin(np.pi * np.clip(t * 1.04, 0, 1)) ** .5
        for dx, dy, ww in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)): np.add.at(L, (yi + dy, xi + dx), (e * ww[:, None] * .62).astype(np.float32))
    A += L; A += cv2.GaussianBlur(L, (0, 0), 9 * k) * .8
def finish(A, name, seed=506):
    H, W = A.shape[:2]; y, x = np.mgrid[0:H, 0:W].astype(np.float32); v = 1 - .28 * np.clip(np.hypot((x / W - .5) * 1.1, (y / H - .5) * 1.1) / .75, 0, 1) ** 2.2; A = A * v[..., None]
    A = 1 - np.exp(-A * 1.06 * (1 + .25 * A)); B = A.clip(0, 1) ** (1 / 2.2); r = np.random.default_rng(seed); g = r.normal(0, 1, (H, W)).astype(np.float32); g = cv2.GaussianBlur(g, (0, 0), .7) * 1.9
    B += (g * .010 * (.5 + 1.6 * B.mean(2) * (1 - B.mean(2))))[..., None] + r.uniform(-.5, .5, B.shape).astype(np.float32) / 255; im = Image.fromarray((B.clip(0, 1) * 255 + .5).astype(np.uint8)); im.save(f'{OUT}/{name}.png'); im.save(f'{OUT}/{name}.jpg', quality=93, subsampling=0); print(name, im.size)
base = lambda W, H: (np.array([.0011, .0013, .0022], np.float32) * np.interp(np.arange(H), [0, H * .5, H], [1.5, .8, .5])[:, None, None] * np.ones((1, W, 1), np.float32)).astype(np.float32)
if os.path.exists(f'{D}/title.ppm'):
    T, G, K = lin('title'), lin('wings'), lin('sky')
    # ---- upright, two by three
    W, H = 2400, 3600; A = base(W, H); put(A, K, W / 2, 0, 1960, 0, .75, ([0, 1250, 2050], [1, .8, 0])); put(A, G, W / 2, 1165, 2452, 957, 1.5)
    put(A, scale(T, .89), W / 2, 2120, 1302 * .89, 0, 1.15, ([2120, 2820, 3080], [1, 1, 0]))
    thread(A, [(1072, 1872), (1030, 2200), (600, 2230), (552, 2636)])
    text(A, '一部关于微弱关联的短片', W / 2, 190, 40, 400, .55, .62); text(A, LINE, W / 2, 3318, 70, 500, .20, .95); text(A, '《0.000127》', W / 2, 3442, 38, 450, .16, .72)
    finish(A, 'poster')
    # ---- landscape, sixteen by nine
    W, H = 2560, 1440; A = base(W, H); put(A, K, W / 2, 0, 2300, 250, .7, ([0, 700, 1000], [1, .6, 0])); put(A, scale(G, .50), W / 2, 400, 1226, 478, 1.5); put(A, scale(T, .92), W / 2, 545, 1302 * .92, 0, 1.15, ([545, 1200, 1335], [1, 1, 0]))
    thread(A, [(1217, 752), (1150, 930), (610, 640), (607, 1082)], .7); text(A, LINE, W / 2, 1380, 38, 450, .22, .85)
    finish(A, 'cover')
# ---- upright, nine by sixteen: the title of the upright film. The empty place beside the point asks, the water answers
if os.path.exists(f'{D}/title_v.ppm'):
    A, K = lin('title_v'), lin('sky_v'); H, W = A.shape[:2]; k = W / 1080; dark = np.clip(1 - cv2.GaussianBlur(A.max(2), (0, 0), 3 * k) * 60, 0, 1); y, x = np.mgrid[0:H, 0:W].astype(np.float32) / k; f = np.clip((820 - y) / 700, 0, 1); f = f * f * (3 - 2 * f) * (1 - np.exp(-((x - 540) ** 2 + (y - 480) ** 2) / 4000)); A = A + K * (dark * f)[..., None]   # without the star that the butterfly becomes: here it is still a butterfly
    for c, (col, x) in enumerate((('所有的事', 872), ('都有关联吗', 760))):
        for j, ch in enumerate(col): text(A, ch, x * k, (288 + j * 53) * k, round(44 * k), 540, 0, .95)   # a profile grid cuts 240 px off the top
    finish(A, 'cover_v')
