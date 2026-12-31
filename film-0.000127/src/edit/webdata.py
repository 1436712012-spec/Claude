#!/usr/bin/env python3
"""What the screening page reads: the words with their times, the grain of every shot, the real sky.
webdata.py <timeline.json> <texts.json> <stars.bin> <out dir>"""
import sys, os, json, numpy as np
from subtitles_en import EN
T, X = (json.load(open(f)) for f in sys.argv[1:3]); out = sys.argv[4]; os.makedirs(out, exist_ok=True); r = lambda t: round(float(t), 3)
GR = dict(petrov=.038, burrow=.042, glint=.045, rain=.034, typing=.034, napkin=.034); start = {c['shot']: c['start'] / 24. for c in reversed(T['cuts'])}
name = ['咖啡', '蝴蝶', '海', '雨', '云', '火', '球', '你']; at = [start[s] for s in ('typing', 'butterfly', 'ocean', 'rain', 'petrov', 'rock', 'box', 'china')]
film = dict(duration=T['frames'] / 24., cards=[[c[0], e, r(c[1]), r(c[2])] for c, e in zip(X['cards'], EN)], digits=[[c, r(t)] for c, t, _ in X['digits']], digitsEnd=r(X['digits'][0][2]),
            captions=[[s, r(a), r(b), row] for s, a, b, row in X['captions']], last=[X['last'][0], 'The next note is yours.', r(X['last'][1]), r(X['last'][2])], credits=[[a, b, r(t), r(z)] for a, b, t, z in X['credits']],
            colophon=['没有摄影机，没有演员。每一帧、每一个音，都由代码计算。', 384.6, r(X['credits'][0][3])],
            chapters=[[n, r(t)] for n, t in zip(name, at)], grain=[[r(c['start'] / 24.), GR.get(c['shot'], .030)] for c in T['cuts']],
            running=dict(month=[r(start['ocean']), r(start['fish'])], wind=[r(T['captions'][2][3]), r(T['captions'][2][4])]))
# the upright film: three sentences stand in the picture itself, one caption comes later, the credits are a column
film['cards'] = [c + [1] if c[0] in ('过去，读懂它', '现在，做好它', '未来，抬头看') else c for c in film['cards']]; film['captions'] = [c + [r(next(e[0] for e in T['events'] if e[1] == 'up') + 2.9)] if '17:44 UTC' in c[0] else c for c in film['captions']]
film['up'] = dict(credits=['ERA5 · ECMWF\nCopernicus Climate Change Service', 'NOAA GOES-16 · GridSat-B1\nNASA Blue Marble / Black Marble', 'HYG Database · M. V. Berry, 1978', 'Versilian Studios VSCO 2 CE\nUpright Piano KW · Kokoro', '你'], colophon='没有摄影机，没有演员。\n每一帧、每一个音，都由代码计算。')
json.dump(film, open(f'{out}/film.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import base64
R = np.fromfile(sys.argv[3], '<f4'); n = int(R[0]); S = R[1:1 + n * 5].reshape(n, 5); S = S[(S[:, 1] > -.12) & (S[:, 3] < 7.6)]; S = S[np.argsort(S[:, 3])]
D = S[:, :3] / np.linalg.norm(S[:, :3], axis=1, keepdims=True); az, up = np.arctan2(D[:, 2], D[:, 0]), D[:, 1]          # six bytes a star: azimuth, height (16 bits each), magnitude, colour index
rec = np.zeros(len(S), [('az', '<u2'), ('up', '<u2'), ('m', 'u1'), ('bv', 'u1')]); rec['az'] = np.round((az / (2 * np.pi) + .5) * 65535); rec['up'] = np.round((up + 1) / 2 * 65535); rec['m'] = np.round(np.clip((S[:, 3] + 1.6) * 25, 0, 255)); rec['bv'] = np.round(np.clip((S[:, 4] + .4) * 100, 0, 255))
json.dump(dict(source='HYG Database, astronexus, CC BY-SA', bytes='azimuth u16, height u16, (magnitude + 1.6) * 25 u8, (B-V + 0.4) * 100 u8', count=len(S), stars=base64.b64encode(rec.tobytes()).decode()), open(f'{out}/sky.json', 'w'))
print(len(film['cards']), 'cards', len(S), 'stars', *(f'{f} {os.path.getsize(out + "/" + f) // 1024} KB' for f in ('film.json', 'sky.json')))
