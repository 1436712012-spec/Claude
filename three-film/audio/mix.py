"""The sound of 三: every cue hangs on the cutting list, so picture and sound cannot drift apart.

mix.py [out.wav]      env: VO (narration wavs), WALLA (street voices), RENDER

One idea carries the score. Each chapter owns one note - D F A C E G, stacked thirds - and every group of
three in the picture (hammer blows, bolts, drops, handles, knocks) plays the first three of them. The recap
builds the whole chord. The fourth knock, at the very end, plays the one note that does not belong.
"""
import os, sys, glob, subprocess, time
import numpy as np, soundfile as sf
from scipy import signal as sg
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path[:0] = [HERE, os.path.dirname(os.path.abspath(__file__))]
from kino import film
from synth import *

VO, WALLA = os.environ['VO'], os.environ['WALLA']; FPS = film.FPS; DUR = film.TOTAL / FPS; N = sec(DUR) + SR
S0 = {k: v / FPS for k, v in film.START.items()}; at = lambda cut, t=0.: S0[cut] + t
bus = {k: np.zeros((N, 2), 'f4') for k in ('world', 'ui', 'mus', 'vo')}
ROOMS = dict(street=(1.5, .35, .030, 1), room=(.45, .45, .004, 2), hall=(1.9, .35, .012, 3), stair=(3.1, .5, .010, 4), bath=(1.05, .8, .005, 5), shop=(1.7, .5, .015, 6), night=(3.4, .15, .070, 7), music=(3.6, .32, .025, 8), vo=(.38, .5, .006, 9))
send = {}
CH = [hz(n) for n in ('D4', 'F4', 'A4', 'C5', 'E5', 'G5')]


def put(b, x, t, g=0., p=0., w=None, rev=None):
    """Drop a sound on a bus at film time t (seconds), g dB, pan p; rev = ('room', dB)."""
    x = pan(x, p) * db(g); i = int(round(t * SR)); a = max(0, -i); j = min(N, i + len(x))
    if j <= max(i, 0): return
    y = x[a:a + j - max(i, 0)].astype('f4'); bus[b][max(i, 0):j] += y
    if rev: k = (rev[0], b); send.setdefault(k, np.zeros((N, 2), 'f4'))[max(i, 0):j] += y * db(rev[1])


W = lambda x, t, g=0., p=0., rev=None: put('world', x, t, g, p, rev=rev)
M = lambda x, t, g=0., p=0., rev=-9.: put('mus', x, t, g, p, rev=('music', rev) if rev is not None else None)
def bed(x, a, b, g=0., fi=.4, fo=.4, rev=None): x = np.asarray(x)[:sec(b - a)]; W(fade(x, fi, fo), a, g, 0, rev)


# ------------------------------------------------------------------ the narrator
CUE = dict(
    a01=at('card', .7), a02=at('card', 3.6), b01=at('s02', 6.75), b02=at('s02', 11.95), b03=at('s02', 16.3), c01=at('s03', 5.5), c02=at('s03', 9.2),
    d01=at('s04a', .15), d02=at('q1', .35), d03=at('flow', .25), d04=at('flow', 1.5), d05=at('flow', 6.2), d06=at('wall', .5), d07=at('eye', 1.),
    e01=at('lift', -.45), e02=at('lift', 4.3), e03=at('lift', 10.55), e04=at('stairs', .9), e05=at('lock', .4),
    f01=at('facade', -.3), f02=at('facade', 5.25), f03=at('facade', 10.7), f04=at('facade', 14.3), f05=at('inside', 1.7), f06=at('inside', 4.8),
    g01=at('drop', -.35), g02=at('drop', 3.75), g03=at('drop', 10.8), g04=at('vessels', .3), g05=at('vessels', 4.4), g06=at('vessels', 9.8), g07=at('heater', 2.9), g08=at('heater', 7.9),
    h01=at('bite', 1.7), h02=at('bite', 6.8), h03=at('bite', 11.4), h04=at('tub', .3), h05=at('tub', 3.3),
    i01=at('aisles', 1.), i02=at('aisles', 5.2), i03=at('aisles', 9.48), i04=at('q5', .2), i05=at('black_tin', .25), i06=at('table', .5),
    j01=at('roof', .8), j02=at('roof', 5.6), j03=at('answer', -.3), j04=at('answer', 8.75), j05=at('answer', 14.1), j06=at('answer', 19.), j07=at('door1', .5), j08=at('within', .4), j09=at('bolts', .07),
    l01=at('you', 1.6), l02=at('you', 6.9), l03=at('you', 10.), l04=at('you', 18.3), l05=at('you', 20.85), l06=at('you', 23.45), l07=at('close', .62), l08=at('close', 1.80), l09=at('close', 3.02), m01=at('knock', 1.2))
