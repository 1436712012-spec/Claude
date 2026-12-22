"""Score for SAME DUST: 79 seconds, one bar per second, and a tail that folds back onto the first beat so the film loops.

The picture splits one light eight times; the music climbs the same eight octaves, from 27.5 Hz to 7040 Hz.
Everything stays in A minor until second 66, when the eye opens and C sharp is heard for the first time.
"""
import sys, wave
from multiprocessing import Pool
import numpy as np
import synth as S
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import fftconvolve, lfilter
from synth import SR, bell, boom, bp, choir, env, hp, hz, lp, noise, pan, piano, pluck, smooth_noise, strings, swell, taiko, tt, whale, xiao

END, TAIL = 79.0, 12.0
SPLIT = [1.0, 1.6, 2.2, 2.8, 3.4, 4.0, 4.6, 5.2]

class Bus:
    def __init__(s): n = int((END + TAIL) * SR); s.dry = np.zeros((2, n), np.float32); s.hall = np.zeros((2, n), np.float32); s.space = np.zeros((2, n), np.float32)
    def put(s, x, t, g=1.0, hall=.25, space=0.0, dry=1.0):
        i = int(t * SR); x = x[:, max(0, -i):]; i = max(0, i); m = min(x.shape[1], s.dry.shape[1] - i); x = x[:, :m] * g
        s.dry[:, i:i + m] += x * dry
        if hall: s.hall[:, i:i + m] += x * hall
        if space: s.space[:, i:i + m] += x * space

def dust(b, t0, t1, rate, notes, g=.05, seed=0, length=(.02, .07), space=.5, octs=(1, 2, 2, 4)):
    """The sound of the grains themselves: thousands of tiny tuned ticks. rate: grains per second, constant or f(progress)."""
    r = np.random.default_rng(seed); t = t0
    f = np.array([hz(n) for n in notes]); lay = np.zeros((2, int((t1 - t0 + .3) * SR)), np.float32)
    while t < t1:
        q = rate((t - t0) / (t1 - t0)) if callable(rate) else rate; t += r.exponential(1 / max(q, 1)); 
        if t >= t1: break
        d = r.uniform(*length); n = int(d * SR); x = np.arange(n) / SR; fr = r.choice(f) * r.choice(octs) * 2 ** (r.normal(0, 6) / 1200)
        if fr > 15000: fr /= 4
        y = np.sin(2 * np.pi * fr * x + r.uniform(0, 6.28)) * np.exp(-x / (d * .28)) * (1 - np.exp(-x / .0008)) * r.uniform(.2, 1) ** 2 * (900 / max(fr, 900)) ** .35; a = r.uniform(0, np.pi / 2); i = int((t - t0) * SR); lay[0, i:i + n] += y * np.cos(a); lay[1, i:i + n] += y * np.sin(a)
    b.put(lay, t0, g, hall=.3, space=space)

def chord(b, t, d, notes, g=.5, bright=1600, hall=.45, space=.25, a=.9, r=1.6, fn=strings, **k):
    for i, n in enumerate(notes): b.put(fn(hz(n), d, a=a, r=r, **({"bright": bright} if fn is strings else {}), **k), t, g * (1.15 if i == 0 else 1) / len(notes) ** .5, hall, space)

PENTA = ["A4", "C5", "D5", "E5", "G5"]; MAJOR = ["A4", "B4", "C#5", "E5", "F#5"]

