"""Graphic props: everything with lettering on it, painted into one 2048 x 2048 atlas."""
import os, functools
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONTS = os.environ.get('FONTS', '/tmp/claude-0/s/328614251981/scratchpad/fonts'); NOTO = '/usr/share/fonts/opentype/noto'
def noto(kind, size): return ImageFont.truetype(f'{NOTO}/Noto{kind}.ttc', size, index=2)      # index 2 = SC
def face(name, size): return ImageFont.truetype(f'{FONTS}/{name}.ttf', size)
# name: (x, y, w, h) in pixels
R = dict(tin=(0, 0, 1024, 384), exit=(1024, 0, 768, 256), three=(1792, 0, 256, 256), note=(0, 384, 640, 512), shopA=(640, 384, 1024, 256), shopB=(640, 640, 1024, 256), seven=(1664, 256, 384, 192), poster=(0, 896, 512, 720), phone=(512, 896, 360, 720), fu=(880, 896, 320, 320), couA=(1210, 896, 110, 700), couB=(1330, 896, 110, 700), num=(1450, 896, 220, 110), w0=(16, 1636, 400, 400), w1=(432, 1636, 400, 400), w2=(848, 1636, 400, 400), w3=(1264, 1636, 400, 400),
         litre=(1680, 896, 340, 150), milk=(1680, 1060, 170, 220), dump=(1860, 1060, 180, 220), soup=(1680, 1290, 360, 150), fish=(1680, 1450, 360, 150))


def uv(name, flip=False):
    x, y, w, h = R[name]; u0, u1, v0, v1 = x / 2048, (x + w) / 2048, 1 - (y + h) / 2048, 1 - y / 2048
    if flip: u0, u1 = u1, u0
    return ((u0, v0), (u1, v0), (u1, v1), (u0, v1))


