#!/usr/bin/env python3
"""Everything written on the ninety-second film, as layers for finish.cpp.
usage: titles.py <timeline.json> <fonts dir> <layers.bin> [texts.json] [srt prefix] [1080x1920]     an upright size gives the upright layout"""
import json, re, sys, os, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'edit'))
from letters import *; import letters
W, H = 1920, 804
for q in [q for q in sys.argv if re.fullmatch(r'\d+x\d+', q)]: W, H = map(int, q.split('x')); sys.argv.remove(q)
V = H > W; T = json.load(open(sys.argv[1])); letters.DIR[0] = sys.argv[2]; OUT = sys.argv[3]; DUR = T['dur']
EV = {}; [EV.setdefault(n, []).append(t) for t, n, *_ in T['events']]; E = lambda n, i=0: EV[n][i]; START = {}
for c in T['cuts']: START.setdefault(c['shot'], c['start'] / 24.)
A = Layers(); texts = dict(cards=[], captions=[], digits=[])
# ---- subtitles
def folded(s, most=12):
    """one line, or two that are as even as the punctuation allows, the shorter one on top; the mark at the fold goes"""
    k = [i + 1 for i, ch in enumerate(s[:-1]) if ch in '，。、']
    if len(s) <= most or not k: return [s]
    k = min(k, key=lambda i: (max(i - 1, len(s) - i), i)); return [s[:k - 1], s[k:]]
SPOKEN = {'过去，读懂它', '现在，做好它', '未来，抬头看'}                                              # the upright title writes these three into the picture itself
for s, en, a, b in T['cards']:
    texts['cards'].append([s, a, b, en])
    if not V: A.text(s, W / 2, H - 44, a, b, 36, 'serif', 580, .045, 'c')
    elif s not in SPOKEN:
        q = folded(s)
        for i, l in enumerate(q): A.text(l, W / 2, 1494 - 84 * (len(q) - 1 - i), a, b, 60, 'serif', 640, .05, 'c', blur=11., shadow=.82, halo=7)
# ---- the number in the corner is typed by the chapters themselves
g, w = glyphs('0.000127', 'type', 46 if V else 25, None, .10); x = W - 70 - w; TOP = 236
D = T['digits']
def number(k, t, t1, fo, hot=True):
    """the first k signs, the last of them just struck"""
    it = g[k - 1]; x0 = W / 2 - (it[2] + it[1].getlength(it[0]) / SS) / 2 if V else x; y = TOP if V else 70; o = dict(blur=9., shadow=.72, halo=5) if V else dict(blur=5., shadow=.5); z = .52 if V else .46
    A.draw([it], x0, y, t, t1, .02 if hot else .3, fo, a=.95, settle=z, tau=.9, **o)
    if k > 1: A.draw(g[:k - 1], x0, y, t, t1, 0 if hot else .3, fo, a=.95 * z, settle=1., tau=1., **o)
black = (E('you') - .05, START['window'] + .15)                                                        # nothing is written on the black glass
for i, (ch, t) in enumerate(D):
    assert ch == g[i][0]; t1 = D[i + 1][1] if i < 7 else START['title'] + .1; texts['digits'].append([ch, t, START['title'] + .1])
    if t < black[0] < t1: number(i + 1, t, black[0], .05)
    else: number(i + 1, t, t1, .5 if i == 7 else 0)
# ---- evidence, top left (upright: in the middle, under the number)
CX, CY = 70, 70; CS, ROW = 28, 43
def stack(text, a, b, row=0, cps=30., **k):
    for l in re.split(r' {3,}', text): _, w = glyphs(l, 'mono', CS, 500, .05); A.typed(l, W / 2 - w / 2, TOP + 56 + ROW * row, a, b, CS, cps, track=.05, fo=.3, **dict(dict(blur=8., shadow=.78, halo=5), **k)); a += len(l) / cps; row += 1
def running(fn, a, b):
    """a line that changes with every frame"""
    last = None; t0 = a
    for f in range(int(np.ceil(a * 24)), int(b * 24) + 1):
        s = fn(f / 24.) if f <= int(b * 24) - 1 else None
        if s != last:
            if last is not None and V: [A.text(l, W / 2, TOP + 56 + ROW * i, t0, f / 24., CS, 'mono', 500, .05, 'c', fi=0, fo=0, a=.72, blur=8., shadow=.78, halo=5) for i, l in enumerate(re.split(r' {2,}', last))]
            elif last is not None: A.text(last, CX, CY, t0, f / 24., 21, 'mono', 500, .04, fi=0, fo=0, a=.72, blur=5.)
            last = s; t0 = f / 24.