def octaves(b):
    """Scenes 1-2 and the ending: eight octaves enter with the eight splits, and leave in reverse order."""
    for k in range(9):
        f = 27.5 * 2 ** k; t0 = 0 if k == 0 else SPLIT[k - 1]; d = 8.75 - t0; t = tt(d); lvl = [1.0, .85, .62, .42, .26, .17, .105, .065, .040][k]
        x = sum(np.stack([np.sin(2 * np.pi * f * t * (1 + c * 6e-4) + p), np.sin(2 * np.pi * f * t * (1 - c * 6e-4) + p + .7)]) for c, p in ((0, 0), (1, 1.1), (2, 2.3))) / 3
        if k < 3: x = x + .35 * np.tanh(3 * x) * .5 + .10 * np.sin(2 * np.pi * f * 4 * t)                                    # overtones, so a phone speaker still hears the lowest octaves
        e = np.clip(t / (.02 if k else .25), 0, 1) * (.55 + .45 * np.exp(-t / .35)) * (1 + .25 * smooth_noise(d, 3)[0]) * np.clip((d - t) / .12, 0, 1); b.put((x * e * lvl * .20).astype(np.float32), t0, 1, hall=.35, space=.35)
        t1 = 75.4 if k else 74.2; leave = 78.05 - k * .30; d = leave - 71.2 + .12 if k else 7.8                                 # the return
        st = 69.6 + k * .27 if k else 71.2; d = max(.5, leave - st); t = tt(d); x = sum(np.stack([np.sin(2 * np.pi * f * t * (1 + c * 6e-4) + p), np.sin(2 * np.pi * f * t * (1 - c * 6e-4) + p + .7)]) for c, p in ((0, 0), (1, 1.1), (2, 2.3))) / 3
        if k < 3: x = x + .35 * np.tanh(3 * x) * .5 + .10 * np.sin(2 * np.pi * f * 4 * t)
        e = np.clip(t / .5, 0, 1) * (.45 + .55 * np.clip((st + t - 75.2) / 2.0, 0, 1)) * (1 + .25 * smooth_noise(d, 3)[0]) * np.clip((d - t) / .10, 0, 1); b.put((x * e * lvl * .15).astype(np.float32), st, 1, hall=.3, space=.35)
    for k, (t, n) in enumerate(zip(SPLIT, ["A4", "C5", "D5", "E5", "G5", "A5", "C6", "E6"])):                                 # a rising call, one note per split
        b.put(bell(hz(n), 3.2, .62, (-1) ** k * .25), t, .95, .35, .45); b.put(piano(hz(n) / 2, .62, 4, (-1) ** k * .2), t, .62, .4, .2)
        b.put(swell(.34, 500, 7000, .16 + .02 * k), t - .34, 1, .3, .2); b.put(taiko(.34 + .05 * k, 70 - 2 * k, 1.4), t, .8, .3, .1); dust(b, t, t + .55, 40 * 1.75 ** k, PENTA, .050, k, space=.6)
    for t in (0.0,): b.put(bell(880, 5, .40), t, .8, .3, .7)
    dust(b, 5.2, 8.6, lambda x: 900 - 300 * x, PENTA, .034, 20); b.put(swell(1.5, 200, 7000, .50), 7.1, 1, .3, .3)
    b.put(bell(880, 5, .40), 78.36, .8, .3, .7); b.put(taiko(.55, 52, 2), 78.36, .7, .35, .2); b.put(swell(2.7, 250, 8000, .46), 75.66, 1, .3, .35); dust(b, 75.4, 78.3, lambda x: 250 + 1500 * x * x, MAJOR, .040, 21)
    b.put(boom(6, 130, 27.5, 1.0), 8.6, 1.0, .25, .18)

