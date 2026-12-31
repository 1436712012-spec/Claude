#!/usr/bin/env python3
"""0.000127 - the score.  The number is the tune: 5 0 6 1 2 7 = sol, rest, la, do, re, ti (1 = C).
Lorenz drops the last three digits, so the film keeps playing 5 0 6 and three keys that make no sound.
The title gives them back; the note after ti belongs to whoever is listening.

  score.py <section> [...]      sections run independently and can be rendered in parallel"""
import sys
from orch import *
A0 = 'A1 E2'

def origin():
    """one note and its overtones; then exactly one thing goes wrong (E becomes E flat)"""
    s = Stage(0, 24); b, d, k = E('bang'), E('dive'), E('black'); f0 = hz(24); H = range(1, 25)
    def att(i, q): e = np.clip((q - .20 * i ** 1.2) / 1.8, 0, 1); return e * e * (3 - 2 * e)
    y = partials(k - b, [f0 * h for h in H], [h ** -.62 * (.30 if h in (7, 11, 13, 14, 17, 19, 21, 22, 23) else 1) for h in H], 1, (.05, .3), .7, .9, att)
    s.B['pad'].add(pk(y, -13) * env(len(y), [(0, 0), (.05, .8), (1.4, 1), (5, .62), (d - b, .50), (k - b, .95)])[:, None], b)
    s.P(E('eye'), 'C2 C3', 58, 6, -1); s.strings(E('eye'), 'C2 C3 G3', k - E('eye'), -11, att=2.6, rel=.04); s.strings(9.7, 'E4', 4.75, -10, att=2.2, rel=.9)
    w = V('p3', 0) + .75; s.strings(w, 'Eb4', k - w, -8, att=.6, rel=.04); s.P(w, 'Eb5', 52, 3, -2)
    s.strings(d, 'C4 Db4 G4 Ab4 C5 Db5', k - d, -13, att=.6, rel=.03, trem=True, shape=[(0, .10), (.5, .5), (1, 1.9)]); s.play('TimpaniRolls', 'C2', d, k - d, -9, 70, 'drm', .1, .8, .03, shape=[(0, .1), (1, 1.6)])
    s.save('origin')

def typing():
    s = Stage(20, 38); k = EV['key']
    for i, n, v, d in ((2, 'G4', 66, .95), (4, 'A4', 66, .62), (5, 'C4', 62, .60), (6, 'D4', 64, .60), (7, 'B4', 68, 3.6)): s.P(k[i], n, v, d, 1.5)
    s.strings(24.2, 'C2 G2', 5.0, -14, att=2.4, rel=1.8); s.pad(24.0, 'C3 G3 D4', 5.2, -19, 2.2, 2.)
    for i, n in ((2, 'G4'), (4, 'A4'), (5, 'C4'), (6, 'D4'), (7, 'B4')): s.P(V('a2', 2, i), n, 46, .5 if i < 7 else 1.2, -3.)
    s.strings(30.0, 'A1 E2', 3.4, -14, att=1.6, rel=1.); s.P(k[10], 'G4', 70, .36, 2.); s.P(k[12], 'A4', 72, 1.5, 2.); s.missing(34.44, .30, 1.)
    s.save('typing')

def coffee():
    """a transistor radio in the next room; when the milk turns into a hurricane the small music becomes weather"""
    s = Stage(35, 57); R = Stage(35, 45); b = .70; m = E('melt')
    bars = [('C2', 'E3 B3 D4'), ('A1', 'G3 C4 E4'), ('D2', 'F3 C4 E4'), ('G1', 'F3 A3 E4')]
    for i, (lo, ch) in enumerate(bars):
        t = 35.42 + i * 3 * b; R.pizz(t, lo, 2); R.pizz(t + 2 * b, K(lo) + 7, -3)
        for j, q in ((1, -5), (1.67, -9), (2, -8)): R.P(t + j * b, ch, 56, .5, q, soft=.3)
        for j in (0, 1, 1.67, 2, 2.67): R.B['drm'].add(hp(lp(rng('br', i, j).standard_normal(n_(.16)), 7000), 2500) * np.exp(-tt(.16) / (.05 if j % 1 else .03)).astype(f32), t + j * b, -34 if j % 1 else -29)
    R.line('ClarinetSus', 35.42 + b, 'G4:1.7 -:1.3 A4:2.6', b, -4, 62, 'plk', .1, .06, .3)
    x = sum(R.B[k].x for k in ('pno', 'plk', 'drm')); mono = x.mean(1); small = bp(mono, 330, 3300, 2); small = np.tanh(small * 5) / 5 + bp(rng('hiss').standard_normal(len(x)), 900, 5200) * .0016; small = st(small, .34); n = len(x); open_ = env(n, [(0, 0), (m - 35 - .2, 0), (m - 35 + 1.2, 1), (12, 1)], 's')[:, None]; out = env(n, [(0, 1), (m - 35 + .9, 1), (m - 35 + 3.0, 0)], 's')[:, None]
    s.B['plk'].x[:n] += (small * 1.15 * (1 - open_) + x * open_) * out
    s.pad(m - .3, 'A2 E3 G3 C4 B3', 2.6, -14, 1.2, 1.6); s.pad(42.8, 'Ab2 Eb3 G3 C4 G4', 5.0, -12, 1.5, 1.6, spread=1.)
    s.strings(42.9, 'Ab1 Ab2 Eb3 C4', 4.4, -10, att=1.8, rel=1.); s.strings(V('a4', 2), 'G4 C5', 2.6, -11, att=1., rel=1.); s.play('FHornSus', 'Ab2', V('a4', 2), 2.4, -9, 60, 'str', .3, .6, .8); s.play('FHornSus', 'Eb3', V('a4', 2) + .1, 2.4, -10, 60, 'str', -.2, .6, .8)
    f = E('fall'); e = V('a5', 2) - .12; s.strings(46.9, 'Db2 Ab2 F3 C4 G4', e - 46.9, -9, att=1.4, rel=.12, shape=[(0, .5), (.55, .8), (1, 2.0)]); s.strings(f, 'C5 Db5 G5', e - f, -12, att=.4, rel=.1, trem=True, shape=[(0, .2), (1, 2.)]); s.play('TimpaniRolls', 'Db2', 47.4, e - 47.4, -8, 80, 'drm', 0, 1., .08, shape=[(0, .15), (1, 1.8)])
    s.play('SViolinVib-Quiet', 'G5', e + .1, 2.6, -15, 50, 'str', -.1, .5, .8)                          # the eye of the storm
    for i in range(3): s.hit(V('a5', 2, 5 + i), i, 3.5)
    s.save('coffee')