LINE = {}
for k in list(CUE) + [f'k0{i}' for i in range(1, 7)]:
    x, r = sf.read(f'{VO}/{k}.wav'); LINE[k] = sg.resample_poly(x if x.ndim == 1 else x.mean(1), SR // 24000 if r == 24000 else SR, 1 if r == 24000 else r)
_t = at('recap', .25)
for i in range(1, 7): CUE[f'k0{i}'] = _t; _t += len(LINE[f'k0{i}']) / SR + .35
RECAP = [CUE[f'k0{i}'] for i in range(1, 7)]; RECAP_END = _t - .35

# question: (cut, first tick) - three ticks, one second apart, then the answer
COUNT = dict(q1=('q1', 2.1), q2=('lift', 7.05), q3=('facade', 7.25), q4=('drop', 7.3), qx=('bite', 3.3), q5=('q5', 3.6), q6=('answer', 3.05))
FREEZES = [(at('q1'), film.FREEZE['s04a_run'][1]), *((at(c, film.FREEZE[r][0]), film.FREEZE[r][1]) for c, r in (('lift', 's05b_lift'), ('facade', 's06a_facade'), ('drop', 's07a_drop'), ('bite', 's07c_bite'))), (at('q5'), 6.92)]
w_ = lambda cut, roll, s: at(cut, film.when(roll, s))                 # story time -> film time
STAMP = dict(c1=at('wall', 2.78), c2=at('lock', 3.02), c3=w_('facade', 's06a_facade', 5.10) + .06, c4=at('drop', 11.92), cx=at('bite', 6.95), c5=at('black_tin', 3.95), c6=at('dawn', 1.1))


def narrator():
    for k, t in CUE.items():
        x = hp(LINE[k], 82); last = k[0] in 'lm'; f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 + .34 * np.exp(-(np.log2(np.maximum(f, 1) / 3300) / .9) ** 2) - .20 * np.exp(-(np.log2(np.maximum(f, 1) / 310) / .6) ** 2) + (.42 if last else .06) * np.exp(-(np.log2(np.maximum(f, 1) / 135) / .7) ** 2); x = np.fft.irfft(np.fft.rfft(x) * g, len(x))
        s_ = bp(x, 5600, 9500, 1); e = np.sqrt(lp(s_ ** 2, 40, 1).clip(0)); x -= s_ * np.clip((e - .010) / .03, 0, .6)                                   # de-esser
        e = np.sqrt(lp(x ** 2, 14, 1).clip(0)) + 1e-5; th = .5 * np.percentile(e, 90); x = x * np.minimum(1, (th / e)) ** .55                                # three to one, gently
        x = x / np.sqrt(np.mean(x[np.abs(x) > .02 * np.abs(x).max()] ** 2)) * .155; put('vo', fade(x, .004, .03), t, 1.0 if last else 0., rev=('vo', -26 if last else -17))


# ------------------------------------------------------------------ the world
def walla(a, b, n, near=6., g=0., group='panic', seed=0, up=(1.0, 1.18), rev='street'):
    fs = sorted(glob.glob(f'{WALLA}/{group}_*.wav')); r = rng(seed)
    for _ in range(n): x, q = sf.read(fs[int(r.integers(len(fs)))]); x = pitch(sg.resample_poly(x, 2, 1), r.uniform(*up)); x = np.tanh(norm(x) * r.uniform(1., 2.6)) * .7; m = near * r.uniform(.7, 6.) ** 1.2; W(far(x, m), r.uniform(a, max(a + .01, b - .4)), g + r.uniform(-3, 2), r.uniform(-1, 1), (rev, -4))


def feet(a, b, rate, kind, g, seed=0, near=1., spread=1., rev='street'):
    r = rng(seed); bank = [step(kind, seed * 50 + i) for i in range(12)]
    for _ in range(int((b - a) * rate)): W(lp(bank[int(r.integers(12))], r.uniform(1800, 9000)), r.uniform(a, b), g + r.uniform(-11, 0) - 4 * (1 - near), r.uniform(-spread, spread), (rev, -10))


def dead(a, b, n, g=-12., seed=0, rev='street', near=9000., spread=.9):
    r = rng(seed)
    for i in range(n): W(lp(groan(r.uniform(1.6, 3.6), r.uniform(62, 112), seed * 31 + i), near), r.uniform(a, max(a + .1, b - 1.6)), g + r.uniform(-6, 1), r.uniform(-spread, spread), (rev, -5))


def world():
    # 0  a lamp, and the switch
    c = at('card'); bed(hum(3.12, 50, 1, (.2, 1., .1, .6, .05, .35, .02, .3)), c, c + 3.12, -33, .3, .003); bed(rumble(7.), c, c + 6., -44, .5, .8); W(switch(3), c + 3.1, -7, .12, ('room', -8)); W(modes(1.2, (3150, 4720), (.9, .5), (.5, .25), 1), c + 3.13, -40, .1)
    # 1  the city goes out, asks, and gets an answer
    c = at('s02'); B = (3.80, 4.70, 5.60)
    x = rumble(21.4, 3) * curve(21.4, [(0, 1), (3.8, 1), (3.95, .7), (4.7, .7), (4.85, .42), (5.6, .42), (5.7, .16), (21.4, .16)])[:, None]; bed(x, c, c + 21.4, -20, .6, .02); h_ = hum(6., 50, 4) * curve(6., [(0, 1), (3.8, 1), (3.85, .6), (4.7, .6), (4.75, .3), (5.6, .3), (5.65, 0)]); bed(h_, c, c + 6., -34, .5, .1); bed(wind(21.4, 9, 380), c, c + 21.4, -27, 2., .05)
    for i, b in enumerate(B): W(boom(2.8, 84 - 8 * i, 34 - 2 * i, i, .45), c + b, -13 + 4.5 * i, (.5, -.35, 0)[i], ('night', -6)); t = tt(1.7); f = 100 * np.exp(-t / .55) + 18; W(lp(sg.sawtooth(2 * np.pi * np.cumsum(f) / SR), 700) * np.exp(-t / .6), c + b + .02, -23 + 3 * i, (.5, -.35, 0)[i], ('night', -5)); W(burst(.35, 900, 7000, .20, 40 + i) * (np.sin(2 * np.pi * 50 * tt(.35)) > 0), c + b, -26 + 4 * i, (.5, -.35, 0)[i], ('night', -4))
    for i in range(3): W(lp(sg.square(2 * np.pi * 163 * tt(.24)) * (np.sin(2 * np.pi * 27 * tt(.24)) > -.3), 900) * .5, c + 6.55 + i * .36, -24, .28, ('room', -12)); W(glass(1975 if i % 2 else 2349, .5), c + 6.55 + i * .18, -27, .28, ('room', -10))
    x, q = sf.read(f'{WALLA}/radio_00.wav'); x = sg.resample_poly(x, 2, 1); x = np.tanh(bp(x, 420, 2600) * 9) * .3; W(x + .6 * np.concatenate([np.zeros(sec(.21)), x[:-sec(.21)]]), c + 8.7, -24, -.6, ('night', -1)); W(siren(9.5, 1) * curve(9.5, [(0, 0), (3, 1), (9.5, .7)]), c + 9., -33, .7, ('night', -5)); W(siren(8., 2, 440, 880, 1.3) * curve(8., [(0, 0), (4, 1), (8, .9)]), c + 12., -36, -.8, ('night', -5)); walla(c + 11.8, c + 15., 16, 5., -13, 'window', 5, (.96, 1.06), 'night')
    for i, (k, u) in enumerate(((7, 1.42), (39, 1.3), (15, 1.36))): x, q = sf.read(f'{WALLA}/panic_{k:02d}.wav'); x = pitch(sg.resample_poly(x, 2, 1), u); W(np.tanh(norm(x) * 3) * .8, c + 15. + i * .07, -9 - 3 * i, (.15, -.5, .6)[i], ('night', 0))
    walla(c + 15.5, c + 21.2, 26, 9., -13, 'panic', 6, (1., 1.2), 'night'); dead(c + 16.5, c + 21.4, 5, -20, 3, 'night')
    # 2  hammer; then the title is a clock
    c = at('s03'); bed(crackle(12.4, 5, 11), c, c + 12.36, -21, .1, .02); dead(c + .2, c + 8.6, 9, -20, 4, 'room', 900.); walla(c, c + 8., 10, 26., -12, 'panic', 7)
    for i, h in enumerate((.875, 1.875, 2.875)): W(hammer(i), c + h, -3.5, (.25, .2, .22)[i], ('hall', -7)); W(boom(2.2, 96, 36 - i, 9 + i, .3), c + h, -9 + i, 0, ('hall', -9)); W(cloth(.34, i), c + h - .30, -25, .3)
    for i, h in enumerate((9.05, 10.05, 11.05)): W(thud(20 + i, .6, 78), c + h, -8, (.0, .05, -.05)[i], ('hall', -8)); W(bolt(8 + i, .4), c + h, -21, 0, ('hall', -10))
    # 3  the street
    c, e = at('s04a'), at('flow'); bed(rain(5.3, 2), c, c + 5.25, -21, .02, .02); walla(c - .1, c + 5.2, 44, 3.2, -9, 'panic', 8); feet(c, c + 5.2, 34, 'wet', -13, 3); W(siren(6., 5) * .8, c, -30, -.7, ('street', -6)); dead(c + .5, c + 5.4, 5, -14, 5)
    for i in range(int(5.2 / .42)): W(breath(.36, i, i % 2 == 1), c + .3 + i * .42, -25, .05)
    x = rain(16.6, 3) * curve(16.6, [(0, .75), (9.2, .75), (9.5, 1.), (16.6, 1.)])[:, None]; bed(x, e, e + 15.5, -21, .02, .05); walla(e, e + 9.2, 50, 5., -11, 'panic', 9); feet(e, e + 9.2, 42, 'wet', -14, 4); dead(e + 2, e + 9., 6, -17, 6)
    c = at('wall'); walla(c, c + 2.6, 9, 12., -12, 'panic', 10); feet(c, c + 3.1, 9, 'wet', -14, 5); dead(c + .8, c + 6.3, 6, -13, 7); W(groan(2.3, 74, 77), c + 3.62, -6.5, -.30, ('street', -9)); W(breath(.8, 3), c + 3.0, -14, .08); [W(step('wet', 60 + i), c + q, -8, p, ('street', -9)) for i, (q, p) in enumerate(((2.55, -.6), (3.0, -.42), (3.42, -.3), (5.35, -.15), (5.85, .15), (6.25, .4)))]; [W(drop(i, q), c + 3.9 + i * .47, -22, (-.4, .3, .5)[i], ('street', -6)) for i, q in enumerate((820, 1040, 760))]
    c = at('eye'); x, q = sf.read(f'{WALLA}/panic_23.wav'); x = pitch(sg.resample_poly(x, 2, 1), 1.38); W(np.tanh(norm(x) * 3.2) * .8, c + .30, -8, .55, ('street', 0)); W(boom(2.4, 120, 40, 14, .5), c + .30, -11, .4, ('street', -6)); W(burst(1.4, 300, 1700, 1.1, 5) * .8, c + .32, -23, .3, ('street', -4)); [W(modes(.09, (1200 + 300 * i, 2400), (.02, .012), (.6, .4), i) + burst(.09, 400, 2600, .02, i), c + .5 + .09 * i + .05 * (i % 3), -20, -.8 + .16 * i, ('street', -8)) for i in range(11)]; dead(c + .9, c + 5.4, 9, -14, 8); feet(c + 1.2, c + 5.4, 12, 'wet', -17, 9)
    # 4  lift, stairs, lock
    c = at('lift'); z = lambda s: w_('lift', 's05b_lift', s); bed(hum(16.6, 50, 7) * .8, c, c + 16.6, -31, .2, .1); bed(rumble(16.6, 8), c, c + 16.6, -34, .2, .1); dead(c + .4, c + 3.7, 3, -21, 9, 'hall', 1500.); W(lp(shaped(3.8, -1.2, 3) * curve(3.8, [(0, .2), (3.5, 1), (3.8, 0)]), 260), c, -21, 0, ('hall', -8)); W(ding(), z(3.70), -5, .05, ('hall', -3))
    x = lp(shaped(2.4, -1., 6), 700) * np.sin(np.pi * tt(2.4) / 2.4) ** .6 + sum(np.pad(burst(.05, 200, 1600, .02, i), (sec(.18 * i + .1), sec(2.4) - sec(.18 * i + .1) - sec(.05))) for i in range(11)) * .5; W(x, z(4.02), -14, 0, ('hall', -8)); dead(z(4.4), c + 16.4, 9, -11, 10, 'hall'); W(groan(2.8, 96, 91), z(4.9), -7, -.5, ('hall', -5)); W(groan(2.4, 78, 92), z(5.6), -8, .55, ('hall', -5)); feet(z(5.), c + 16.4, 7, 'tile', -12, 11, rev='hall'); x, q = sf.read(f'{WALLA}/panic_35.wav'); W(pitch(sg.resample_poly(x, 2, 1), 1.12) * .7, z(5.4), -13, .1, ('hall', -4))
    c = at('stairs'); bed(rumble(6.3, 9), c, c + 6.25, -35, .05, .1); [W(step('stair', i % 9), c + .10 + i * .335 + .02 * np.sin(i * 7), -10 - 2 * (i % 2), .12 * (-1) ** i, ('stair', -3)) for i in range(18)]; [W(breath(.5, 20 + i, i % 2 == 1), c + .3 + i * .62, -21, 0, ('stair', -8)) for i in range(9)]; dead(c + 1.2, c + 6.2, 5, -22, 12, 'stair', 1100.)
    c = at('lock'); bed(rumble(8.4, 10), c, c + 8.3, -38, .05, .1); bed(hum(8.4, 50, 9) * .5, c, c + 8.3, -40, .1, .1); W(squeak(.5, 3, 420), c + .45, -24, .2, ('room', -8)); W(thud(5, .8, 66), c + 1.05, -4.5, .1, ('hall', -8)); W(bolt(2), c + 1.06, -14, .1, ('room', -9)); [W(bolt(30 + i), c + q, -4.5, .08, ('hall', -9)) for i, q in enumerate((2.36, 2.66, 2.96))]
    c = at('push'); x = scrape(3.15, 4) * curve(3.15, [(0, .5), (.6, 1), (2.6, 1), (3.15, .9)]); W(x, c, -8.5, -.2, ('room', -9)); [W(step('wood', 70 + i), c + .12 + i * .44, -14, -.25, ('room', -9)) for i in range(7)]; [W(breath(.45, 40 + i, True), c + .5 + i * .88, -20, -.3, ('room', -10)) for i in range(4)]; W(thud(9, 1.1, 54), c + 3.15, -2.5, 0, ('hall', -7)); W(groan(1.5, 70, 95), c + 3.35, -20, .1, ('room', -3)); [W(lp(knock(60 + i), 500), c + 3.62 + q, -13, .1, ('room', -6)) for i, q in enumerate((0, .31, .78))]
    # 5  the lit window
    c = at('facade'); z = lambda s: w_('facade', 's06a_facade', s); bed(wind(17.3, 12, 420), c, c + 17.2, -23, .2, .05); bed(rumble(17.3, 13), c, c + 17.2, -36, .2, .1); dead(c + .4, c + 5., 7, -14, 13, 'night'); [W(far(hammer(40 + i), 22), c + h, 4, .1, ('night', -5)) for i, h in enumerate((2.75, 3.45, 4.15))]; W(cloth(.55, 5), z(5.0), -13, .1, ('night', -4)); W(drum(52, 1.2, 5, .1), z(5.10), -10, .1, ('night', -8)); dead(z(6.2), c + 17., 4, -21, 14, 'night', 1500.); [W(step('road', 20 + i), z(6.6) + i * .74, -19 - 1.5 * i, -.2 - .12 * i, ('night', -6)) for i in range(7)]
    c = at('inside'); bed(rumble(9., 14), c, c + 8.9, -41, .1, .4); W(click(4, 1500, .04), c + 4.45, -13, .05, ('room', -9)); [W(breath(1.5, 60 + i, i % 2 == 1), c + .8 + i * 1.9, -31, .03, ('room', -14)) for i in range(5)]; dead(c + .5, c + 8.5, 3, -30, 15, 'room', 600.)
    # 6  water
    c = at('drop'); z = lambda s: w_('drop', 's07a_drop', s); [W(drop(80 + i, CH[i] * 2), z(h), -7.5, (-.06, .0, .06)[i], ('bath', -1)) for i, h in enumerate((.90, 2.25, 3.60))]; bed(rumble(13.2, 15), c, c + 13., -42, .2, .1); [W(drop(90 + i, 700 + 160 * i), c + 11.4 + i * .5, -20, .3 * (-1) ** i, ('bath', -3)) for i in range(3)]
    c = at('vessels'); x = stream(12.3, 2) * curve(12.3, [(0, .0), (.25, 1), (9., .85), (11., .35), (12.3, .0)])[:, None]; bed(x, c, c + 12.25, -19, .05, .2, ('bath', -8)); r = rng(5); [W(drop(int(r.integers(999)), CH[int(r.integers(6))] * (1 if r.random() < .5 else 2)), c + r.uniform(.2, 12.), -21 + r.uniform(-6, 3), r.uniform(-.8, .8), ('bath', -3)) for _ in range(46)]; [W(tin(60 + i, .8, .62 + .1 * i), c + q, -25, p, ('bath', -4)) for i, (q, p) in enumerate(((.5, -.4), (.95, .3), (1.4, .6), (2.0, -.2)))]
    c = at('heater'); W(burst(.12, 300, 5200, .02, 6) * 1.2 + modes(.12, (310, 720), (.05, .03), (.6, .4), 3), c + 3.60, -9, -.35, ('bath', -8)); W(click(12, 900, .05), c + 4.05, -17, -.4, ('bath', -8)); W(squeak(.34, 5, 760), c + 5.0, -14, 0, ('bath', -7)); W(click(13, 1200, .05), c + 5.32, -12, 0, ('bath', -8)); W(squeak(.34, 6, 690), c + 6.6, -14, .3, ('bath', -7)); W(click(14, 1100, .05), c + 6.92, -13, .3, ('bath', -8)); x = stream(3.75, 7, .2) * curve(3.75, [(0, .2), (.3, 1), (3.75, .8)])[:, None]; bed(x, c + 6.75, c + 10.5, -15, .05, .03, ('bath', -8)); bed(boil(3.7, 3) * curve(3.7, [(0, 0), (.9, .6), (1.6, 1), (3.7, 1)])[:, None], c + 6.8, c + 10.5, -15, .2, .03, ('bath', -10)); bed(rumble(10.6, 17), c, c + 10.5, -42, .1, .05)
    # 7  the bite, and the culprit
    c = at('bite'); z = lambda s: w_('bite', 's07c_bite', s); bed(rumble(13.5, 18), c, c + 13.4, -41, .05, .05); [W(breath(.42, 80 + i, i % 2 == 1), c + .15 + i * .45, -15, -.1, ('bath', -8)) for i in range(3)]; W(drop(33, 520), z(1.605 + .165), -10, 0, ('bath', -2)); W(squeak(.22, 9, 880), z(1.90), -17, .1, ('bath', -6)); e = at('tub'); x = stream(e + 6.9 - z(1.95), 11, .4); bed(x * curve(len(x) / SR, [(0, .3), (.2, 1), (e - z(1.95), 1), (e - z(1.95) + .1, .62), (99, .62)])[:, None], z(1.95), e + 6.9, -15.5, .02, .06, ('bath', -8)); r = rng(8); [W(burst(.14, 1200, 6500, .10, 70 + i) * .7, z(3.2) + i * .185, -23, .1 * (-1) ** i, ('bath', -8)) for i in range(23)]; bed(bubbles(4.6, 60, 1800, 5200, 9, True, .006), z(3.4), z(3.4) + 4.5, -26, .3, .5)
    W(cat_meow(2), e + 2.72, -4, .45, ('bath', -5)); bed(purr(3.4, 4), e + 3.9, e + 6.9, -15, .5, .1)
    # 8  the aisles
    c = at('aisles'); x = hum(13., 50, 21, (.3, 1., .2, .7, .1, .4, .05, .3)); tb = curve(13., [(0, 1)]) * (1 - .7 * (np.sin(2 * np.pi * .9 * tt(13.)) * np.sin(2 * np.pi * 7.3 * tt(13.)) > .72)); bed(x * tb, c, c + 12.92, -29, .2, .01, ('shop', -8)); bed(rumble(13., 22), c, c + 12.92, -35, .3, .01); [W(step('tile', i % 8), c + .35 + i * .66 + .03 * np.sin(i * 5), -17, -.35, ('shop', -6)) for i in range(15)]; feet(c, c + 12.8, 3.2, 'tile', -22, 23, rev='shop', spread=.9); dead(c + .5, c + 12.5, 13, -15, 24, 'shop'); [W(burst(.3, 200, 1500, .2, 300 + i), c + .8 + i * .9, -26, .55, ('shop', -6)) for i in range(13)]
    for i, q in enumerate((11.50, 11.80, 12.18, 12.50)): W(neon(1.4 - .3 * i, i), c + q, -11, .1, ('shop', -6)); W(boom(1.5, 80, 38, 60 + i, .2), c + q, -14 + i, .1, ('shop', -8))
    c = at('tin'); W(tin(3), c + 1.0, -1.5, .18, ('shop', -1)); q, v = 0., .85
    for i in range(4): q += 2 * v / 9.81; v *= .42; W(tin(5 + i, 1.1, 1.02 + .02 * i), c + 1. + q, -6 - 5 * i, .2, ('shop', -2))
    W(burst(1.3, 250, 2400, .9, 9), c + 1.02, -20, .1, ('shop', -3)); [W(modes(.08, (1500 + 170 * i, 2900), (.02, .01), (.6, .4), i) + burst(.08, 500, 2600, .018, i), c + 1.22 + .055 * i, -14, -.9 + .2 * i, ('shop', -6)) for i in range(10)]; W(groan(1.2, 118, 101), c + 1.62, -5, -.3, ('shop', -4)); W(groan(1.1, 90, 102), c + 1.70, -6, .5, ('shop', -4)); bed(hum(2.5, 50, 25) * .8, c, c + 2.5, -31, .01, .004, ('shop', -8))
    c = at('black_tin'); t = tt(3.6); W(np.sin(2 * np.pi * 6150 * t) * np.exp(-t / 1.1), c, -39, -.2); W(np.sin(2 * np.pi * 5480 * t) * np.exp(-t / 1.4), c, -42, .3); [W(heart(), c + .2 + i * .92, -19 - 2 * i, 0) for i in range(4)]
    c = at('table'); bed(wind(7.3, 30, 300), c, c + 7.2, -38, .6, .5); [W(lp(burst(.5, 700, 5200, .45, 210 + i), 3800) * np.sin(np.pi * np.minimum(tt(.5) / .5, 1)), c + q - .02, -21, -.25, ('room', -8)) for i, q in enumerate((.55, 1.72, 3.10))]
    for i, q in enumerate((1.12, 1.26, 1.40, 1.54, 1.68, 2.36, 2.52, 2.68, 2.84)): W(modes(.12, (620 + 70 * i, 1480 + 90 * i), (.05, .03), (1., .4), i) + burst(.12, 900, 5000, .012, i) * .5, c + q, -16, -.4 + .1 * i, ('room', -8))
    r = rng(77); [W(bird(300 + i), c + r.uniform(2.5, 7.), -37, r.uniform(-.8, .8), ('street', -3)) for i in range(5)]
    # 9  somebody out there
    c, e = at('roof'), at('answer'); bed(wind(30.6, 33, 460), c, c + 30.5, -23, 1.2, .3); bed(rumble(30.6, 34), c, c + 30.5, -39, 1., .3); t = tt(30.5); cr = np.sin(2 * np.pi * 4180 * t) * np.maximum(0, np.sin(2 * np.pi * 27 * t)) ** 2 * (np.sin(2 * np.pi * .62 * t) > .15); bed(lp(cr, 6000), c + .5, c + 30., -45, 2., 1., ('night', -8)); dead(c + 2, e + 5, 3, -31, 35, 'night', 900.)
    for q in (6.05, 7.30, 8.50, 15.55, 16.05, 16.55): W(torch(int(q * 7)), e + q, -10, .28, ('room', -14)); W(torch(int(q * 7) + 1)[::-1], e + q + (.33 if q < 9 else .24), -17, .28, ('room', -14))
    W(breath(1.1, 90), e + 17.0, -17, .25, ('night', -12)); W(breath(1.7, 91), e + 18.6, -15, .25, ('night', -12)); [W(far(whistle(.62, i), 60), e + 21.0 + i * .74, 5, -.55, ('night', 2)) for i in range(3)]
    c = at('door1'); bed(rumble(13.5, 36), c, c + 13.4, -40, .3, .3); bed(hum(13.5, 50, 37) * .6, c, c + 11.4, -41, .3, .1); [W(knock(10 + i, .8), c + q, -4.5, -.05, ('hall', -4)) for i, q in enumerate((3.10, 3.60, 4.10))]
    c = at('within'); [W(step('sock', i), c + q, -17, p, ('room', -8)) for i, (q, p) in enumerate(((1.55, .1), (2.2, .06)))]; W(breath(1.3, 95), c + 2.7, -22, .05, ('room', -10)); W(cloth(.4, 9), c + 1.5, -28, .1)
    c = at('bolts'); [W(bolt(50 + i), c + q, -4.5, .08, ('hall', -9)) for i, q in enumerate((.45, .95, 1.45))]; W(squeak(.55, 11, 300), c + 1.80, -20, .05, ('hall', -7)); c = at('door2'); W(squeak(.9, 12, 260), c + .35, -19, -.1, ('hall', -6)); W(cloth(.5, 11), c + 1.1, -23, 0, ('hall', -8)); W(breath(.9, 97, True), c + 1.0, -17, -.15, ('hall', -10))
    # 10  morning
    c = at('dawn'); bed(wind(6.2, 40, 500), c, c + 6.05, -29, .3, .02); r = rng(41); [W(bird(i), c + r.uniform(0, 5.6), -25 + r.uniform(-7, 2), r.uniform(-.9, .9), ('street', -4)) for i in range(26)]; bed(hp(rain(6.1, 42, .5), 1300), c, c + 6., -27, .3, .02); [W(burst(.24, 500, 3600, .16, 400 + i) * .8, c + .5 + i * 1.53, -22, -.5, ('street', -10)) for i in range(4)]; bed(crackle(6.1, 43, 2) * .4, c, c + 6., -30, .3, .02)
    # 11  you
    c = at('you'); bed(rumble(24.6, 50), c, c + 24.5, -45, 1.5, .2); r = rng(51)
    x = lp(shaped(24.5, -1.3, 52, True), 420) * curve(24.5, [(0, 0), (9.5, 0), (16.3, .5), (20.9, .75), (24.5, 1.)])[:, None]; bed(x, c, c + 24.5, -25, .1, .05, ('hall', -8)); [W(lp(groan(r.uniform(2, 3.6), r.uniform(58, 96), 500 + i), 700 + 1300 * i / 20), c + 10.5 + 13. * (i / 20) ** .8, -27 + 11 * i / 20, r.uniform(-.8, .8), ('hall', -6)) for i in range(20)]
    for i, q in enumerate((16.35, 20.95, 23.35)):
        W(boom(2.2, 78, 32, 80 + i, .2), c + q, -7 + 1.8 * i, 0, ('hall', -8)); [W(step('road', 600 + 40 * i + j), c + q + abs(r.normal()) * .022, -13 + 1.5 * i, r.uniform(-.9, .9), ('hall', -5)) for j in range(30)]
    c = at('close'); x = lp(shaped(4., -1.3, 53, True), 700) * curve(4., [(0, 1.), (3.2, 1.25), (3.3, 0), (4., 0)])[:, None]; bed(x, c, c + 4., -23, .02, .02, ('hall', -8))
    for i, q in enumerate((.62, 1.80, 3.02)): [W(slap(700 + 10 * i + j), c + q + j * .045 * r.uniform(.5, 1.2), -7 - 1.3 * j, r.uniform(-.7, .7), ('room', -7)) for j in range(5)]; W(boom(1.2, 90, 38, 90 + i, .3), c + q, -9, 0, ('room', -9)); W(np.concatenate([burst(.05, 1500, 5200, .04, 800 + i * 20 + j) * .8 for j in range(9)]) * np.linspace(1, .2, sec(.05) * 9), c + q + .22, -22, r.uniform(-.5, .5), ('room', -8)); W(groan(1.1, 80 + 9 * i, 900 + i), c + q + .1, -13, r.uniform(-.6, .6), ('room', -6)) if i < 2 else None
    # 12  count
    c = at('knock'); [W(knock(10 + i, .8), c + q, -3.0, -.02, ('room', -7)) for i, q in enumerate((4.9, 5.5, 6.1))]; W(knock(14, 1.), c + 7.9, -1.0, .0, ('room', -4)); W(boom(1.6, 70, 30, 99, .15), c + 7.9, -12, 0, ('hall', -8))


# ------------------------------------------------------------------ interface: ticks, answers, stamps
def interface():
    U = lambda x, t, g=0., p=0., rev=('music', -14): put('ui', x, t, g, p, rev=rev)
    for n, (k, (cut, q)) in enumerate(COUNT.items()):
        t0 = at(cut, q)
        for i in range(3): U(modes(.16, (880 - 90 * i, 2210 - 200 * i, 415), (.05, .025, .07), (1., .45, .7), i) + burst(.16, 1500, 7000, .006, i) * .5, t0 + i, -8, 0); U(drum(56 - 4 * i, .5, i, .12), t0 + i, -9); U(riser(.55, 30 + i, 3400), t0 + i + .43, -31 + 2 * i)
        U(boom(1.6, 88, 38, n, .22), t0 + 3, -9); [U(glass(f_, 2.6), t0 + 3 + .035 * j, -17 - 2 * j, (-.3, .3)[j % 2]) for j, f_ in enumerate((CH[min(n if k != 'qx' else 0, 5)] * 2, CH[min(n if k != 'qx' else 0, 5)] * 3))]
    for i, (k, t) in enumerate(STAMP.items()):
        n = {'cx': 0}.get(k, int(k[1]) - 1 if k[1].isdigit() else 0); U(thud(40 + i, .35, 92), t, -9, -.35, ('room', -10)); U(burst(.14, 700, 4200, .03, 60 + i), t, -17, -.35, ('room', -10)); U(glass(CH[n], 2.4), t + .02, -18, -.3); U(piano(CH[n], 3.2, .5), t + .02, -14, -.25)


# ------------------------------------------------------------------ the score
def score():
    D = lambda *n: [hz(q) for q in n]
    def chord(names, t, d, g=-20., a=.9, r=1.4, br=.4, s=0, kind=strings, rev=-7.): [M(kind(hz(q), d, a, r, br, s + i) if kind is strings else kind(hz(q), d, a, r, s + i), t, g, 0, rev) for i, q in enumerate(names)]
    def keys(seq, t, g=-13., v=.5, d=4.5): [M(piano(hz(n), d, v, i), t + q, g, np.clip((hz(n) - 330) / 900, -.4, .5), -8) for i, (n, q) in enumerate(seq)]
    def ostinato(a, b, bpm, notes, g=-16., grow=0., dr=True, s=0):
        q, i = a, 0; st = 60 / bpm / 2; bank = {n: lp(strings(hz(n), .30, .012, .10, .8, s), 2600) for n in set(notes)}
        while q < b - .02:
            u = (q - a) / (b - a); M(bank[notes[i % len(notes)]] * (1.25 if i % 3 == 0 else .8), q, g + grow * u, .1 * (-1) ** i, -13); i += 1
            if dr and i % 3 == 1: M(drum(62, .42, i % 5, .35), q, g + 3 + grow * u, 0, -14)
            q += st
    # the city: one low fifth, and a semitone that will not settle
    c = at('s02'); chord(('D1', 'D2', 'A2'), c + 5.7, 15.6, -17.5, 6., .05, .30); chord(('F3',), c + 9.6, 11.7, -23, 4., .05, .35, 3); chord(('E4', 'F4'), c + 12., 3.02, -25, 2.8, .02, .5, 5); q = c + 8.6
    while q < c + 15.: M(heart(), q, -12.5, 0, -16); q += lerp_(1.12, .80, (q - c - 8.6) / 6.4)
    M(riser(1.6, 3), c + 13.4, -23); chord(('D1', 'Eb2'), c + 15.05, 6.3, -17, .05, .04, .30, 7); [M(heart(), c + 16.1 + i * 1.3, -13 - i, 0, -16) for i in range(4)]
    # the title: three blows, one bare fifth
    c = at('s03')
    for i, (h, n) in enumerate(zip((.875, 1.875, 2.875), (('D2', 'D1'), ('F2', 'D1'), ('A2', 'A1', 'D1')))): [M(strings(hz(q), 1.5, .008, 1.2, .9, i), c + h, -13, 0, -6) for q in n]; M(drum(54, 1.3, i, .5), c + h, -5, 0, -8)
    chord(('D1', 'D2', 'A2', 'D3'), c + 3.25, 6.3, -15.5, .8, 2.6, .55, 11); chord(('A4', 'D5'), c + 3.3, 5.6, -24, 1.6, 2.6, .5, 13, choir); M(bell(hz('D4'), 6.), c + 3.3, -19)
    [M(piano(hz(n), 3.5, .55), c + h, -11) for h, n in zip((9.05, 10.05, 11.05), ('A3', 'F3', 'D3'))]
    # three seconds: run
    c = at('s04a'); ostinato(c, at('q1'), 172, ('D2', 'D2', 'F2', 'D2', 'D2', 'Ab2', 'D2', 'D2', 'G2'), -12.5, 3., s=1); chord(('D4', 'Eb4'), c, 5.2, -25, 3., .03, .6, 21); M(riser(1.5, 8), at('q1', -1.5), -22)
    c = at('flow'); ostinato(c, c + 9.2, 172, ('D2', 'D2', 'F2', 'D2', 'D2', 'G2', 'D2', 'D2', 'A2'), -16., 2., s=2); chord(('D3', 'A3'), c + 5.8, 3.6, -22, 1.6, .3, .45, 23)
    c = at('wall'); chord(('D1', 'D2'), c, 11.6, -18, .4, 1.5, .22, 25); chord(('E5', 'F5'), c + 2.6, 3.7, -32, 1.6, 1.2, .6, 27); [M(heart(), c + 3.0 + i * .86, -11 + .5 * i, 0, -16) for i in range(4)]; c = at('eye'); chord(('D2', 'Ab2', 'Eb3'), c + .3, 5., -19, .02, 2., .5, 29)
    # three minutes: up, not across
    c = at('lift'); chord(('D1', 'D2'), c, 3.9, -20, .6, .05, .25, 31); z = w_('lift', 's05b_lift', 4.0); chord(('D1', 'Eb2', 'A2'), z, at('stairs') - z, -18, .6, .4, .4, 33); [M(heart(), z + .4 + i * .78, -14, 0, -16) for i in range(8)]
    c = at('stairs'); ostinato(c, c + 6.25, 90 * 60 / 60.3, ('D2', 'A2', 'D2', 'F2', 'C3', 'F2', 'G2', 'D3', 'G2', 'A2', 'E3', 'A2'), -16, 4., False, 5); [M(pluck(hz(n), 1.6, .25), c + i * .67, -20, 0, -12) for i, n in enumerate(('D3', 'F3', 'A3', 'D3', 'G3', 'A3', 'D4', 'C4', 'A3'))]
    c = at('lock'); [M(piano(hz(n), 3.4, .72), c + q, -10, 0, -8) for q, n in zip((2.36, 2.66, 2.96), ('D3', 'F3', 'A3'))]; c = at('push'); chord(('D2', 'A2'), c + 3.15, 3.2, -18, .02, 2.6, .35, 37)
    # three hours: the only light in the building
    c = at('facade'); chord(('D2', 'A2'), c - .6, 5.5, -21, 1.8, .05, .3, 41); chord(('E5',), c + 1., 3.9, -35, 2., .05, .6, 43); z = w_('facade', 's06a_facade', 5.10); M(piano(hz('D2'), 6., .6), z, -10); chord(('D2', 'F2', 'C3'), z + .8, at('inside', 8.7) - z - .8, -24, 2.6, 2.6, .22, 45); c = at('inside'); keys((('A4', .5), ('F4', 1.05), ('D4', 1.6)), c, -21, .3); keys((('D4', 5.0), ('C4', 6.2), ('A3', 7.4)), c, -21, .3)
    # three days: the drops become a machine
    c = at('drop'); chord(('D2', 'D3'), c, 3.44, -27, 1.4, .05, .25, 51); c = at('vessels'); pat = ('D4', 'A4', 'F4', 'C5', 'A4', 'E5', 'D4', 'A4', 'G4', 'C5', 'F4', 'D5'); st = .1705; bars = (('D2', 'A2', 'F3'), ('Bb1', 'F2', 'D3'), ('F2', 'C3', 'A3'), ('C2', 'G2', 'E3')); tot = at('bite') - c; tr = (0, -2, 0, -2)
    for i in range(int((tot - .15) / st)):
        u = i * st / tot; b = int(i * st / (tot / 8)); n = hz(pat[i % 12]) * 2 ** ({1: 0, 3: 0}.get(b % 4, 0) / 12); n = n if b % 4 != 1 else n * (2 ** (-2 / 12) if pat[i % 12][0] in 'CE' else 1); vel = min(1, .25 + 1.2 * u) * (1. if i % 3 == 0 else .66) * (1 - .55 * smooth_(.62, .70, u)); M((glass(n, 1.1) * .55 + pluck(n, 1.1, .35, i) * .55) * vel, c + i * st, -14.5, .55 * np.sin(i * 1.7), -8)
    for b in range(8): chord(bars[b % 4], c + b * tot / 8, tot / 8 + .5, -22 + min(b, 4) * .8 - (3 if b > 4 else 0), .5, .6, .38, 53 + b)
    c = at('heater'); [M(piano(hz(n), 3.4, .7), c + q, -11, (-.3, 0, .3)[i], -8) for i, (q, n) in enumerate(zip((3.60, 5.32, 6.92), ('D4', 'F4', 'A4')))]
    # the bite: a horror film for eleven seconds, until it isn't
    c = at('bite'); chord(('D1', 'Ab1'), c, 1.62, -17, .02, .05, .3, 61); chord(('D1', 'D2'), at('bite', 6.4), 6.9, -23, .6, .8, .22, 63); c = at('tub'); t = tt(2.70)
    for i, (a, b) in enumerate(((110, 392), (116, 415), (123, 440), (98, 370), (146, 466))): f_ = a * (b / a) ** (t / 2.7) ** 1.6; y = sg.sawtooth(2 * np.pi * np.cumsum(f_) / SR) * (.72 + .28 * np.sin(2 * np.pi * (9 + i * .4) * t)); M(fade(lp(y, 3200) * (t / 2.7) ** 1.5, .05, .004), c + .02, -21, (i - 2) * .4, -8)
    M(riser(1.3, 15), c + 1.4, -20); [M(pluck(hz(n), 1.3, .3, i), c + q, -12, .3, -10) for i, (q, n) in enumerate(((3.52, 'D3'), (3.70, 'A2'), (6.05, 'D3'), (6.22, 'F3'), (6.39, 'A3')))]
    # three weeks: four words made of light
    c = at('aisles'); chord(('D1', 'D2', 'Eb2'), c + .2, 12.7, -18, 5., .02, .26, 71); chord(('E5', 'F5'), c + 6., 6.9, -33, 4.5, .02, .6, 73); [M(heart(), c + 8.6 + i * .82, -14 + .5 * i, 0, -16) for i in range(5)]; [M(strings(hz(n), .9, .006, .6, .9, i), c + q, -15, 0, -8) for i, (q, n) in enumerate(((11.50, 'D2'), (11.80, 'F2'), (12.18, 'Ab2'), (12.50, 'B2')))]
    c = at('table'); [M(pluck(hz(n), 3.6, .7, i, .035) + np.pad(pluck(hz(n) / 2, 3.4, .5, i), (0, sec(3.6) - sec(3.4))) * .7, c + q, -8.5, -.2 + .2 * i, -7) for i, (q, n) in enumerate(zip((.55, 1.72, 3.10), ('D4', 'F4', 'A4')))]; [M(pluck(hz(n), 2.2, .6, i), c + 5.25 + i * .085, -15 + .3 * i, -.5 + .1 * i, -7) for i, n in enumerate(('A3', 'C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'A5'))]; chord(('D2', 'A2', 'F3'), c + 3.1, 4.6, -23, 1.4, 1.6, .3, 77)
    # three months: a small tune looks for company
    c = at('roof'); tune = (('D5', 0.), ('C5', .62), ('A4', 1.24), ('F4', 2.45), ('G4', 3.07), ('A4', 3.69)); keys(tune, c + .5, -15.5, .42, 5.); keys((('D3', .5), ('A3', .82), ('Bb2', 2.95), ('F3', 3.27), ('F2', 5.4), ('C3', 5.72)), c, -18, .35, 5.); chord(('D2', 'A2'), c + .3, 3.4, -27, 1.4, 1.2, .25, 81); chord(('Bb1', 'F2'), c + 2.9, 3.4, -27, 1.2, 1.4, .25, 83)
    c = at('answer'); [M(bell(hz(n), 4.5), c + q, -20, .2, -4) for q, n in zip((6.05, 7.30, 8.50), ('D5', 'F5', 'A5'))]; [M(bell(hz(n), 3.5), c + q, -18.5, .2, -4) for q, n in zip((15.55, 16.05, 16.55), ('D5', 'F5', 'A5'))]; chord(('D2',), c + 10.4, 5.2, -30, 2., 2.4, .2, 85)
    [M(bell(hz('D5'), 3.5), c + 17.9 + i * .52, -15 + i, -.45, -3) for i in range(3)]; r = rng(9); b0 = c + 20.3                # one window answers in silence; then the whole city
    chord(('Bb1', 'F2', 'D3', 'F3'), b0 - .9, 2.4, -21, 1.0, .6, .45, 87); chord(('F2', 'C3', 'A3', 'C4', 'F4'), b0 + .9, 4.4, -17.5, .9, 2.6, .62, 89); chord(('A4', 'C5', 'F5'), b0 + .5, 4.8, -23, 1.3, 2.8, .5, 91, choir)
    for i in range(44): u = i / 44; M(bell(CH[int(r.integers(6))] * (1 if r.random() < .6 else 2), 2.6, i), b0 + 3.0 * u ** .7 + r.uniform(0, .06), -26 + 5 * u, r.uniform(-.9, .9), -4)
    # the door
    c = at('bolts'); [M(piano(hz(n), 3.6, .6), c + q, -11.5, 0, -7) for q, n in zip((.45, .95, 1.45), ('D4', 'F4', 'A4'))]; c = at('door2'); chord(('Bb1', 'F2', 'D3', 'A3'), c - .1, 2.6, -19.5, .9, .8, .5, 93); c = at('dawn'); chord(('F2', 'C3', 'A3', 'C4'), c - .1, 3.3, -18.5, .7, .9, .6, 95); chord(('C2', 'G2', 'E3', 'G4'), c + 2.95, 3.2, -18.5, .7, .4, .62, 97); keys((('A4', 0.), ('C5', .5), ('F5', 1.), ('E5', 2.0), ('C5', 2.5), ('G4', 3.0), ('A4', 4.0), ('C5', 4.5), ('D5', 5.0)), c + .05, -13, .55, 4.); [M(pluck(hz(n), 2., .6, i), c + .3 + i * .5, -20, .4, -7) for i, n in enumerate(('F3', 'C4', 'A4', 'C4', 'F4', 'A4', 'C4', 'G3', 'E4', 'G4', 'E4'))]
    for i, t in enumerate(RECAP):                                                       # each answer adds its note and keeps it
        d = RECAP_END + .5 - t; M(drum(56, 1.1, i, .4), t, -7 + .5 * i, 0, -10); M(boom(1.8, 84, 36, i, .15), t, -12 + .6 * i); M(strings(CH[i] / 2, d, .03, .02, .55, 100 + i), t, -20, 0, -9); M(strings(CH[i], d, .05, .02, .5, 110 + i), t, -23, 0, -9); M(piano(CH[i], 4., .75), t, -10, -.3 + .12 * i); M(piano(CH[i] / 4, 4., .7), t, -13)
    M(riser(1.7, 21), RECAP_END + .5 - 1.7, -18)
    # you: the score holds its breath
    c = at('you'); chord(('D1',), c + 9.6, 14.9, -19, 8., .05, .2, 121); chord(('D1', 'Eb1'), at('close') - 3.6, 3.6 + 3.22, -20, 3., .02, .25, 123); [M(strings(hz(n), 5.5 + q, 3.8, .01, .5, 125 + i), at('close') - 5.5, -31, 0, -10) for i, (n, q) in enumerate((('E5', .62), ('F5', 1.80), ('B4', 3.02)))]          # each stroke takes a voice with it
    c = at('knock'); M(fade(lp(strings(hz('Eb1'), 1.42, .5, .02, .5, 131), 900) + strings(hz('A1'), 1.42, .6, .02, .4, 133) * .7, .05, .004), c + 8.05, -7, 0, None)                                               # the note that does not belong
    # the end titles: the same tune, with company
    c = at('end') + .55; prog = ((('D2', 'A2', 'F3'), 'D3 A3 F4'), (('Bb1', 'F2', 'D3'), 'Bb2 F3 D4'), (('F2', 'C3', 'A3'), 'F2 C3 A3'), (('C2', 'G2', 'E3'), 'C3 G3 E4')); bar = 2.45
    for b in range(8):
        ch, arp = prog[b % 4]; chord(ch, c + b * bar, bar + .7, -23 + min(b, 5) * .7, .7, .8, .36 + .03 * b, 140 + b); [M(piano(hz(n), 3.5, .40), c + b * bar + i * bar / 6, -19.5, -.25 + .1 * i, -8) for i, n in enumerate(arp.split() + arp.split()[1:] + arp.split()[:1])] if b < 7 else None
    mel = (('D5', 0, 0), ('C5', 0, 1), ('A4', 0, 2), ('F4', 1, 0), ('G4', 1, 1), ('A4', 1, 2), ('C5', 2, 0), ('A4', 2, 1), ('G4', 2, 2), ('E4', 3, 0), ('G4', 3, 1), ('C5', 3, 2), ('D5', 4, 0), ('F5', 4, 1), ('A5', 4, 2), ('G5', 5, 0), ('F5', 5, 1), ('D5', 5, 2), ('C5', 6, 0), ('A4', 6, 1), ('C5', 6, 2)); [M(piano(hz(n), 5., .62), c + (b + k / 3) * bar, -12, .15, -7) for n, b, k in mel]; [M(piano(hz(n), 6., .5), c + 7 * bar + i * .62, -12.5, 0, -6) for i, n in enumerate(('D4', 'F4', 'A4'))]


lerp_ = lambda a, b, k: a + (b - a) * np.clip(k, 0, 1)
def smooth_(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)


# ------------------------------------------------------------------ mixing
def main(out):
    t0 = time.time(); narrator(); world(); print('world %.0fs' % (time.time() - t0), flush=True); interface(); score(); print('score %.0fs' % (time.time() - t0), flush=True)
    for (room, b), x in send.items(): bus[b] += verb(x, ir(*ROOMS[room][:3], s=ROOMS[room][3])).astype('f4') * 1.0
    send.clear(); w = bus['world']                                                            # time stops for the world, not for the clock
    for i, (a, h) in enumerate(FREEZES):
        A, B = sec(a), sec(a + h); x = w[A - sec(.22):A].copy(); stop = tape_stop(w[A - sec(.02):A + sec(.8)].astype(float), .42); pad = freeze(x, h + .02, i) * np.interp(np.arange(sec(h + .02)) / SR, [0, .10, .9, h - .6, h], [0, 1.05, .55, .30, .22])[:, None]; pad = lp(pad, 2600); w[A:B] = 0; w[A:A + len(pad)][:B - A] += pad[:B - A].astype('f4'); w[A:A + len(stop)] += (stop * .9).astype('f4'); z = np.minimum(1, np.arange(sec(.05)) / sec(.05))[:, None]; w[B:B + len(z)] *= z; back = riser(.5, 90 + i, 4200)[:, None] * [1, 1] * db(-17); w[B - len(back):B] += back.astype('f4')
    v = np.abs(bus['vo']).max(1); e = sg.sosfiltfilt(_sos('low', 3.2, 1), np.minimum(v * 9, 1.).astype(float)).clip(0, 1); final = np.ones(N); final[sec(at('you')):] = .35
    duck = lambda d: (10 ** (-d * e * final / 20)).astype('f4')[:, None]
    mix = bus['world'] * duck(5.5) + bus['mus'] * duck(4.5) * db(-.5) + bus['ui'] * duck(1.5) + bus['vo'] * db(1.5)
    cut = lambda t, d=.012: sec(t)
    for a, b in ((at('knock') - .72, at('knock') + 1.1),):                                    # real silence: nothing at all
        g = np.ones(N, 'f4'); i, j = sec(a), sec(b); k = sec(.02); g[i:j] = 0; g[i - k:i] = np.linspace(1, 0, k); g[j:j + k] = np.linspace(0, 1, k); mix *= g[:, None]
    i = sec(at('knock', 9.47)); mix[i:sec(at('end', .1))] *= np.exp(-np.arange(sec(at('end', .1)) - i) / 300)[:, None].astype('f4')
    mix = mix[:sec(DUR)]; mix = hp(mix, 26).astype('f4'); f = sec(1.6); mix[-f:] *= (np.linspace(1, 0, f) ** 1.5)[:, None].astype('f4')
    # glue, loudness, ceiling
    e = np.sqrt(lp((mix ** 2).mean(1).astype(float), 5, 1).clip(1e-10)); th = .20; mix *= (np.minimum(1, th / e) ** .33)[:, None].astype('f4'); g = db(-16. - loudness(mix)); mix *= g
    for _ in range(2): mix = limit(mix, db(-1.6)); g = db(-16. - loudness(mix)); mix *= min(g, 1.12)
    mix = limit(mix, db(-1.3)); sf.write(out, mix, SR, subtype='PCM_24'); print('done %.0fs  %.2f s  %.2f LUFS  peak %.2f dBFS' % (time.time() - t0, len(mix) / SR, loudness(mix), 20 * np.log10(np.abs(mix).max())))
    if os.environ.get('STEMS'): [sf.write(f'{os.path.splitext(out)[0]}_{k}.wav', bus[k][:sec(DUR)] * g, SR, subtype='PCM_16') for k in bus]


def limit(x, c, look=.004, rel=.09):
    p = np.abs(x).max(1); n = sec(look); from scipy.ndimage import maximum_filter1d, uniform_filter1d; g = np.minimum(1, c / np.maximum(maximum_filter1d(p, 2 * n + 1), 1e-9)); a = np.exp(-1 / (rel * SR)); y = sg.lfilter([1 - a], [1, -a], 1 - g[::1], zi=[0.])[0]; g = np.minimum(g, 1 - y); return (x * uniform_filter1d(g, n)[:, None]).astype('f4').clip(-c, c)


def loudness(x):
    """BS.1770 integrated loudness."""
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1., -1.69065929318241, .73248077421585]; b2, a2 = [1., -2., 1.], [1., -1.99004745483398, .99007225036621]
    y = sg.lfilter(b2, a2, sg.lfilter(b1, a1, x, axis=0), axis=0); h = sec(.1); n = len(y) // h; e = (y[:n * h] ** 2).reshape(n, h, 2).mean(1).sum(1); e = np.convolve(e, np.ones(4) / 4, 'valid'); l = -.691 + 10 * np.log10(e + 1e-12); q = l > -70; r = -.691 + 10 * np.log10(e[q].mean()) - 10; q &= l > r; return -.691 + 10 * np.log10(e[q].mean())


from synth import _sos
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else f"{os.environ.get('RENDER', '.')}/mix.wav")