def cosmos(b):
    """Gravity, web, spiral galaxy: 8.6 - 28."""
    for t, d, n, g, br in ((8.9, 2.6, ["A2", "E3", "B3", "C4", "E4"], .30, 700), (11.4, 2.9, ["F2", "C3", "A3", "C4", "E4"], .42, 1000), (14.2, 1.6, ["E2", "G3", "C4", "E4", "G4"], .50, 1300), (15.6, 1.6, ["G2", "D3", "B3", "D4", "G4"], .56, 1600),
                             (17.0, 2.6, ["D3", "A3", "C4", "E4", "F4"], .62, 2000), (19.5, 1.4, ["E2", "B2", "A3", "B3", "E4"], .72, 2500), (20.8, 1.4, ["E2", "B2", "G#3", "B3", "E4", "B4"], .82, 3200),
                             (22.0, 2.1, ["F2", "C3", "A3", "C4", "E4"], .66, 1900), (24.0, 2.1, ["G2", "D3", "B3", "D4", "E4"], .62, 1800), (26.0, 2.4, ["A2", "E3", "A3", "C4", "E4"], .52, 1400)): chord(b, t, d, n, g, br)
    chord(b, 17.0, 5.0, ["A3", "E4"], .30, fn=choir, a=2.2, r=1.4, vowel="u"); chord(b, 22.0, 5.2, ["C4", "E4", "A4"], .32, fn=choir, a=1.0, r=2.2, vowel="u")
    for t, n, v in ((10.0, "E5", .42), (11.4, "C5", .46), (12.6, "A4", .44), (13.4, "C5", .38), (14.2, "G4", .5), (14.9, "D5", .44), (15.6, "E5", .5), (16.3, "G5", .5)): b.put(piano(hz(n), v, 6, .1), t, .95, .4, .45)
    for t, n in ((8.6, "A1"), (11.4, "F1"), (14.2, "E1"), (15.6, "G1"), (22.0, "F1"), (24.0, "G1"), (26.0, "A1")): b.put(piano(hz(n), .75, 7, -.1), t, .75, .3, .15); b.put(piano(hz(n) * 2, .55, 7, -.1), t, .6, .3, .15)
    for t, n, v in ((22.0, "E5", .72), (23.0, "G5", .68), (24.0, "D5", .70), (25.5, "C5", .56), (26.0, "A4", .64), (27.2, "E4", .46)): b.put(piano(hz(n), v, 7, .12), t, 1.1, .4, .35); b.put(piano(hz(n) / 2, v * .6, 6, -.1), t + .012, .6, .4, .3)
    scale = [a + str(o) for o in (3, 4, 5, 6) for a in ("A", "C", "D", "E", "G")]                                                 # note letters over octaves; order fixed below
    scale = sorted(scale, key=hz); r = np.random.default_rng(4)
    for i in range(34): x = i / 33; b.put(pluck(hz(scale[min(len(scale) - 1, int(x * 17) + r.integers(0, 3))]), 2.5, .30 + .30 * x, r.uniform(-.7, .7)), 17.2 + 4.75 * x ** .72, .8, .35, .35)   # the web winds up into a disc
    dust(b, 8.6, 17.0, lambda x: 120 + 260 * x, PENTA, .030, 30, (.04, .12)); dust(b, 17.0, 22.0, lambda x: 300 + 1300 * x, PENTA, .036, 31); dust(b, 22.0, 27.0, 260, PENTA, .026, 32, (.04, .12)); b.put(swell(2.2, 200, 6500, .42), 19.8, 1, .3, .3); b.put(boom(4.5, 90, 43.65, .55), 22.0, .9, .3, .2)
    d = tt(9.2); dr = np.sin(2 * np.pi * 55 * d) * .16 + np.sin(2 * np.pi * 82.4 * d) * .07; b.put((np.stack([dr, dr]) * env(9.2, 1.5, 2.5)).astype(np.float32), 8.6, 1, .1, .1)

