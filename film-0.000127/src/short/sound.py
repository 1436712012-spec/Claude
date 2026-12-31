#!/usr/bin/env python3
"""0.000127, the ninety-second cut - every sound that is not an instrument or a voice.  The objects (type bars, wings, crowd, fire,
cat ...) are the ones of the long film (audio/sound.py) and are computed, not recorded; here they are placed on the cues of timeline.py.

  sound.py <section> [...]"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio'))
from sound import *
HOLD = float(next(c['cue']['hold'] for c in T['cuts'] if c['shot'] == 'montage'))
def bed(d, shape, key, a=.05, b=.08): return fade(painted(d, shape, key), min(a, d / 3), min(b, d / 3))        # a painted bed with soft ends

def open_():
    s = Scene(-.3, 11); k = EV['key']; c, m, f, e = E('cup'), E('melt'), E('fall'), E('wing')
    room = hum(m + .8, 60, noise=.30, seed=61) + painted(m + .8, lambda q, t: band(q, 61.7 * 17, .05) * .12 + band(q, 2100, .06) * .02 + band(q, 300, 1.5) * .10, 'drum memory'); s.a(swell(room, [(0, 0), (.08, 1), (c - .1, 1), (c + .1, .5), (m + .8, 0)]), 0., -41)
    for i, t in enumerate(k): s.f(wet(clack(i, .9 + .2 * (i % 3 == 0)), .10, rt=.35, bright=.6, early=1.), t - .004, -10 + (i in (2, 4, 10, 12)) * 1.0, (i % 8 - 3.5) * .06)
    g = E('feed'); [s.f(clack(100 + j, .4)[:n_(.03)], g - .03 + .40 * (j / 15.) ** 1.25, -25 + j * .3, .3 - .5 * j / 15) for j in range(16)]; s.f(lp(nz(.45, 'roll'), 900) * env(n_(.45), [(0, 0), (.1, 1), (.40, .8), (.45, 0)]), g - .02, -27); s.f(clack(130, 1.), g + .42, -18, -.2); s.f(wet(modes(2.2, (2093, 5450, 8900, 2098), (.55, .28, .14, .5), (1, .45, .22, .5), 3), .16, rt=.6), g - .06, -23, .25)
    cup = lambda q=1.: modes(.5, (1830 * q, 3120 * q, 5210 * q, 7400 * q), (.075, .05, .03, .02), (1, .7, .5, .3), int(q * 100)); s.f(wet(cup(), .12, rt=.4, early=1.), c + .02, -18, .1); s.f(cup(1.13), c + .13, -26, .15)
    d = m - c + .45                                                         # milk into coffee
    def bub(i, r): fr = r.uniform(420, 1500) * (1 + .5 * i / 90); q = r.uniform(.008, .03); t = tt(q * 4); return (np.sin(TAU * fr * t * (1 + .25 * t / q)) * np.exp(-t / q)).astype(f32), 10 ** r.uniform(-1.6, -.5), r.uniform(-.25, .35)
    pr = grains(d, poisson(lambda t: 75 * np.sin(np.pi * min(1, t / d)) ** .5, d, 'pour'), bub, 'pour') * .5 + painted(d, lambda q, t: band(q, 700 + 500 * t / d, .8) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .5, 'stream') * .10; s.f(wet(pr, .08, rt=.4), c + .10, -21)
    D = e - m; n = n_(D); sw = painted(D, lambda q, t: (band(q, 240 + 160 * np.sin(2.6 * t), 1.2) + .4 * band(q, 1300, .8) * np.clip(t / D, 0, 1)) * np.clip(t / D, 0, 1) ** 1.3, 'swirl'); u = np.arange(n) / SR; ph = np.cumsum(.4 + 1.2 * np.clip(u / D, 0, 1) ** 2) / SR * TAU; pan = np.sin(ph) * .8; sw = sw[:n] * np.stack([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], 1).astype(f32)
    s.a(fade(sw, .05, .05), m, -27); D2 = e - m - .6; s.a(bed(D2, lambda q, t: ((90 / (q + 90)) ** .7 * (q < 900) + .5 * band(q, 620 * (1 + .25 * np.sin(1.7 * t)), .35)) * np.clip(t / D2, 0, 1) ** 1.4, 'storm', .3, .05), m + .6, -23); s.f(whoosh(e - f + .02, 900, 90, .95, 1.5, 9, (-.4, .3)), f, -9); s.save('snd_open')

def wings():
    s = Scene(9., 19.); a, n, w, g, z = E('wing'), E('name'), E('beat'), E('wind_on'), E('sea'); d = w - a; t = tt(d)
    cr = lambda f, r8, sd: (np.sin(TAU * f * t) * (np.maximum(0, np.sin(TAU * r8 * t)) ** 3) * (np.sin(TAU * .73 * t + sd) > -.35)).astype(f32); insects = st(lp(cr(4180, 31, .3), 5000), -.6) + .7 * st(cr(4530, 27, 2.), .7); s.a(swell(insects, [(0, 0), (.5, 1), (d - .12, 1), (d, 0)]), a, -45); s.a(swell(painted(d, lambda f, u: band(f, 240, 1.2) + .1 * band(f, 2500, 1.5), 'veld'), [(0, 0), (.6, 1), (d - .1, 1), (d, 0)]), a, -45)
    s.f(cloth(.9, 3, 5., 2.2), a + .2, -34, .1, .6); s.f(whoosh(.9, 300, 1800, .96, 1., 21), w - .9, -22); s.f(flap(.62, 1.25, 1), w - .02, -4.5); s.f(boom(2.6, 70, 31, .7, 4), w + .02, -12); q = z - w - .3; s.f(swell(dust(q, lambda t: 190 * np.exp(-((t - 1.) / 1.2) ** 2) + 30, 5), [(0, 0), (.5, 1), (q - .4, .6), (q, 0)]), w + .3, -21)
    D = z - g; y = painted(D, lambda f, t: (band(f, 230 + 60 * np.sin(1.3 * t), 1.2) + band(f, 760 * (1 + .35 * np.sin(1.4 * t + .5) + .1 * np.sin(4.1 * t)), .22) * .55 + band(f, 1900, 1.2) * .16) * np.clip(t / D, 0, 1) ** .9 * (1 + .3 * np.sin(2.1 * t)), 'berg'); s.a(fade(y, .2, .10), g, -26); s.f(whoosh(1.0, 220, 2600, .97, 1.2, 33, (-.5, .4)), z - 1.0, -13)
    for i in range(16): s.f(flap(.16, .5, 40 + i), g + .10 + 2.1 * (i / 15.) ** .8, -29 + i * .4, (-1) ** i * (.2 + .04 * i))
    s.save('snd_wings')

def chain():
    a, f, g, b, h, fi, p, l, z = E('sea'), E('fish'), E('gone'), E('beans'), E('hole'), E('field'), E('pork'), E('lift'), E('satellite'); s = Scene(a - .3, z + 1.)
    s.a(bed(f - a, lambda q, t: (110 / (q + 110)) * (1 + .5 * np.sin(1.05 * t - 1)) + band(q, 900, 1.2) * .10 * (1 + .8 * np.sin(1.05 * t - 1)), 'sea'), a, -32); s.a(bed(f - a - .9, lambda q, t: band(q, 5200, .8) * np.clip(t / 1.2, 0, 1) * (1 + .5 * np.sin(17 * t) * np.sin(5 * t)), 'heat', .4, .05), a + .9, -43)
    s.a(bed(b - f, lambda q, t: (100 / (q + 100)) * (q < 700) + band(q, 420, .4) * .15 * (1 + np.sin(3 * t)), 'under', .02, .04), f, -28); s.f(whoosh(.55, 1500, 300, .10, 1.2, 50, (-.5, .5)), f - .02, -17); s.f(whoosh(1.0, 1800, 130, .30, 1.2, 51, (.5, -.8)), g - .10, -11); s.f(boom(1.6, 60, 30, .5, 52), g + .1, -14)
    def bb(i, r): fr = r.uniform(240, 900); q = r.uniform(.02, .05); t = tt(q * 4); return (np.sin(TAU * fr * t * (1 + .5 * t / q)) * np.exp(-t / q)).astype(f32), 10 ** r.uniform(-1.6, -.6), r.uniform(-.8, .8)
    s.f(lp(grains(b - f, poisson(22, b - f, 'bub'), bb, 'bub'), 1500), f, -23)
    def bean(i, r): fr = r.uniform(900, 3600); q = r.uniform(.0025, .008); t = tt(.05); return (np.sin(TAU * fr * t) * np.exp(-t / q) + .5 * np.sin(TAU * fr * .41 * t) * np.exp(-t / q / 1.6)).astype(f32), 10 ** r.uniform(-1.9, -.5), r.uniform(-1, 1)
    d = fi - b; y = grains(d, poisson(lambda t: 700 if t < h - b else 1400 * np.exp(-(t - h + b) / 1.4), d, 'bean'), bean, 'bean'); s.a(fade(y, .01, .06), b, -24); s.f(whoosh(.8, 900, 110, .3, 1.3, 53), h - .06, -12); s.a(bed(fi - h, lambda q, t: band(q, 160, 1.) * np.exp(-np.maximum(t, 0) / 1.5), 'drain', .03, .08), h, -26)
    d = p - fi; s.a(bed(d, lambda q, t: band(q, 380, 1.1) * (1 + .4 * np.sin(.9 * t)) + band(q, 4800, 1.) * .12, 'cerrado'), fi, -37); n = int(round(d / .24))
    for i in range(n):                                                      # impact sprinklers, on the eighths of the music
        t = fi + i * .24
        if i % 8 < 7: s.f(hp(nz(.09, 'spr', i), 2600) * ex(.09, .018), t, -22 - (i % 2) * 4, .5 - i / float(n))
        else: s.f(hp(nz(.24, 'spb', i), 2000) * env(n_(.24), [(0, 0), (.05, 1), (.24, 0)]), t, -24, .5 - i / float(n))
    d = z - p; s.a(fade(painted(d, lambda q, t: band(q, 6200, .9) * (1 + .5 * np.sin(9 * t) * np.sin(3.1 * t)) + band(q, 1500, .8) * .2, 'sizzle') * .6 + fire(d, 7, lambda t: 70, lambda t: .05), .02, .05), p, -37); s.a(bed(d, lambda q, t: (band(q, 430, .5) + .5 * band(q, 1000, .5)) * (1 + .8 * np.sin(4.1 * t) * np.sin(2.7 * t + 1)), 'table talk', .1, .05), p, -45, .3)
    ch = lambda sd: modes(.10, (1650 + 90 * sd, 2900, 4300), (.010, .007, .004), (1, .6, .3), sd); s.f(wet(modes(.5, (1240, 2110, 3560, 5020), (.09, .06, .04, .02), (1, .7, .4, .3), 8), .12, rt=.4, early=1.), p + .02, -19, .05); s.f(wet(ch(1), .10, rt=.35), l - .12, -19, .15); s.f(wet(ch(2), .10, rt=.35), l + .02, -16, .12); s.f(modes(.4, (2210, 3570, 5900), (.05, .035, .02), (1, .6, .4), 5), l + .95, -28, -.1); s.save('snd_chain')

def eye():
    sa, g, lk, r, L, bl, no, si, da, z = E('satellite'), E('glint'), E('lock'), E('siren'), EV['launch'], E('blink'), E('no'), E('silence'), E('dawn'), E('flames'); s = Scene(sa - .3, z + 1.2)
    s.a(swell(painted(r - sa, lambda f, t: band(f, 90, 1.) + .06 * band(f, 6000, 1.), 'orbit'), [(0, 0), (.06, 1), (r - sa - .03, 1), (r - sa, 0)]), sa, -38); t = sa + .12
    while t < r - .1: s.f(glide(np.full(n_(.10), 1310.), amp=env(n_(.10), [(0, 0), (.008, 1), (.09, 1), (.10, 0)])), t, -33, -.3); t += U_
    y = sum(a * modes(3.0, (f, f * 1.0035), (1.2, .9), (1, .8), i) for i, (f, a) in enumerate(((2637, 1), (3951, .7), (5274, .5), (7040, .35), (9400, .2)))); s.f(st(y * env(len(y), [(0, 0), (.5, 1), (r - g - .1, .6), (r - g, 0), (3.0, 0)], 's')), g - .3, -18)
    for i, q in enumerate(np.arange(sa + .4, r - .1, .083)): s.f(clack(500 + i, .5), q, -33, .55) if rng('tele', i).random() < .72 else None
    for q in (0, .12, .24): s.f(glide(np.full(n_(.065), 1760.), amp=env(n_(.065), [(0, 0), (.004, 1), (.06, 1), (.065, 0)])), lk + q, -17, .1)
    d = no - r; y = hum(d, 50, (1., .8, .5, .4, .25, .2, .12, .1), .35, 2) + painted(d, lambda f, t: band(f, 3100, .04) * .05, 'whine'); s.a(fade(y, .01, .02), r, -32); y = siren(d, .62, .22, (415, 466)); y = wet(y, .45, rt=1.1, early=1.)[:n_(d)]; w = np.interp(np.arange(len(y)) / SR + r, [0, bl - .03, bl, bl + .18, bl + .26, 1e3], [1, 1, .15, .15, 1, 1]); s.a(fade(y * w[:, None].astype(f32), .005, .008), r, -26.5)
    for i, q in enumerate(L): d = .13 if i < 4 else .4; t = tt(d); y = np.tanh(sum(signal.sawtooth(TAU * f * (1.06 ** i) * t) for f in (233, 311, 466)) * .8) * env(n_(d), [(0, 0), (.004, 1), (d - .03, 1), (d, 0)]); s.f(wet(lp(y.astype(f32), 3600), .25, rt=.8), q, -15 + i * .5); s.f(clack(700 + i, 1.), q, -14, .3)
    n = n_(1.3); t = np.arange(n) / SR; s.f(st(sum(a * np.sin(TAU * np.cumsum(50 * k * np.exp(-t / .9)) / SR) for k, a in ((1, 1), (2, .7), (3, .4), (4, .25)))) * np.exp(-t / .45)[:, None].astype(f32), no, -22)      # the hall powers down
    s.f(painted(1.3, lambda f, t: (band(f, 900, .7) + .6 * band(f, 2100, .6) + .3 * band(f, 380, .6)) * np.where(t < .14, np.maximum(0, t) / .14, np.exp(-(np.maximum(t, .14) - .14) / .34)), 'exhale', corr=.8), no + .62, -25)     # he breathes out
    q_ = rng('birds'); d = z - da; [s.f(wet(bird(i), .35, rt=1.6, bright=.8), da + .15 + (d - 1.2) * q, -31 + 5 * q_.random(), q_.uniform(-.9, .9)) for i, q in enumerate(np.sort(q_.random(15)))]; s.a(swell(painted(d, lambda f, t: band(f, 520, 1.) * (1 + .5 * np.sin(.8 * t)) + .15 * band(f, 5200, 1.2), 'dawn'), [(0, 0), (.8, 1), (d - .25, 1), (d, 0)]), da, -42); s.save('snd_eye')

def line():
    f, a, o, z = E('flames'), E('gen'), E('one'), E('stadium'); s = Scene(f - .3, z + 1.); d = z - f; dens = lambda t: 95 * 2 ** (-max(0, t - (a - f)) / 1.4) + 4; s.a(swell(fire(d, 1, dens, lambda t: .25 + .75 * np.exp(-max(0, t - 2.4) / 2.)), [(0, 0), (.3, 1), (d - .10, .8), (d, 0)]), f, -32)
    r = rng('puffs')
    for i in range(20): t = a + (1 - (1 - i / 20.) ** (1 / 1.55)) * (o - a); s.f(painted(.35, lambda q, u: (band(q, 420, .9) + .4 * band(q, 1900, 1.)) * np.where(u < .03, np.maximum(u, 0) / .03, np.exp(-(np.maximum(u, .03) - .03) / .07)), ('puff', i), corr=.4), t, -27 - i * .25, r.uniform(-.8, .8) * (1 - i / 20.))      # another half blown together
    s.save('snd_line')

def goal():
    a, bk, b, x, z, p, m, c, l, g, k, w, e = E('stadium'), E('break'), E('box'), E('xray'), E('ghosts'), E('in'), E('out'), E('collapse'), E('look'), E('gold'), E('ask'), E('wing', 1), E('run20'); s = Scene(a - .4, e + 1.2); d = b - a
    y = crowd(d, 1, .28); s.a(y * env(len(y), [(0, .0), (.06, .6), (.8, .6), (bk - a, .75), (d - .02, 1.6), (d, 0)])[:, None], a, -23.5)
    def wh(i, r): q = r.uniform(.25, .8); t = tt(q); return glide(2300 + 500 * r.random() + 160 * np.sin(TAU * r.uniform(5, 14) * t), amp=np.sin(np.pi * t / q) ** .3), 10 ** r.uniform(-1.6, -.9), r.uniform(-1, 1)
    s.a(grains(d, poisson(2., d, 'whis'), wh, 'whis'), a, -43); s.f(whoosh(b - bk, 130, 1700, .985, 1.6, 70), bk, -12)
    wood = lambda sd, f=1.: modes(.45, (118 * f, 236 * f, 412 * f, 790 * f), (.09, .05, .03, .015), (1, .7, .5, .3), sd) + lp(nz(.45, 'wd', sd), 1400) * ex(.45, .012) * .8
    s.f(wet(wood(1), .25, rt=.7), b, -8); d = z - b; s.a(fade(hum(d, 50, (1, .3, .1), .5, 5), .05, .03), b, -45); s.a(bed(z - x, lambda f, t: band(f, 118, .10) + .5 * band(f, 236, .06) + .10 * band(f, 5400, .3), 'xray', .2, .03), x, -38); r = rng('geiger')
    for t in np.sort(r.uniform(x, z - .05, 13)): s.f(hp(nz(.012, 'gg', t), 1800) * ex(.012, .0011), t, -19 + r.uniform(-5, 0), .35)                # the counter in Schrodinger's box
    d = c - z; fz = painted(d, lambda f, t: (band(f, 300, .8) + .5 * band(f, 620, .3) + .25 * band(f, 1060, .2)) * np.exp(-np.maximum(t, 0) / 4.5), 'frozen crowd', nfft=8192); s.a(fade(fz, .02, .05), z, -33); s.f(boom(3.6, 85, 27, 1.0, 71), z, -7); [s.f(heart(1, 20 + i), z + q, -13) for i, q in enumerate((.55, 1.35))]
    y = lp(crowd(1.5, 3, .3), 1500); s.f(y * env(len(y), [(0, 0), (.14, 1), (1.5, 0)], 's')[:, None], p - .05, -19, -.75); y = lp(crowd(1.5, 4, -.35), 700); s.f(y * env(len(y), [(0, 0), (.18, 1), (1.5, 0)], 's')[:, None], m - .05, -18, .75)
    d = l - c; y = crowd(d, 7)[::-1]; s.a(fade(lp(y, 1300) * env(len(y), [(0, .12), (d * .6, .3), (d - .03, 1.), (d, 0)], 's')[:, None], .02, .01), c, -28); s.f(whoosh(min(.9, d), 200, 3800, .985, 1.5, 80), l - min(.9, d), -12)
    y = lp(nz(.3, 'leather'), 1500) * ex(.3, .012) + glide(88 + 90 * ex(.3, .012), amp=ex(.3, .055)) * 1.2; s.f(wet(y, .2, rt=.8), l, -3.5); s.f(boom(2.4, 100, 34, .6, 81), l, -6)
    d = e - l + .3; y = crowd(d, 8, .22); y = y * env(len(y), [(0, 0), (.08, 1.), (g - l, 1.), (k - l, .5), (d, .0)], 's')[:, None]; w2 = env(len(y), [(0, 0), (g - l - .1, 0), (k - l, 1), (d, 1)], 's')[:, None]; s.a(y * (1 - w2) + lp(y, 520) * w2 * 1.5, l + .02, -20)
    d = e - g; s.a(swell(dust(d, lambda t: 60 * np.exp(-t / 2.5) + 8, 9, 3800, 9800), [(0, 0), (.2, 1), (k - g, .6), (k - g + .15, .12), (d, .0)]), g, -38); t = w; i = 0
    while t < e - .06: s.f(flap(.105, .55, 90 + i), t, -19 - 6 * (t - w), .1 + .2 * (t - w)); t += .1064; i += 1
    s.save('snd_goal')

def missing():
    """every picture with its own sound, in the order of render/s_end.h (montage, seen); the hole is made at the desk"""
    a, le, z, y0, n = E('run20'), E('less'), E('just'), E('you'), E('window'); s = Scene(a - .3, n + .5); J = []; t = a; i = 0
    while t < z - .03: J.append(t); t += max(.075, .27 * .93 ** i); i += 1
    J = [t for t in J if not le - .02 <= t < le + HOLD]
    cup = lambda q: modes(.4, (1830, 3120, 5210), (.06, .04, .02), (1, .7, .5), q); wave = lambda q: painted(.4, lambda f, t: band(f, 300, 1.) + .3 * band(f, 2500, 1.), q, stereo=False); dish = lambda q: modes(.1, (1650, 2900, 4300), (.01, .007, .004), (1, .6, .3), q); alarm = siren(.3, .62, .22, (415, 466))
    K2 = [cup(1), flap(.3, .9, 5)[:, 0], wave('w3'), drop(900, .3, 3), hp(nz(.10, 'sp'), 2600) * ex(.10, .02), dish(2), alarm, clack(8), crowd(.3, 40)[:, 0], lp(nz(.2, 'kick'), 1500) * ex(.2, .012), dust(.3, 500, 7)[:, 0], cup(4), wave('w5'), dish(6), alarm]
    for i, t in enumerate(J): x = (t - a) / (z - a); y = K2[i % len(K2)]; y = y[:, 0] if y.ndim > 1 else y; s.f(fade(y[:n_(min(.3, (J[i + 1] if i + 1 < len(J) else z) - t + .04))], .001, .03), t, -13 + 4 * x, (-1) ** i * .35); s.f(clack(850 + i, .8), t, -19 + 5 * x)
    s.f(whoosh(le - a, 160, 3200, .992, 1.7, 110), a, -10); s.f(whoosh(z - le - HOLD, 900, 5200, .985, 1.7, 112), le + HOLD, -9); s.f(boom(2.4, 90, 30, .7, 111), z, -6)
    for t, g in ((z + .52, -14), (y0 + .62, -14), (y0 + 1.34, -16)): s.f(heart(1, int(t * 10)), t, g)                       # nobody in the picture; the heart goes on
    s.save('snd_missing')

def answer():
    a, g, c, u, j, r, p, m, f = E('window'), E('gust'), E('cat'), E('number'), EV['key3'], E('run'), E('part'), E('many'), E('flap'); s = Scene(a - .3, f + 3.); d = u - a
    s.a(swell(painted(d + .5, lambda q, t: band(q, 140, 1.1) + .16 * band(q, 900, 1.4) * (1 + .4 * np.sin(.9 * t)) + .03 * band(q, 4200, 1.), 'city at night'), [(0, 0), (.35, 1), (d - .05, 1), (d + .5, 0)]), a, -40); s.f(cloth(1.5, 12, 4.2, 1.3), g, -27, -.5, .7); s.f(whoosh(1.3, 180, 700, .45, 1.3, 140, (-.7, .2)), g - .1, -25)
    s.a(swell(st(purr(u - c + .1, 2)), [(0, 0), (.3, 1), (u - c - .02, 1), (u - c + .1, 0)]), c, -35, .25, .4); s.f(wet(mew(1), .14, rt=.5), c + .62, -25, .22)
    for i, t in enumerate(j): s.f(wet(clack(210 + i, 1.), .30, rt=1.4), t - .004, -12, .1 + i * .1)
    s.f(whoosh(m - r, 260, 900, .8, 1., 120, (-.2, .2)), r, -19); d = f - m; s.a(bed(d, lambda q, t: (band(q, 340 * 2 ** (2.2 * np.clip(t / d, 0, 1)), 1.4) + .25 * band(q, 5200, 1.2) * np.clip(t / d, 0, 1)) * np.clip(t / d, 0, 1) ** 1.4 * (1 + .25 * np.sin(23 * t)), '26000 lives', .05, .02), m, -24); s.f(swell(dust(d, lambda t: 60 + 420 * (t / d) ** 2, 12, 3000, 9000), [(0, 0), (d, 1)]), m, -18)
    s.f(flap(.75, 1.5, 7), f - .05, -3.5); s.f(boom(3., 75, 29, .9, 121), f + .02, -7); s.f(flap(.6, 1.1, 8), f + .62, -14, -.1); s.save('snd_answer')

def title():
    z, d, r, t, up = EV['beat0'], E('do'), E('re'), E('ti'), E('up'); a = z[0] - .2; s = Scene(a - .2, 90.3)
    s.a(swell(painted(up + 1.5 - a, lambda f, u: band(f, 170, .9) + .12 * band(f, 900, .6) * (1 + .7 * np.sin(1.1 * u)), 'still water'), [(0, 0), (.4, 1), (up - a, 1), (up + 1.5 - a, 0)]), a, -44); [s.f(wet(drop(rng('w', i).uniform(500, 1100), .8, 50 + i), .6, rt=2.4), q, -33, rng('w', i).uniform(-.8, .8)) for i, q in enumerate((d + 1.2, r + 1.15, t + .6))]
    s.f(wet(modes(.5, (1830, 3120, 5210), (.075, .05, .03), (1, .7, .5), 1), .35, rt=2.), z[0], -23, -.75); s.f(flap(.30, .7, 60), z[1] - .02, -20, -.55); s.f(swell(painted(.6, lambda f, u: band(f, 260, 1.) + .4 * band(f, 1800, 1.), 'small sea'), [(0, 0), (.08, 1), (.6, 0)]), z[2] - .03, -24, -.32); s.f(wet(modes(.4, (1240, 2110, 3560), (.08, .05, .03), (1, .7, .4), 8), .35, rt=2.), z[3], -24, -.12); s.f(lp(wet(siren(.5, .4, .1, (415, 440)), .5, rt=1.6), 900), z[4], -28, .1)      # coffee, wing, sea, dish, alarm
    y = painted(1.4, lambda f, u: (band(f, 320, 1.) + .4 * band(f, 2400, 1.2)) * np.where(u < .08, np.maximum(u, 0) / .08, np.exp(-(np.maximum(u, .08) - .08) / .34)), 'match', corr=.5); s.f(y, d - .05, -15, .28); s.a(swell(fire(up - d + 1., 41, lambda t: 5, lambda t: .7), [(0, 0), (.3, 1), (up - d, .8), (up - d + 1, 0)]), d, -41, .25)
    y = lp(nz(.25, 'touch'), 1300) * ex(.25, .012) + glide(80 + 80 * ex(.25, .012), amp=ex(.25, .05)); s.f(y, r, -12, .42); s.f(swell(painted(2., lambda f, u: band(f, 240, .8) * (1 + .5 * np.sin(TAU * 3.2 * np.maximum(u, 0) * np.exp(-np.maximum(u, 0) / 4))) + .15 * band(f, 3000, 1.), 'grass'), [(0, 0), (.08, 1), (1.4, .4), (2, 0)]), r, -25, .45)
    s.f(whoosh(1.4, 380, 1500, .45, .9, 130, (.9, .5)), t - .10, -18); s.f(whoosh(2.8, 110, 620, .45, 1.4, 131), up - .15, -13); e = 90. - up; s.a(swell(painted(e, lambda f, u: band(f, 380, 1.2) + .10 * band(f, 5200, 1.2) + .3 * band(f, 720 * (1 + .15 * np.sin(.5 * u)), .2), 'night air'), [(0, 0), (1.5, 1), (e - 2., .8), (e - .1, 0), (e, 0)]), up, -45); q = up + .1; i = 0
    while q < up + 3.0: x = (q - up) / 3.; s.f(flap(.20 - .06 * x, .7 - .4 * x, 300 + i), q, -19 - 22 * x, -.62 + 1.2 * x); q += .16 + .10 * x; i += 1       # the point flies away
    s.save('snd_title')

def ticks():
    """the number in the corner and the lines of evidence are typed too, very quietly, on the same machine"""
    r = rng('ticks')
    for i, (ch, t) in enumerate(T['digits'][1:]): s = Scene(t - .1, t + 1.3); s.f(wet(clack(900 + i, .9), .25, rt=.8), t - .004, -22, .62); s.save(f'snd_tick{i}')
    for j, (line, a, b) in enumerate(T['captions']):
        if '→' in line or 'ERA5' in line: continue
        s = Scene(a - .1, a + 2.6); n = 0
        for ch in line:
            if ch != ' ': s.f(lp(clack(950 + n, .6), 5200), a + n / 26. - .004, -33 + r.uniform(-2, 1), -.60 + .01 * n)
            n += 1 if ch != ' ' else .5
        s.save(f'snd_line{j}')
U_ = .48
SEC = dict(open=open_, wings=wings, chain=chain, eye=eye, line=line, goal=goal, missing=missing, answer=answer, title=title, ticks=ticks)
if __name__ == '__main__':
    import time
    for n in (sys.argv[1:] or SEC): t = time.time(); SEC[n](); print(f'{n:10s} {time.time() - t:5.1f} s', flush=True)