def butterfly():
    s = Stage(52.5, 73); w = E('beat')
    s.pad(53.1, 'F2 C3 G3 A3 E4', 5.4, -14, 2.4, 2.4); s.harp(55.05, 'G4', -3); s.glock(55.65, 'G6', -13, .5); s.harp(56.25, 'A4', -3); s.glock(56.85, 'A6', -13, -.5)
    s.harp(V('b1', 2), 'F3 C4 G4 A4 E5 G5', -4, .085); s.pad(59.4, 'D2 A2 F3 C4 E4', 2.2, -14, .9, 1.4); s.strings(59.7, 'D2 A2 F3', 2.0, -13, att=.8, rel=1.)
    s.play('FluteSusNV', 'G5', V('b2', 0), 1.35, -9, 62, 'str', -.12, .10, .45); s.play('FluteSusNV', 'A5', V('b2', 1), 2.1, -9, 62, 'str', -.12, .10, .9)
    s.strings(61.7, 'F2 C3 A3 C4', 2.5, -12, att=.8, rel=.10); s.strings(63.0, 'E5 A5 C6', w - 63.0, -13, att=.3, rel=.02, trem=True, shape=[(0, .1), (1, 2.2)]); s.play('BassoonVib', 'F3', 61.9, 2.2, -13, 60, 'str', .2, .4, .3)
    s.pad(w + .55, 'F1 C2', 5.0, -13, 1.8, 2.0, harm=(1, .4, .1)); s.P(68.42, 'G4', 58, .75, .5); s.P(69.18, 'A4', 58, 3.0, .5)
    s.save('butterfly')

def wind():
    """sixteen threads: sixteen voices, one after another"""
    s = Stage(69, 78); sc = 'A2 C3 E3 G3 A3 C4 D4 E4 G4 A4 C5 D5 E5 G5 A5 C6'.split()
    for i, k in enumerate(sc): t = 70.9 + 3.9 * (i / 15.) ** .8; s.harp(t, k, -5 + i * .25, pan=(-1) ** i * .5); s.play('ViolinEnsPizz' if K(k) > 60 else 'CelloEnsPizz', k, t + .03, .3, -6 + i * .3, 80, 'plk', (-1) ** i * .4)
    s.strings(70.2, 'A1 A2 E3', 4.75, -9, att=1.6, rel=.25, shape=[(0, .3), (1, 1.7)]); s.strings(71.4, 'A3 E4 G4 C5', 3.55, -13, att=1., rel=.2, trem=True, shape=[(0, .15), (1, 2.)]); s.save('wind')

