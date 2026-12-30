"""Players: every instrument is levelled so that lvl=0 means a held note of -23 LUFS."""
import json, os, re
from engine import *
AUD = S + '/audio'; os.makedirs(AUD, exist_ok=True)
T = json.load(open(S + '/edit/timeline.json')); VO = json.load(open(S + '/vo/vo.json'))
EV = {}
for t, n, v in T['events']: EV.setdefault(n, []).append(t)
def E(n, i=0): return EV[n][i]
def V(l, c=0, s=0):
    """film time of syllable s of clause c of narration line l"""
    q = VO[l]['clauses'][c]; y = q.get('syl') or []; u = y[s] if s < len(y) else q['t0']; return T['vo'][l] + (u[0] if isinstance(u, (list, tuple)) else u)
def Vend(l, c=-1): return T['vo'][l] + VO[l]['clauses'][c]['t1']
def K(n):
    if isinstance(n, (int, float)): return n
    return Sfz.key(n)
def keys(s): return [K(x) for x in (s.split() if isinstance(s, str) else s)]
_CF = AUD + '/calibration.json'; CAL = json.load(open(_CF)) if os.path.exists(_CF) else {}
def moment(x):
    """loudest 0.4 s"""
    y = kweight(np.vstack([x, np.zeros((n_(.4), 2))])) ** 2; c = np.cumsum(y.sum(1)); w = n_(.4); return float(-.691 + 10 * np.log10((c[w:] - c[:-w]).max() / w + 1e-12))
def cal(name, vel):
    q = f'{name}@{vel//43}'
    if q not in CAL:
        I = inst(name); lo, hi = min(r['lo'] for r in I.R), max(r['hi'] for r in I.R); L = [moment(I.note(int(lo + (hi - lo) * u), vel, 1.2)[:n_(1.6)]) for u in (.25, .4, .55, .7)]; CAL[q] = float(np.median(L))
        try: json.dump(CAL, open(_CF + f'.{os.getpid()}', 'w')); os.replace(_CF + f'.{os.getpid()}', _CF)
        except OSError: pass
    return -23 - CAL[q]
