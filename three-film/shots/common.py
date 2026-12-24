"""Shared players and sets."""
import numpy as np
from kino.engine import *
from kino.lab import Look
from kino.human import cast, BI
from kino.mocap import Actor, clip, axis, face_right, ry, hold
from kino.build import *
from kino import props

BODY = {}
def bodies(K, names):
    for n in names:
        if n not in BODY: BODY[n] = cast(n)
        if (n, '0') not in K.bodies: K.add_body(n, BODY[n])


ARM = {k: [BI[k + b] for b in ('Arm', 'ForeArm', 'Hand', 'FingerBase', 'HandFinger1')] + [BI[k[0] + 'Thumb']] for k in ('Left', 'Right')}


def limb(K, name, side='Right'):
    """Only one arm of a body, for close shots where the owner would stand in the way of the lesson."""
    n = f'{name}:{side}'
    if n not in BODY:
        b = dict(BODY[name] if name in BODY else cast(name)); on = np.isin(np.arange(31), ARM[side])
        for L in '0123': f, i, t = b[f'f{L}'], b[f'b{L}'].astype(int), b[f't{L}']; w = (f[:, 12:16] * on[i]).sum(1); b[f't{L}'] = t[(w[t] > .5).all(1)]
        BODY[n] = b
    if (n, '0') not in K.bodies: K.add_body(n, BODY[n])
    return n


def curl(K, name, L=0., R=0.):
    """The same body with its fingers bent at the two outer joints (radians at the middle joint); the knuckles belong to Actor.pose(grip)."""
    n = f'{name}^{L:.2f},{R:.2f}'
    if n not in BODY:
        b = dict(BODY[name] if name in BODY else cast(name)); H = b['head']
        for lod in '0123':
            f, i = b[f'f{lod}'].copy(), b[f'b{lod}'].astype(int); w = f[:, 12:16]
            for side, g in (('Left', L), ('Right', R)):
                h, f1, th = BI[side + 'Hand'], BI[side + 'HandFinger1'], BI[side[0] + 'Thumb']; on = (w * (i == f1)).sum(1) > .30
                if not g or not on.any(): continue
                d = nrm(H[f1] - H[h]); l = H[th] - H[h]; l = nrm(l - d * (l @ d)); pn = np.cross(d, l) * (-1 if side == 'Right' else 1); V, N = f[on, :3].astype(float), f[on, 3:6].astype(float); q = V - H[f1]; e = q[(q @ d) > np.percentile(q @ d, 70)].mean(0); e = nrm(e - l * (e @ l)); m = np.cross(e, l); m = m * np.sign(m @ pn); ln = np.percentile(q @ e, 98); ax = np.cross(e, m)
                for u0, a in ((.68, .60 * g), (.40, g)):
                    q = V - H[f1]; u = q @ e; c = H[f1] + e * u0 * ln + m * np.median((q @ m)[np.abs(u - u0 * ln) < .2 * ln]); k = smooth(-.10 * ln, .10 * ln, u - u0 * ln) * a; v = V - c; cs, sn = np.cos(k)[:, None], np.sin(k)[:, None]
                    V = c + v * cs + np.cross(ax, v) * sn + np.outer(v @ ax, ax) * (1 - cs); N = N * cs + np.cross(ax, N) * sn + np.outer(N @ ax, ax) * (1 - cs)
                f[on, :3], f[on, 3:6] = V, N
            b[f'f{lod}'] = f
        BODY[n] = b
    if (n, '0') not in K.bodies: K.add_body(n, BODY[n])
    return n


class Grab:
    """An arm that reaches in from outside the frame and closes its hand exactly on a target."""

    def __init__(s, name, side='Right', scale=1., clipname='77_02', t0=.6, heading=np.pi):
        s.a = Actor(BODY[name], clipname, t0=t0, heading=heading, stay=True, scale=scale, rate=.0); s.side = side; s.a.pose(0.); s.sh = s.a.P[BI[side + 'Arm']].copy()

    def pose(s, t, target, shoulder, fingers, palm, grip, pole, thumb=.3):
        """target: centre of the grip; shoulder: where the arm comes from; fingers, palm: directions of the hand."""
        target = np.asarray(target, float); off = np.asarray(shoulder, float) - s.sh; g = target.copy(); pm = {s.side: hold(s.side, fingers, palm)}; kw = dict(offset=off, palm=pm, grip={s.side: (grip, thumb)})
        for _ in range(4): M = s.a.pose(t, reach={s.side: (g, pole)}, **kw); g = g + target - s.a.fist[s.side][0]
        return M


# ------------------------------------------------------------------ the dead
WALKS = ['91_25', '91_24', '91_09', '91_16', '91_26', '91_05', '91_15', '104_03', '91_25', '91_24', '91_09']
IDLE = ['40_10', '40_11', '91_09', '91_24']
ZED = ['z0', 'z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7']