def chain():
    """falling thirds: the same two notes over chord after chord - every cause hears them differently"""
    s = Stage(74.8, 109); cut = [(75., E('fish'), 11), (E('fish'), E('beans'), 11), (E('beans'), E('field'), 13), (E('field'), E('pork'), 12)]
    B = np.concatenate([np.linspace(a, b, n + 1)[:-1] for a, b, n in cut] + [[E('pork')]]); at = lambda q: float(np.interp(q, np.arange(len(B)), B))
    H = [(0, 'A', 'A1', 'A2 E3 C4'), (6, 'A', 'F1', 'F2 C3 A3'), (11, 'A', 'D2', 'D2 A2 F3'), (15, 'A', 'Bb1', 'Bb1 F2 D3'), (19, 'A', 'G1', 'G2 D3 Bb3'), (22, 'A', 'Eb2', 'Eb2 Bb2 G3'), (26, 'Ab', 'C2', 'C2 G2 Eb3'), (29, 'Ab', 'Ab1', 'Ab1 Eb2 C3'), (32, 'Ab', 'F1', 'F2 C3 Ab3'), (35, 'A', 'C2', 'C2 G2 E3'), (39, 'A', 'A1', 'A2 E3 C4'), (43, 'A', 'F1', 'F2 C3 A3'), (47, 0, 0, 0)]
    def chord(q): return [h for h in H if h[0] <= q][-1]
    for i, (q, top, lo, ch) in enumerate(H[:-1]):
        t, u = at(q), at(H[i + 1][0]); big = q >= 35; z = -13 + (q > 10) * 1 + (q > 21) * 1.5 + (q >= 32) * 1 + big * 1.
        s.strings(t, ch, u - t, z, att=.25 if q else .8, rel=.5, quiet=not big and q < 26)
        if 22 <= q < 35:
            for k in ch.split()[1:]: s.play('FHornSus', k, t, u - t, -13 + (q - 22) * .28, 70, 'str', .3, .2, .3)
    for i in range(47 * 4):                                            # sixteenths
        q = i / 4.; t = at(q); _, top, lo, ch = chord(q); g = -.9 * (i % 4 > 0); seg = 0 if q < 11 else 1 if q < 22 else 2 if q < 35 else 3
        if i % 4 == 0 and (q % 2 == 0 or seg == 2): s.pizz(t, lo, -2.5 + seg * .3)
        if i % 8 == 6: s.pizz(t, K(lo) + 12, -8)
        if i % 2 == 0:                                                 # 5 0 6 in eighths, three against four
            j = (i // 2) % 3
            if j != 1: s.pizz(t, 'G3' if j == 0 else top + '3', -5 + g)
        if seg >= 1 and (i % 3) != 1: s.marimba(t, 'G4' if i % 3 == 0 else top + '4', -9 + g + (seg == 2) * 1.5, .35 if i % 3 else -.2)
        if seg == 2: s.spic(t, ('G4', 'G4', top + '4')[i % 3] if i % 2 else K(ch.split()[-1]) + 12, -11 + (q - 22) * .22 + g, 84)
        if seg == 3 and i % 2 == 0: s.pizz(t, K(ch.split()[(i // 2) % 3]) + 24, -10)
        if seg in (1, 2) and i % 4 == 0: s.drum(t, 'low' if q % 2 == 0 else 'mid', -17 + (seg == 2) * 4 - (q % 2) * 3, i)
        if seg == 2 and q >= 32: s.drum(t, 'mid', -19 + (q - 32) * 1.6, i, (-1) ** i * .3)
        if i % 2 == 1 or seg == 2: s.B['drm'].add(hp(rng('sh', i).standard_normal(n_(.05)), 5000) * np.exp(-tt(.05) / .012).astype(f32), t, -41 + g + seg, .25)
    f = E('field'); s.drum(f, 'big', -8); s.line('FHornSus', at(35), 'G3:2 -:1 A3:4.6 -:.4 C4:2 A3:2', at(36) - at(35), -7, 80, 'str', -.25, .12, .4); s.line('ViolinEnsSusVib', at(35), 'G4:2 -:1 A4:4.6 -:.4 C5:2 A4:2', at(36) - at(35), -9, 88, 'str', -.3, .2, .5)
    p = E('pork'); s.drum(p, 'low', -14); s.pizz(p, 'C2', -4); s.harp(p, 'C3 G3 C4 E4', -9, .02)
    u = E('lift'); s.pizz(u, 'G3', 0); s.marimba(u, 'G4', -3); s.pizz(u + .56, 'A3', 0); s.marimba(u + .56, 'A4', -3); s.missing(103.72, .28, 0.)
    s.strings(103.9, 'A1 E2', 4.6, -10, att=2.0, rel=1.4, shape=[(0, .2), (.55, 1.2), (1, .8)]); s.save('chain')

def qin(s, t, key, dur=3.2, lvl=-6., bend=None, vib=.18, seed=0):
    """seven-string zither: silk string, left hand sliding and trembling"""
    f = hz(K(key)); g = (lambda u: (np.interp(u, *np.array(bend, float).T) if bend else 0) + vib * np.sin(TAU * 4.6 * u) * np.clip((u - .35) / .5, 0, 1) * np.exp(-u / 1.8)); y = pluck(f, dur, .34, .9972, seed, ((95, 5), (210, 4), (520, 2)), .13, g); y = lp(y, 3600, 1); y[:n_(.02)] += lp(rng('nail', seed, key).standard_normal(n_(.02)), 3000) * .25 * np.exp(-tt(.02) / .004).astype(f32); s.B['plk'].add(loud(y, -26), t, lvl + 6, -.08)

def rain():
    """209 BC. sol = the order. rest = the river in flood. la = 'we are not going'."""
    s = Stage(104.5, 145); th = EV['thunder']; u = E('turn')
    s.strings(106.6, 'A1 E2', 11.2, -13, att=2.5, rel=.5, nv=True); s.pad(106.4, 'A2 E3', 11.4, -18, 2.5, .6)
    qin(s, 107.05, 'A2', 4, -4); qin(s, 108.7, 'E3', 3, -6, seed=1); qin(s, V('d1', 1), 'G3', 3.4, -3, [(0, 0), (.55, 0), (.85, 2), (9, 2)], seed=2); qin(s, 112.75, 'E3', 2, -7, [(0, 0), (.25, 0), (.5, -2), (9, -2)], seed=3)
    for i in range(4): s.drum(Vend('d2', min(i, 3)) + .06, 'low', -11 + i, i)
    s.drum(th[3], 'big', -2); s.drum(th[3] + .03, 'low', -3); s.play('Timpani', 'A2', th[3], 1., -8, 100, 'drm')
    qin(s, 119.15, 'A2', 2.5, -7, seed=4); qin(s, 121.25, 'G3', 1.6, -1, seed=5); s.harp(121.25, 'G4', -8)          # sol ... (they decide) ... la
    qin(s, u, 'A3', 4, 2, seed=6); s.harp(u, 'A4', -5); s.drum(u, 'big', -7)
    f = th[4]; t = u + .9; i = 0
    while t < f - .05: x = (t - u) / (f - u); s.drum(t, 'big' if i % 4 == 0 else 'mid', -17 + 13 * x - (i % 4 > 0) * 3, i, ((i * 7) % 5 - 2) * .22); s.drum(t + .02, 'low', -20 + 12 * x, i + 50) if i % 2 == 0 else None; t += .62 * (1 - x) ** 1.25 + .105; i += 1
    for j, q in enumerate(np.arange(u + 1.2, f - .1, .24)): x = (q - u) / (f - u); s.spic(q, ('A2', 'E3', 'G3', 'A3')[j % 4], -13 + 10 * x, 90); s.spic(q, ('A1', 'A1', 'A2', 'E2')[j % 4], -14 + 9 * x, 90)
    s.strings(u + .4, 'A1 E2 A2 E3', f - u - .4, -11, att=1.2, rel=.2, quiet=False, shape=[(0, .3), (1, 1.9)]); [s.play('FHornSus', k, V('d4', 1), f - V('d4', 1), -8, 96, 'str', p, .5, .1, shape=[(0, .3), (1, 1.8)]) for k, p in (('A2', .3), ('E3', .1), ('A3', -.2), ('C4', -.3))]
    for k, l in (('big', 3), ('low', 3), ('bombo', 0)): s.drum(f, k, l, 9)
    s.play('Timpani', 'A2', f, 1.5, -2, 120, 'drm'); s.play('TubaSus', 'A1', f, 1.0, -7, 100, 'str', .2, .01, .8); s.strings(f, 'A1 A2', .9, -5, att=.01, rel=1.0, quiet=False)
    a = V('d4', 4) - .12; ch = [(a, 'F1 F2 C3 A3 C4'), (V('d4', 5), 'G1 G2 D3 B3 D4'), (V('d4', 6), 'E2 B2 G3 B3'), (V('d4', 7), 'A1 A2 E3 C4 E4'), (134.6, 0)]
    for (t, c), (z, _) in zip(ch, ch[1:]): s.strings(t, c, z - t + .1, -10, att=.35, rel=.9, quiet=False)
    s.line('SViolinVib', a, 'G4:.75', 1, -6, 90, 'str', -.12, .05, .15); s.play('SViolinVib', 'A4', a + .70, 1.35, -5, 90, 'str', -.12, .06, .4)
    for t, k, d in ((V('d4', 5), 'D5', .9), (V('d4', 6), 'E5', .75), (V('d4', 6) + .72, 'D5', .5), (V('d4', 7), 'C5', .7), (V('d4', 7) + .66, 'A4', 1.5)): s.play('SViolinVib', k, t, d, -6, 90, 'str', -.12, .05, .4)
    h = E('hand'); s.strings(h - .1, 'F1 F2 C3 A3 E4 G4', 2.6, -9, att=.5, rel=.05, shape=[(0, .7), (.5, 1.2), (1, 1.)]); s.play('FHornSus', 'A3', h, 2.4, -10, 60, 'str', .2, .4, .05); s.P(h, 'F2 C3 G3 A3 E4', 56, 2.5, -4, roll=.03, rel=.08); s.save('rain')

def petrov():
    s = Stage(140.5, 173); L = EV['launch']; no = E('no'); g = E('satellite')
    s.strings(141.6, 'G1 G2 Ab2', g - 141.6, -13, att=2.5, rel=.12, nv=True, shape=[(0, .5), (1, 1.3)]); s.strings(143.5, 'Db3 D3', g - 143.5, -17, att=2., rel=.1, trem=True, shape=[(0, .3), (1, 1.4)])
    y = partials(5.1, [hz(k) for k in (88, 88.12, 89, 95, 95.1, 100)], (1, 1, .6, .35, .35, .18), 5, (.15, .5), .7, 1.); s.B['pad'].add(pk(y, -27) * env(len(y), [(0, 0), (.5, .8), (3.6, 1), (5.0, 0)])[:, None], g)
    s.play('SViolinVib-Quiet', 'E6', g + .1, 4.6, -20, 40, 'str', -.4, 1.2, .1); s.pad(g, 'G1 D2', 4.8, -15, .6, .1, harm=(1, .3))
    for i, t in enumerate(L):
        for k, p in ((41 + i, .2), (47 + i, -.1), (52 + i, .1)): s.play('TromboneSus', k, t, .13 if i < 4 else .7, -7 + i * .6, 110, 'str', p, .004, .12)
        s.play('TubaSus', 29 + i, t, .13 if i < 4 else .8, -6, 100, 'str', .1, .004, .15); s.drum(t, 'big', -6 + i, i)
    s.strings(L[4] + .4, 'G1 Ab2 D3 Eb3 A3 Bb3', no - L[4] - .45, -14, att=1.5, rel=.03, trem=True, quiet=False, shape=[(0, .35), (.55, .8), (1, 1.9)])
    d = E('dawn'); s.P(d + .04, 'F2 C3 E3 G3 A3', 58, 1.95, -3, roll=.035); s.P(d + .04, 'A4', 68, 1.9, 2)                # la, after a long rest
    for t, c in ((165.0, 'C2 G2 E3 G3'), (167.0, 'D2 A2 F3 C4'), (169.0, 'G2 D3 F3 A3')): s.P(t, c, 52, 1.95 if t < 169 else 1.9, -5, roll=.03, rel=.12 if t > 168 else .4)
    for t, k, u in ((165.0, 'G4', 1.4), (166.4, 'E4', .6), (167.0, 'D4', .9), (168.0, 'F4', .9), (169.0, 'G4', 1.9)): s.P(t, k, 60, u, 0, rel=.12 if t > 168 else .4)
    for t, c, u in ((d, 'F1 F2 C3 A3 E4', 2.1), (165.0, 'C2 G2 E3 C4 G4', 2.1), (167.0, 'D2 A2 F3 C4 E4', 2.1), (169.0, 'G1 G2 D3 A3 C4', 1.95)): s.strings(t, c, u, -10.5, att=.7, rel=.9 if t < 169 else .06)
    s.save('petrov')

def rock():
    """a hundred futures leave the same stone: glissandi that part"""
    s = Stage(170.5, 194); a, k, h = E('fan'), E('pick'), E('hit')
    s.pad(171.05, 'D1 A1', h - 171.05, -11, 1.8, .03, harm=(1, .5, .2)); s.play('OrganQuietPedal', 'D2', 171.3, h - 171.3, -17, 60, 'pad', 0, 2.5, .03); s.strings(173.6, 'D5 Eb5', h - 173.6, -19, att=3, rel=.03, trem=True, shape=[(0, .4), (.7, .8), (1, 2.)])
    n = n_(h - a); t = np.arange(n) / SR; r = rng('fan'); y = np.zeros((n, 2), f32)
    for i in range(48): x = (i / 47. - .5) * 2; f = 293.66 * 2 ** (x * 1.6 * (1 - np.exp(-t / 1.9)) + .004 * r.standard_normal()); g = np.ones(n) * np.where(t < k - a, 1., np.exp(-np.maximum(0, t - (k - a)) / (.25 if abs(x + .16) > .03 else 9))); y += st(np.sin(TAU * np.cumsum(f) / SR + r.random() * 6) * g * (.4 + .6 * r.random()), x)
    s.B['pad'].add(pk(y, -17) * env(n, [(0, 0), (.5, .6), (3.5, 1), (h - a - .02, 1), (h - a, 0)])[:, None], a)
    s.play('TimpaniRolls', 'D2', k, h - k, -4, 110, 'drm', 0, .6, .02, shape=[(0, .15), (1, 2.)]); [s.play('FHornSus', q, k + .1, h - k - .1, -7, 100, 'str', p, .8, .02, shape=[(0, .2), (1, 2.)]) for q, p in (('D3', .3), ('A3', 0), ('Eb4', -.3))]
    s.play('SViolinVib-Quiet', 'A5', 184.5, 2.2, -14, 45, 'str', -.2, .5, .7); s.play('SViolinVib-Quiet', 'G5', 186.9, 2.8, -14, 45, 'str', -.2, .5, .9); s.strings(185.0, 'A2 E3', 3.0, -16, att=1.2, rel=1.); s.strings(188.0, 'F2 C3 A3', 3.3, -12, att=1.6, rel=.7); s.save('rock')

def flames():
    """twenty generations: at each step half of the voices fall silent, until one flame and one note are left"""
    s = Stage(190.5, 212); a, o = E('gen'), E('one'); q = lambda i: a + (1 - (1 - i / 20.) ** (1 / 1.55)) * (o - a)
    H = [(191.0, 'F1 F2 C3 A3 C4 A4 C5', 'F A C G'), (194.5, 'C2 G2 E3 C4 G4 E5', 'C E G A'), (198.0, 'A1 A2 E3 C4 A4 E5 A5', 'A C E G'), (201.4, 'F1 F2 C3 A3 C4 F4', 'F A C G'), (203.3, 'C2 G2 E3 G3', 'C E G'), (o - .05, 0, 0)]
    for (t, c, _), (z, _, _) in zip(H, H[1:]): s.strings(t, c, z - t + .1, -10.5 + (t == 198.) * 1.5 - (t > 201) * 2, att=.9, rel=.9 if z < o - .1 else .25, quiet=t > 201, shape=[(0, .8), (.6, 1.15), (1, 1.)])
    s.play('FHornSus', 'C3', 194.5, 3.4, -11, 70, 'str', .3, .6, .6); s.play('FHornSus', 'E3', 198.0, 3.2, -10, 70, 'str', .3, .6, .8)
    r = rng('gen')
    for i in range(20):
        t = q(i); c = [h for h in H if h[0] <= t][-1][2].split(); n = 21 - i
        for j in range(n):
            k = K(c[int(r.integers(len(c)))] + str(int(r.integers(3, 6)))) if i < 19 else 67; w = r.random(); u = t + r.random() * .05 * (n > 1); g = -8 - 8 * np.log10(n) + r.uniform(-2, 1)
            (s.harp(u, [k], g + 2, pan=r.uniform(-.8, .8)) if w < .45 else s.glock(u, max(67, k + 12), g - 5, r.uniform(-.8, .8)) if w < .62 else s.P(u, [k], 50, 1.6, g + 1) if w < .85 else s.marimba(u, k, g, r.uniform(-.8, .8)))
    s.play('ViolaEnsSusVib-Quiet', 'G4', 203.4, o - 203.4, -9, 55, 'str', 0, 1., .5); s.P(o, 'G4', 70, 1.75, 2); s.P(207.0, 'A4', 66, 2.2, 2); s.missing(207.75, .30, 1.); s.save('flames')

def box():
    """one tune, two keys at once: alive on the left, dead on the right"""
    s = Stage(208.5, 220); z = E('shut'); al, de = V('g1', 3), V('g1', 4); u = .30; i = 0; t = 209.35
    A, D = 'C5 E5 G5 A5 G5 E5'.split(), 'C5 Eb5 G5 Ab5 G5 Eb5'.split()
    while t < z - .02:
        x = np.clip((t - 211.) / 1.6, 0, 1); ga = -4 + 3 * (al <= t < de); gd = -5 + 3 * (t >= de) - 20 * (1 - x)
        s.glock(t, K(A[i % 6]), ga - 6, -.7, .6); s.harp(t, A[i % 6], ga - 5, pan=-.6)
        if x > .02: s.glock(t + .012, K(D[i % 6]), gd - 6, .7, .6); s.harp(t + .012, D[i % 6], gd - 5, pan=.7)
        if i % 6 == 0: s.pizz(t, 'C2', -4)
        if i % 6 == 3: s.pizz(t, 'G2', -6)
        t += u; i += 1
    x = E('xray'); s.strings(x, 'C3 G3', z - x, -14, att=.8, rel=.03); s.strings(x + .3, 'E4', z - x - .3, -15, att=.8, rel=.03); s.strings(x + .3, 'Eb4', z - x - .3, -14, att=.8, rel=.03); s.save('box')

def napkin():
    """Barcelona: the same two notes over a falling Andalusian bass"""
    s = Stage(216.5, 231); u = .1857; t = 217.05; C = [('A2', 'E3 A3 C4 E4 A4'), ('G2', 'D3 G3 B3 D4 G4'), ('F2', 'C3 F3 A3 C4 A4'), ('E2', 'B2 E3 G#3 B3 E4')]; T_ = ['A4', 'G4', 'A4', 'G#4']
    def g(t, k, l, seed): y = pluck(hz(K(k)), 2.6, .42, .9958, seed, ((102, 5), (205, 4), (380, 2)), .2); s.B['plk'].add(loud(lp(y, 5200, 1), -25), t, l + 1, .12)
    for b in range(4):
        lo, ch = C[b]; ch = ch.split(); g(t, lo, -2, b); pat = [0, 2, 3, 4, 3, 2, 1, 2, 3, 4, 3, 2, 3, 2]
        for j, p in enumerate(pat): g(t + (j + 1) * u + rng(b, j).normal() * .004, ch[p], -8 + 2 * (p == 4), b * 20 + j)
        g(t + 7.5 * u, T_[b], -3, 90 + b); t += 15 * u
    for j, k in enumerate('E2 B2 E3 G#3 B3 E4'.split()): g(228.22 + j * .012, k, -3, 200 + j)
    s.strings(222.6, 'F2 C3', 2.7, -17, att=1.2, rel=.5); s.strings(225.4, 'E2 B2 G#3', 3.05, -15, att=1.2, rel=.05, shape=[(0, .5), (1, 1.5)]); s.save('napkin')

def stadium():
    s = Stage(228, 248); a, bk, z = E('stadium'), E('break'), E('ghosts'); u = .125; i = 0; H = [(a, 'A1', 'A2 C3 E3 A3'), (231.0, 'F1', 'F2 A2 C3 F3'), (233.5, 'D2', 'D2 F2 A2 D3'), (236.0, 'E2', 'E2 G#2 B2 E3')]
    while a + i * u < z - .02:
        t = a + i * u; x = (t - a) / (z - a); _, lo, c = [h for h in H if h[0] <= t + 1e-6][-1]; c = c.split(); solo = t > V('g3', 5) - .05
        s.spic(t, K(c[[0, 2, 3, 1, 2, 3, 0, 3][i % 8]]) + 12, -14 + 7 * x + (i % 4 == 0) * 1.5, 92)
        if i % 2 == 0 and not solo: s.spic(t, lo, -13 + 5 * x, 90)
        if not solo and i % 16 in (0, 6, 10, 14): s.drum(t, 'bombo', -9 + 4 * x, i)
        if not solo and i % 16 in (4, 12): s.drum(t, 'mid', -13 + 4 * x, i, .2)
        if not solo and i % 2: s.drum(t, 'rim', -25 + 5 * x, i, -.3)
        i += 1
    for (t, lo, c), (q, _, _) in zip(H, H[1:] + [(z, 0, 0)]): s.strings(t, c, q - t, -12 + (t - a) * .35, att=.3, rel=.04 if q == z else .4, quiet=False)
    s.strings(bk, 'E4 F4 B4 C5 E5 F5', z - bk, -14, att=.3, rel=.03, trem=True, shape=[(0, .2), (1, 2.4)]); s.drum(z, 'big', 0); s.drum(z, 'low', -1)
    # time stops: an open fifth; in = the major third, not in = the minor third, both at once
    p, m = E('in'), E('out'); s.pad(z + .05, 'C2 C3 G3', 6.9, -12, 1.2, .8); s.strings(z + .2, 'C2 G2 C3 G3', 6.7, -14, att=1.2, rel=.6)
    s.play('ViolinEnsSusVib-Quiet', 'E5', p, 245.5 - p, -9, 60, 'str', -.9, .5, .8); s.play('ViolaEnsSusVib-Quiet', 'E4', p, 245.5 - p, -11, 60, 'str', -.8, .5, .8); s.play('ViolinEnsSusVib-Quiet', 'Eb5', m, 245.5 - m, -8, 60, 'str', .9, .5, .8); s.play('ViolaEnsSusVib-Quiet', 'Eb4', m, 245.5 - m, -10, 60, 'str', .8, .5, .8); s.harp(p, 'E5 E6', -7, .0, pan=-.7); s.harp(m, 'Eb5 Eb6', -7, .0, pan=.7); s.save('stadium')

def wind2():
    """ten million times: arpeggios multiply; sixteen of them land"""
    s = Stage(245, 264); a, h, z = E('wind'), E('hits'), E('collapse'); u = .15; i = 0; r = rng('ten million'); H = [(a, 'F', 'F2 C3 A3'), (248.6, 'G', 'G2 D3 G3'), (251.6, 'A', 'A2 E3 C4')]; P = {'F': 'F3 A3 C4 G4 A4 C5 E5', 'G': 'G3 A3 D4 G4 A4 D5 E5', 'A': 'A3 C4 E4 G4 A4 C5 E5'}
    for (t, _, c), (q, _, _) in zip(H, H[1:] + [(h, 0, 0)]): s.strings(t, c, q - t + .1, -13 + (t - a) * .35, att=.8, rel=.5 if q < h else .2); s.pad(t, c, q - t, -17, .8, .8)
    while a + .2 + i * u < h - .05:
        t = a + .2 + i * u; x = (t - a) / (h - a); p = P[[q for q in H if q[0] <= t][-1][1]].split(); k = p[[0, 3, 5, 2, 4, 6, 1, 4][i % 8]]; s.harp(t, k, -11 + 3 * x, pan=np.sin(i * .37) * .7)
        for _ in range(int(x * 7)): j = r.integers(len(p)); (s.marimba if r.random() < .5 else s.glock)(t + r.random() * u, K(p[j]) + (12 if r.random() < .4 else 0) + 0, -21 + r.uniform(-3, 2), r.uniform(-.9, .9)) if K(p[j]) >= 55 else None
        i += 1
    for j in range(16): t = h + 1.72 * j / 15; k = 'A4 C5 D5 E5 G5 A5 G5 E5 D5 C5 A4 G4 A4 C5 E5 A5'.split()[j]; s.harp(t, k, -4, pan=(j / 7.5 - 1) * .7); s.glock(t, K(k) + (12 if K(k) < 79 else 0), -10, (j / 7.5 - 1) * .7)
    m, c = E('minute'), E('city'); s.strings(m - .4, 'D2 A2 F3 C4', c - m + .5, -13, att=.6, rel=.8); s.strings(c, 'F1 F2 C3 A3 E4 G4', z - c, -12, att=.9, rel=.05); s.play('SViolinVib-Quiet', 'A5', m, z - m, -13, 50, 'str', -.2, 1.2, .05); s.save('wind2')

def collapse():
    """both thirds again, held - then you look, and only the major one is left"""
    s = Stage(260.8, 281); a, l = E('collapse'), E('look'); s.pad(a + .05, 'C2 G2', l - a - .1, -14, .5, .02)
    for k, p in (('E4', -.8), ('E5', -.8), ('Eb4', .8), ('Eb5', .8)): s.play('ViolinEnsTrem' if k[-1] == '5' else 'ViolaEnsTrem', k, a + .1, l - a - .14, -14, 60, 'str', p, .6, .02, shape=[(0, .3), (.6, .5), (1, 2.6)])
    for k, g in (('big', 2), ('low', 3), ('bombo', 0)): s.drum(l, k, g)
    s.strings(l, 'C2 C3 G3 E4 G4 C5 E5', 2.6, -6, att=.02, rel=1.6, quiet=False, shape=[(0, 1.3), (.4, 1), (1, .5)]); [s.play('FHornSus', k, l, 2.2, -6, 100, 'str', p, .02, 1.2, shape=[(0, 1.3), (1, .5)]) for k, p in (('C3', .3), ('G3', .1), ('E4', -.3))]; s.play('Timpani', 'C2', l, 2., -2, 120, 'drm'); s.harp(l, 'C3 G3 C4 E4 G4 C5 E5 G5', -3, .02); s.P(l, 'C2 C3 G3 E4', 88, 3.0, 2, soft=.5)
    g, k, w = E('gold'), E('ask'), E('wing')
    for t, c, q in ((g - .3, 'A1 A2 E3 C4 G4', 269.6), (269.6, 'F1 F2 C3 A3 E4', 271.6), (271.6, 'C2 G2 E3 C4 G4', 273.0), (273.0, 'D2 A2 F3 C4', k)): s.strings(t, c, q - t + .1, -13, att=.9, rel=.8 if q < k else .25); s.P(max(t, g + .05), c.split()[1:], 50, q - t, -6, roll=.04)
    r = rng('gold leaf'); n = 0
    for t in np.sort(r.uniform(g, k, 46)): x = (t - g) / (k - g); s.glock(t, [67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91][int(np.clip(10 * (1 - x) + r.normal() * 2, 0, 10))], -15 + r.uniform(-4, 2), r.uniform(-.9, .9))
    s.P(269.05, 'G4', 60, .8, 0); s.P(270.1, 'A4', 60, 1.4, 0); s.P(272.25, 'E4', 58, .7, -1); s.P(273.0, 'D4', 58, 1.6, -1)
    s.glock(k, 'A6', -5, .1, 3.); s.play('SViolinVib-Quiet', 'A5', k, 3.5, -16, 45, 'str', -.1, .6, .8); s.harp(w, 'F3 C4 G4 A4 C5 E5 G5 A5', -4, .055); s.play('FluteExpVib', 'A5', w + .45, 1.8, -10, 60, 'str', .1, .1, .7); s.strings(w, 'F2 C3 A3', 2.5, -12, att=.5, rel=.8); s.save('collapse')

def china():
    s = Stage(278, 297); c, w, p = E('china'), E('window'), E('purr')
    for t, h, q in ((c, 'A1 A2 E3 C4', 280.5), (280.5, 'F1 F2 C3 A3', 282.5), (282.5, 'C2 G2 E3 G3', 284.4), (284.4, 'G1 G2 D3 A3', 286.6), (286.6, 'F2 C3 A3', 288.7)): s.strings(t, h, q - t + .1, -12.5 - (t > 284) * 2.5, att=.7, rel=.9)
    for t, k, d in ((c + .15, 'E5', .95), (279.65, 'D5', .8), (280.5, 'C5', 1.1), (281.65, 'A4', .8), (282.5, 'G4', 1.8)): s.play('SViolinVib', k, t, d, -8, 80, 'str', -.12, .06, .4)
    s.harp(E('gust') + .1, 'G4 A4 D5 E5 G5', -9, .07, pan=.4); s.P(285.4, 'G4', 52, .9, -2); s.P(286.6, 'A4', 52, 1.8, -2)
    s.P(p, 'C3 G3', 56, 3.2, -4, roll=.04); s.P(p + .10, 'E4', 66, 3.0, 1); s.P(p + .10, 'C5', 56, 3.0, -3); s.missing(292.55, .27, .5); s.save('china')

def balls():
    s = Stage(293, 324); b, five, sh, fast, far, pull, sp, near = [E('b_' + k) for k in ('brk', 'five', 'shade', 'fast', 'far', 'pull', 'split', 'near')]
    s.pad(293.7, 'A1 E2', b - 293.7, -16, 1.2, .3); u = .5; i = 0; t = b
    while t < fast: q = [('A2', 'E3'), ('A2', 'E3'), ('F2', 'C3'), ('G2', 'D3')][int((t - b) // 2.5) % 4]; s.pizz(t, q[i % 2], -9); s.marimba(t + .25, 'G3' if i % 3 == 0 else 'A3', -14, .3) if i % 3 != 1 else None; t += u; i += 1
    s.strings(b + .4, 'A2 E3', five - b, -16, att=1.5, rel=.6); s.strings(five, 'F2 C3 A3', sh + 2.0 - five, -14, att=.4, rel=.5); s.drum(sh, 'low', -12); s.strings(sh + 2.0, 'G2 D3 G3', fast - sh - 2.0, -14, att=.4, rel=.3)
    # out to the edge of everything: the chord of the beginning comes back
    f0 = hz(24); H = range(1, 25); n = n_(sp - fast); y = partials(sp - fast, [f0 * h for h in H], [h ** -.6 * (.3 if h in (7, 11, 13, 14, 17, 19, 21, 22, 23) else 1) for h in H], 3, (.05, .3), .6, 1.); s.B['pad'].add(pk(y, -11) * env(len(y), [(0, 0), (far - fast, .8), (far - fast + 1.4, 1), (pull - fast + .4, .8), (sp - fast - .03, 1.), (sp - fast, 0)])[:, None], fast)
    s.strings(fast, 'C3 G3 C4 E4', far - fast + 1.4, -13, att=1., rel=1., shape=[(0, .3), (1, 1.4)]); n = n_(sp - pull); q = np.linspace(0, 1, n); y = glide(hz(96) * 2 ** (-3 * q ** 1.5), amp=np.sin(np.pi * np.clip(q * 1.02, 0, 1)) ** .5 * .5); s.B['pad'].add(y, pull, -24); s.play('TimpaniRolls', 'G2', pull, sp - pull, -9, 80, 'drm', 0, .5, .03, shape=[(0, .2), (1, 1.8)])
    # one note becomes two
    s.drum(sp, 'big', -5); n = n_(3.4); t = np.arange(n) / SR
    for d, p in ((-1, -.9), (1, .9)): y = sum(np.sin(TAU * np.cumsum(220 * h * 2 ** (d * .34 * np.clip((t - .25) / 2.6, 0, 1) ** 1.4)) / SR) / h ** 1.6 for h in (1, 2, 3, 4)); s.B['pad'].add(y * env(n, [(0, 0), (.05, 1), (1.2, .8), (3.3, 0)]), sp, -25, p)
    s.strings(near, 'F1 F2 C3 A3', 3.0, -12, att=1., rel=.8); s.strings(317.3, 'C2 G2 E3 C4', 2.7, -12, att=.6, rel=.3); s.P(V('k3', 0) - .35, 'G4', 60, 1.2, 1); s.P(V('k3', 1), 'A4', 64, 2.4, 1); s.missing(318.95, .30, 3.); s.save('balls')

FL = [7, 6, 6, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2]
def montage():
    s = Stage(319.5, 338); m = [320.0, E('x_m1'), E('x_m2'), E('x_m3'), E('x_all'), E('x_just')]; C = ['F1 F2 C3 A3 C4', 'G1 G2 D3 G3 D4', 'E2 B2 G3 E4', 'A1 A2 E3 C4 A4']
    for i in range(4): s.strings(m[i], C[i], m[i + 1] - m[i], -10 + i * 1.3, att=.18 if i else .5, rel=.3, quiet=False); s.drum(m[i], 'big', -8 + i * 1.5, i); s.drum(m[i], 'low', -8 + i * 1.5, i)
    a, z = m[4], m[5]; cs = np.concatenate([[0], np.cumsum(FL)]) / sum(FL); ks = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 95, 96, 98, 100]
    for i in range(20):
        t = a + (z - a) * cs[i]; x = i / 19.; s.spic(t, 57 + [0, 3, 7, 10, 12][i % 5], -7 + 3 * x, 100); s.pizz(t, min(86, ks[i]), -6 + 3 * x, 100); s.drum(t, 'big' if i < 14 else 'mid', -9 + 6 * x, i); s.spic(t, 'A2', -7 + 3 * x, 100)
    s.strings(a, 'A1 A2 E3 A3', z - a, -9, att=.2, rel=.02, quiet=False, shape=[(0, .6), (1, 1.5)]); s.strings(a, 'C5 D5 E5 G5 A5', z - a, -13, att=.5, rel=.02, trem=True, shape=[(0, .2), (1, 2.4)]); [s.play('FHornSus', k, a, z - a, -9, 100, 'str', p, .5, .02, shape=[(0, .4), (1, 1.8)]) for k, p in (('A2', .3), ('E3', 0), ('G3', -.3))]
    s.drum(z, 'big', 1); s.drum(z, 'low', 2); s.pad(z + .05, 'C2 G2', E('x_then') - z - .1, -17, .5, .02); s.play('SViolinVib-Quiet', 'G5', z + .1, E('x_then') - z - .15, -17, 45, 'str', 0, .6, .02); s.save('montage')

def attractor():
    s = Stage(336, 361); k, j = EV['key2'], EV['key3']; r, p, m, f = E('run'), E('part'), E('many'), E('flap')
    s.P(k[2], 'G4', 68, .9, 2); s.P(k[4], 'A4', 70, 3.0, 2); s.strings(337.9, 'C2 G2 C3', 5.0, -14, att=1.5, rel=1.2); s.pad(338, 'C3 G3 D4', 5., -19, 2., 1.5); s.strings(343.2, 'A1 A2 E3 G3', 4.1, -13, att=1.2, rel=.8)
    for t, i, q in zip(j, range(3), (60, 62, 71)): s.hit(t, i, 4, q, .55)                             # someone presses a little harder
    u = (f - r) / 64.; A = 'A4 G4 E4 G4'.split(); H = [(r, 'F1 F2 C3'), (m - .1, 'G1 G2 D3 G3'), (m + 1.6, 'E2 B2 G3 B3'), (m + 3.1, 'A1 A2 E3 C4')]
    for i in range(64):
        t = r + i * u; x = np.clip((t - p) / (f - p), 0, 1); y = i / 63.; a = K(A[i % 4]); d = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19][int(x * 11.9)]; g = -11 + 6 * y + (i % 4 == 0)
        s.spic(t, min(86, a + d), g, 90); s.play('ViolinEnsPizz', min(86, a + d), t, .25, g - 1, 84, 'plk', -.2 - .7 * x); lo = max(55, a - d); s.play('ViolaEnsSpic', lo, t, .25, g, 90, 'str', .1 + .8 * x); s.play('ViolaEnsPizz', lo, t, .25, g, 84, 'plk', .1 + .8 * x)
        if t > m: [s.harp(t + q * u / 3, [69 + [0, 3, 5, 7, 10, 12, 15, 17][(i * 5 + q * 3) % 8]], -13 + 4 * y, pan=np.sin(i * 2.4 + q) * .9) for q in range(int(1 + 2.4 * (t - m) / (f - m)))]
        if t > m and i % 2 == 0: s.drum(t, 'big' if i % 8 == 0 else 'mid', -19 + 12 * (t - m) / (f - m), i, (i % 3 - 1) * .3)
    for (t, c), (q, _) in zip(H, H[1:] + [(f, 0)]): s.strings(t, c, q - t + .05, -10 + 4 * (t - r) / (f - r), att=.3, rel=.35 if q < f else .05, quiet=False)
    s.strings(m, 'C5 E5 G5 A5', f - m, -14, att=1., rel=.03, trem=True, shape=[(0, .2), (1, 2.6)]); [s.play('FHornSus', q, m + 1.6, f - m - 1.6, -8, 100, 'str', w, .8, .04, shape=[(0, .4), (1, 1.7)]) for q, w in (('E3', .3), ('G3', 0), ('B3', -.3))]
    for q, g in (('big', 3), ('low', 3)): s.drum(f, q, g)
    s.strings(f, 'F1 F2 C3 A3 E4 G4 C5', .7, -8, att=.02, rel=1.4, quiet=False, shape=[(0, 1.2), (1, .4)]); s.harp(f, 'F3 C4 G4 A4 C5 E5 G5 A5', -4, .03); s.save('attractor')

def title():
    """four silent beats, then do, re, ti. The chord that would answer is never played."""
    s = Stage(356, 394.6); z, d, r, t, up = EV['beat0'], E('do'), E('re'), E('ti'), E('up')
    for i, q in enumerate(z): s.hit(q, i, 1.5)
    s.strings(d - 1.7, 'F2 C3', 1.75, -16, att=1.5, rel=.4)
    s.P(d, 'C4', 76, 3.9, 4); s.P(d, 'F2 C3 G3 A3', 58, 3.8, -4, roll=.03); s.strings(d, 'F1 F2 C3 A3 E4', r - d + .1, -10.5, att=.8, rel=1.); s.play('CelloEnsSusVib', 'C4', d, r - d, -9, 80, 'str', .2, .35, .7)
    s.P(r, 'D4', 78, 3.9, 4.5); s.P(r, 'D2 A2 F3 C4', 60, 3.8, -4, roll=.03); s.strings(r, 'D2 A2 F3 C4 E4 A4', t - r + .1, -9.5, att=.7, rel=1.); s.play('CelloEnsSusVib', 'D4', r, t - r, -8, 80, 'str', .2, .3, .7); s.play('FHornSus', 'A3', r, t - r, -12, 70, 'str', .3, .6, .7)
    e = 381.5; s.P(t, 'B4', 84, 7, 5.5); s.P(t, 'G1 G2 D3 G3 D4', 66, 6, -2, roll=.035)
    sw = [(0, .55), (.17, .8), (.36, 1.6), (.62, 1.0), (.85, .5), (1, .2)]
    s.strings(t, 'G1 G2 D3 G3 D4', e - t, -8, att=.6, rel=2.2, quiet=False, shape=sw); s.strings(t, 'B4', e - t, -8, att=.4, rel=2.2, quiet=False, shape=sw); s.strings(up, 'G4 D5 G5 B5', e - up, -10, att=1.8, rel=2.2, quiet=False, shape=[(0, .3), (.30, 1.5), (.6, .9), (1, .1)])
    for k, p in (('G2', .3), ('D3', .1), ('G3', -.1), ('B3', -.3)): s.play('FHornSus', k, up + .2, 6.0, -8, 90, 'str', p, 1.6, 2.2, shape=[(0, .3), (.42, 1.6), (1, .2)])
    s.pad(t, 'G2 D3 G3 B3 D4 B4', 9., -13, 2.2, 4., spread=1.); s.play('TimpaniRolls', 'G2', up, 2.7, -9, 80, 'drm', 0, 1.4, 1.4, shape=[(0, .2), (.9, 1.8), (1, 1.)]); s.drum(up + 2.6, 'low', -3); s.harp(up + 2.55, 'G2 D3 G3 B3 D4 G4 B4 D5 G5 B5', -4, .045)
    r_ = rng('stars')
    for q in np.sort(r_.uniform(up + 2, 392.5, 40)): s.glock(q, [71, 74, 79, 83, 86, 91][r_.integers(6)] + (12 if r_.random() < .3 else 0), -19 - 5 * (q - up) / 20 + r_.uniform(-3, 2), r_.uniform(-.9, .9))
    s.play('SViolinVib-Quiet', 'B5', 376.6, 7.2, -14, 50, 'str', 0, 2., 1.8); b = .92; q = 384.05                     # and once more, alone: 5 0 6 1 2 7
    s.P(q, 'G4', 60, 1.7 * b, 2.5); s.P(q, 'C3 G3 E4', 44, 2 * b, -4, roll=.03); s.P(q + 2 * b, 'A4', 60, .95 * b, 2.5); s.P(q + 2 * b, 'A2 E3 C4', 44, b, -4, roll=.03); s.P(q + 3 * b, 'C4', 60, .95 * b, 2.5); s.P(q + 3 * b, 'F2 C3 A3', 44, 2 * b, -4, roll=.03); s.P(q + 4 * b, 'D4', 58, 1.15 * b, 2.5); s.P(q + 5.25 * b, 'B4', 62, 6., 3.); s.P(q + 5.25 * b, 'G2 D3 G3', 42, 6., -5, roll=.05); s.save('title')

SEC = dict(origin=origin, typing=typing, coffee=coffee, butterfly=butterfly, wind=wind, chain=chain, rain=rain, petrov=petrov, rock=rock, flames=flames, box=box, napkin=napkin, stadium=stadium, wind2=wind2, collapse=collapse, china=china, balls=balls, montage=montage, attractor=attractor, title=title)
if __name__ == '__main__':
    import time
    for n in (sys.argv[1:] or SEC): t = time.time(); SEC[n](); print(f'{n:10s} {time.time() - t:5.1f} s', flush=True)