@functools.lru_cache(None)
def atlas():
    im = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def cen(txt, f, box, fill, dy=0, sp=0):
        x, y, w, h = box; ws = [d.textlength(c, font=f) for c in txt]; W = sum(ws) + sp * (len(txt) - 1); b = f.getbbox(txt); q = x + (w - W) / 2
        for c, cw in zip(txt, ws): d.text((q, y + (h - (b[3] + b[1])) / 2 + dy), c, font=f, fill=fill); q += cw + sp
    # luncheon-meat tin wrap
    x, y, w, h = R['tin']; d.rectangle((x, y, x + w, y + h), fill=(28, 52, 92, 255)); d.rectangle((x, y + 40, x + w, y + 58), fill=(222, 178, 70, 255)); d.rectangle((x, y + h - 58, x + w, y + h - 40), fill=(222, 178, 70, 255))
    for k in (0, 512):
        d.ellipse((k + 96, y + 96, k + 416, y + 292), fill=(214, 62, 44, 255)); cen('午餐肉', noto('SansCJK-Black', 92), (k + 96, y + 96, 320, 196), (250, 240, 220, 255), -10); cen('LUNCHEON MEAT', noto('SansCJK-Bold', 22), (k + 96, y + 226, 320, 40), (250, 225, 190, 255)); cen('净含量 340 克', noto('SansCJK-Regular', 20), (k + 96, y + 300, 320, 24), (220, 220, 220, 255))
    # exit sign
    x, y, w, h = R['exit']; d.rectangle((x, y, x + w, y + h), fill=(6, 118, 62, 255)); d.rounded_rectangle((x + 14, y + 14, x + w - 14, y + h - 14), 16, outline=(214, 255, 226, 255), width=7); cen('安全出口', noto('SansCJK-Black', 118), (x + 150, y + 6, 590, 170), (226, 255, 234, 255), -8); cen('EXIT', noto('SansCJK-Bold', 52), (x + 150, y + 160, 590, 70), (226, 255, 234, 255), -8, 14)
    W_ = (226, 255, 234, 255); d.ellipse((x + 84, y + 40, x + 118, y + 74), fill=W_); d.line([(x + 98, y + 80), (x + 82, y + 136), (x + 110, y + 168), (x + 100, y + 212)], fill=W_, width=19, joint='curve'); d.line([(x + 82, y + 136), (x + 56, y + 172), (x + 30, y + 176)], fill=W_, width=17, joint='curve'); d.line([(x + 98, y + 88), (x + 130, y + 112), (x + 146, y + 96)], fill=W_, width=13, joint='curve'); d.line([(x + 94, y + 88), (x + 60, y + 100), (x + 50, y + 126)], fill=W_, width=13, joint='curve')
    # lift indicator
    x, y, w, h = R['three']; d.rectangle((x, y, x + w, y + h), fill=(8, 4, 4, 255)); cen('3', noto('SansCJK-Black', 210), (x, y, w, h), (255, 46, 30, 255), -20)
    # the note on the door: hand-written
    x, y, w, h = R['note']; n = Image.new('RGBA', (w, h), (226, 217, 196, 255)); nd = ImageDraw.Draw(n); rs = np.random.default_rng(3)
    a = np.asarray(n).astype(float); g = rs.normal(size=(h, w)); g = np.asarray(Image.fromarray((g * 30 + 128).clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(3))).astype(float) - 128; a[..., :3] += g[..., None] * 1.1; n = Image.fromarray(a.clip(0, 255).astype('u1')); nd = ImageDraw.Draw(n)
    nd.text((66, 44), '里面有活人', font=face('MaShanZheng', 108), fill=(24, 20, 18, 255)); nd.text((112, 226), '敲三下', font=face('MaShanZheng', 176), fill=(150, 22, 14, 255)); im.paste(n, (x, y))
    # shop fronts
    x, y, w, h = R['shopA']; d.rectangle((x, y, x + w, y + h), fill=(150, 24, 18, 255)); cen('老王便利店', noto('SansCJK-Black', 150), (x, y, w, h), (255, 236, 196, 255), -14, 18)
    x, y, w, h = R['shopB']; d.rectangle((x, y, x + w, y + h), fill=(14, 92, 74, 255)); cen('平安大药房', noto('SansCJK-Black', 150), (x, y, w, h), (240, 255, 246, 255), -14, 18)
    x, y, w, h = R['seven']; d.rectangle((x, y, x + w, y + h), fill=(20, 40, 90, 255)); cen('冷冻食品', noto('SansCJK-Bold', 78), (x, y, w, h), (240, 246, 255, 255), -8, 6)
    x, y, w, h = R['poster']; d.rectangle((x, y, x + w, y + h), fill=(196, 188, 168, 255)); cen('保持安静', noto('SansCJK-Black', 104), (x, y + 60, w, 130), (160, 30, 20, 255)); d.rectangle((x + 60, y + 230, x + w - 60, y + 244), fill=(40, 36, 32, 255)); cen('KEEP QUIET', noto('SansCJK-Bold', 58), (x, y + 256, w, 80), (40, 36, 32, 255))
    # New Year paper on the doors, a little faded
    x, y, w, h = R['fu']; d.polygon([(x + w / 2, y + 4), (x + w - 4, y + h / 2), (x + w / 2, y + h - 4), (x + 4, y + h / 2)], fill=(164, 26, 20, 255)); d.polygon([(x + w / 2, y + 22), (x + w - 22, y + h / 2), (x + w / 2, y + h - 22), (x + 22, y + h / 2)], outline=(226, 176, 72, 255), width=4); cen('福', face('MaShanZheng', 190), (x, y, w, h), (232, 184, 84, 255), -8)
    for k, tx in (('couA', '平安二字值千金'), ('couB', '和顺一门有百福')):
        x, y, w, h = R[k]; d.rectangle((x, y, x + w, y + h), fill=(158, 26, 20, 255)); d.rectangle((x + 6, y + 6, x + w - 6, y + h - 6), outline=(226, 176, 72, 255), width=2)
        for i, c in enumerate(tx): cen(c, face('MaShanZheng', 88), (x, y + 12 + i * 97, w, 94), (28, 18, 14, 255), -4)
    x, y, w, h = R['num']; d.rectangle((x, y, x + w, y + h), fill=(196, 190, 176, 255)); cen('2403', noto('SansCJK-Bold', 72), (x, y, w, h), (60, 30, 24, 255), -6)
    # the four most dangerous words, as shop light boxes
    for i, c in enumerate('出去看看'): x, y, w, h = R[f'w{i}']; d.rectangle((x, y, x + w, y + h), fill=(7, 5, 5, 255)); cen(c, noto('SerifCJK-Black', 340), (x, y, w, h), (255, 40, 24, 255), -14)
    x, y, w, h = R['litre']; d.rectangle((x, y, x + w, y + h), fill=(188, 191, 188, 255)); cen('60 升', noto('SansCJK-Black', 104), (x, y - 4, w, 124), (26, 58, 112, 255), -8, 2); d.rectangle((x + 30, y + 128, x + w - 30, y + 136), fill=(26, 58, 112, 255))
    x, y, w, h = R['milk']; d.rectangle((x, y, x + w, y + h), fill=(206, 214, 222, 255)); d.rectangle((x, y + 128, x + w, y + h), fill=(38, 92, 168, 255)); cen('鲜牛奶', noto('SansCJK-Black', 46), (x, y + 44, w, 66), (28, 70, 140, 255)); cen('冷藏', noto('SansCJK-Bold', 34), (x, y + 146, w, 50), (225, 236, 248, 255))
    x, y, w, h = R['dump']; d.rectangle((x, y, x + w, y + h), fill=(176, 34, 30, 255)); d.ellipse((x + 18, y + 96, x + w - 18, y + 204), fill=(228, 216, 190, 255)); cen('速冻水饺', noto('SansCJK-Black', 38), (x, y + 18, w, 62), (250, 226, 170, 255)); cen('猪肉白菜', noto('SansCJK-Bold', 26), (x, y + 126, w, 44), (120, 40, 26, 255))
    for k, tx, bg, fg in (('soup', '番茄罐头', (168, 30, 24), (248, 232, 206)), ('fish', '豆豉鲮鱼', (196, 146, 40), (60, 22, 14))): x, y, w, h = R[k]; d.rectangle((x, y, x + w, y + h), fill=(*bg, 255)); d.rectangle((x, y + 10, x + w, y + 18), fill=(*fg, 255)); d.rectangle((x, y + h - 18, x + w, y + h - 10), fill=(*fg, 255)); cen(tx, noto('SansCJK-Black', 72), (x, y, w, h), (*fg, 255), -8, 4)
    # phone screen: airplane mode, muted, 3 % battery
    x, y, w, h = R['phone']; d.rectangle((x, y, x + w, y + h), fill=(200, 214, 236, 255)); cen('03:00', noto('SansCJK-Light', 104), (x, y + 90, w, 130), (30, 40, 60, 255)); d.rounded_rectangle((x + 40, y + 330, x + w - 40, y + 420), 26, fill=(236, 242, 252, 255)); cen('静音', noto('SansCJK-Medium', 44), (x + 40, y + 330, w - 80, 90), (40, 50, 70, 255), -4); d.rounded_rectangle((x + 40, y + 446, x + w - 40, y + 536), 26, fill=(236, 242, 252, 255)); cen('电量 3%', noto('SansCJK-Medium', 40), (x + 40, y + 446, w - 80, 90), (190, 50, 40, 255), -4)
    return im