class Dead:
    """A walker: mocap gait + broken posture + ears."""

    def __init__(s, seed, pos, heading, mode='walk', dur=8., body=None, scale=None, clipname=None, rate=None, tint=None, lod=1, slump=1., stand=False, haste=1.):
        r = np.random.default_rng(seed * 7919 + 13); s.seed, s.lod, s.h = seed, lod, heading; s.name = body or ZED[int(r.integers(len(ZED)))]; s.mode = mode
        c = clipname or (WALKS if mode == 'walk' else IDLE)[int(r.integers(len(WALKS if mode == 'walk' else IDLE)))]; k = clip(c)
        if mode == 'walk': sg = k.segments(min(dur, 5.), .90) or k.segments(2.5, .85) or [0]; t0 = sg[int(r.integers(len(sg)))] * k.dt
        else: t0 = r.uniform(0, max(.1, k.dur - dur - 1))
        s.a = Actor(BODY[s.name], c, t0=t0, heading=heading, pos=pos, scale=scale or r.uniform(.96, 1.07), rate=rate or (r.uniform(.85, 1.1) if mode == 'walk' else r.uniform(.5, .8)), stay=mode != 'walk', aim=mode == 'walk', window=min(dur, 4.))
        s.p = dict(hunch=r.uniform(.12, .42) * slump, roll=r.normal() * .30 * slump, neck=r.uniform(-.1, .35) * slump, side=r.normal() * .10 * slump, armL=r.uniform(-.2, .3), armR=r.uniform(-.2, .3), nod=r.uniform(-.1, .5) * slump); s.r = r
        s.pre, s.haste, s.w0 = 1., haste, 0.
        if stand:   # find a moment of rest inside the gait and hold it
            q = np.linspace(0, 1.6, 40); c_ = []
            for u in q: s.a.pose(0, tw=u); P = s.a.P; c_.append(np.hypot(*(P[BI['LeftFoot']] - P[BI['RightFoot']])[[0, 2]]) + 3 * abs(P[BI['LeftFoot']][1] - P[BI['RightFoot']][1]))
            s.w0 = float(q[int(np.argmin(c_))]); s.pre = .05; s.a.o = s.a._root(s.a._f(s.w0))
        s.tint = tint or tuple(np.ones(3) * r.uniform(.7, 1.15) * [1, r.uniform(.96, 1.02), r.uniform(.92, 1.05)]); s.ear = None

    def hear(s, t, target, delay=0., snap=.16, body=.6, resume=None):
        """At time t the head whips round to target (x, z); optionally walks there after `resume` seconds."""
        s.ear = (t + delay, np.asarray(target, float), snap, body, resume); return s

    def add(s, h, t):
        p = s.p; R = face_right(h); F = np.array([np.sin(h), 0, np.cos(h)]); sw = np.sin(t * 1.1 + s.seed) * .04
        return {'LowerBack': axis(R, p['hunch'] * .5) @ axis(F, p['side'] + sw), 'Spine1': axis(R, p['hunch'] * .5), 'Neck': axis(R, p['neck']) @ axis(F, p['roll'] * .6), 'Head': axis(F, p['roll'] * .5) @ axis(R, p['nod'] * .4), 'LeftArm': axis(R, -p['armL']), 'RightArm': axis(R, -p['armR'])}

    def draw(s, t):
        a = s.a; yaw, tw, off, look = 0., s.w0 + t * s.pre, None, None
        if s.ear and t > s.ear[0]:
            te, tg, snap, bf, res = s.ear; u = t - te; tb = s.w0 + te * s.pre; tw = tb + .10 * s.pre * (1 - np.exp(-u / .06)); a.pose(te, tw=tb); P = a.P[0]; d = tg - P[[0, 2]]; want = (np.arctan2(d[0], d[1]) - s.h + np.pi) % (2 * np.pi) - np.pi
            k = 1 - (1 - np.clip(u / snap, 0, 1)) ** 3; k += .12 * np.exp(-u * 9) * np.sin(u * 40) * (u < .6); hy = np.clip(want, -1.35, 1.35); look = (hy * k, -.12 * k); yaw = (want - hy * .85) * smooth(.12, .75, u)
            if res is not None and u > res:
                v = u - res; g = smooth(0, .8, v); yaw = want * g + yaw * (1 - g); look = (hy * (1 - g), -.12); tw = tb + .10 * s.pre + max(0, v - .25) * g * s.haste; r0 = a.Ry @ ((a._root(a._f(tb + .10 * s.pre)) - a.o) * [1, 0, 1]) * a.u; r1 = a.Ry @ ((a._root(a._f(tw)) - a.o) * [1, 0, 1]) * a.u; off = ((ry(np.array(yaw)) @ (r1 - r0)) - (r1 - r0)) * a.scale if not a.stay else None
        elif s.mode != 'walk' or s.pre < 1:
            n = np.sin(t * .9 + s.seed * 1.7) * np.sin(t * .37 + s.seed); look = (n * .25, 0)
        return (s.name, s.lod, a.pose(t, tw=tw, add=s.add(s.h + yaw, t), yaw=yaw, offset=off, look=look), s.tint)

    @property
    def xz(s): return s.a.P[0][[0, 2]]


