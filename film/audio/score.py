"""One tune, walked through every century. python3 audio/score.py OUT.wav  (reads the timeline from tools/timeline.js)"""
import json, subprocess, sys, os
import numpy as np
from kit import *

class Era:
    def __init__(s, tl, e, mus, fx): s.tl, s.e, s.id, s.t0, s.dur, s.mus, s.fx = tl, e, e['id'], e['t0'], e['dur'], mus, fx; s.beats = s.dur * 2
    def part(s, name): return Part(f'{s.id}-{name}')
    def put(s, p, g=1., rt=1.3, wet=.22, eq=None, at=0., bright=6500, size=1., tail=3.):
        x = p.render(tail); x = eq(x) if eq else x; s.mus.add(room(x, rt, wet, bright=bright, size=size) if wet else x, s.t0 + at, g); return s
    def sfx(s, y, t, g=.5, pan=0., wet=.12, rt=.9):
        y = st(y, pan) if y.ndim == 1 else y; s.fx.add(room(y, rt, wet) if wet else y, s.t0 + t, g); return s
    def cues(s, name): return [c['t'] - s.t0 for c in s.tl['cues'] if c['era'] == s.id and c['name'] == name]

def comp(p, key, chords, at=0, root=50, pat=((0, 'b'), (1, 'c'), (2, 'f'), (3, 'c')), vel=62, n=4):
    """bass on one, chord on two, fifth on three, chord on four"""
    for i, ch in enumerate(chords):
        b = at + i * n
        for q, k in pat:
            if k == 'b': p.note(key, b + q, .9, root - 12 + ch[0] % 12, vel + 8)
            elif k == 'f': p.note(key, b + q, .9, root - 12 + ch[2] % 12, vel + 4)
            elif k == 'c': p.note(key, b + q, .45, [root + x for x in ch], vel)
            elif k == 'h': p.note(key, b + q, .45, [root + x for x in ch], vel - 14)