oc = START['ocean']; q = next(c for c in T['cuts'] if c['shot'] == 'ocean')['cue']
def month(t): u = np.clip(((q['t0'] + (t - oc) * q['rate']) / q['dur'] - .03) / .89, 0, 1); m = 1 + 10.2 * (u * u * u * (u * (6 * u - 15) + 10)); i = int(m + .5); return f'{1972 + i // 12}-{i % 12 + 1:02d}    海面温度距平  ERA5'
for s, a, b in T['captions']:
    texts['captions'].append([s, a, b])
    if '海面温度' in s: running(month, a, b)
    elif V: stack(s, a, b)
    else: A.typed(s, CX, CY, a, b, 21, 30., fo=.3)
# ---- the last line: written one character at a time; the word that stays longest is "you"
a, b = T['last']; line = '下一个音，是你的。'; g, w = glyphs(line, 'serif', 46, 420, .30); x = W / 2 - w / 2; y = 640; step = .12
if V:                                                                                            # it hangs from the star, one character below the other
    f = font('serif', 64, 430)
    for i, ch in enumerate(line):
        if ch in '，。': y += 46; continue
        t = a + i * step + (.22 if i > 4 else 0); you = ch == '你'; A.draw([(ch, f, 0.)], W / 2 - f.getlength(ch) / SS / 2, y, t, b + (.45 if you else -.20), .40, .8 if you else .6, rgb=(.97, .95, .90), blur=14., shadow=.5); y += 100
else:
    for i, it in enumerate(g): t = a + i * step + (.22 if i > 4 else 0); you = it[0] == '你'; A.draw([it], x, H * .53, t, b + (.45 if you else -.20), .40, .8 if you else .6, rgb=(.97, .95, .90), blur=9., shadow=.45)
texts['last'] = [line, a, b]
# ---- where the pictures, the numbers and the sounds come from: small, but there
R = ['ERA5 · ECMWF / Copernicus Climate Change Service', 'NOAA GOES-16 · GridSat-B1    NASA Blue / Black Marble    HYG Database', 'VSCO 2 CE · Upright Piano KW    Qwen3-TTS']; t = a + .35
WIDE = [R[0] + '    ' + R[1].split('    ')[0], '    '.join(R[1].split('    ')[1:] + [R[2]])]; TALL = [R[0], 'NOAA GOES-16 · GridSat-B1', 'NASA Blue / Black Marble · HYG Database', *R[2].split('    ')]; texts['credits'] = dict(wide=WIDE, tall=TALL, on=t, off=b + .3)
if V: [A.text(l, W / 2, 1640 + 38 * i, t, b + .3, 23, 'serif', 420, .04, 'c', fi=.5, fo=.8, a=.58, blur=8., shadow=.45) for i, l in enumerate(TALL)]
else: [A.text(l, W / 2, H - 58 + 26 * i, t, b + .3, 16, 'serif', 420, .05, 'c', fi=.5, fo=.8, a=.55, blur=6., shadow=.4) for i, l in enumerate(WIDE)]
GR = dict(petrov=.038, glint=.045, typing=.034); grain = np.zeros(T['frames'], '<f4')
for c in T['cuts']: grain[c['start']:c['start'] + c['n']] = GR.get(c['shot'], .030)
A.save(OUT, grain); print(len(A.L), 'layers')
if len(sys.argv) > 4: json.dump(texts, open(sys.argv[4], 'w'), ensure_ascii=False)
if len(sys.argv) > 5:
    f = lambda t: '%02d:%02d:%02d,%03d' % (t // 3600, t // 60 % 60, t % 60, round((t % 1) * 1000) % 1000)
    for tag, k in (('zh', 0), ('en', 1)): open(f'{sys.argv[5]}.{tag}.srt', 'w').write('\n'.join(f'{i + 1}\n{f(c[2])} --> {f(c[3])}\n{c[k]}\n' for i, c in enumerate(T['cards'])) + f'\n{len(T["cards"]) + 1}\n{f(a)} --> {f(b)}\n' + (line if tag == 'zh' else 'The next note is yours.') + '\n')