def lodfor(d, mm=35.): px = 1.7 / max(d, .3) * mm / 36 * 1920; return 0 if px > 900 else 1 if px > 330 else 2 if px > 110 else 3


# ------------------------------------------------------------------ the boarded window: 三
SLIT = [(0.00, 2.020, .74, .031), (0.03, 1.560, .50, .029), (-.01, 1.090, .92, .034)]      # cx, cy, half width, half height
OPEN = (-1.05, 1.05, .80, 2.32)                                                              # opening in the wall


def plank(m, y0, y1, seed, L=2.75, z=.03, th=.032, tilt=0., x=0., col=(.30, .20, .115)):
    """Rough-sawn board from y0 to y1 with a wandering waney edge."""
    r = np.random.default_rng(seed); n = 46; xs = np.linspace(-L / 2, L / 2, n); from kino.human import vnoise
    e0 = y0 + .0055 * vnoise(np.stack([xs * 5 + seed, xs * 0, xs * 0], 1), seed) + .0022 * vnoise(np.stack([xs * 23, xs * 0, xs * 0], 1), seed + 1); e1 = y1 + .0055 * vnoise(np.stack([xs * 5 + seed + 40, xs * 0, xs * 0], 1), seed + 2) + .0022 * vnoise(np.stack([xs * 23 + 9, xs * 0, xs * 0], 1), seed + 3)
    xs = xs.copy(); xs[0] += r.uniform(-.05, .05); xs[-1] += r.uniform(-.05, .05); X = xs + x; T_ = tilt * xs; e0, e1 = e0 + T_, e1 + T_; c = np.array(col) * r.uniform(.72, 1.15); mt = (3, .72, 0, (seed * .137) % 1); i = np.arange(n - 1)
    for zz, nz in ((z + th, 1), (z, -1)):
        P = np.concatenate([np.stack([X, e0, np.full(n, zz)], 1), np.stack([X, e1, np.full(n, zz)], 1)]); m.add(P, np.tile([0, 0, nz], (2 * n, 1)), np.stack([P[:, 0], P[:, 1]], 1), np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)]), c, mt)
    for e, ny in ((e0, -1), (e1, 1)): P = np.concatenate([np.stack([X, e, np.full(n, z)], 1), np.stack([X, e, np.full(n, z + th)], 1)]); m.add(P, np.tile([0, ny, .0], (2 * n, 1)), np.stack([P[:, 0], P[:, 2] * 3], 1), np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)]), c * 1.25, mt)
    for sx in (0, -1): m.quad((X[sx], e0[sx], z), (X[sx], e1[sx], z), (X[sx], e1[sx], z + th), (X[sx], e0[sx], z + th), c * 1.3, mt)
    for sx in (-1.17, 1.17):   # nail heads
        for k in (.3, .7): m.sphere((x + sx + r.uniform(-.02, .02), y0 + (y1 - y0) * k + tilt * sx, z + th), .0065, (.35, .34, .33), (0, .35, .8, 0), 8, (1, 1, .5))
    return m


def boards(K, prefix='bd', only=None):
    """Four courses of planks whose gaps draw the character 三."""
    s1, s2, s3 = SLIT; g = lambda s, k: s[1] + k * s[3]
    A = Mesh(); plank(A, g(s1, 1), 2.44, 11, tilt=.004); plank(A, g(s2, 1) + .19, g(s1, -1), 12, tilt=.004, z=.060); plank(A, g(s2, 1), g(s2, 1) + .225, 13, tilt=-.004, z=.026)
    B = Mesh(); plank(B, g(s3, 1) + .19, g(s2, -1), 14, tilt=-.004, z=.060); plank(B, g(s3, 1), g(s3, 1) + .225, 15, tilt=.003, z=.026)
    C = Mesh(); plank(C, .84, g(s3, -1), 16, tilt=.003, z=.026); plank(C, .60, .945, 17, tilt=-.004, z=.060)
    for n, q in (('A', A), ('B', B), ('C', C)): K.add_set(prefix + n, q.done())
    # cleats belong to their gap
    for i, (cx, cy, hw, hh) in enumerate(SLIT):
        q = Mesh()
        for sg in (-1, 1):
            xe = cx + sg * hw; w = 1.25 - abs(xe); q.box((xe + sg * w / 2, cy, .010), (w, .20, .052), np.array((.27, .18, .10)) * (1 + .22 * np.sin(i * 5 + sg)), (3, .75, 0, (.31 + i * .17 + sg * .05) % 1), T(0, 0, 0), .004, True)
        K.add_set(f'{prefix}c{i}', q.done())