def savanna(s):
    p = s.part('land').inst('kal', 108, 118, 74).inst('mar', 12, 92, 46).inst('tom', 117, 88, 64).inst('sh', 0, 70, 80, drum=True).inst('chr', 52, 54, 64)
    for b in range(0, 7):
        for q, n in ((0, 38), (.5, 45)): p.note('mar', b + q, .5, [n, n + 12][b % 2] + (4 if b % 4 == 3 and q else 0), 66)
        p.note('sh', b, .2, 70, 60).note('sh', b + .5, .2, 70, 84).note('sh', b + .75, .2, 70, 52)
        if b % 2 == 0: p.note('tom', b, .5, 41, 88).note('tom', b + 1.5, .5, 45, 66)
    p.tune('kal', [q for q in A1 if q[0] < 7], root=74, vel=98); p.note('chr', 0, 7, [50, 57, 62], 50); s.put(p, .95, 1.6, .25)
    p = s.part('stand').inst('tmp', 47, 116, 64).inst('hn', 60, 112, 46).inst('tp', 56, 104, 80).inst('tb', 57, 104, 88).inst('st', 48, 104, 64).inst('cy', 48, 96, 64, drum=True).inst('piz', 45, 110, 56).inst('ch', 52, 112, 64).inst('hp', 46, 108, 74).inst('gl', 9, 86, 84).inst('bn', 70, 108, 50).inst('wb', 115, 96, 70)
    for i in range(26): p.note('tmp', 8.4 + i / 16, .1, 45, 34 + 3 * i, hum=.004)
    for k, ns, v in (('st', [50, 57, 62, 66, 69], 104), ('tb', [38, 45, 50], 106), ('hn', [57, 62, 66], 100)): p.note(k, 10, 3.2, ns, v, late=-.12)
    p.note('cy', 10, 2, 49, 116).note('tmp', 10, 2, 38, 122).tune('tp', [(0, .5, -5), (.5, .5, 0), (1, .5, 2), (1.5, .5, 4), (2, 2, 7)], at=10, root=74, vel=108, late=-.07)
    for b, n in ((13, 50), (13.5, 57), (14, 54), (14.5, 57), (15, 52)): p.note('piz', b, .3, n, 78)
    p.note('bn', 13, .4, 38, 70).note('bn', 14, .4, 45, 70)
    for i, n in enumerate([50, 54, 57, 62, 66, 69, 74, 78, 81, 86, 90, 93]): p.note('hp', 16.2 + i / 12, 1.4, n, 78 + i)
    p.note('ch', 16.3, 2.2, [62, 66, 69, 74, 78], 104).note('gl', 17.2, 1, [86, 90, 93], 84).note('st', 16.3, 2.2, [50, 57, 66], 64)
    for b in (18, 18.5, 19, 19.5): p.note('wb', b, .2, 76 if b % 1 else 72, 92).note('piz', b, .3, 50 + 7 * int(b % 1 * 2), 80)
    p.note('tb', 20, .4, [46, 51, 57], 116).note('hn', 20, .4, [58, 64], 112); s.put(p, .8, 2.0, .3)
    p = s.part('sad').inst('tb', 57, 120, 60); p.note('tb', 20.7, .5, 58, 92).note('tb', 21.2, .8, 57, 86).glide('tb', 21.35, 21.95, 0, -1.4); s.put(p, .8, 1.2, .2)
    p = s.part('storm').inst('tk', 116, 122, 64).inst('dr', 43, 100, 64); [p.note('tk', b, 1, 38 + (b % 1 > 0) * 5, 84 + int(6 * (b - 22))) for b in (22.4, 23, 23.25, 23.5, 23.75)]; p.note('dr', 22, 2.6, [26, 38], 78); s.put(p, .85, 2.4, .35)
    s.sfx(crickets(7), 0, .25, wet=0).sfx(birds(4.4, 1), 0, .34, wet=.2)
    for t in s.cues('slip'): s.sfx(slide(320, 1650, .82), t, .24, wet=.25).sfx(whoosh(.7, k=2), t, .5)
    for t in s.cues('plop'): s.sfx(plop(520), t, .5)
    for t in s.cues('twinkle'): s.sfx(twinkle(1.3, 14, 3, 2100), t, .16, .3, .35, 1.8)
    for t in s.cues('lick'): s.sfx(bp(noise(.42, 'lick'), 500, 2600) * np.sin(np.pi * tt(.42) / .42) ** 2 * (1 + .7 * np.sin(2 * np.pi * 21 * tt(.42))), t - .1, .42)
    for i, t in enumerate(s.cues('clack')): s.sfx(clack(i), t, .6, .15)
    for t in s.cues('thumb'): s.sfx(clack(9), t, .5).sfx(voice([(0, 260), (.08, 520), (.5, 380), (.6, 240)], .6, ((760, 120, 1), (1250, 160, .7), (2700, 260, .3))), t + .02, .34)
    for t in s.cues('thunder'): s.sfx(thunder(3.4, 1), t, .8, wet=.3, rt=2.2)
    for t in s.cues('fire'): s.sfx(fire(1.6, 1) * np.minimum(1, (1.6 - tt(1.6)) / .6), t, .5)
    for t in s.cues('whoosh'): s.sfx(whoosh(.45, k=4), t - .15, .6)

