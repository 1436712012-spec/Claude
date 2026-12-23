"""把渲染好的画面放大到 1080×1920，盖上花字，接上声音，压成 mp4。

python compose.py a|b|c 帧目录 声音.wav 输出.mp4 [只看这些秒数,逗号分隔 → 输出一张拼图]
"""
import math
import os
import random
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1080, 1920, 24
FT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"
_f, _t = {}, {}


def font(s):
    if s not in _f:
        _f[s] = ImageFont.truetype(FT, s, index=2)      # 简体
    return _f[s]


def art(s, size, fill, edge="#1b1420", k=0.13, back=None, pad=36):
    """一块花字：粗描边，可带底色块。"""
    key = (s, size, fill, edge, k, back)
    if key in _t:
        return _t[key]
    f = font(size)
    st = int(size * k)
    lines = s.split("\n")
    bb = [f.getbbox(x, stroke_width=st) for x in lines]
    lh = int(size * 1.22)
    w, h = max(b[2] - b[0] for b in bb) + pad * 2, lh * len(lines) + pad * 2
    im = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(im)
    if back:
        d.rounded_rectangle((4, 4, w - 4, h - 4), 30, fill=back)
    for i, x in enumerate(lines):
        p = (w / 2, pad + lh * (i + .5))
        if st and not back:
            d.text((p[0], p[1] + size * .06), x, font=f, fill=edge, anchor="mm", stroke_width=st, stroke_fill=edge)
        d.text(p, x, font=f, fill=fill, anchor="mm", stroke_width=0 if back else st, stroke_fill=edge)
    _t[key] = im
    return im


def back_(x, s=2.2):
    x -= 1
    return 1 + x * x * ((s + 1) * x + s)


def paste(im, a, cx, cy, sc=1.0, rot=0.0, al=1.0):
    if sc <= .02 or al <= 0:
        return
    if sc != 1.0:
        a = a.resize((max(1, int(a.width * sc)), max(1, int(a.height * sc))), Image.LANCZOS)
    if rot:
        a = a.rotate(rot, Image.BICUBIC, expand=True)
    if al < 1:
        a = a.copy()
        a.putalpha(a.getchannel("A").point(lambda v: int(v * al)))
    im.alpha_composite(a, (int(cx - a.width / 2), int(cy - a.height / 2))) if cx - a.width / 2 >= 0 and cy - a.height / 2 >= 0 else im.paste(a, (int(cx - a.width / 2), int(cy - a.height / 2)), a)


def show(im, t, t0, t1, a, cx, cy, rot=0.0, wob=0.0, inn=.14):
    if t0 <= t < t1:
        q = min(1, (t - t0 + .02) / inn)
        paste(im, a, cx, cy, .4 + .6 * back_(q), rot + wob * math.sin(t * 14))


def stamp(im, t, t0, t1, a, cx, cy, rot):
    """从大到小砸下来的印章。"""
    if t0 <= t < t1:
        q = min(1, (t - t0 + .015) / .09)
        paste(im, a, cx, cy, 1 + 1.3 * (1 - q) ** 2, rot, .35 + .65 * q)