def sea(b):
    """Moonrise, breach: 27 - 38."""
    d = 17.5; n = noise(d); t = tt(d)                                                                                              # surf: three bands breathing at different speeds
    w = sum(bp(n, a, z, 1) * (.45 + .55 * np.clip(smooth_noise(d, r, 2) * .8 + .4, 0, 1.2)) * g for a, z, r, g in ((90, 420, .35, 1.0), (420, 1700, .5, .55), (1700, 7500, .7, .34))); w *= np.clip(t / 4.5, 0, 1) ** 1.5 * np.clip((d - t) / 5.5, 0, 1); b.put((w * .13).astype(np.float32), 26.8, 1, .15, .05)
    for t0, dd, nn, g, br in ((28.2, 3.0, ["A2", "E3", "B3", "C4"], .34, 900), (31.0, 2.4, ["F2", "C3", "A3", "B3", "E4"], .40, 1100), (34.0, 1.6, ["F2", "C3", "A3", "C4", "G4"], .95, 3600), (35.5, 1.2, ["G2", "D3", "B3", "D4", "G4"], .92, 3400), (36.6, 2.0, ["A2", "E3", "B3", "C4", "E4", "B4"], .70, 2400)): chord(b, t0, dd, nn, g, br, a=.9 if t0 < 33 else .10, r=1.7)
    b.put(xiao([(0, hz("E5"), 1.25), (1.3, hz("G5"), .55), (1.85, hz("D5"), .75), (2.6, hz("C5"), .5), (3.1, hz("A4"), 1.35)], .62), 28.9, 1.05, .45, .5)
    for t0, nn in ((29.0, "A2"), (29.03, "E3"), (31.0, "F2"), (31.04, "C3"), (32.2, "A3")): b.put(pluck(hz(nn), 5, .62, -.2, bend=.02), t0, .85, .4, .3)
    b.put(whale([(0, 196), (.5, 262), (1.1, 330), (1.5, 294), (2.0, 233)], 2.1, .55), 31.7, .55, .2, .9, dry=.35)
    b.put(swell(1.3, 120, 5200, .75), 32.7, 1, .3, .2); b.put(boom(5.5, 110, 43.65, 1.05), 34.0, 1, .3, .2); b.put(taiko(1.0, 58, 2.6), 34.0, 1, .4, .2)
    d = 4.2; t = tt(d); y = noise(d); burst = bp(y, 500, 9000, 1) * (np.exp(-t / .45) * (1 - np.exp(-t / .03)) + .35 * np.exp(-((t - 1.0) / .7) ** 2)) + bp(y, 120, 700, 1) * np.exp(-t / .8) * .8; b.put((burst * .26).astype(np.float32), 34.0, 1, .35, .15)          # water thrown up, then falling back
    dust(b, 34.4, 38.0, lambda x: 900 * np.exp(-((x - .25) / .33) ** 2) + 60, ["C5", "E5", "G5", "B5"], .036, 40, (.010, .035))
    b.put(whale([(0, 220), (.35, 392), (.9, 523), (1.5, 494), (2.1, 330), (2.6, 262)], 2.7, .9), 34.7, .85, .25, .9, dry=.6); chord(b, 34.0, 3.4, ["C4", "E4", "G4", "C5"], .52, fn=choir, a=.25, r=2.2)
    for t0, nn, v in ((34.0, "G5", .85), (34.75, "E5", .7), (35.5, "D5", .75), (36.05, "G5", .7), (36.6, "E6", .72), (37.3, "B5", .5)): b.put(piano(hz(nn), v, 6, .15), t0, 1.0, .45, .4); b.put(piano(hz(nn) / 2, v * .8, 6, -.1), t0, .7, .4, .3)