def street80(s):
    n = int(s.beats); p = s.part('song').inst('acc', 21, 92, 58).inst('har', 22, 74, 80).inst('gt', 25, 92, 42).inst('ny', 24, 86, 88).inst('bs', 32, 108, 64).inst('dr', 40, 84, 64, drum=True).inst('gl', 9, 62, 92).inst('sg', 48, 50, 64)
    ch = (CH['A1'] + CH['A2'])[:-(-n // 4)]
    p.tune('acc', [q for q in A1 + [(b + 16, d, v) for b, d, v in A2] if q[0] < n], root=74, vel=88); p.tune('har', [q for q in A1 + [(b + 16, d, v) for b, d, v in A2] if 4 <= q[0] < n], root=74, oct=0, vel=68)
    for i, c in enumerate(ch):
        for b in range(4):
            q = i * 4 + b
            if q >= n: break
            if b % 2 == 0: p.note('bs', q, .95, 38 + (c[0] % 12 if b == 0 else c[2] % 12) - (12 if c[0 if b == 0 else 2] % 12 > 7 else 0), 92)
            for h, v in ((0, 48), (.5, 66)): p.note('gt', q + h, .42, [50 + x for x in c] + [62 + c[0] % 12], v + (10 if b % 2 else 0), hum=.006)
            p.note('ny', q, .5, 62 + c[(b * 2) % 3], 62).note('ny', q + .5, .5, 62 + c[(b * 2 + 1) % 3], 56)
            p.note('dr', q, .2, 36 if b % 2 == 0 else 38, 66).note('dr', q + .5, .2, 42, 58).note('dr', q, .2, 42, 50)
        p.note('sg', i * 4, 4, [62 + x for x in c], 52)
    p.note('gl', 3.5, 1, 93, 60).note('gl', 7, 1, [86, 90], 58); s.put(p, .95, 1.1, .2, lambda x: hp(x, 60))
    s.sfx(birds(s.dur + .5, 2), 0, .5, wet=.15)
    r = rng('bells', s.id)
    for t in np.arange(.7, s.dur - .4, 1.15): s.sfx(bikebell(int(t * 10)), t + r.random() * .5, .2 + .16 * r.random(), r.uniform(-.8, .8), .25)

def phone(s):
    n = int(s.beats); lo = lambda x: lp(x, 5200) + .25 * hp(x, 5200); p = s.part('lofi').inst('ep', 4, 108, 58).inst('vb', 11, 78, 84).inst('bs', 33, 112, 64).inst('dr', 0, 96, 64, drum=True).inst('pd', 89, 44, 64)
    M9 = [[0, 7, 11, 14, 16], [-3, 4, 7, 12, 14], [-7, 0, 4, 9, 11], [-5, 2, 5, 9, 12]]
    for i in range(-(-n // 4)):
        c = M9[i % 4]; p.note('ep', i * 4, 1.9, [62 + x for x in c], 58, hum=.02).note('ep', i * 4 + 2.6, 1.2, [62 + x for x in c[1:]], 46, hum=.02).note('bs', i * 4, 1.6, 50 + c[0] - 12, 92).note('bs', i * 4 + 2.66, 1.1, 50 + c[0] - 12 + (12 if i % 2 else 7), 78).note('pd', i * 4, 4, [50 + x for x in c[:4]], 50)
        for b, k, v in ((0, 36, 104), (1.66, 36, 72), (2, 38, 90), (2.66, 36, 88)): p.note('dr', i * 4 + b, .2, k, v)
        for h in range(4): p.note('dr', i * 4 + h, .1, 42, 58).note('dr', i * 4 + h + .66, .1, 42, 40)
    p.tune('vb', [q for q in A1 if q[0] < n], root=74, vel=76, late=.03); s.put(p, .95, 1.5, .24, lo)
    s.sfx(rain(s.dur + 1.2, 1) * np.minimum(1, np.minimum(tt(s.dur + 1.2) / .8, (s.dur + 1.2 - tt(s.dur + 1.2)) / 1.0))[:, None], -.4, .2, wet=0)
    for t, f in ((1.4, 1318.5), (3.9, 1174.7), (6.1, 1318.5)): s.sfx(ding(f), t, .13, .35, .2)
    cr = (rng('vinyl').random(n_(s.dur)) > 1 - 9 / SR) * 1.; s.sfx(bp(cr, 900, 6000) * 5, 0, .25, wet=0)

SCORE = {k: v for k, v in globals().items() if callable(v) and getattr(v, '__code__', None) and v.__code__.co_varnames[:1] == ('s',) and v.__module__ == '__main__'}

def main(out):
    tl = json.loads(subprocess.run(['node', os.path.join(HERE, '../tools/timeline.js')], capture_output=True, text=True, check=True).stdout); T = tl['total']; mus, fx = Bus(T), Bus(T)
    for i, e in enumerate(tl['eras']):
        E = Era(tl, e, mus, fx)
        if e['id'] in SCORE: SCORE[e['id']](E)
        else: print('silent:', e['id'])
        if i and not e.get('cut'): fx.add(room(st(whoosh(1.5, k=i, peak=.62)), 1.8, .3), e['t0'] - .75, .24).add(room(st(twinkle(1.0, 12, i, 2349), .2), 2., .4), e['t0'] - .35, .07)
    G = {'savanna': 'dirt', 'street80': 'stone', 'phone': 'wet'}
    for i, q in enumerate(tl['steps']):
        if not q['air']: fx.add(step(G.get(q['era'], q['ground']), i), q['t'], .34, -.05 + .1 * q['side'])
    for i, q in enumerate(tl['paws']): fx.add(paw(i), q['t'], .28, -.35)
    m, f = mus.x[:n_(T)], fx.x[:n_(T)]; rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9); print('music rms %.1f  fx rms %.1f  peaks %.2f %.2f' % (rms(m), rms(f), np.abs(m).max(), np.abs(f).max()))
    y = master(m * db(-17 - rms(m)) + f * .8); fade = np.minimum(1, (T - np.arange(len(y)) / SR) / .5); save(out, y * fade[:, None]); print('wrote', out, 'rms %.1f' % rms(y))

if __name__ == '__main__': sys.path.insert(0, HERE); main(sys.argv[1])
