"""Type on the picture: runs of glyphs with their soft shades, drawn once and kept as layers for finish.cpp. Used by titles.py (the long film) and short/titles.py."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from fontTools.ttLib import TTFont
SS = 4; DIR = ['.']                                                                              # drawn four times as large; the folder with the typefaces
FONT = dict(serif='NotoSerifSC%5Bwght%5D.ttf', mono='CourierPrime-Regular.ttf', type='SpecialElite-Regular.ttf', latin='CormorantGaramond%5Bwght%5D.ttf'); _f = {}
def font(name, size, wght=None):
    k = (name, size, wght)
    if k not in _f:
        f = ImageFont.truetype(f'{DIR[0]}/{FONT[name]}', int(round(size * SS)))
        if wght and name in ('serif', 'latin'): f.set_variation_by_axes([wght])
        _f[k] = f
    return _f[k]
_c = {}
def has(name, ch):
    """does this typeface own the character? a face that does not would print an empty box"""
    if name not in _c: _c[name] = set(TTFont(f'{DIR[0]}/{FONT[name]}', lazy=True).getBestCmap())
    return ord(ch) in _c[name]
cjk = lambda ch: ord(ch) > 0x2E80 or ch in '，。、？！：；「」《》·—…'
def glyphs(text, style, size, wght, track):
    """-> [(char, font, x)], width ; Latin and digits in one face, Chinese in the other"""
    x = 0.; o = []
    for ch in text:
        own = style != 'serif' and not cjk(ch) and has(style, ch); assert own or has('serif', ch), f'no typeface has {ch!r}'
        f = font('serif', size, wght) if not own else font(style, size * (1.06 if style == 'mono' else 1.), None); w = f.getlength(ch) / SS
        if style == 'serif' and ch in '，、。' : w = size * .62                                          # tightened punctuation
        o.append((ch, f, x)); x += w + track * size
    return o, x - track * size
class Layers:
    def __init__(s): s.L = []
    def draw(s, items, x, base, t0, t1, fi, fo, rgb=(.94, .92, .87), a=1., settle=1., tau=1., shadow=.62, blur=7., glow=0., halo=3):
        """items: [(char, font, dx)] on a baseline"""
        x0 = min(x + i[2] for i in items); x1 = max(x + i[2] + i[1].getlength(i[0]) / SS for i in items); asc = max(i[1].size for i in items) / SS; p = int(blur * 3) + 4; X, Y = int(np.floor(x0)) - p, int(base - asc * 1.05) - p; w, h = int(np.ceil(x1 - x0)) + 2 * p + 2, int(asc * 1.45) + 2 * p
        im = Image.new('L', (w * SS, h * SS)); d = ImageDraw.Draw(im); [d.text(((x + dx - X) * SS, (base - Y) * SS), ch, fill=255, font=f, anchor='ls') for ch, f, dx in items]; al = im.reduce(SS); sh = np.asarray(al.filter(ImageFilter.MaxFilter(halo)).filter(ImageFilter.GaussianBlur(blur)), float) * 1.9 + np.asarray(al.filter(ImageFilter.GaussianBlur(1.6)), float) * .7
        s.L.append((np.array([t0, t1, fi, fo, *rgb, a, settle, tau, shadow, 0], '<f4'), np.array([X, Y, w, h], '<i4'), np.asarray(al, np.uint8), np.clip(sh, 0, 255).astype(np.uint8)))
    def dim(s, x, y, rx, ry, t0, t1, a):
        """a soft shade behind a block of small type"""
        X, Y, w, h = int(x - rx * 1.3), int(y - ry * 1.3), int(rx * 2.6), int(ry * 2.6); v, u = np.mgrid[0:h, 0:w]; d = ((u + X - x) / rx) ** 4 + ((v + Y - y) / ry) ** 4; m = np.exp(-d * 1.4) * 255
        s.L.append((np.array([t0, t1, 1.6, 1.4, 0, 0, 0, 1., 1., 1., a, 0], '<f4'), np.array([X, Y, w, h], '<i4'), np.zeros((h, w), np.uint8), m.astype(np.uint8)))
    def text(s, text, x, base, t0, t1, size=34, style='serif', wght=500, track=.05, anchor='l', fi=.14, fo=.22, **k):
        g, w = glyphs(text, style, size, wght, track); x = x - (w / 2 if anchor == 'c' else w if anchor == 'r' else 0); s.draw([i for i in g if i[0] != ' '], x, base, t0, t1, fi, fo, **k); return x, w
    def typed(s, text, x, base, t0, t1, size=21, cps=26., style='mono', wght=500, track=.04, fo=.5, **k):
        g, w = glyphs(text, style, size, wght, track); n = 0
        for i, (ch, f, dx) in enumerate(g):
            if ch != ' ': s.draw([(ch, f, dx)], x, base, t0 + n / cps, t1, .03, fo, **dict(dict(a=.86, settle=.80, tau=.12, blur=5.), **k))
            n += 1 if ch != ' ' else .5
        return w
    def save(s, fn, grain):
        with open(fn, 'wb') as f:
            f.write(np.array([len(s.L), len(grain)], '<i4').tobytes()); f.write(np.asarray(grain, '<f4').tobytes())
            for p, q, a, b in s.L: f.write(p.tobytes() + q.tobytes() + a.tobytes() + b.tobytes())