def land(b):
    """The sea stands up as mountains, and the flight among them: 37 - 54."""
    d = 8.4; t = tt(d); r_ = lp(noise(d), 85, 3) * (np.clip(t / 3.5, 0, 1) ** 2 * np.clip((d - t) / 2.2, 0, 1)); r_ += bp(noise(d), 90, 320, 1) * .16 * np.clip(smooth_noise(d, 5, 2) * 1.6 - .3, 0, 1) * np.clip(t / 3, 0, 1) * np.clip((d - t) / 2, 0, 1); b.put((np.tanh(r_ * 3.2) * .30).astype(np.float32), 37.2, 1, .2, .05)
    for t0, dd, nn, g, br in ((38.4, 1.8, ["D3", "A3", "D4", "F4"], .55, 1500), (40.0, 1.6, ["E3", "A3", "C4", "E4"], .66, 1900), (41.5, 1.3, ["F2", "C3", "A3", "C4", "F4"], .78, 2400), (42.7, 1.3, ["G2", "D3", "B3", "D4", "G4"], .90, 3000),
                             (44.0, 2.05, ["C3", "G3", "E4", "G4", "C5"], .86, 5600), (46.0, 2.05, ["B2", "G3", "D4", "G4", "B4"], .82, 5200), (48.0, 2.05, ["A2", "E3", "C4", "E4", "G4"], .78, 4800), (50.0, 2.2, ["F2", "C3", "A3", "C4", "E4"], .68, 3900), (52.0, 2.0, ["D3", "A3", "C4", "E4"], .42, 1300)): chord(b, t0, dd, nn, g, br, a=.35, r=1.3)
    for t0, v, f in ((38.4, .55, 58), (40.0, .65, 58), (41.5, .75, 60), (42.1, .55, 66), (42.7, .85, 58), (43.1, .55, 66), (43.4, .62, 66), (43.7, .75, 70), (44.0, 1.10, 55), (46.0, .55, 58), (47.5, .30, 72), (48.0, .55, 58), (49.5, .30, 72), (50.0, .48, 58)): b.put(taiko(v, f), t0, .95, .42, .15)
    b.put(boom(5, 100, 65.4, .75), 44.0, .9, .3, .2); b.put(swell(1.5, 200, 6500, .42), 42.5, 1, .3, .25)
    arp = {44: ["C4", "G4", "C5", "E5"], 46: ["B3", "G4", "B4", "D5"], 48: ["A3", "E4", "C5", "E5"], 50: ["F3", "C4", "A4", "C5"]}
    for t0, nn in arp.items():
        for i in range(8): b.put(pluck(hz(nn[[0, 1, 2, 3, 2, 3, 1, 2][i]]), 3, .46 - .10 * (i % 2), (-1) ** i * .4), t0 + i * .25 + .004 * np.sin(i * 9), .75, .35, .2)
    mel = [(0, "E5", .95), (1, "G5", .95), (2, "D5", 1.4), (3.5, "C5", .45), (4, "A4", .95), (5, "C5", .9), (6, "E5", 1.35), (7.4, "D5", .5), (8, "A4", 1.6)]
    b.put(xiao([(a, hz(n), l) for a, n, l in mel], .72), 44.0, 1.0, .42, .4)
    for a, n, l in mel: b.put(strings(hz(n), l, 8200, 9, a=.16, r=.7), 44.0 + a, .46, .5, .3); b.put(pluck(hz(n), 4, .70, .15, bend=.03), 44.0 + a, .85, .4, .25)
    dust(b, 36.8, 44.0, lambda x: 250 + 1100 * np.exp(-((x - .55) / .3) ** 2), PENTA, .034, 50); dust(b, 44.0, 51.0, 130, PENTA, .024, 51, (.04, .12)); dust(b, 44.0, 50.5, 90, PENTA, .050, 52, (.02, .09), octs=(4, 8, 8))
    x = np.random.default_rng(6)
    for i in range(20): q = i / 19; b.put(pluck(hz(["A3", "C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5", "G5"][int(q * 9.99)]), 2.2, .30 + .25 * q, x.uniform(-.7, .7)), 37.0 + 1.35 * q ** .8, .62, .35, .35)

