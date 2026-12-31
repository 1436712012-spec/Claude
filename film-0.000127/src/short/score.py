#!/usr/bin/env python3
"""0.000127, the ninety-second cut - the score.  The number is still the tune: 5 0 6 1 2 7 = sol, rest, la, do, re, ti (1 = C).

One piece from the first key to the last star.  Everything hangs on the cues of timeline.py, so a new reading of the
narration moves the music with it.  The chain of causes runs at 125 to the minute and every cut in it falls on a beat.

  score.py <section> [...]      sections run independently and can be rendered in parallel"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio'))
from orch import *
U = .48                                                                # one beat of the chain
HOLD = float(next(c['cue']['hold'] for c in T['cuts'] if c['shot'] == 'montage'))

def open_():
    """the number typed at full speed, then without its last three digits; the coffee turns into weather"""
    s = Stage(-.5, 11); k = EV['key']; c, m, f, z = E('cup'), E('melt'), E('fall'), E('wing')
    for i, n, v, d in ((2, 'G4', 66, .28), (4, 'A4', 64, .14), (5, 'C4', 62, .14), (6, 'D4', 64, .14), (7, 'B4', 70, 2.6)): s.P(k[i], n, v, d, 1.)
    s.strings(k[7], 'C2 G2', c - k[7] - .3, -14, att=1.0, rel=.9); s.pad(k[7] - .1, 'C3 G3 D4', 2.6, -19, .8, 1.4)
    s.P(k[10], 'G4', 70, .2, 2.); s.P(k[12], 'A4', 74, 1.3, 2.5)
    for i, t in enumerate(EV['lost']): s.hit(t, i, 1.5)
    s.pizz(c, 'C2', 1); s.P(c + .02, 'E3 B3 D4 G4', 54, .8, -4, soft=.4); s.pizz(c + .6, 'G2', -4); s.P(c + .6, 'E3 B3 D4', 48, .4, -8, soft=.3)
    s.pad(m - .5, 'A2 E3 G3 C4 B3', 1.9, -13, .8, 1.0); s.pad(m + .9, 'Ab2 Eb3 G3 C4 G4', z - m - 1.0, -12, .8, .06, spread=1.)
    s.strings(m + .1, 'A1 A2 E3 C4', .95, -11, att=.5, rel=.5); s.strings(m + 1.0, 'Ab1 Ab2 Eb3 C4 G4', f - m - .9, -9, att=.5, rel=.4, shape=[(0, .7), (1, 1.4)])
    s.strings(f, 'Db2 Ab2 F3 C4 G4', z - f - .06, -8, att=.12, rel=.05, quiet=False, shape=[(0, .7), (.5, 1.), (1, 2.0)]); s.strings(m + 1.3, 'C5 Db5 G5', z - m - 1.36, -12, att=.6, rel=.05, trem=True, shape=[(0, .15), (.6, .6), (1, 2.2)])
    s.play('TimpaniRolls', 'Db2', m + .8, z - m - .86, -7, 85, 'drm', 0, 1., .06, shape=[(0, .12), (.6, .7), (1, 1.9)]); [s.play('FHornSus', q, f, z - f - .06, -8, 90, 'str', p, .15, .06, shape=[(0, .5), (1, 1.8)]) for q, p in (('Ab2', .3), ('F3', -.2))]
    s.save('open')

def wings():
    """a name, one wingbeat, sixteen threads, one question"""
    s = Stage(8.8, 19.5); a, n, w, g, z = E('wing'), E('name'), E('beat'), E('wind_on'), E('sea')
    s.pad(a + .02, 'F2 C3 G3 A3 E4', w - a - .3, -14, .5, 1.2); s.harp(a + .05, 'G4', -2); s.glock(a + .35, 'G6', -13, .5); s.harp(a + 1.0, 'A4', -2); s.glock(a + 1.3, 'A6', -13, -.5); s.strings(a + .3, 'F2 C3 A3', n - a - .3, -15, att=1., rel=.8)
    s.harp(n, 'F3 C4 G4 A4 E5 G5', -3, .05); s.play('FluteSusNV', 'G5', n + .1, .72, -10, 62, 'str', -.12, .08, .3); s.play('FluteSusNV', 'A5', n + .82, w - n - .82, -9, 62, 'str', -.12, .08, .35)
    s.strings(n, 'D2 A2 F3 C4', w - n, -12, att=.5, rel=.10); s.strings(w - 1.1, 'E5 A5 C6', 1.1, -13, att=.2, rel=.02, trem=True, shape=[(0, .1), (1, 2.2)])
    s.pad(w + .25, 'F1 C2', z - w - .3, -13, .8, .8, harm=(1, .4, .1))
    for i, k in enumerate('A2 C3 E3 G3 A3 C4 D4 E4 G4 A4 C5 D5 E5 G5 A5 C6'.split()):
        t = g + .12 + 2.1 * (i / 15.) ** .8; s.harp(t, k, -5 + i * .25, pan=(-1) ** i * .5); s.play('ViolinEnsPizz' if K(k) > 60 else 'CelloEnsPizz', k, t + .02, .3, -7 + i * .3, 80, 'plk', (-1) ** i * .4)
    q = Vend('2b'); s.P(q + .06, 'G4', 62, .4, 1.); s.P(q + .06 + .48, 'A4', 62, 1.4, 1.); s.strings(q - .6, 'A1 E2', z - q + .7, -13, att=.6, rel=.3); s.save('wings')

def chain():
    """falling thirds: the same two notes over chord after chord - every cause hears them differently"""
    a = E('sea'); s = Stage(a - .8, E('satellite') + 1.2); at = lambda q: a + q * U; end = 17
    H = [(0, 'A', 'A1', 'A2 E3 C4'), (4, 'A', 'F1', 'F2 C3 A3'), (7, 'A', 'D2', 'D2 A2 F3'), (10, 'A', 'Bb1', 'Bb1 F2 D3'), (12, 'A', 'F1', 'F2 C3 A3'), (14, 'A', 'C2', 'C2 G2 E3'), (15.5, 'A', 'G1', 'G2 D3 B3'), (end, 0, 0, 0)]
    def chord(q): return [h for h in H if h[0] <= q][-1]
    for i, (q, top, lo, ch) in enumerate(H[:-1]):
        t, u = at(q), (H[i + 1][0] - q) * U; big = q >= 12; s.strings(t, ch, u, -13 + (q >= 4) * .7 + (q >= 7) * 1.3 + (q >= 10) * 1.2 + big * 1.4, att=.3 if q == 0 else .14, rel=.35, quiet=not big and q < 10)
        if q >= 7:
            for k in ch.split()[1:]: s.play('FHornSus', k, t, u, -13 + (q - 7) * .35, 70, 'str', .3, .12, .3)
    for i in range(end * 4):                                               # sixteenths
        q = i / 4.; t = at(q); _, top, lo, ch = chord(q); g = -.9 * (i % 4 > 0); seg = 0 if q < 4 else 1 if q < 7 else 2 if q < 12 else 3
        if i % 4 == 0: s.pizz(t, lo, -2.5 + seg * .4)
        if i % 8 == 6: s.pizz(t, K(lo) + 12, -8)
        if i % 2 == 0 and (i // 2) % 3 != 1: s.pizz(t, 'G3' if (i // 2) % 3 == 0 else top + '3', -4.5 + g)       # 5 0 6 in eighths, three against four
        if seg >= 1 and i % 3 != 1: s.marimba(t, 'G4' if i % 3 == 0 else top + '4', -9 + g + (seg >= 2) * 1.2, .35 if i % 3 else -.2)
        if seg >= 2: s.spic(t, ('G4', 'G4', top + '4')[i % 3] if i % 2 else K(ch.split()[-1]) + 12, -11 + (q - 7) * .28 + g, 84)
        if seg >= 1 and i % 4 == 0: s.drum(t, 'low' if q % 2 == 0 else 'mid', -16 + seg * 1.6 - (q % 2) * 2, i)
        if 10 <= q < 12: s.drum(t, 'mid', -17 + (q - 10) * 3., i, (-1) ** i * .3)
        if i % 2 == 1 or seg == 2: s.B['drm'].add(hp(rng('sh', i).standard_normal(n_(.05)), 5000) * np.exp(-tt(.05) / .012).astype(f32), t, -40 + g + seg, .25)
    for q, k in ((7, 'big'), (10, 'low'), (12, 'big')): s.drum(at(q), k, -9 + (q == 12) * 2)
    s.line('FHornSus', at(12), 'G3:1 A3:1.4 -:.1 C4:1 B3:1.5', U, -7, 82, 'str', -.25, .06, .4); s.line('ViolinEnsSusVib', at(12), 'G4:1 A4:1.4 -:.1 C5:1 B4:1.5', U, -9, 88, 'str', -.3, .10, .5)
    # one plate, in one room: the machine stops, and what is left of it is plucked by hand
    p, u, z = E('pork'), E('lift'), E('satellite'); s.drum(p, 'low', -12); s.pizz(p, 'C2', -2); s.harp(p, 'C3 G3 C4 E4 G4', -6, .025); s.strings(p, 'C2 G2 E3', u - p + .1, -14, att=.05, rel=.9)
    for i, n in enumerate(('E4', 'G4', 'E4')): s.harp(p + (i + 1) * U, n, -9 - i)
    s.pizz(u, 'G3', 0); s.marimba(u, 'G4', -3); s.pizz(u + U, 'A3', 0); s.marimba(u + U, 'A4', -3); s.missing(u + 2 * U, U / 2, .5)
    s.strings(u + .1, 'A1 E2', z - u, -11, att=.8, rel=.35); s.save('chain')

def eye():
    """a sound without a tune, five blows, and a decision that is heard as silence; then the longest breath of the film"""
    g, l, r, L, no, d, z = E('satellite'), E('lock'), E('siren'), EV['launch'], E('no'), E('dawn'), E('flames'); s = Stage(g - .6, z + 1.5)
    y = partials(r - g + .2, [hz(k) for k in (88, 88.12, 89, 95, 95.1, 100)], (1, 1, .6, .35, .35, .18), 5, (.15, .5), .7, 1.); s.B['pad'].add(pk(y, -27) * env(len(y), [(0, 0), (.4, .8), (r - g, 1), (r - g + .2, 0)])[:, None], g)
    s.play('SViolinVib-Quiet', 'E6', g + .1, r - g - .1, -20, 40, 'str', -.4, 1., .1); s.pad(g, 'G1 D2', r - g, -14, .4, .1, harm=(1, .3)); s.strings(l, 'G1 G2 Ab2', r - l, -13, att=.8, rel=.05, nv=True, shape=[(0, .4), (1, 1.6)]); s.strings(l + .3, 'Db3 D3', r - l - .3, -16, att=.6, rel=.05, trem=True, shape=[(0, .3), (1, 1.6)])
    s.strings(r, 'G1 Ab2', L[0] - r, -12, att=.02, rel=.02, trem=True, quiet=False)
    for i, t in enumerate(L):
        for k, p in ((41 + i, .2), (47 + i, -.1), (52 + i, .1)): s.play('TromboneSus', k, t, .11 if i < 4 else .5, -7 + i * .6, 110, 'str', p, .004, .10)
        s.play('TubaSus', 29 + i, t, .11 if i < 4 else .6, -6, 100, 'str', .1, .004, .12); s.drum(t, 'big', -7 + i, i)
    s.strings(L[4] + .2, 'G1 Ab2 D3 Eb3 A3 Bb3', no - L[4] - .22, -13, att=.6, rel=.02, trem=True, quiet=False, shape=[(0, .35), (.55, .8), (1, 1.9)])
    q = (z - d) / 3.                                                        # F, C, G: three breaths, and the tune has waited for them
    s.P(d + .04, 'F2 C3 E3 G3 A3', 58, q, -3, roll=.035); s.P(d + .04, 'A4', 68, q, 2)
    for t, c in ((d + q, 'C2 G2 E3 G3'), (d + 2 * q, 'G2 D3 F3 A3')): s.P(t, c, 54, q, -4.5, roll=.03, rel=.35)
    for t, k, u in ((d + q, 'G4', .66 * q), (d + 1.66 * q, 'E4', .34 * q), (d + 2 * q, 'D4', .5 * q), (d + 2.5 * q, 'G4', .5 * q)): s.P(t, k, 60, u, 0, rel=.4)
    for t, c, u in ((d, 'F1 F2 C3 A3 E4', q + .1), (d + q, 'C2 G2 E3 C4 G4', q + .1), (d + 2 * q, 'G1 G2 D3 A3 B3', q)): s.strings(t, c, u, -10, att=.35, rel=.6)
    s.save('eye')

def line():
    """twenty generations: at each step half of the voices fall silent, until one flame and one note are left"""
    f, a, o, z = E('flames'), E('gen'), E('one'), E('stadium'); s = Stage(f - .5, z + 1.2); q = lambda i: a + (1 - (1 - i / 20.) ** (1 / 1.55)) * (o - a); D = o - f
    H = [(f, 'F1 F2 C3 A3 C4 A4 C5', 'F A C G'), (f + .27 * D, 'C2 G2 E3 C4 G4 E5', 'C E G A'), (f + .53 * D, 'A1 A2 E3 C4 A4', 'A C E G'), (f + .77 * D, 'F1 F2 C3 A3', 'F A C G'), (o - .05, 0, 0)]
    for (t, c, _), (v, _, _) in zip(H, H[1:]): s.strings(t, c, v - t + .06, -10 - (t > f + .7 * D) * 2, att=.35, rel=.5 if v < o - .1 else .15, quiet=t > f + .7 * D, shape=[(0, .8), (.6, 1.15), (1, 1.)])
    s.play('FHornSus', 'E3', f + .53 * D, .24 * D, -10, 70, 'str', .3, .3, .5); r = rng('gen')
    for i in range(20):
        t = q(i); c = [h for h in H if h[0] <= t + .3][-1][2].split(); n = 21 - i
        for j in range(n):
            k = K(c[int(r.integers(len(c)))] + str(int(r.integers(3, 6)))) if i < 19 else 67; w = r.random(); u = t + r.random() * .04 * (n > 1); g = -8 - 8 * np.log10(n) + r.uniform(-2, 1)
            (s.harp(u, [k], g + 2, pan=r.uniform(-.8, .8)) if w < .45 else s.glock(u, max(67, k + 12), g - 5, r.uniform(-.8, .8)) if w < .62 else s.P(u, [k], 50, 1.2, g + 1) if w < .85 else s.marimba(u, k, g, r.uniform(-.8, .8)))
    s.P(o, 'G4', 70, .72, 2); s.P(o + .72, 'A4', 66, z - o - .72, 2, rel=.05); s.save('line')

def goal():
    """drums, a box, both thirds at once - then you look, and only the major one is left"""
    a, bk, b, x, g, p, m, c, l, au, k, w, e = E('stadium'), E('break'), E('box'), E('xray'), E('ghosts'), E('in'), E('out'), E('collapse'), E('look'), E('gold'), E('ask'), E('wing', 1), E('run20'); s = Stage(a - .5, e + 2.); u = U / 4; i = 0; H = [(a, 'A1', 'A2 C3 E3 A3'), (a + 8 * u * 2, 'F1', 'F2 A2 C3 F3'), (bk, 'E2', 'E2 G#2 B2 E3')]
    while a + i * u < b - .02:
        t = a + i * u; y = (t - a) / (b - a); _, lo, q = [h for h in H if h[0] <= t + 1e-6][-1]; q = q.split(); s.spic(t, K(q[[0, 2, 3, 1, 2, 3, 0, 3][i % 8]]) + 12, -13 + 7 * y + (i % 4 == 0) * 1.5, 92)
        if i % 2 == 0: s.spic(t, lo, -12 + 5 * y, 90)
        if i % 16 in (0, 6, 10, 14): s.drum(t, 'bombo', -8 + 4 * y, i)
        if i % 16 in (4, 12): s.drum(t, 'mid', -12 + 4 * y, i, .2)
        if i % 2: s.drum(t, 'rim', -25 + 5 * y, i, -.3)
        i += 1
    for (t, lo, q), (v, _, _) in zip(H, H[1:] + [(b, 0, 0)]): s.strings(t, q, v - t, -12 + (t - a) * .8, att=.1, rel=.04 if v == b else .3, quiet=False)
    s.strings(bk, 'E4 F4 B4 C5 E5 F5', b - bk, -14, att=.2, rel=.03, trem=True, shape=[(0, .2), (1, 2.4)]); s.drum(b, 'big', -1); s.drum(b, 'low', -2)
    A, D = 'C5 E5 G5 A5 G5 E5'.split(), 'C5 Eb5 G5 Ab5 G5 Eb5'.split(); t = b + .24; i = 0                                  # the box: one tune, two keys at once - alive on the left, dead on the right
    while t < g - .02: s.glock(t, K(A[i % 6]), -9, -.7, .6); s.harp(t, A[i % 6], -8, pan=-.6); s.glock(t + .012, K(D[i % 6]), -9, .7, .6); s.harp(t + .012, D[i % 6], -8, pan=.7); t += U / 2; i += 1
    s.pizz(b + .24, 'C2', -4); s.strings(x, 'C3 G3', g - x, -14, att=.4, rel=.05)
    s.pad(g, 'C2 C3 G3', c - g, -12, .6, .3); s.strings(g, 'C2 G2 C3 G3', c - g, -13, att=.6, rel=.2)                           # time stops: in = the major third, not in = the minor third
    for n, q, t0, z in (('E5', -.9, p, -8), ('E4', -.8, p, -10), ('Eb5', .9, m, -7), ('Eb4', .8, m, -9)): s.play('ViolinEnsSusVib-Quiet' if n[-1] == '5' else 'ViolaEnsSusVib-Quiet', n, t0, c - t0 + .05, z, 60, 'str', q, .25, .2)
    s.harp(p, 'E5 E6', -6, .0, pan=-.7); s.harp(m, 'Eb5 Eb6', -6, .0, pan=.7); s.pad(c, 'C2 G2', l - c - .1, -14, .1, .02)
    for n, q in (('E4', -.8), ('E5', -.8), ('Eb4', .8), ('Eb5', .8)): s.play('ViolinEnsTrem' if n[-1] == '5' else 'ViolaEnsTrem', n, c, l - c - .06, -14, 60, 'str', q, .2, .02, shape=[(0, .3), (.6, .6), (1, 2.6)])
    for n, z in (('big', 2), ('low', 3), ('bombo', 0)): s.drum(l, n, z)
    s.strings(l, 'C2 C3 G3 E4 G4 C5 E5', 1.7, -6, att=.02, rel=1.2, quiet=False, shape=[(0, 1.3), (.4, 1), (1, .5)]); [s.play('FHornSus', n, l, 1.5, -6, 100, 'str', q, .02, 1., shape=[(0, 1.3), (1, .5)]) for n, q in (('C3', .3), ('G3', .1), ('E4', -.3))]; s.play('Timpani', 'C2', l, 1.6, -2, 120, 'drm'); s.harp(l, 'C3 G3 C4 E4 G4 C5 E5 G5', -3, .02); s.P(l, 'C2 C3 G3 E4', 88, 2.2, 2, soft=.5)
    s.strings(au, 'F1 F2 C3 A3 E4', w - au + .1, -13, att=.4, rel=.4); r = rng('gold leaf')
    for t in np.sort(r.uniform(au, w, 26)): y = (t - au) / (w - au); s.glock(t, [67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91][int(np.clip(10 * (1 - y) + r.normal() * 2, 0, 10))], -15 + r.uniform(-4, 2), r.uniform(-.9, .9))
    s.glock(k, 'A6', -6, .1, 2.); s.harp(w, 'F3 C4 G4 A4 C5 E5 G5 A5', -5, .035); s.play('FluteExpVib', 'A5', w + .1, e - w, -11, 60, 'str', .1, .1, .3); s.strings(w, 'D2 A2 F3 C4', e - w, -11, att=.2, rel=.06, quiet=False, shape=[(0, .5), (1, 1.4)]); s.save('goal')

def missing():
    """twenty pictures; take one out - any one - and the music has a hole in the same place"""
    a, le, z, y = E('run20'), E('less'), E('just'), E('you'); s = Stage(a - .4, y + 3.); ks = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 95, 96, 98, 100]; t = a; i = 0; J = []
    while t < z - .03: J.append(t); t += max(.075, .27 * .93 ** i); i += 1                                       # faster and faster
    J = [t for t in J if not le - .02 <= t < le + HOLD]
    for i, t in enumerate(J):
        x = (t - a) / (z - a); s.spic(t, 57 + [0, 3, 7, 10, 12][i % 5], -8 + 4 * x, 100); s.pizz(t, min(86, ks[min(19, int(x * 20))]), -7 + 4 * x, 100); s.drum(t, 'big' if i % 3 == 0 else 'mid', -11 + 6 * x, i); s.spic(t, 'A2', -8 + 4 * x, 100)
    for t0, t1, g in ((a, le - .015, 0), (le + HOLD, z, 2.)):
        s.strings(t0, 'A1 A2 E3 A3', t1 - t0, -10 + g, att=.05, rel=.012, quiet=False, shape=[(0, .8), (1, 1.4)]); s.strings(t0, 'C5 D5 E5 G5 A5', t1 - t0, -14 + g, att=.2 if g == 0 else .03, rel=.012, trem=True, shape=[(0, .3), (1, 1.8)])
        for k, p in (('A2', .3), ('E3', 0), ('G3', -.3)): s.play('FHornSus', k, t0, t1 - t0, -10 + g, 100, 'str', p, .1 if g == 0 else .02, .012, shape=[(0, .5), (1, 1.6)])
    s.drum(z, 'big', 1); s.drum(z, 'low', 2); s.pad(z + .05, 'C2 G2', y - z - .08, -15, .3, .03); s.strings(z, 'C2 G2 C3', y - z - .03, -13, att=.05, rel=.03, shape=[(0, 1.3), (1, .7)]); s.play('SViolinVib-Quiet', 'G5', z + .1, y - z - .13, -17, 45, 'str', 0, .4, .02); s.save('missing')

def answer():
    """a room at night, sol, rest, la - and this time someone presses the last three keys"""
    a, c, n, j, r, p, m, f = E('window'), E('cat'), E('number'), EV['key3'], E('run'), E('part'), E('many'), E('flap'); s = Stage(a - .5, f + 3.5)
    s.pad(a, 'C3 G3 D4', n - a, -18, 1., 1.); s.strings(a + .1, 'C2 G2 C3', c - a + .3, -14, att=1., rel=.8); s.P(a + .35, 'G4', 66, 1.2, 1.5); s.P(a + .35 + 2 * U, 'A4', 66, 2.2, 1.5); s.strings(c + .2, 'A1 A2 E3 G3', r - c - .2, -13, att=.7, rel=.4)
    for t, i, q in zip(j, range(3), (60, 62, 71)): s.hit(t, i, 4, q, .8)                                           # pressed a little harder than ever before: they sound
    u = (f - r) / 24.; A = 'A4 G4 E4 G4'.split(); H = [(r, 'F1 F2 C3'), (p, 'G1 G2 D3 G3'), (m + .1, 'E2 B2 G3 B3'), (m + .5, 'A1 A2 E3 C4')]
    for i in range(24):
        t = r + i * u; x = np.clip((t - p + .2) / (f - p + .2), 0, 1); y = i / 23.; b = K(A[i % 4]); d = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19][int(x * 11.9)]; g = -10 + 6 * y + (i % 4 == 0)
        s.spic(t, min(86, b + d), g, 90); s.play('ViolinEnsPizz', min(86, b + d), t, .25, g - 1, 84, 'plk', -.2 - .7 * x); lo = max(55, b - d); s.play('ViolaEnsSpic', lo, t, .25, g, 90, 'str', .1 + .8 * x); s.play('ViolaEnsPizz', lo, t, .25, g, 84, 'plk', .1 + .8 * x)
        if t > m: [s.harp(t + q * u / 3, [69 + [0, 3, 5, 7, 10, 12, 15, 17][(i * 5 + q * 3) % 8]], -13 + 4 * y, pan=np.sin(i * 2.4 + q) * .9) for q in range(3)]
        if t > p and i % 2 == 0: s.drum(t, 'big' if i % 8 == 0 else 'mid', -18 + 11 * y, i, (i % 3 - 1) * .3)
    for (t, q), (v, _) in zip(H, H[1:] + [(f, 0)]): s.strings(t, q, v - t + .04, -10 + 4 * (t - r) / (f - r), att=.1, rel=.2 if v < f else .04, quiet=False)
    s.strings(p, 'C5 E5 G5 A5', f - p, -14, att=.4, rel=.03, trem=True, shape=[(0, .2), (1, 2.6)]); [s.play('FHornSus', q, m, f - m, -8, 100, 'str', w, .3, .04, shape=[(0, .4), (1, 1.7)]) for q, w in (('E3', .3), ('G3', 0), ('B3', -.3))]
    for q in ('big', 'low'): s.drum(f, q, 3)
    s.strings(f, 'F1 F2 C3 A3 E4 G4 C5', .5, -8, att=.02, rel=1.1, quiet=False, shape=[(0, 1.2), (1, .4)]); s.harp(f, 'F3 C4 G4 A4 C5 E5 G5 A5', -4, .025); s.save('answer')

def title():
    """silent beats, then do, re, ti.  The chord that would answer is never played: the next note is yours."""
    z, d, r, t, up = EV['beat0'], E('do'), E('re'), E('ti'), E('up'); s = Stage(z[0] - .6, 90.6); L0 = T['last'][0] if isinstance(T.get('last'), list) else up + 3.05
    for i, q in enumerate(z): s.hit(q, i, 1.5)
    s.P(d, 'C4', 76, r - d - .1, 4); s.P(d, 'F2 C3 G3 A3', 58, r - d - .1, -4, roll=.03); s.strings(d, 'F1 F2 C3 A3 E4', r - d + .06, -10.5, att=.4, rel=.6); s.play('CelloEnsSusVib', 'C4', d, r - d, -9, 80, 'str', .2, .25, .5)
    s.P(r, 'D4', 78, t - r - .1, 4.5); s.P(r, 'D2 A2 F3 C4', 60, t - r - .1, -4, roll=.03); s.strings(r, 'D2 A2 F3 C4 E4 A4', t - r + .06, -9.5, att=.4, rel=.6); s.play('CelloEnsSusVib', 'D4', r, t - r, -8, 80, 'str', .2, .25, .5); s.play('FHornSus', 'A3', r, t - r, -12, 70, 'str', .3, .4, .5)
    e = L0 + .3; sw = [(0, .55), (.2, .85), (.5, 1.6), (.75, 1.0), (1, .25)]; s.P(t, 'B4', 84, 4.2, 5.5); s.P(t, 'G1 G2 D3 G3 D4', 66, 4, -2, roll=.035)
    s.strings(t, 'G1 G2 D3 G3 D4', e - t, -8, att=.4, rel=1.6, quiet=False, shape=sw); s.strings(t, 'B4', e - t, -8, att=.3, rel=1.6, quiet=False, shape=sw); s.strings(up, 'G4 D5 G5 B5', e - up, -10, att=.8, rel=1.8, quiet=False, shape=[(0, .3), (.42, 1.5), (.75, .9), (1, .2)])
    for k, p in (('G2', .3), ('D3', .1), ('G3', -.1), ('B3', -.3)): s.play('FHornSus', k, up, e - up - .2, -8, 90, 'str', p, .8, 1.6, shape=[(0, .3), (.45, 1.6), (1, .2)])
    k = up + 1.25; s.pad(t, 'G2 D3 G3 B3 D4 B4', 88.4 - t, -13, 1.2, 1.6, spread=1.); s.play('TimpaniRolls', 'G2', up - .1, k - up + .2, -9, 80, 'drm', 0, .7, .8, shape=[(0, .2), (.9, 1.8), (1, 1.)]); s.drum(k, 'low', -3); s.harp(k - .04, 'G2 D3 G3 B3 D4 G4 B4 D5 G5 B5', -4, .035)
    r_ = rng('stars')
    for q in np.sort(r_.uniform(k, 89.2, 22)): s.glock(q, [71, 74, 79, 83, 86, 91][r_.integers(6)] + (12 if r_.random() < .3 else 0), -19 - 4 * (q - up) / 7 + r_.uniform(-3, 2), r_.uniform(-.9, .9))
    b = .40; q = L0 + .12                                                    # and once more, alone, under the last line: 5 0 6 1 2 7
    for o, n, l in ((0, 'G4', 1.6), (2, 'A4', .95), (3, 'C4', .95), (4, 'D4', 1.2)): s.P(q + o * b, n, 60, l * b, 2.5)
    s.P(q + 5.3 * b, 'B4', 62, 3., 3.); s.P(q + 5.3 * b, 'G2 D3 G3', 42, 3., -5, roll=.05); s.save('title')

SEC = dict(open=open_, wings=wings, chain=chain, eye=eye, line=line, goal=goal, missing=missing, answer=answer, title=title)
if __name__ == '__main__':
    import time
    for n in (sys.argv[1:] or SEC): t = time.time(); SEC[n](); print(f'{n:10s} {time.time() - t:5.1f} s', flush=True)
