"""The walk through the pictures, scored: one tune, a new band in every painting. python3 audio/gallery.py OUT.wav
120 bpm, 64 beats. Key moves up as the centuries do; his feet are the metronome and every gag lands on a beat."""
import sys, os
import numpy as np
from kit import *

T = 32.
mus, fx = Bus(T), Bus(T)
def put(p, g=1., rt=1.3, wet=.22, eq=None, a=None, b=None, bright=6500, tail=2.5):
    """add a part; a and b (seconds) let a band fade in or out while the brush is at work"""
    x = p.render(tail); x = eq(x) if eq else x; x = room(x, rt, wet, bright=bright); t = np.arange(len(x)) / SR
    if a is not None: x = x * np.clip((t - a) / .7, 0, 1)[:, None]
    if b is not None: x = x * np.clip((b - t) / .7, 0, 1)[:, None]
    mus.add(x, 0, g)
def sfx(y, t, g=.5, pan=0., wet=.12, rt=.9): y = st(y, pan) if y.ndim == 1 else y; fx.add(room(y, rt, wet) if wet else y, t, g)
cut = lambda seq, a, b: [q for q in seq if a <= q[0] < b]

# ---------- 1. the forest: marimba on tiptoe (beats 0-9) ----------
p = Part('g-jungle').inst('mar', 12, 112, 58).inst('kal', 108, 112, 76).inst('bn', 70, 108, 46).inst('sh', 0, 74, 84, drum=True).inst('piz', 45, 104, 60).inst('chr', 52, 48, 64).inst('fl', 77, 92, 74)
for b in range(0, 10):
    p.note('piz', b, .3, [50, 57][b % 2], 84).note('bn', b, .3, [38, 45][b % 2], 74).note('sh', b, .1, 70, 58).note('sh', b + .5, .1, 70, 80)
    if b % 2: p.note('mar', b + .5, .2, 66, 60)
p.tune('mar', cut(A1, 0, 4), root=62, vel=98).tune('kal', cut(A1, 0, 4), root=74, vel=80)
for b, n in ((4.5, 81), (4.96, 81)): p.note('kal', b, .2, n, 96).note('mar', b, .2, n - 12, 100)
p.note('fl', 5.6, 1.1, 69, 70).glide('fl', 5.7, 6.6, 0, -2).note('piz', 6.24, .2, [62, 69], 96).tune('mar', [(7, .5, 4), (7.5, .5, 7), (8, 1, 9), (9, 1, 7)], root=62, vel=104).tune('kal', [(7, .5, 4), (7.5, .5, 7), (8, 1, 9)], root=74, vel=86).note('chr', 0, 9, [50, 57, 62], 44)
put(p, 1.15, 1.7, .28, b=5.0)
sfx(crickets(5.2) * np.clip((5.2 - tt(5.2)) / 1.2, 0, 1)[:, None], 0, .22, wet=0); sfx(birds(4.6, 1), 0, .34, wet=.25)
for i, t in enumerate((2.33, 2.53)): sfx(plop(300 + 60 * i, .16), t, .55, .1); sfx(bell(1500 + 260 * i, .4, d=.09), t, .1)
sfx(slide(300, 900, .3, breath=.02), 1.78, .12); sfx(slide(760, 260, .34, breath=.02), 3.12, .13); sfx(plop(620), 3.1, .6)
lion = voice([(0, 95), (.25, 128), (.7, 82)], .75, ((420, 90, 1), (780, 120, .7), (2100, 220, .15)), 3); sfx(lion, 3.86, .3, .15, .2)