def tree(b):
    """Seed, growth, blossom, wind: 51 - 65.6."""
    dust(b, 50.6, 53.8, lambda x: 200 + 900 * x, PENTA, .032, 60); b.put(swell(1.7, 400, 9000, .30), 51.9, 1, .3, .4)
    ladder = sorted([a + str(o) for o in (4, 5, 6) for a in ("A", "C", "D", "E", "G")], key=hz) + ["A7"]; r = np.random.default_rng(8)
    b.put(bell(hz("A5"), 5, .6), 53.6, .9, .3, .6); b.put(piano(hz("D3"), .6, 7), 53.6, .8, .4, .3)
    for i in range(30): q = i / 29; b.put(bell(hz(ladder[min(15, int(q * 12) + int(r.integers(0, 3)))]) , 2.6, .34 + .20 * q, r.uniform(-.7, .7)), 53.9 + 4.5 * q ** .82, .62, .32, .4)
    for t0, dd, nn, g, br in ((54.0, 1.9, ["D3", "A3", "C4", "F4"], .40, 1300), (55.8, 1.5, ["F2", "C3", "A3", "E4"], .54, 1700), (57.2, 1.4, ["E3", "G3", "C4", "E4", "G4"], .66, 2200), (58.5, 1.2, ["G2", "D3", "A3", "B3", "D4", "G4"], .74, 4600),
                             (59.6, 1.6, ["A2", "E3", "B3", "C4", "E4"], .72, 4300), (61.1, 1.7, ["F2", "C3", "A3", "E4", "G4"], .64, 2000), (62.7, 1.4, ["E3", "B3", "D4", "G4"], .46, 1400), (64.0, .5, ["A2", "E3", "A3"], .30, 900)): chord(b, t0, dd, nn, g, br, a=.5, r=1.4 if t0 < 63 else 1.0)
    for t0, n, v in ((57.2, "G5", .5), (58.0, "E5", .5), (58.5, "D5", .55), (59.6, "E5", .72), (60.35, "G5", .62), (61.1, "A5", .72), (62.0, "G5", .5), (62.7, "E5", .55), (63.4, "D5", .42), (64.0, "A4", .40)): b.put(piano(hz(n), v, 6, .1), t0, 1.0, .42, .4)
    for t0, n in ((57.2, "E2"), (58.5, "G2"), (59.6, "A1"), (61.1, "F1"), (62.7, "E2")): b.put(piano(hz(n), .62, 7, -.1), t0, .75, .3, .2)
    b.put(xiao([(0, hz("E5"), .8), (.85, hz("D5"), .5), (1.4, hz("B4"), .7), (2.1, hz("A4"), 1.1)], .50), 61.6, .9, .45, .5); chord(b, 58.6, 3.6, ["C4", "E4", "A4"], .34, fn=choir, a=1.4, r=1.6, vowel="u")
    dust(b, 56.6, 61.0, lambda x: 900 * np.exp(-((x - .4) / .35) ** 2), PENTA, .030, 61, (.015, .05)); dust(b, 54.5, 63.0, lambda x: 40 + 330 * np.exp(-((x - .5) / .25) ** 2), PENTA, .055, 63, (.02, .10), octs=(4, 8, 8)); dust(b, 61.4, 65.3, lambda x: 1000 * np.exp(-((x - .45) / .3) ** 2) + 50, PENTA, .030, 62)
    d = 4.6; t = tt(d); e = np.exp(-((t - 2.0) / 1.05) ** 2); y = noise(d); wind = bp(y, 260, 900, 1) * e + bp(y, 900, 3200, 1) * e ** 2 * .7; b.put((wind * (.75 + .25 * smooth_noise(d, 4, 2)) * .15).astype(np.float32), 61.2, 1, .3, .3)
    for t0, v in ((64.75, .62), (65.02, .40), (65.55, .58), (65.80, .34)): b.put(taiko(v, 44, 1.0) * np.array([[1], [1]], np.float32), t0, .85, .05, .05)                                   # two heartbeats in the dark

