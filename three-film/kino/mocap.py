"""Movement department: CMU motion capture -> bone matrices for the cast.

Clips are re-timed to 24 fps film time by continuous sampling, aimed at any heading,
and can be layered (freeze, head turns, twitches) by the shot code.
"""
import os, functools
import numpy as np
from .human import BONES, BI

MOCAP = os.environ.get('MOCAP', '/home/user/una-dinosauria/cmu-mocap/data:/tmp/claude-0/s/328614251981/scratchpad/mocap').split(':')
PARENT = {}
for c, p in dict(LHipJoint='Hips', LeftUpLeg='LHipJoint', LeftLeg='LeftUpLeg', LeftFoot='LeftLeg', LeftToeBase='LeftFoot', RHipJoint='Hips', RightUpLeg='RHipJoint',
                 RightLeg='RightUpLeg', RightFoot='RightLeg', RightToeBase='RightFoot', LowerBack='Hips', Spine='LowerBack', Spine1='Spine', Neck='Spine1', Neck1='Neck',
                 Head='Neck1', LeftShoulder='Spine1', LeftArm='LeftShoulder', LeftForeArm='LeftArm', LeftHand='LeftForeArm', LeftFingerBase='LeftHand', LeftHandFinger1='LeftFingerBase',
                 LThumb='LeftHand', RightShoulder='Spine1', RightArm='RightShoulder', RightForeArm='RightArm', RightHand='RightForeArm', RightFingerBase='RightHand',
                 RightHandFinger1='RightFingerBase', RThumb='RightHand').items(): PARENT[c] = p
PI = np.array([BI[PARENT[b]] if b in PARENT else -1 for b in BONES])


def rx(a): c, s, o, l = np.cos(a), np.sin(a), np.zeros_like(a), np.ones_like(a); return np.stack([l, o, o, o, c, -s, o, s, c], -1).reshape(*np.shape(a), 3, 3)
def ry(a): c, s, o, l = np.cos(a), np.sin(a), np.zeros_like(a), np.ones_like(a); return np.stack([c, o, s, o, l, o, -s, o, c], -1).reshape(*np.shape(a), 3, 3)
def rz(a): c, s, o, l = np.cos(a), np.sin(a), np.zeros_like(a), np.ones_like(a); return np.stack([c, -s, o, s, c, o, o, o, l], -1).reshape(*np.shape(a), 3, 3)


def between(a, b):
    """Smallest rotation taking direction a to direction b."""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c + 1e-9)


