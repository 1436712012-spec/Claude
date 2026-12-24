"""Everything in the rooms that has writing on it, drawn once into one sheet: atlas.png (2048 x 2048)."""
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); G = os.environ.get("FONT_ROOT", HERE + "/../build/fonts/node_modules/@expo-google-fonts"); N = 2048
def find(pkg, key): return next(os.path.join(d, f) for d, _, fs in os.walk(f"{G}/{pkg}") for f in sorted(fs) if f.endswith(".ttf") and key in f)
BRUSH, HAND, ROUND, BLOCK, SONG = find("ma-shan-zheng", "Regular"), find("long-cang", "Regular"), find("zcool-kuaile", "Regular"), find("zcool-qingke-huangyou", "Regular"), find("noto-serif-sc", "700Bold" if os.path.isdir(G + "/noto-serif-sc/700Bold") else "500Medium"); SANS = find("noto-sans-sc", "700Bold"); F = lambda p, s: ImageFont.truetype(p, s)
rnd = random.Random(7); nrs = np.random.default_rng(7); sheet = Image.new("RGB", (N, N), (20, 20, 20))
box = lambda r: tuple(int(round(v * N)) for v in (r[0], r[1], r[0] + r[2], r[1] + r[3]))
def put(im, r): b = box(r); sheet.paste(im.resize((b[2] - b[0], b[3] - b[1]), Image.LANCZOS), b[:2])
def noise(w, h, s): a = nrs.random((max(2, h // s), max(2, w // s))).astype("f4"); return np.asarray(Image.fromarray((a * 255).astype("u1")).resize((w, h), Image.BICUBIC), "f4") / 255


def chalk(im, draw, colour, rough=.42):
    """Whatever draw() paints in white is laid down as chalk: broken by the grain of the board."""
    m = Image.new("L", im.size, 0); draw(ImageDraw.Draw(m)); a = np.asarray(m.filter(ImageFilter.GaussianBlur(.8)), "f4") / 255; h, w = a.shape; g = .55 * noise(w, h, 2) + .45 * nrs.random((h, w)); a = a * np.clip((g - rough + .30) * 2.6, 0, 1) + .10 * np.asarray(m.filter(ImageFilter.GaussianBlur(9)), "f4") / 255
    b = np.asarray(im, "f4"); return Image.fromarray(np.clip(b + a[..., None] * (np.array(colour, "f4") - b) * .92, 0, 255).astype("u1"))
def wob(pts, k=2.0): return [(x + rnd.uniform(-k, k), y + rnd.uniform(-k, k)) for x, y in pts]
def ring(cx, cy, rx, ry, a0=0, a1=360, n=48): return wob([(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)], 1.6)


def blackboard():
    w, h = 2048, 860; n = noise(w, h, 90) * .6 + noise(w, h, 14) * .4; im = Image.fromarray(np.clip(np.array([24, 62, 50], "f4") * (.75 + .55 * n)[..., None] + 14 * noise(w, h, 40)[..., None], 0, 255).astype("u1")); W, Y, P, B, O = (238, 238, 226), (250, 214, 96), (244, 150, 170), (140, 200, 236), (250, 166, 84); L = lambda d, p, k=7: d.line(p, fill=255, width=k, joint="curve")
    im = chalk(im, lambda d: d.text((w / 2, 128), "放 学 以 后", font=F(BRUSH, 190), fill=255, anchor="mm"), Y, .34); im = chalk(im, lambda d: [L(d, wob([(250 + i * 60, 250 + 12 * math.sin(i * 1.3)) for i in range(27)], 3), 8)], P)
    im = chalk(im, lambda d: [d.text((112, 300), "今日值日", font=F(ROUND, 78), fill=255), d.text((120, 420), "张小满", font=F(HAND, 92), fill=255), d.text((120, 520), "李  念", font=F(HAND, 92), fill=255), d.text((120, 620), "你", font=F(HAND, 104), fill=255), L(d, wob([(100, 470), (400, 474)]), 7), L(d, wob([(100, 572), (400, 566)]), 7)], W)
    im = chalk(im, lambda d: [d.text((1500, 300), "距离醒来", font=F(ROUND, 92), fill=255), d.text((1500, 408), "还有", font=F(ROUND, 92), fill=255), d.text((1815, 640), "天", font=F(ROUND, 110), fill=255)], W); im = chalk(im, lambda d: L(d, wob([(1640 + 128 * math.sin(t / 60 * math.tau) , 620 + 74 * math.sin(2 * t / 60 * math.tau)) for t in range(61)], 1.5), 20), P, .30)
    im = chalk(im, lambda d: [L(d, ring(760, 420, 74, 70)), L(d, ring(740, 560, 150, 92, -40, 250)), L(d, wob([(828, 415), (884, 436), (826, 456)])), d.ellipse((772, 396, 792, 420), fill=255), L(d, ring(640, 560, 60, 60, 150, 270))], Y); im = chalk(im, lambda d: [L(d, wob([(560 + 24 * i, 664 + 10 * math.sin(i * 1.6)) for i in range(18)])), L(d, wob([(600 + 24 * i, 696 + 10 * math.sin(i * 1.6 + 1)) for i in range(14)]))], B)
    im = chalk(im, lambda d: [L(d, ring(1120, 420, 92, 92)), L(d, ring(1120, 424, 58, 26, 0, 180)), *[L(d, wob([(1120 + 58 * math.cos(a), 424 + 26 * math.sin(a)), (1120 + 76 * math.cos(a), 424 + 50 * math.sin(a))], 1), 5) for a in (.5, 1.05, 1.57, 2.1, 2.64)]], W); im = chalk(im, lambda d: [L(d, ring(1300, 620, 96, 88, -60, 240)), L(d, wob([(1246, 540), (1356, 540)])), L(d, wob([(1212, 594), (1240, 602), (1272, 590), (1304, 602), (1338, 590), (1386, 600)]))], B); im = chalk(im, lambda d: [L(d, ring(1296, 646, 36, 20)), L(d, wob([(1260, 646), (1232, 628), (1234, 664), (1260, 646)]))], O)
    im = chalk(im, lambda d: d.text((1040, 742), "有人喊你名字，别答应", font=F(HAND, 74), fill=255, anchor="mm"), P, .46); d = ImageDraw.Draw(im); [d.rectangle((i, i, w - 1 - i, h - 1 - i), outline=(120 - i, 76 - i, 40 - i // 2)) for i in range(30)]; return im.filter(ImageFilter.GaussianBlur(.6))


def calendar():
    w, h = 491, 655; im = Image.new("RGB", (w, h), (236, 228, 206)); d = ImageDraw.Draw(im); red, ink = (188, 30, 28), (40, 34, 30); d.rectangle((0, 0, w, 150), fill=red); d.text((w / 2, 74), "十三月", font=F(SONG, 96), fill=(246, 226, 170), anchor="mm"); d.text((w / 2, 300), "32", font=F(SONG, 250), fill=red, anchor="mm"); d.text((w / 2, 452), "星期八", font=F(SONG, 56), fill=ink, anchor="mm"); d.line((40, 500, w - 40, 500), fill=ink, width=3); d.text((44, 516), "宜 往里走", font=F(SONG, 40), fill=ink); d.text((44, 576), "忌 数人头", font=F(SONG, 40), fill=red); a = np.asarray(im, "f4") * (.86 + .18 * noise(w, h, 60))[..., None]; return Image.fromarray(np.clip(a, 0, 255).astype("u1"))


def neon(text):
    """r: the letters, g: the tube that frames them"""
    w, h = 384, 1310; t = Image.new("L", (w, h), 0); d = ImageDraw.Draw(t); m = 118; s = 268; f = F(BLOCK if len(text) % 2 == 0 and rnd.random() < .5 else ROUND, s); [d.text((w / 2, m + (h - 2 * m) * (i + .5) / len(text)), c, font=f, fill=255, anchor="mm") for i, c in enumerate(text)]
    g = Image.new("L", (w, h), 0); d = ImageDraw.Draw(g); d.rounded_rectangle((22, 22, w - 23, h - 23), 60, outline=255, width=12); soft = lambda x: Image.fromarray(np.clip(np.asarray(x, "f4") + .55 * np.asarray(x.filter(ImageFilter.GaussianBlur(14)), "f4"), 0, 255).astype("u1")); return Image.merge("RGB", (soft(t), soft(g), Image.new("L", (w, h), 0)))


def entrance():
    w, h = 1024, 410; im = Image.new("RGB", (w, h), (6, 120, 70)); d = ImageDraw.Draw(im); c = (226, 255, 236); d.rectangle((14, 14, w - 15, h - 15), outline=c, width=8); d.text((640, 168), "安全入口", font=F(SANS, 150), fill=c, anchor="mm"); d.text((640, 318), "KEEP  GOING  IN", font=F(SANS, 58), fill=c, anchor="mm")
    d.rectangle((60, 60, 250, 350), fill=c); g = (6, 120, 70); d.ellipse((150, 84, 192, 126), fill=g); L = lambda p, k: d.line(p, fill=g, width=k, joint="curve"); L([(165, 140), (140, 220)], 40); L([(158, 150), (205, 178), (232, 164)], 18); L([(150, 150), (108, 178), (96, 214)], 18); L([(142, 218), (184, 258), (178, 326)], 22); L([(136, 220), (116, 280), (74, 300)], 22); return im


def floor_sign(): im = Image.new("RGB", (491, 177), (0, 0, 0)); d = ImageDraw.Draw(im); d.text((250, 84), "B∞", font=F(SANS, 128), fill=(255, 255, 255), anchor="mm"); [d.polygon([(x - 34, 62), (x + 34, 62), (x, 124)], fill=(255, 255, 255)) for x in (74, 424)]; return im


def crayon():
    """The child has seen all of it, and drew it."""
    w = h = 983; im = Image.new("RGB", (w, h), (244, 238, 222)); base = np.asarray(im, "f4").copy()
    def wax(draw, c):
        nonlocal base; m = Image.new("L", (w, h), 0); draw(ImageDraw.Draw(m)); a = np.asarray(m.filter(ImageFilter.GaussianBlur(1.2)), "f4") / 255 * np.clip((.5 * noise(w, h, 3) + .5 * nrs.random((h, w)) - .18) * 3, 0, 1); base = base + a[..., None] * (np.array(c, "f4") - base) * .9
    L = lambda d, p, k=12: d.line(p, fill=255, width=k, joint="curve"); fill = lambda d, cx, cy, rx, ry, k=11: L(d, wob([(cx + rx * math.sqrt(max(0, 1 - (t / 14 - 1) ** 2)) * (1 if t % 2 else -1), cy + ry * (t / 14 - 1)) for t in range(29)], 4), k)
    wax(lambda d: L(d, wob([(60 + 72 * i, 842 + 6 * math.sin(i)) for i in range(13)], 4), 14), (90, 70, 60)); wax(lambda d: [fill(d, 610, 560, 190, 270, 17), L(d, ring(610, 560, 200, 284), 16)], (70, 62, 140)); wax(lambda d: [fill(d, 545, 420, 44, 44), fill(d, 672, 420, 44, 44)], (250, 214, 70)); wax(lambda d: [d.ellipse((530, 408, 560, 438), fill=255), d.ellipse((657, 408, 687, 438), fill=255), L(d, ring(610, 500, 74, 40, 15, 165), 10)], (30, 24, 40))
    wax(lambda d: [L(d, ring(262, 610, 52, 54)), L(d, wob([(262, 664), (262, 764)])), L(d, wob([(262, 764), (228, 836)])), L(d, wob([(262, 764), (300, 836)])), L(d, wob([(262, 700), (204, 740)])), L(d, wob([(262, 700), (340, 716), (430, 640)]))], (214, 60, 50)); wax(lambda d: [L(d, wob([(430, 640), (478, 590)]), 26)], (70, 62, 140)); wax(lambda d: [d.ellipse((244, 598, 254, 610), fill=255), d.ellipse((270, 598, 280, 610), fill=255), L(d, ring(262, 622, 20, 12, 20, 160), 6)], (40, 30, 30))
    wax(lambda d: [fill(d, 190, 190, 86, 86), L(d, ring(190, 190, 92, 92))], (250, 206, 80)); wax(lambda d: [L(d, ring(190, 190, 44, 22, 0, 180), 8)], (90, 60, 30)); wax(lambda d: [L(d, ring(822, 170, 60, 50, 180, 360)), L(d, wob([(762, 170), (882, 170)])), *[L(d, wob([(776 + 30 * i, 174), (770 + 30 * i, 240), (782 + 30 * i, 290)]), 7) for i in range(4)]], (236, 110, 160)); wax(lambda d: d.text((w / 2, 926), "我 的 朋 友", font=F(ROUND, 96), fill=255, anchor="mm"), (50, 90, 170)); return Image.fromarray(np.clip(base, 0, 255).astype("u1"))


if __name__ == "__main__":
    put(blackboard(), (0, 0, 1, .42)); put(calendar(), (0, .43, .24, .32)); [put(neon(t), (.25 + .0935 * i, .43, .0935, .32)) for i, t in enumerate(["深海理发", "梦里书局", "忘忧饭店", "夜班面馆", "旧时照相", "潮汐旅社", "不归茶室", "鱼骨诊所"])]
    put(entrance(), (0, .76, .25, .10)); put(floor_sign(), (.51, .76, .24, .0867)); put(crayon(), (.26, .76, .24, .24)); sheet.save(HERE + "/atlas.png", optimize=True); print("atlas.png", os.path.getsize(HERE + "/atlas.png") // 1024, "KB")