def eye(b):
    """The major third arrives with the light: 65.7 - 79."""
    b.put(swell(.55, 600, 9000, .30), 65.5, 1, .3, .3); b.put(boom(6, 90, 55, .80), 66.02, 1, .3, .25); b.put(taiko(.9, 55, 2.6), 66.02, .9, .45, .2)
    for t0, dd, nn, g, br in ((66.0, 2.5, ["A2", "E3", "A3", "C#4", "E4", "B4"], 1.0, 6800), (68.4, 2.1, ["F#2", "C#3", "A3", "C#4", "E4"], .84, 5400), (70.4, 2.1, ["D3", "A3", "F#4", "A4", "C#5"], .90, 6000), (72.4, .95, ["E2", "B2", "A3", "B3", "E4"], .78, 4600), (73.25, .9, ["E2", "B2", "G#3", "B3", "E4"], .72, 2300), (74.0, 2.4, ["A2", "E3", "A3", "B3", "E4"], .58, 1700)): chord(b, t0, dd, nn, g, br, a=.14 if t0 < 67 else .5, r=1.8)
    chord(b, 66.0, 2.4, ["E4", "A4", "C#5", "E5"], .66, fn=choir, a=.18, r=1.8); chord(b, 68.4, 2.0, ["C#4", "F#4", "A4", "E5"], .52, fn=choir, a=.5, r=1.6); chord(b, 70.4, 2.0, ["D4", "F#4", "A4", "C#5"], .58, fn=choir, a=.5, r=1.6); chord(b, 72.4, 3.2, ["B3", "E4", "A4"], .40, fn=choir, a=.5, r=2.4, vowel="u")
    for t0, n, v in ((66.0, "A5", .92), (67.0, "E5", .72), (67.5, "F#5", .72), (68.4, "C#6", .82), (69.4, "B5", .66), (69.9, "A5", .66), (70.4, "F#5", .74), (71.2, "E5", .70), (71.8, "F#5", .6), (72.4, "B4", .66), (73.25, "C#5", .62), (74.0, "A4", .72), (74.0, "E5", .5)): b.put(piano(hz(n), v, 7, .12), t0, 1.15, .42, .4); b.put(piano(hz(n) / 2, v * .75, 6, -.12), t0 + .01, .7, .4, .3)
    for t0, n in ((66.0, "A1"), (68.4, "F#1"), (70.4, "D2"), (72.4, "E2"), (74.0, "A1")): b.put(piano(hz(n), .8, 8, -.1), t0, .85, .3, .2)
    for i, n in enumerate(["A5", "C#6", "E6", "A6", "B6", "E7"]): b.put(bell(hz(n), 4, .42, (-1) ** i * .5), 66.0 + .07 * i, .6, .3, .6)
    b.put(pluck(hz("A2"), 6, .85, -.1, bend=.02), 74.0, 1.0, .45, .4); b.put(pluck(hz("E3"), 6, .60, .1), 74.03, .9, .45, .4); b.put(bell(hz("E6"), 5, .34), 74.0, .7, .3, .7)
    dust(b, 66.0, 69.4, lambda x: 700 * np.exp(-x * 5) + 90, MAJOR, .034, 70); dust(b, 66.0, 75.0, lambda x: 60 + 420 * np.exp(-x * 9), MAJOR, .055, 73, (.02, .12), octs=(4, 8, 8)); dust(b, 69.4, 72.0, lambda x: 200 + 900 * np.sin(np.pi * x), MAJOR, .032, 71); dust(b, 72.0, 74.0, lambda x: 900 * (1 - x) + 80, MAJOR, .030, 72)

PARTS = [octaves, cosmos, sea, land, tree, eye]
def run(i): S.rng = np.random.default_rng(100 + i); b = Bus(); PARTS[i](b); return b.dry, b.hall, b.space

def limiter(x, ceil=.83, look=.004, rel=.14):
    """Look-ahead peak limiter: attenuation jumps up `look` seconds early and decays exponentially."""
    k = int(look * SR); p = maximum_filter1d(np.abs(x).max(0), 2 * k + 1); need = np.log(np.maximum(p / ceil, 1)); q = np.arange(len(p)) / (rel * SR)
    held = np.exp(np.maximum.accumulate(np.log(np.maximum(need, 1e-9)) + q) - q); return x * np.exp(-uniform_filter1d(held, k)), held.max() * 8.686

def bell_eq(x, f, db, q):
    """Peaking filter (RBJ)."""
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w); b = np.array([1 + al * A, -2 * c, 1 - al * A]); a = np.array([1 + al / A, -2 * c, 1 - al / A]); return lfilter(b / a[0], a / a[0], x, axis=-1)
def shelf(x, f, db, high):
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; c = np.cos(w); al = np.sin(w) / 2 * np.sqrt(2); r = 2 * np.sqrt(A) * al; s_ = 1 if high else -1
    b = A * np.array([(A + 1) + s_ * (A - 1) * c + r, -2 * s_ * ((A - 1) + s_ * (A + 1) * c), (A + 1) + s_ * (A - 1) * c - r]); a = np.array([(A + 1) - s_ * (A - 1) * c + r, 2 * s_ * ((A - 1) - s_ * (A + 1) * c), (A + 1) - s_ * (A - 1) * c - r]); return lfilter(b / a[0], a / a[0], x, axis=-1)