class Clip:
    def __init__(s, name):
        sub = name.split('_')[0].zfill(3); names, off, par, stack, ch, end = [], [], [], [], [], False; it = iter(open(next(p for p in (f'{d}/{sub}/{name}.bvh' for d in MOCAP) if os.path.exists(p))))
        for l in it:
            k = l.split()
            if not k: continue
            if k[0] in ('ROOT', 'JOINT'): names.append(k[1]); par.append(stack[-1] if stack else -1); stack.append(len(names) - 1); end = False
            elif k[0] == 'End': end = True; stack.append(-2)
            elif k[0] == 'OFFSET' and not end: off.append([float(x) for x in k[1:4]])
            elif k[0] == 'CHANNELS': ch.append(int(k[1]))
            elif k[0] == '}': stack.pop(); end = False
            elif k[0] == 'MOTION': break
        n = int(next(it).split()[1]); s.dt = float(next(it).split()[2]); D = np.array([[float(x) for x in l.split()] for l in it if l.strip()])
        off = np.array(off); root = D[:, :3]; e = np.radians(D[:, 3:].reshape(len(D), -1, 3)); L = rz(e[..., 0]) @ ry(e[..., 1]) @ rx(e[..., 2])
        Gm = np.empty_like(L); P = np.empty((len(D), len(names), 3))
        for j, p in enumerate(par):
            if p < 0: Gm[:, j] = L[:, j]; P[:, j] = root
            else: Gm[:, j] = Gm[:, p] @ L[:, j]; P[:, j] = P[:, p] + np.einsum('tij,j->ti', Gm[:, p], off[j])
        ix = {nm: i for i, nm in enumerate(names)}; alias = {'LeftHandFinger1': 'LeftHandIndex1', 'RightHandFinger1': 'RightHandIndex1'}
        s.map = [ix[b] if b in ix else ix.get(alias.get(b, b), ix.get(PARENT.get(b, 'Hips'))) for b in BONES]
        s.D = np.einsum('tjab,jcb->tjac', Gm[1:], Gm[0])[:, s.map]          # rotation since the T-pose, world space
        s.T0 = P[0][s.map]; s.root = P[1:, ix['Hips']]; s.n = len(s.D); s.dur = s.n * s.dt
        legs = np.linalg.norm(P[0, ix['LeftLeg']] - P[0, ix['LeftUpLeg']]) + np.linalg.norm(P[0, ix['LeftFoot']] - P[0, ix['LeftLeg']]); s.leg = legs
        s.floor = np.percentile(np.minimum(P[1:, ix['LeftFoot'], 1], P[1:, ix['RightFoot'], 1]), 5); s.ank0 = None

    def segments(s, dur, straight=.97, minspeed=.0, step=10):
        """Start frames of stretches where the actor travels in a clean line."""
        w = int(dur / s.dt); out = []
        p = s.root[:, [0, 2]]
        for i in range(0, s.n - w - 1, step):
            seg = p[i:i + w + 1:12]; L = np.linalg.norm(np.diff(seg, axis=0), axis=1).sum(); d = np.linalg.norm(seg[-1] - seg[0])
            if L > 1e-6 and d / L > straight and d / dur / s.leg * .85 >= minspeed: out.append(i)
        return out


@functools.lru_cache(None)
def clip(name): return Clip(name)


CHILD = {'Hips': 'LowerBack', 'LHipJoint': 'LeftUpLeg', 'LeftUpLeg': 'LeftLeg', 'LeftLeg': 'LeftFoot', 'LeftFoot': 'LeftToeBase', 'RHipJoint': 'RightUpLeg', 'RightUpLeg': 'RightLeg',
         'RightLeg': 'RightFoot', 'RightFoot': 'RightToeBase', 'LeftShoulder': 'LeftArm', 'LeftArm': 'LeftForeArm', 'LeftForeArm': 'LeftHand', 'LeftHand': 'LeftFingerBase',
         'RightShoulder': 'RightArm', 'RightArm': 'RightForeArm', 'RightForeArm': 'RightHand', 'RightHand': 'RightFingerBase'}
LIMB = {'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftFingerBase', 'RightFingerBase', 'LeftHandFinger1', 'RightHandFinger1', 'LThumb', 'RThumb'}


def hold(side, d, n):
    """Fingers along d with the palm turned towards n: the pair that Actor.pose(palm=...) wants."""
    d, n = np.asarray(d, float), np.asarray(n, float); d = d / np.linalg.norm(d); l = np.cross(d, n) if side == 'Right' else np.cross(n, d); return d, l / np.linalg.norm(l)


