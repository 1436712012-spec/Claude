#!/usr/bin/env python3
"""Everything written on the picture, drawn once and handed to finish.cpp as layers.
usage: titles.py <timeline.json> <fonts dir> <layers.bin> [texts.json] [srt prefix]"""
import json, sys, datetime as dt, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
T = json.load(open(sys.argv[1])); FD = sys.argv[2]; OUT = sys.argv[3]; W, H = 1920, 804; SS = 4
EV = {}; [EV.setdefault(n, []).append(t) for t, n, *_ in T['events']]; E = lambda n, i=0: EV[n][i]; START = {}
for c in T['cuts']: START.setdefault(c['shot'], c['start'] / 24.)
VO = json.load(open(sys.argv[1].rsplit('/', 2)[0] + '/vo/vo.json')); C0 = lambda k, i: T['vo'][k] + VO[k]['clauses'][i]['t0']
FONT = dict(serif='NotoSerifSC%5Bwght%5D.ttf', mono='CourierPrime-Regular.ttf', type='SpecialElite-Regular.ttf', latin='CormorantGaramond%5Bwght%5D.ttf'); _f = {}
def font(name, size, wght=None):
    k = (name, size, wght)
    if k not in _f:
        f = ImageFont.truetype(f'{FD}/{FONT[name]}', int(round(size * SS)))
        if wght and name in ('serif', 'latin'): f.set_variation_by_axes([wght])
        _f[k] = f
    return _f[k]
cjk = lambda ch: ord(ch) > 0x2E80 or ch in '，。、？！：；「」《》·—…'
def glyphs(text, style, size, wght, track):
    """-> [(char, font, x)], width ; Latin and digits in one face, Chinese in the other"""
    x = 0.; o = []
    for ch in text:
        f = font('serif', size, wght) if style == 'serif' or cjk(ch) else font(style, size * (1.06 if style == 'mono' else 1.), None); w = f.getlength(ch) / SS
        if style == 'serif' and ch in '，、。' : w = size * .62                                          # tightened punctuation
        o.append((ch, f, x)); x += w + track * size
    return o, x - track * size
class Layers:
    def __init__(s): s.L = []
    def draw(s, items, x, base, t0, t1, fi, fo, rgb=(.94, .92, .87), a=1., settle=1., tau=1., shadow=.62, blur=7., glow=0.):
        """items: [(char, font, dx)] on a baseline"""
        x0 = min(x + i[2] for i in items); x1 = max(x + i[2] + i[1].getlength(i[0]) / SS for i in items); asc = max(i[1].size for i in items) / SS; p = int(blur * 3) + 4; X, Y = int(np.floor(x0)) - p, int(base - asc * 1.05) - p; w, h = int(np.ceil(x1 - x0)) + 2 * p + 2, int(asc * 1.45) + 2 * p
        im = Image.new('L', (w * SS, h * SS)); d = ImageDraw.Draw(im); [d.text(((x + dx - X) * SS, (base - Y) * SS), ch, fill=255, font=f, anchor='ls') for ch, f, dx in items]; al = im.reduce(SS); sh = np.asarray(al.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(blur)), float) * 1.9 + np.asarray(al.filter(ImageFilter.GaussianBlur(1.6)), float) * .7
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
A = Layers(); texts = dict(cards=[], captions=[], digits=[])
# ---- subtitles
fix = {'输成了 0.506': '输成了 0.506'}
for s, a, b in T['cards']: A.text(s, W / 2, H - 44, a, b, 35, 'serif', 560, .045, 'c'); texts['cards'].append([s, a, b])
# ---- the number in the corner is typed by the chapters themselves
g, w = glyphs('0.000127', 'type', 25, None, .10); x = W - 70 - w; end = E('montage') - .1
for (ch, t), it in zip(T['digits'], g): assert ch == it[0]; A.draw([it], x, 70, t, end, .02, 1.6, a=.95, settle=.46, tau=.9, blur=5., shadow=.5); texts['digits'].append([ch, t, end])
# ---- evidence, top left
CX, CY = 70, 70
def cap(text, a, b, **k): A.typed(text, CX, CY, a, b, **k); texts['captions'].append([text, round(a, 3), round(b, 3), 0])
def cap2(text, a, b, **k): A.typed(text, CX, CY + 32, a, b, **k); texts['captions'].append([text, round(a, 3), round(b, 3), 1])
cap(T['captions'][0][0], *T['captions'][0][1:3]); cap(T['captions'][1][0], *T['captions'][1][1:3])
def running(fn, a, b, row=0, **k):
    """a line that changes with every frame"""
    last = None; t0 = a
    for f in range(int(np.ceil(a * 24)), int(b * 24) + 1):
        s = fn(f / 24.) if f <= int(b * 24) - 1 else None
        if s != last:
            if last is not None: A.text(last, CX, CY + 32 * row, t0, f / 24., 21, 'mono', 500, .04, fi=0, fo=0, a=.72, blur=5.)
            last = s; t0 = f / 24.
