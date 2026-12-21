"""封面：python3 cover.py 输出目录 [方案]。直接用影片引擎在指定尺寸渲染，再把字写进星球或太阳里。"""
import os
import sys

import numpy as np
from PIL import Image

import show as SH

BOLD = ("/usr/share/fonts/truetype/lxgw-wenkai/LXGWWenKai-Bold.ttf", 0)


def fat(E, s, size, x, y, col, op=1.0, weight=0, sp=0.02, align="c"):
    """加粗的手写字：把字形向外扩一圈，缩成小图也读得清。"""
    from scipy.ndimage import grey_dilation
    w = SH.text_w(s, "kaib", size, size * sp)
    x = x - w / 2 if align == "c" else x
    for ch in s:
        a, tm, adv, pad, base = SH.glyph(ch, "kaib", size)
        if weight:
            m = weight + 1
            a = np.pad(a, m)
            yy, xx = np.mgrid[-weight:weight + 1, -weight:weight + 1]
            a = np.ascontiguousarray(grey_dilation(a, footprint=xx * xx + yy * yy <= weight * weight + 0.5).astype(np.float32))
            tm = np.ascontiguousarray(np.pad(tm, m).astype(np.float32))
            pad, base = pad + m, base + m
        E.glyph(a, tm, round(x - pad), round(y - base), 1.0, op, col, 0.0)
        x += adv + size * sp


def frame(W, H, t, ring, draw, ss=1):
    F = SH.Film(W, H)
    s = F.V.k0
    F.V.ring = tuple(q * s for q in ring)
    F.V.last = np.array(F.V.last)
    F.titles.draw = lambda E, tt: draw(E, F.V.ring[0], F.V.ring[1], s, F)
    return F.render(t)


WHITE = tuple(SH.lin("#FFF6E4", 1.35))
GOLD = tuple(SH.lin("#FFCB82", 1.35))
INK = tuple(SH.lin("#3E1C10", 0.45))


def night(k=1.0, hook=None):
    def f(E, x, y, s, F):
        E.shade(x, y - 6 * s * k, 330 * s * k, 250 * s * k, 0.80)
        fat(E, "最长的", int(178 * s * k), x, y - 18 * s * k, WHITE, weight=int(3 * s * k))
        fat(E, "一夜", int(178 * s * k), x, y + 166 * s * k, WHITE, weight=int(3 * s * k))
        if hook:
            hook(E, s, F)
    return f


def dawn(k=1.0, hook=None):
    def f(E, x, y, s, F):
        fat(E, "最长的", int(184 * s * k), x, y - 14 * s * k, INK, weight=int(3 * s * k))
        fat(E, "一夜", int(184 * s * k), x, y + 176 * s * k, INK, weight=int(3 * s * k))
        if hook:
            hook(E, s, F)
    return f


def top(lines, size, y0, col=WHITE, x=None, align="c"):
    def f(E, s, F):
        y = y0 * s
        for ln in lines:
            fat(E, ln, int(size * s), F.W / 2 if x is None else x * s, y, col, weight=int(2 * s), align=align, sp=0.05)
            y += size * 1.28 * s
    return f


def badge(col1, col2):
    """左上角标：落在 16:9 裁切线以内。"""
    def f(E, s, F):
        fat(E, "Opus 5.6", int(80 * s), 44 * s, 236 * s, col1, weight=int(2 * s), align="l", sp=0.0)
        fat(E, "一根线画完", int(64 * s), 46 * s, 326 * s, col2, weight=int(1.5 * s), align="l", sp=0.05)
    return f


PLANS = {
    # 名字: (宽, 高, 时刻, 星球位置(以 1080 为短边), 画字)
    "bili-4x3-night": (1600, 1200, 57.67, (756, 556, 106.0), night(1.12, badge(GOLD, WHITE))),
    "bili-4x3-dawn": (1600, 1200, 60.5, (756, 556, 106.0), dawn(1.12, badge(INK, INK))),
    "shu-3x4-night": (1080, 1440, 57.67, (540, 830, 104.0), night(1.06, top(["AI 只用一根线", "画完了今晚"], 104, 150))),
    "shu-3x4-dawn": (1080, 1440, 60.5, (540, 830, 104.0), dawn(1.06, top(["AI 只用一根线", "画完了今晚"], 104, 150, INK))),
}

if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for n in sys.argv[2:] or PLANS:
        Image.fromarray(frame(*PLANS[n])).save(os.path.join(out, n + ".png"))
        print(n)