TUNE = {('Timpani', 36): 40, ('Timpani', 45): -85, ('TimpaniRolls', 36): -37, ('TimpaniRolls', 37): -39, ('TimpaniRolls', 38): -39, ('TimpaniRolls', 43): 8}      # cents, measured on the samples
class Stage:
    """the buses of one section of the film"""
    names = ('pno', 'str', 'plk', 'pad', 'drm')
    def __init__(s, t0, t1): s.t0, s.t1 = t0, t1; s.B = {k: Bus(t0, t1) for k in s.names}; s.rr = 0
    def play(s, name, key, t, dur, lvl=0., vel=70, bus=None, pan=0., att=0., rel=None, width=.8, tune=0., shape=None, lead=0., fc=None):
        y = inst(name).note(K(key), vel, dur, rel=rel, att=att, rr=s.rr, tune=tune + TUNE.get((name, K(key)), 0)); s.rr += 1
        if fc: y = lp(y, fc)
        if shape: n = len(y); y = y * np.interp(np.arange(n) / n_(max(dur, .01)), *np.array(shape, float).T).astype(f32)[:, None]
        s.B[bus or 'str'].add(y, t - lead, lvl + cal(name, vel), pan, width)
    # ---- piano
    def P(s, t, ks, vel=62, dur=2., lvl=0., soft=1., roll=0., rel=.4):
        for i, k in enumerate(keys(ks)): s.B['pno'].add(piano(k, vel, dur, soft, rel), t + i * roll, lvl - 11 + (vel - 62) * .18)
    def hit(s, t, i=0, lvl=0., ring=None, amount=0.): s.B['pno'].add(thump(i, ring, amount), t, lvl - 20.5)
    def missing(s, t, step=.3, lvl=0., rings=0.):
        """1 2 7: three keys pressed, nothing sounds"""
        for i, k in enumerate((60, 62, 71)): s.hit(t + i * step, i, lvl, k if rings else None, rings)
    # ---- strings, by register
    def strings(s, t, ks, dur, lvl=-8., att=.5, rel=1.2, quiet=True, shape=None, trem=False, nv=False):
        for k in keys(ks):
            z = '-Quiet' if quiet else ''
            if k < 40: nm, pan = ('ContrabassTrem' if trem else 'ContrabassSusNV' if nv else 'ContrabassSusVB' + z), .28
            elif k < 53: nm, pan = ('CelloEnsTrem' if trem else 'CelloEnsSusVib' + z), .40
            elif k < 64: nm, pan = ('ViolaEnsTrem' if trem else 'ViolaEnsSusVib' + z), .08
            else: nm, pan = ('ViolinEnsTrem' if trem else 'ViolinEnsSusVib' + z), -.36
            s.play(nm, k, t, dur, lvl, 58 if quiet else 88, 'str', pan, att, rel, .9, shape=shape, lead=.05)
    def line(s, name, t, notes, unit, lvl=0., vel=70, bus='str', pan=0., att=.08, rel=.5, legato=1.05, **k):
        """'G4:2 -:1 A4:3' -> notes with lengths in units"""
        for q in notes.split():
            a, d = (q.split(':') + ['1'])[:2]; d = float(d) * unit
            if a != '-': s.play(name, a, t, d * legato, lvl, vel, bus, pan, att, rel, **k)
            t += d
        return t
    # ---- plucked
    def harp(s, t, ks, lvl=0., gap=0., vel=70, pan=-.2, dur=2.5):
        for i, k in enumerate(keys(ks)): s.play('Harp', k, t + i * gap, dur, lvl + 1, vel, 'plk', pan + .02 * (k - 64) / 12, rel=2.)
    def glock(s, t, k, lvl=0., pan=.2, dur=1.8): s.play('Glockenspiel', K(k) - 12 if K(k) >= 79 else k, t, dur, lvl - 3, 70, 'plk', pan, rel=1.5)
    def marimba(s, t, k, lvl=0., pan=.2, vel=70): s.play('Marimba', k, t, .5, lvl, vel, 'plk', pan, rel=.5)
    def pizz(s, t, k, lvl=0., vel=70):
        k = K(k); nm, pan = ('ContrabassPizz', .28) if k < 40 else ('CelloEnsPizz', .36) if k < 55 else ('ViolaEnsPizz', .05) if k < 67 else ('ViolinEnsPizz', -.35); s.play(nm, k, t, .4, lvl, vel, 'plk', pan, rel=.4)
    def spic(s, t, k, lvl=0., vel=70):
        k = K(k); nm, pan = ('ContrabassSpic', .28) if k < 40 else ('CelloEnsSpic', .36) if k < 55 else ('ViolaEnsSpic', .05) if k < 67 else ('ViolinEnsSpic', -.35); s.play(nm, k, t, .3, lvl, vel, 'str', pan, rel=.3)
    # ---- synthetic
    def pad(s, t, ks, dur, lvl=-14., att=2., rel=2.5, harm=(1, .32, .16, .07, .03), seed=0, detune=.0016, depth=.55, spread=.8):
        r = rng('pad', seed, t); fs, am = [], []
        for k in keys(ks):
            for h, a in enumerate(harm, 1):
                for d in (-1, 1): fs.append(hz(k) * h * (1 + d * detune * r.uniform(.4, 1))); am.append(a)
        y = partials(dur + rel, fs, am, (seed, t), (.05, .22), depth, spread); n = len(y); e = env(n, [(0, 0), (min(att, dur), 1), (dur, 1), (dur + rel, 0)], 's'); s.B['pad'].add(pk(y, -12) * e[:, None], t, lvl + 5)
    def drum(s, t, kind='big', lvl=0., seed=0, pan=0.):
        n = n_(1.8); u = np.arange(n) / SR; r = rng('drum', kind, seed); f0, f1, q, tau, nz = dict(big=(118, 52, .045, .42, .5), low=(82, 41, .06, .65, .25), mid=(180, 98, .03, .22, .7), rim=(520, 410, .01, .05, 1.), bombo=(140, 63, .04, .30, .8))[kind]; f0 *= 1 + .03 * r.standard_normal()
        y = glide(f1 + (f0 - f1) * np.exp(-u / q), amp=np.exp(-u / tau)) + .30 * glide(1.58 * f1 + (f0 - f1) * np.exp(-u / q), amp=np.exp(-u / tau * 1.8)) + .16 * glide(2.3 * f1 + (f0 - f1) * np.exp(-u / q), amp=np.exp(-u / tau * 3))
        k = lp(r.standard_normal(n), 2400 if kind != 'rim' else 5200) * np.exp(-u / .010) + lp(r.standard_normal(n), 700) * np.exp(-u / .05) * .6; y = y + k * nz; s.B['drm'].add(fade(y / np.abs(y).max(), .0008, .2), t, lvl - 10, pan)
    def save(s, name):
        for k, b in s.B.items():
            fn = f'{AUD}/{name}.{k}.npy'
            if np.abs(b.x).max() > 1e-6: np.save(fn, b.x)
            elif os.path.exists(fn): os.remove(fn)
        json.dump([s.t0, s.t1], open(f'{AUD}/{name}.json', 'w'))