def room(K, name='room', floor=(3,), depth=6.5):
    """Bare room behind the window (window wall at z = 0, viewer at +z)."""
    m = Mesh(); w = (.30, .285, .26); x0, x1, y0, y1 = OPEN; mt = (2, .85, 0, 0)
    m.quad((-4, 0, 0), (x0, 0, 0), (x0, 3, 0), (-4, 3, 0), w, mt); m.quad((x1, 0, 0), (4, 0, 0), (4, 3, 0), (x1, 3, 0), w, mt); m.quad((x0, 0, 0), (x1, 0, 0), (x1, y0, 0), (x0, y0, 0), w, mt); m.quad((x0, y1, 0), (x1, y1, 0), (x1, 3, 0), (x0, 3, 0), w, mt)
    for a, b, c, d in (((x0, y0, -.24), (x0, y0, 0), (x0, y1, 0), (x0, y1, -.24)), ((x1, y0, 0), (x1, y0, -.24), (x1, y1, -.24), (x1, y1, 0)), ((x0, y0, -.24), (x1, y0, -.24), (x1, y0, 0), (x0, y0, 0)), ((x0, y1, 0), (x1, y1, 0), (x1, y1, -.24), (x0, y1, -.24))): m.quad(a, b, c, d, w, mt)
    m.quad((-9, -2, -.25), (x0, -2, -.25), (x0, 5, -.25), (-9, 5, -.25), w, mt); m.quad((x1, -2, -.25), (9, -2, -.25), (9, 5, -.25), (x1, 5, -.25), w, mt); m.quad((x0, -2, -.25), (x1, -2, -.25), (x1, y0, -.25), (x0, y0, -.25), w, mt); m.quad((x0, y1, -.25), (x1, y1, -.25), (x1, 5, -.25), (x0, 5, -.25), w, mt)
    for sx in (-4, 4): m.quad((sx, 0, 0), (sx, 0, depth), (sx, 3, depth), (sx, 3, 0), w, mt)
    m.quad((-4, 3, 0), (4, 3, 0), (4, 3, depth), (-4, 3, depth), w, mt); m.quad((-4, 0, depth), (4, 0, depth), (4, 3, depth), (-4, 3, depth), w, mt)
    r = np.random.default_rng(5)   # floorboards
    for i in range(34):
        x = -3.9 + i * .232; z = 0.
        while z < depth: L = r.uniform(1.2, 2.4); m.box((x, -.011 - r.uniform(0, .002), z + L / 2), (.226, .022, L - .006), np.array((.20, .125, .07)) * r.uniform(.6, 1.05), (3, .42, 0, r.random()), None, .003, True, 'Y'); z += L
    m.box((0, .05, .012), (8, .10, .024), (.16, .11, .07), (0, .6, 0, 0)); m.ground(-4, 4, 0, depth, (2, 2), -.024, (.02, .015, .01), (0, .9, 0, 0)); K.add_set(name, m.done())


def slitP(P=None, color=(1, .6, .25), power=8., z=0.):
    """Uniform block for water that mirrors the window."""
    P = list(P or [[]] * 16); P += [[]] * (16 - len(P)); P[6] = [z, 0, 0, 0]
    for i, (cx, cy, hw, hh) in enumerate(SLIT): P[7 + i] = [cx, cy, hw, hh]
    P[10] = [*color, power]; return P


def dust(n, box, t, seed=0, size=.0016, col=(1, .8, .6), power=.02, vel=(.02, -.012, .01), light=None):
    r = np.random.default_rng(seed); lo, hi = np.array(box[0], float), np.array(box[1], float); p0 = r.uniform(0, 1, (n, 3)); v = np.asarray(vel) * r.uniform(.4, 1.6, (n, 3)); ph = r.uniform(0, 6.28, (n, 3))
    p = lo + (p0 + (v * t + .02 * np.sin(ph + t * r.uniform(.2, .7, (n, 3)))) / (hi - lo)) % 1 * (hi - lo); s = size * r.uniform(.5, 1.7, n); k = power * r.uniform(.3, 1.6, n)
    if light is not None: k = k * light(p)
    return np.concatenate([p, s[:, None], np.zeros((n, 3)), np.full((n, 1), .02), np.outer(k, col), np.zeros((n, 1))], 1).astype('f4')