class Actor:
    """One body + one clip. pose(t) -> (31, 3, 4) skinning matrices."""

    def __init__(s, body, clipname, t0=0., heading=0., pos=(0, 0, 0), scale=1., rate=1., stay=False, aim=True, window=4., seed=0):
        s.b, s.c, s.t0, s.scale, s.rate, s.stay, s.seed = body, clip(clipname), t0, scale, rate, stay, seed
        c = s.c; H = body['head']; s.H = H; A = []
        for i, b in enumerate(BONES):
            if b in LIMB:
                k = b if b in CHILD else {'LeftFingerBase': 'LeftHand', 'RightFingerBase': 'RightHand', 'LeftHandFinger1': 'LeftHand', 'RightHandFinger1': 'RightHand', 'LThumb': 'LeftHand', 'RThumb': 'RightHand'}[b]
                ch = CHILD[k]; ref = c.T0[BI[ch]] - c.T0[BI[k]]
                if np.linalg.norm(ref) < 1e-6: ref = c.T0[BI[k]] - c.T0[BI[PARENT[k]]]
                A.append(between(H[BI[ch]] - H[BI[k]], ref))
            else: A.append(np.eye(3))
        s.A = np.array(A); s.u = (np.linalg.norm(H[BI['LeftLeg']] - H[BI['LeftUpLeg']]) + np.linalg.norm(H[BI['LeftFoot']] - H[BI['LeftLeg']])) / c.leg
        s.pos = np.array(pos, float); i0 = s._f(0.); i1 = min(c.n - 1, i0 + window / c.dt * rate)
        s.o = s._root(i0); d = s._root(i1) - s.o; yaw = np.arctan2(d[0], d[2]) if aim and not stay and np.hypot(d[0], d[2]) > .15 * window * .3 else s._face(i0)
        s.Ry = ry(np.array(heading - yaw)); s.heading = heading; s.hipy = s.u * np.median(c.root[:, 1] - c.floor)
        s.lift = 0.; q = np.array([s._feet(s.pose(t)) for t in np.linspace(0, min(window, max(.2, (c.dur - t0) / max(rate, 1e-3) - .05)), 24)]) if rate > 0 else np.array([s._feet(s.pose(0.))]); s.lift = -np.percentile(q, 12)

    def _reach(s, R, P, side, goal, pole):
        """Two-bone IK: put the hand on `goal`; `pole` says which way the elbow points."""
        i, j, k = BI[side + 'Arm'], BI[side + 'ForeArm'], BI[side + 'Hand']; a, b = np.linalg.norm(s.H[j] - s.H[i]), np.linalg.norm(s.H[k] - s.H[j]); d = goal - P[i]; L = np.clip(np.linalg.norm(d), abs(a - b) + .02, a + b - .004); d /= np.linalg.norm(d) + 1e-9
        q = pole - d * (pole @ d); q /= np.linalg.norm(q) + 1e-9; x = (a * a - b * b + L * L) / (2 * L); E = P[i] + d * x + q * np.sqrt(max(a * a - x * x, 0)); G = P[i] + d * L
        X = between(R[i] @ (s.H[j] - s.H[i]), E - P[i])
        for m in SUB[i]: R[m] = X @ R[m]
        X = between(R[j] @ (s.H[k] - s.H[j]), G - E)
        for m in SUB[j]: R[m] = X @ R[m]
        for m in SUB[i][1:]: P[m] = P[PI[m]] + R[PI[m]] @ (s.H[m] - s.H[PI[m]])

    def _feet(s, M): return min((s.P[BI[b]][1] - s.pos[1]) / s.scale - s.H[BI[b]][1] for b in ('LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'))
    def _face(s, i): f = s.c.D[int(i), 0] @ np.array([0, 0, 1.]); return np.arctan2(f[0], f[2])
    def _f(s, t): return np.clip((s.t0 + t * s.rate) / s.c.dt, 0, s.c.n - 1.001)
    def _root(s, f): i = int(f); a = f - i; return s.c.root[i] * (1 - a) + s.c.root[min(i + 1, s.c.n - 1)] * a

    def pose(s, t, tw=None, add=None, yaw=0., offset=None, look=None, reach=None, palm=None, grip=None):
        """tw: remapped clip time; add: {bone: 3x3 world-space rotation}; look: (yaw, pitch) for the head chain;
        palm: {side: (where the fingers point, where the thumb points)}; grip: {side: radians the fingers close}."""
        f = s._f(t if tw is None else tw); i = int(f); a = f - i; D = s.c.D[i] * (1 - a) + s.c.D[min(i + 1, s.c.n - 1)] * a
        if a > 1e-3: x = D[:, 0]; x = x / np.sqrt((x * x).sum(1, keepdims=True)); y = D[:, 1]; y = y - x * (x * y).sum(1, keepdims=True); y /= np.sqrt((y * y).sum(1, keepdims=True)); D = np.stack([x, y, np.cross(x, y)], 1)
        R = s.Ry @ D @ s.A
        Y = ry(np.array(yaw)); r = s._root(f) - s.o; r = s.Ry @ (r * [1, 0, 1]) * s.u
        if s.stay: r *= 0
        if yaw: R = Y @ R
        if add:
            for b, X in add.items():
                k = BI[b]
                for j in SUB[k]: R[j] = X @ R[j]
        if look is not None:
            hy, hp = look; axr = s.Ry[:, 0] if not yaw else (Y @ s.Ry)[:, 0]
            for b, w in (('Spine1', .15), ('Neck', .25), ('Neck1', .25), ('Head', .35)):
                X = ry(np.array(hy * w)) @ axis(face_right(s.heading + yaw + hy), hp * w)
                for j in SUB[BI[b]]: R[j] = X @ R[j]
        P = np.empty((31, 3)); y = (s._root(f)[1] - s.c.floor) * s.u + (s.b['head'][BI['LeftFoot']][1] * .92)
        for j in range(31):
            p = PI[j]; P[j] = [r[0], y, r[2]] if p < 0 else P[p] + R[p] @ (s.H[j] - s.H[p])
        # keep the lowest foot on the ground, never below it
        P[:, 1] += s.lift; lo = min(P[BI[b]][1] - s.H[BI[b]][1] for b in ('LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot')); P[:, 1] -= min(lo, 0.)
        o = s.pos if offset is None else s.pos + offset
        for side, (goal, pole) in (reach or {}).items(): s._reach(R, P, side, (np.asarray(goal, float) - o) / s.scale, np.asarray(pole, float))
        for side in {**(palm or {}), **(grip or {})}:
            h, k, f1, th = (BI[side + n] for n in ('Hand', 'FingerBase', 'HandFinger1', 'Thumb')) if side + 'Thumb' in BI else (BI[side + 'Hand'], BI[side + 'FingerBase'], BI[side + 'HandFinger1'], BI[side[0] + 'Thumb']); d = s.H[f1] - s.H[h]; d = d / np.linalg.norm(d); l = s.H[th] - s.H[h]; l = l - d * (l @ d); l /= np.linalg.norm(l)
            if palm and side in palm:
                a, b = (np.asarray(v, float) for v in palm[side]); a = a / np.linalg.norm(a); b = b - a * (a @ b); b /= np.linalg.norm(b); Q = np.stack([a, b, np.cross(a, b)], 1) @ np.stack([d, l, np.cross(d, l)], 1).T
                for m in SUB[h]: R[m] = Q
                for m in SUB[h][1:]: P[m] = P[PI[m]] + R[PI[m]] @ (s.H[m] - s.H[PI[m]])
            if grip and side in grip: g = grip[side]; g = g if np.ndim(g) else (g, g * .35); sg = -1. if side == 'Left' else 1.; R[f1] = axis(R[k] @ l, sg * g[0]) @ R[f1]; R[th] = axis(R[h] @ d, -sg * .85 * g[1]) @ axis(R[h] @ np.cross(d, l), -.55 * g[1]) @ R[th]
        M = np.empty((31, 3, 4)); S = s.scale; o = s.pos if offset is None else s.pos + offset
        M[:, :, :3] = R * S; M[:, :, 3] = P * S - np.einsum('jab,jb->ja', R * S, s.H) + o
        s.P = P * S + o
        s.fist = {}
        for side in (palm or {}):                      # where something held in this hand would sit, and which way the thumb runs along it
            h, f1 = BI[side + 'Hand'], BI[side + 'HandFinger1']; a, b = (np.asarray(v, float) for v in palm[side]); a = a / np.linalg.norm(a); b = b - a * (a @ b); b /= np.linalg.norm(b); n = np.cross(a, b) * (-1 if side == 'Right' else 1); s.fist[side] = (s.P[h] * .22 + s.P[f1] * .78 + n * .026 * S, b, n)
        return M


SUB = {}
for _k in range(31):
    L = []
    for _j in range(31):
        q = _j
        while q >= 0:
            if q == _k: L.append(_j); break
            q = PI[q]
    SUB[_k] = L


def axis(a, th):
    a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(th) * K + (1 - np.cos(th)) * K @ K


def face_right(h): return np.array([np.cos(h), 0, -np.sin(h)])