sm = lambda u: u * u * (3 - 2 * u)
oc = START['ocean']; od = START['fish'] - oc
def month(t): u = np.clip(((t - oc) / od - .03) / .89, 0, 1); m = 1 + 10.2 * (u * u * u * (u * (6 * u - 15) + 10)); i = int(m + .5); return f'{1972 + i // 12}-{i % 12 + 1:02d}    海面温度距平  ERA5'
running(month, oc + .5, oc + od - .15); texts['captions'].append(['1972    海面温度距平  ERA5', oc + .5, oc + od - .15, 0])
cap('1983-09-25  20:15 UTC    48°N 108°W', E('satellite') + .35, E('launch') - .35)
_, _, (_, wa, wb, w0, w1) = T['captions']; D0, D1 = dt.datetime(2022, 11, 8, 14, 0), dt.datetime(2022, 12, 18, 20, 44)
running(lambda t: (D0 + (D1 - D0) * float(np.clip((t - w0) / (w1 - w0), 0, 1))).strftime('%Y-%m-%d  %H:%M'), wa, wb); texts['captions'].append(['2022-11-08 → 2022-12-18', wa, wb, 0])
cap2('16 / 10,000,000', E('hits') + .1, wb); cap('15 / 16', C0('h1', 2) + .1, E('window') - .2)
cap('4.9 秒    70 kg · 1 m', E('b_five') + .35, E('b_fast') - .1); cap('53.5 秒    1 个电子 · 465 亿光年', E('b_split') + .25, E('b_near') + 3.2)
cap('2022-12-18  17:44 UTC    35°N 105°E', E('up') + 1.6, T['last'][0] - .25)
# ---- the last line: written one character at a time; the word that stays longest is "you"
a, b = T['last']; line = '下一个音，是你的。'; g, w = glyphs(line, 'serif', 46, 420, .30); x = W / 2 - w / 2; k = 0
for i, it in enumerate(g):
    t = a + i * .20 + (.35 if i > 4 else 0); you = it[0] == '你'; A.draw([it], x, H * .53, t, b + (.55 if you else -.25), .55, .9 if you else .8, rgb=(.97, .95, .90), blur=9., shadow=.45)
texts['last'] = [line, a, b]
# ---- credits: five lines on the five notes 5 6 1 2 7
notes = [384.05, 385.89, 386.81, 387.73, 388.88]; R = [('风与海', 'ERA5 · ECMWF / Copernicus Climate Change Service'), ('云与地球', 'NOAA GOES-16 · GridSat-B1 · NASA Blue Marble / Black Marble'), ('星与台球', 'HYG Database · M. V. Berry, 1978'), ('琴与声', 'Versilian Studios VSCO 2 CE · Upright Piano KW · Kokoro'), ('主演', '你')]; texts['credits'] = []
A.dim(W / 2 + 40, H * .47, 640, 250, 384.0, T['credits'][1] - .3, .50)
for i, ((r, n), t) in enumerate(zip(R, notes)):
    y = H * .355 + i * 46 + (26 if i == 4 else 0); z = T['credits'][1] - (.55 if i < 4 else 0); A.text(r, W / 2 - 300, y, t, z, 21, 'serif', 400, .12, 'r', fi=.35, fo=1.1, a=.62, blur=6., shadow=.4); A.text(n, W / 2 - 262, y, t + .06, z, 23 if i < 4 else 27, 'serif', 480 if i < 4 else 600, .03, 'l', fi=.35, fo=1.1, a=.92, blur=6., shadow=.4); texts['credits'].append([r, n, t, z])
A.text('没有摄影机，没有演员。每一帧、每一个音，都由代码计算。', W / 2, H * .80, 384.6, T['credits'][1] - .55, 19, 'serif', 400, .10, 'c', fi=.8, fo=1.1, a=.55, blur=6., shadow=.4)
GR = dict(petrov=.038, burrow=.042, glint=.045, rain=.034, typing=.034, napkin=.034); grain = np.zeros(T['frames'], '<f4')
for c in T['cuts']: grain[c['start']:c['start'] + c['n']] = GR.get(c['shot'], .030)
A.save(OUT, grain); print(len(A.L), 'layers')
if len(sys.argv) > 4: json.dump(texts, open(sys.argv[4], 'w'), ensure_ascii=False)
if len(sys.argv) > 5:
    from subtitles_en import EN
    assert len(EN) == len(T['cards']); f = lambda t: '%02d:%02d:%02d,%03d' % (t // 3600, t // 60 % 60, t % 60, round((t % 1) * 1000) % 1000)
    for tag, L in (('zh', [c[0] for c in T['cards']]), ('en', EN)): open(f'{sys.argv[5]}.{tag}.srt', 'w').write('\n'.join(f'{i + 1}\n{f(a)} --> {f(b)}\n{s}\n' for i, (s, (_, a, b)) in enumerate(zip(L, T['cards']))) + f'\n{len(L) + 1}\n{f(T["last"][0])} --> {f(T["last"][1])}\n' + (line if tag == 'zh' else 'The next note is yours.') + '\n')