def seal(s, size, col):
    key = ("seal", s, size, col)
    if key not in _t:
        f = font(size)
        b = f.getbbox(s)
        w, h = b[2] - b[0] + size, int(size * 1.65)
        im = Image.new("RGBA", (w, h))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((5, 5, w - 5, h - 5), 24, outline=col, width=max(8, size // 9), fill=(255, 255, 255, 235))
        d.text((w / 2, h / 2), s, font=f, fill=col, anchor="mm")
        _t[key] = im
    return _t[key]


def doodle(t):
    """第 1 次：画图软件水平的鹈鹕。线条每两帧抖一下。"""
    r = random.Random(int(t * 10))
    im = Image.new("RGBA", (W, H), "#ffffff")
    d = ImageDraw.Draw(im)

    def j(p, a=5):
        return (p[0] + r.uniform(-a, a), p[1] + r.uniform(-a, a))

    def line(ps, c="#111111", w=11):
        d.line([j(p) for p in ps], fill=c, width=w, joint="curve")

    def oval(cx, cy, rx, ry, fill=None, c="#111111", w=11):
        ps = [j((cx + rx * math.cos(a * .2618), cy + ry * math.sin(a * .2618)), 6) for a in range(25)]
        ps[-1] = ps[0]
        if fill:
            d.polygon(ps, fill=fill)
        d.line(ps + ps[1:2], fill=c, width=w, joint="curve")
    y = 14 * math.sin(t * 16)
    oval(300, 1310, 150, 135)                                     # 两个轮子一大一小
    oval(800, 1345, 105, 112)
    line([(300, 1310), (300, 1175)], w=8), line([(230, 1310), (370, 1310)], w=8)
    line([(330, 1120), (640, 1080)], "#e01b24", 13), line([(640, 1080), (720, 1235)], "#e01b24", 13)
    line([(330, 1120), (450, 1290)], "#e01b24", 13), line([(610, 1010), (760, 990)], w=12)
    oval(480, 850 + y, 215, 150, "#f4f4f4")
    line([(420, 990 + y), (370, 1100 + y), (430, 1108 + y)], "#ff8c00", 14)
    line([(540, 990 + y), (585, 1110 + y), (650, 1112 + y)], "#ff8c00", 14)
    line([(640, 780 + y), (690, 640 + y)], w=12), line([(570, 720 + y), (620, 610 + y)], w=12)
    oval(680, 575 + y, 92, 84, "#f4f4f4")
    ps = [j((755, 545 + y)), j((1015, 610 + y)), j((742, 640 + y))]
    d.polygon(ps, fill="#ffb000"), d.line(ps + ps[:2], fill="#111111", width=11, joint="curve")
    oval(665, 552 + y, 30, 30, "#ffffff", w=8), oval(712, 566 + y, 17, 17, "#111111", w=4)
    line([(270, 830 + y), (150, 760 + y), (190, 860 + y), (285, 880 + y)], w=11)
    line([(400, 800 + y), (520, 880 + y), (600, 790 + y)], w=9)
    return im


def over_a(im, t):
    y0 = 235
    if t < 4.6:
        paste(im, art("AI 必考题：\n画一只骑自行车的鹈鹕", 78, "#ffffff", k=.15), W / 2, y0)
    for a, b, s, c in ((0, .9, "第 1 次", "#ffffff"), (.9, 1.7, "第 37 次", "#ffffff"), (1.7, 2.4, "第 512 次", "#ffffff"), (2.4, 4.6, "今天", "#ffe14d")):
        show(im, t, a, b, art(s, 150, c), W / 2, 1610, wob=.6)
    for a, b in ((.5, .9), (1.32, 1.7), (2.1, 2.4)):
        stamp(im, t, a, b, seal("不及格", 130, "#e5202b"), 760, 1390, 13)
    stamp(im, t, 3.62, 4.6, seal("满分", 150, "#e5202b"), 800, 1190, 13)
    show(im, t, 6.02, 6.60, art("其实……", 120, "#ffffff"), W / 2, 1600)
    show(im, t, 6.60, 7.4, art("我会飞。", 210, "#ffe14d"), W / 2, 1600)
    show(im, t, 8.5, 9.1, art("（考生已离场）", 104, "#ffffff"), W / 2, 1610)


def over_b(im, t):
    show(im, t, -.2, 1.1, art("火锅里\n最难夹的一颗丸子", 104, "#ffffff"), W / 2, 330)
    ms = [1.38, 2.10, 2.55, 2.97, 3.35, 4.54]
    for i, a in enumerate(ms):
        b = ms[i + 1] if i + 1 < len(ms) else 5.0
        b = min(b, 1.75) if i == 0 else (3.7 if i == 4 else b)
        show(im, t, a, b, art(f"没夹住 ×{i + 1}", 128 + 9 * i, "#ffe14d" if i < 5 else "#ff6b5a"), W / 2 + (0, -60, 70, -40, 50, 0)[i], 1560, (0, 5, -5, 4, -4, 3)[i], inn=.1)
    show(im, t, 5.48, 6.45, art("夹不住～", 180, "#ffffff"), W / 2, 1580, wob=2)
    show(im, t, 8.55, 9.1, art("（忘了还有漏勺）", 100, "#ffffff"), W / 2, 1610)


def over_c(im, t):
    def card(a, b, n, s):
        show(im, t, a, b, art(f"叫醒方式 {n}", 74, "#ffffff"), W / 2, 215)
        show(im, t, a + .05, b, art(s, 150, "#ffe14d"), W / 2, 350)
    card(-.3, 1.6, "①", "一个闹钟")
    card(1.6, 3.75, "②", "190 个闹钟")
    card(3.75, 4.92, "③", "火 箭")
    show(im, t, 6.32, 7.25, art("再睡……", 120, "#ffffff"), W / 2, 1600)
    show(im, t, 7.32, 9.1, art("再睡……五分钟……", 104, "#ffffff"), W / 2, 1600)


OVER = dict(a=over_a, b=over_b, c=over_c)


def frame(which, d, i):
    t = i / FPS
    if which == "a" and t < .9 - 1e-6:
        im = doodle(t)
    else:
        im = Image.open(f"{d}/{i:04d}.png").convert("RGBA").resize((W, H), Image.LANCZOS)
    OVER[which](im, t)
    return im.convert("RGB")


if __name__ == "__main__":
    which, d, wav, out = sys.argv[1:5]
    n = 9 * FPS
    if len(sys.argv) > 5:
        fs = [frame(which, d, round(float(x) * FPS)).resize((324, 576)) for x in sys.argv[5].split(",")]
        c = min(6, len(fs))
        o = Image.new("RGB", (324 * c, 576 * ((len(fs) + c - 1) // c)))
        for i, f in enumerate(fs):
            o.paste(f, (i % c * 324, i // c * 576))
        o.save(out)
    else:
        p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                              "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k",
                              "-movflags", "+faststart", "-shortest", out], stdin=subprocess.PIPE)
        for i in range(n):
            p.stdin.write(frame(which, d, i).tobytes())
        p.stdin.close()
        p.wait()
        print(out, os.path.getsize(out) // 1000, "KB")