def exciter(x, f=2600, amt=.10):
    """Upper harmonics grown from what is already there, for air that noise would only fake."""
    h = hp(x, f); return x + amt * hp(np.tanh(h * 9) / 3, f * 1.7)

def ride(t):
    """Fader moves, in dB, at (second, level): the breach steps back so that the eye can be the loudest thing in the film."""
    P = [(0, 1.0), (8.4, 0), (8.7, .5), (16, 0), (21, .5), (22, 1), (27, 1), (33.8, 1.0), (34.1, -1.8), (37, -1.5), (41, 0), (43.9, 0), (44.2, -.6), (52, 0), (57, 1.5), (61, .5), (64.6, 0), (65.1, -9), (65.55, -14), (65.95, -4), (66.0, 1.6), (72, 1.0), (75, .5), (77.4, -1.5), (78.3, -4.5), (78.75, -2.5), (79, 1.0)]
    return 10 ** (np.interp(t, *zip(*P)) / 20)

def write(fn, x):
    y = (np.clip(x, -1, 1).T * 8388607).astype("<i4").reshape(-1); by = y.view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(fn, "wb") as w: w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR); w.writeframes(by)

if __name__ == "__main__":
    out = sys.argv[1]
    with Pool(4) as p: res = p.map(run, [3, 0, 1, 2, 4, 5], 1)
    dry, hall, space = (sum(r[k] for r in res) for k in range(3))
    S.rng = np.random.default_rng(9); wet = fftconvolve(hp(hall, 110), S.reverb_ir(2.6, .016, 1.0), axes=1) * .55; S.rng = np.random.default_rng(10); far = fftconvolve(hp(space, 170), S.reverb_ir(6.2, .035, 2.2, 1.25), axes=1) * .60
    n = int(END * SR); mix = np.zeros((2, max(wet.shape[1], far.shape[1]))); mix[:, :dry.shape[1]] += dry; mix[:, :wet.shape[1]] += wet; mix[:, :far.shape[1]] += far
    mix = np.pad(mix, ((0, 0), (0, -mix.shape[1] % n))); loop = mix.reshape(2, -1, n).sum(1)                                       # fold every tail back onto the head: a seamless loop
    t = np.arange(n) / SR; loop = loop * (1 - .45 * np.exp(-((t - 68.92) / .13) ** 2)) * ride(t)                                    # the blink ducks the music for a moment
    c = np.concatenate([loop] * 3, 1); c = hp(c, 26); c = shelf(c, 62, -4.5, False); c = bell_eq(c, 185, 5.5, .8); c = bell_eq(c, 330, 1.0, 1.0); c = bell_eq(c, 760, -1.8, 1.0); c = bell_eq(c, 3200, 2.5, .7); c = exciter(c); c = shelf(c, 7500, 6.0, True)
    mid, side = (c[0] + c[1]) / 2, (c[0] - c[1]) / 2; side = hp(side, 130) * 1.45; c = np.stack([mid + side, mid - side])           # three laps, keep the middle one: filters wrap around the seam; bass in mono
    gain = float(sys.argv[2]) if len(sys.argv) > 2 else .66; c = np.where(np.abs(c * gain) < .55, c * gain, np.sign(c) * (.55 + .45 * np.tanh((np.abs(c * gain) - .55) / .45)))
    c, cut = limiter(c); loop = c[:, n:2 * n]; print("deepest limiting %.1f dB" % cut)
    write(out, loop); print("peak %.3f  rms %.3f  seam step %.5f" % (np.abs(loop).max(), np.sqrt((loop ** 2).mean()), np.abs(loop[:, 0] - loop[:, -1]).max()))