# ---------- 2. the harvest: a village band, half asleep (beats 9-16) ----------
p = Part('g-harvest').inst('rec', 74, 104, 70).inst('lute', 24, 104, 48).inst('dr', 109, 38, 64).inst('fid', 110, 84, 80).inst('tamb', 0, 80, 78, drum=True).inst('bs', 43, 96, 60).inst('tb', 57, 104, 66)
for b in range(8, 16):
    c = [I, I, IV, V][(b // 2) % 4]; p.note('lute', b, .4, [50 + c[0], 57 + c[0]], 88).note('lute', b + .5, .4, [62 + c[1], 62 + c[2]], 70).note('bs', b, .5, 38 + c[0] % 12, 78)
    p.note('tamb', b, .1, 54, 74 if b % 2 else 50).note('tamb', b + .5, .1, 54, 40)
p.note('dr', 8.4, 6.4, [38, 45], 70).tune('rec', [(8, .5, 7), (8.5, .5, 9), (9, 1, 12), (10, .5, 9), (10.5, .5, 7), (11, 1, 4), (12, .5, 2), (12.5, .5, 4), (13, 1, 7), (14, .5, 4), (14.5, .4, 2)], root=74, vel=88).tune('fid', [(9, 2, 4), (11, 2, 0), (13, 1.8, 4)], root=62, vel=66)
put(p, .95, 1.2, .2, a=3.9, b=8.5)
snore = lambda k: np.concatenate([bp(noise(.62, 'sn', k), 140, 900) * np.sin(np.pi * tt(.62) / .62) ** 1.5 * (1 + .9 * np.sign(np.sin(2 * np.pi * 34 * tt(.62)))), np.zeros(n_(.12)), .5 * slide(820, 560, .5, breath=.12) * .35])
sfx(snore(1), 5.0, .34, .2, .15); sfx(snore(2), 6.35, .38, .15, .15)
sfx(boing(135, .9), 7.5, .46); sfx(voice([(0, 210), (.12, 390), (.42, 230)], .48, ((640, 120, 1), (1150, 160, .6), (2500, 240, .3)), 5), 7.52, .28, .1); sfx(slide(330, 1750, .55), 7.52, .2, wet=.25); sfx(slide(1700, 420, .44), 8.03, .14, wet=.25)

# ---------- 3. the wave: shamisen, taiko, a shinobue on top (beats 16-24) ----------
p = Part('g-wave').inst('sha', 106, 118, 52).inst('koto', 107, 104, 80).inst('taiko', 116, 122, 64).inst('fue', 77, 104, 72).inst('wb', 0, 84, 70, drum=True).inst('str', 48, 72, 64).inst('hn', 60, 92, 56)
for b, v, n in ((16, 112, 36), (16.02, 90, 43)): p.note('taiko', b + 1, 1, n, v)
for b in range(17, 24):
    p.note('taiko', b, .5, 38 if b % 2 else 43, 96 if b % 2 else 74).note('taiko', b + .5, .3, 45, 52).note('wb', b + .5, .1, 76, 60).note('wb', b + .75, .1, 77, 44)
for i, (b, n) in enumerate([(17, 62), (17.5, 69), (18, 74), (18.25, 76), (18.5, 74), (19, 69), (19.5, 67), (20, 69), (20.5, 74), (21, 76), (21.5, 79), (22, 81)]): p.note('sha', b, .4, n, 100).note('koto', b, .8, n + (12 if i % 3 == 0 else 0), 70)
p.tune('fue', [(17, .5, -5), (17.5, .5, 0), (18, .5, 2), (18.5, .5, 4), (19, 1.4, 7), (20.5, .5, 9), (21, 1, 12), (22, .9, 14)], root=74, vel=86).glide('fue', 17, 17.2, -.8, 0)
for i in range(16): p.note('taiko', 22 + i / 16, .08, 45, 40 + 4 * i, hum=.003)
p.note('taiko', 23, 1, 36, 127).note('taiko', 23.01, 1, 43, 120).note('hn', 22, .9, [57, 62], 70).note('hn', 23, 1.2, [62, 66, 69, 74], 108).note('str', 21, 2, [50, 57, 62], 64).note('str', 23, 1.4, [62, 69, 74, 78], 100)
for i, n in enumerate([74, 76, 78, 81, 83, 86, 88, 90]): p.note('koto', 23.2 + i / 8, .8, n, 92)
put(p, .74, 1.9, .28, a=7.9, b=12.9)
sea = np.stack([bp(noise(5.4, 'sea', c), 180, 2600, 1) for c in (0, 1)], 1) * (.5 + .5 * np.sin(2 * np.pi * .28 * tt(5.4) - 1))[:, None] ** 1.5; sfx(sea * np.clip(np.minimum(tt(5.4) / .8, (5.4 - tt(5.4)) / 1.2), 0, 1)[:, None], 7.6, .17, wet=0)
splash = lambda s, k: (np.stack([hp(noise(s, 'sp', k, c), 900) for c in (0, 1)], 1) * (env(s, .004, .2)[:, None] + .35 * env(s, .02, .5)[:, None]) + st(lp(noise(s, 'spl', k), 240) * env(s, .003, .12)) * 2)
sfx(splash(1.2, 1), 8.5, .26, wet=.2); sfx(whoosh(.55, 200, 2400, 7, .8), 10.98, .7)
slap = bp(noise(.2, 'slap'), 700, 6500) * env(.2, .0008, .018) + .6 * bp(noise(.2, 'slap2'), 300, 1500) * env(.2, .001, .03); sfx(slap, 11.5, 1.5, .05, .25, 1.4); sfx(splash(1.8, 2), 11.51, .42, wet=.25, rt=1.6)
for i in range(9): sfx(plop(500 + 90 * i, .12), 11.9 + .09 * i, .2, -.6 + .15 * i)

# ---------- 4. the railway: accordion, fiddle, and an engine that keeps time (beats 24-33.5) ----------
p = Part('g-rail').inst('acc', 21, 104, 56).inst('st', 48, 88, 64).inst('fid', 40, 100, 80).inst('bs', 43, 112, 60).inst('sn', 48, 78, 64, drum=True).inst('tuba', 58, 104, 66).inst('pic', 72, 84, 78).inst('bj', 105, 88, 44)
for b in range(24, 34):
    c = [I, I, IV, V, I][((b - 24) // 2) % 5]; p.note('tuba', b, .45, 38 + (c[0] if b % 2 == 0 else c[2]) % 12, 94).note('acc', b + .5, .35, [62 + x for x in c], 80).note('bs', b, .4, 38 + c[0] % 12, 70)
    for q in (0, .25, .5, .75): p.note('sn', b + q, .1, 38, (58, 28, 42, 34)[int(q * 4)], hum=.004)
    for q, k in ((0, 0), (.25, 1), (.5, 2), (.75, 1)): p.note('bj', b + q, .2, 62 + c[k], 60)
p.tune('fid', [(24, .5, -5), (24.5, .5, 0), (25, .5, 2), (25.5, .5, 4), (26, 1, 7), (27, 1, 9), (28, .5, 12), (28.5, .5, 9), (29, .5, 7), (29.5, .5, 4), (30, 1, 7), (31, .5, 12), (31.5, .5, 14), (32, 1.6, 16)], root=74, vel=94).tune('pic', [(30, .5, 7), (30.5, .5, 9), (31, .5, 12), (31.5, .5, 14), (32, 1.6, 16)], root=86, vel=80).note('st', 24, 6, [50, 57, 62, 66], 62).note('st', 30, 3.6, [57, 62, 66, 74], 80)
put(p, .95, 1.4, .2, a=11.9, b=17.4)
chuff = lambda k, a: (bp(noise(.24, 'ch', k), 260, 2600) * env(.24, .012, .055) + .7 * lp(noise(.24, 'chl', k), 200) * env(.24, .006, .06)) * a
for i in range(19): t = 12.5 + i / 4; sfx(chuff(i, 1. if i % 4 == 0 else .55), t, .33 * np.interp(t, [12.5, 14, 16, 17.2], [.35, .8, 1, .1]), np.interp(t, [12.5, 14.6, 17], [-.8, -.1, .7]))
whistle = lambda s, k=1.: sum(a * np.sin(2 * np.pi * np.cumsum(f * k * (1 - .06 * np.exp(-tt(s) * 14)) * (1 + .004 * np.sin(2 * np.pi * 6 * tt(s)))) / SR) for f, a in ((587, 1), (740, .8), (880, .7), (1175, .3))) * np.minimum(1, tt(s) / .05) * np.minimum(1, (s - tt(s)) / .12) + .25 * bp(noise(s, 'whs'), 1800, 7000) * np.minimum(1, (s - tt(s)) / .12)
sfx(whistle(.32), 13.5, .11, -.3, .3, 1.8); sfx(whistle(.8), 13.92, .12, -.25, .3, 1.8)
toot = lambda s, k: voice([(0, 330), (.05, 520), (s, 500)], s, ((520, 80, 1), (980, 130, .5), (2400, 240, .2)), k); sfx(toot(.22, 1), 15.0, .27, .05); sfx(toot(.22, 2), 15.5, .27, .05); sfx(toot(.55, 3), 16.0, .31, .05)

# ---------- 5. the lane, 1985: harmonica, nylon strings, a bicycle bell (beats 34-46) ----------
p = Part('g-lane').inst('har', 22, 108, 72).inst('gt', 25, 96, 42).inst('ny', 24, 88, 88).inst('bs', 32, 112, 64).inst('dr', 40, 88, 64, drum=True).inst('acc', 21, 70, 56).inst('gl', 9, 74, 90).inst('cy', 48, 100, 64, drum=True).inst('st', 48, 92, 64).inst('ti', 47, 104, 64)
G = 64 # up a tone: E, the sun is out
for b in range(34, 41):
    c = [I, vi, IV, V][((b - 34) // 2) % 4]; p.note('bs', b, .8, 40 + (c[0] if b % 2 == 0 else c[2]) % 12, 92).note('gt', b + .5, .4, [52 + x for x in c], 72).note('ny', b, .4, G + c[(b * 2) % 3], 64).note('ny', b + .5, .4, G + c[(b * 2 + 1) % 3], 56).note('dr', b, .1, 38 if b % 2 else 36, 62).note('dr', b + .5, .1, 42, 48)
p.tune('har', [(34, .5, -5), (34.5, .5, 0), (35, .5, 2), (35.5, .5, 4), (36, 1.4, 7), (37.5, .5, 4), (38, .5, 9), (38.5, .5, 7), (39, 1, 4)], root=G + 12, vel=92)
for i in range(16): p.note('ti', 39.4 + i * .1, .08, 40, 26 + 4 * i, hum=.003) # the needle climbs
for b in range(42, 47):
    c = [I, IV, V][((b - 42) // 2) % 3]; p.note('bs', b, .8, 40 + (c[0] if b % 2 == 0 else c[2]) % 12, 100).note('gt', b, .3, [52 + x for x in c], 70).note('gt', b + .5, .4, [52 + x for x in c], 84).note('dr', b, .1, 38 if b % 2 else 36, 82).note('dr', b + .5, .1, 46, 58).note('acc', b, .9, [64 + x for x in c], 70)
p.tune('har', [(42, .5, 7), (42.5, .5, 9), (43, 1, 12), (44, .5, 9), (44.5, .5, 12), (45, 1.4, 14)], root=G + 12, vel=104).tune('gl', [(42, .5, 7), (42.5, .5, 9), (43, 1, 12), (44, .5, 9), (44.5, .5, 12), (45, 1.4, 14)], root=G + 12, vel=70).note('cy', 41, 2, 49, 104).note('st', 42, 2, [64, 68, 71, 76], 84).note('st', 44, 2.6, [64, 69, 73, 78], 84)
put(p, 1., 1.0, .16, a=16.8, b=23.5)
cic = np.stack([bp(noise(4.2, 'cic', c), 3800, 7600) * (.5 + .5 * np.sin(2 * np.pi * (46 + 3 * c) * tt(4.2))) * (.6 + .4 * np.sin(2 * np.pi * .5 * tt(4.2))) for c in (0, 1)], 1); sfx(cic * np.clip(tt(4.2) / 1.0, 0, 1)[:, None] * (tt(4.2) < 3.95)[:, None], 16.55, .1, wet=0)
sfx(bikebell(1), 17.75, .3, .1, .2); sfx(bikebell(2), 19.5, .22, .6, .25); sfx(fire(3.6, 2) * np.clip(tt(3.6) / .8, 0, 1), 16.9, .3, .35)
for i in range(14): sfx(bp(noise(.09, 'crank', i), 700, 2600) * env(.09, .01, .02), 17.2 + i * .235, .28, .5)
def bang():
    s = 2.4; t = tt(s); k = np.sin(2 * np.pi * np.cumsum(38 + 90 * np.exp(-t * 22)) / SR) * np.exp(-t * 4.2) * 2.2; q = np.stack([noise(s, 'bang', c) for c in (0, 1)], 1); return st(k + 1.6 * bp(noise(s, 'bk'), 120, 1400) * np.exp(-t * 15)) + 1.5 * hp(q, 1200) * np.exp(-t * 34)[:, None] + .7 * lp(q, 700) * np.exp(-t * 3.2)[:, None]
sfx(bang(), 20.5, .72, 0, .3, 2.2)
r = rng('pop')
for i in range(110): t = 20.62 + 1.9 * r.random() ** 1.3; sfx(bell(900 + 1500 * r.random(), .14, ((1, 1, 1), (2.1, .4, .5)), .018) + .5 * bp(noise(.14, 'pp', i), 1500, 6000) * env(.14, .001, .008), t, .1 * r.uniform(.5, 1.2), r.uniform(-.9, .9), .1)
flap = np.stack([bp(noise(1.3, 'flap', c), 500, 3200) * np.clip(np.sin(2 * np.pi * (11 + c) * tt(1.3)), 0, 1) ** 2 * np.exp(-tt(1.3) * 1.6) for c in (0, 1)], 1); sfx(flap, 20.62, .5, wet=.15)
kids = lambda k, f: voice([(0, f), (.12, f * 1.6), (.5, f * 1.25), (.62, f)], .64, ((900, 140, 1), (1500, 180, .7), (3000, 300, .3)), k)
for i, (f, d, pn) in enumerate(((430, 0, -.6), (500, .07, -.3), (380, .1, .6), (560, .16, .75))): sfx(kids(i, f), 21.12 + d, .13, pn, .25)

# ---------- 6. tonight: rain, a lo-fi beat, sixty-four beats of road behind him (beats 46-64) ----------
p = Part('g-night').inst('ep', 4, 112, 58).inst('vb', 11, 92, 84).inst('bs', 33, 116, 64).inst('dr', 0, 100, 64, drum=True).inst('pd', 89, 54, 64).inst('mb', 10, 84, 72).inst('kal', 108, 84, 70).inst('mar', 12, 84, 56)
M9 = [[0, 7, 11, 14, 16], [-3, 4, 7, 12, 14], [-7, 0, 4, 9, 11], [-5, 2, 5, 9, 12]]
for i in range(4):
    b0, c = 46 + i * 4, M9[i % 4]; p.note('ep', b0, 1.9, [G + x for x in c], 64, hum=.018).note('ep', b0 + 2.6, 1.2, [G + x for x in c[1:]], 50, hum=.018).note('bs', b0, 1.6, 40 + c[0] % 12, 98).note('bs', b0 + 2.66, 1.1, 40 + c[0] % 12 + (7 if i % 2 else 0), 82).note('pd', b0, 4, [52 + x for x in c[:4]], 54)
    for b, k, v in ((0, 36, 108), (1.66, 36, 74), (2, 38, 94), (2.66, 36, 90)): p.note('dr', b0 + b, .2, k, v)
    for h in range(4): p.note('dr', b0 + h, .1, 42, 62).note('dr', b0 + h + .66, .1, 42, 42)
p.tune('vb', [(47, .5, -5), (47.5, .5, 0), (48, .5, 2), (48.5, .5, 4), (49, 2, 7), (51, .6, 9), (51.66, 1.3, 7), (53, .5, 4), (53.5, .5, 7), (54, 1, 9), (55, 1.5, 12), (57, .6, 9), (57.66, 1.2, 7)], root=G + 12, vel=88, late=.03)
p.note('pd', 58, 3.9, [52, 59, 64, 68], 76)
for i in range(12): p.note('mb', 59 + i * .34, .5, G + 12 + [0, 4, 7, 9, 12, 14, 16, 19, 21, 24, 28, 31][i], 56 + 3 * i)
# the first bar comes back out of the phone, small, and the walk begins again
p.tune('mar', [(62, .5, -5), (62.5, .5, 0), (63, .5, 2), (63.5, .5, 4)], root=G - 2, vel=96).tune('kal', [(62, .5, -5), (62.5, .5, 0), (63, .5, 2), (63.5, .5, 4)], root=G + 10, vel=80)
put(p, 1., 1.5, .24, lambda x: lp(x, 5600) + .35 * hp(x, 5600), a=22.7)
ra = rain(9.4, 1) * np.clip(np.minimum(tt(9.4) / 1.2, (9.4 - tt(9.4)) / 1.6), 0, 1)[:, None]; sfx(lp(ra, 6500, 1), 22.6, .17, wet=0)
for t, f, pn in ((24.0, 1318.5, -.4), (24.75, 1174.7, .5), (25.5, 1318.5, .2), (26.1, 1568, -.6), (27.3, 1396.9, .6), (28.0, 1318.5, -.2)): sfx(ding(f), t, .11, pn, .2)
sfx(voice([(0, 520), (.05, 700), (.16, 420)], .18, ((800, 160, 1), (1700, 240, .6)), 8), 25.32, .4, .25, .2); sfx(voice([(0, 540), (.05, 740), (.16, 430)], .18, ((800, 160, 1), (1700, 240, .6)), 9), 25.55, .36, .25, .2)
hah = lambda f, k: voice([(0, f), (.06, f * 1.25), (.13, f * .9)], .14, ((720, 130, 1), (1250, 170, .6), (2600, 260, .25)), k)
for i, t in enumerate((26.35, 26.52, 26.69, 26.86)): sfx(hah(300 - 14 * i, 20 + i), t, .2, -.05, .15)
sfx(whoosh(2.4, 200, 5200, 9, .86), 29.6, .5, 0, .25, 1.6); tap = bell(1900, .3, ((1, 1, 1), (2, .3, .5)), .05); sfx(tap + np.pad(plop(700, .1), (0, len(tap) - n_(.1))), 31.65, .4)

# ---------- the brush: a stroke of bristles across the picture for every change of century ----------
for i, a in enumerate((3.85, 7.55, 11.55, 16.4, 22.35)):
    s = 1.45; t = tt(s); w = sum(np.exp(-((t - c) / .085) ** 2) * g for c, g in ((.14, .7), (.34, 1), (.52, .8), (.7, .9), (.88, .7), (1.06, .5), (1.24, .3))); y = np.stack([bp(noise(s, 'br', i, c), 1100, 6400) * w * (.6 + .4 * np.sin(2 * np.pi * 63 * t + c)) + .4 * bp(noise(s, 'brl', i, c), 300, 1100) * w for c in (0, 1)], 1); pan = np.stack([np.interp(t, [0, s], [.25, 1.1]), np.interp(t, [0, s], [1.1, .3])], 1); sfx(y * pan, a, .34, wet=.2); sfx(twinkle(1.0, 10, i + 3, 2349), a + .4, .05, 0, .4, 2.)

# ---------- his feet, all the way ----------
air = lambda t: 7.5 < t < 8.49 or 20.5 <= t < 20.9
G0 = lambda t: 'grass' if t < 4.4 else 'dirt' if t < 8 else 'wood' if t < 12.2 else 'grass' if t < 17 else 'stone' if t < 22.9 else 'wet'
for i in range(64):
    t = i * .5
    if not air(t): fx.add(step(G0(t), i), t, .3, -.05 + .1 * (i % 2))

if __name__ == '__main__':
    m, f = mus.x[:n_(T)], fx.x[:n_(T)]; rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9); print('music rms %.1f  fx rms %.1f' % (rms(m), rms(f)))
    # the bang gets silence before it and room after it
    duck = np.ones(n_(T)); t = np.arange(n_(T)) / SR; duck *= 1 - .92 * np.clip(np.minimum((t - 20.18) / .1, (20.95 - t) / .35), 0, 1); y = master((m * duck[:, None] * db(-17 - rms(m)) + f * .78) * db(-6.5), peak=-2.4, drive=db(5.2)); save(sys.argv[1], y); print('wrote', sys.argv[1], 'rms %.1f' % rms(y)); [print('%4.1f-%4.1f  music %.1f  fx %.1f' % (a, b, rms(m[n_(a):n_(b)]), rms(f[n_(a):n_(b)]))) for a, b in ((0, 4.3), (4.5, 8), (8.5, 12), (12.8, 16.8), (17.6, 20.4), (20.5, 22.3), (23.6, 29.6), (29.6, 32))]
