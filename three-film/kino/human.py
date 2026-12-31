"""Casting department.

Builds clothed, rigged humans from the CC0 MakeHuman base mesh: body-shape morphs,
procedurally tailored garments (offset + relaxed + wrinkled shells), shoes, hair, bags.
Everything is Y-up, metres, facing +Z, skinned to the 31-bone CMU skeleton so that
real motion-capture clips can drive it directly.
"""
import os, json, gzip, functools
import numpy as np
import scipy.sparse as sp
from scipy.spatial import cKDTree

MPFB = os.environ.get('MPFB_DATA', '/home/user/makehumancommunity/mpfb2/src/mpfb/data')

BONES = ['Hips', 'LHipJoint', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RHipJoint', 'RightUpLeg', 'RightLeg',
         'RightFoot', 'RightToeBase', 'LowerBack', 'Spine', 'Spine1', 'Neck', 'Neck1', 'Head', 'LeftShoulder', 'LeftArm',
         'LeftForeArm', 'LeftHand', 'LeftFingerBase', 'LeftHandFinger1', 'LThumb', 'RightShoulder', 'RightArm',
         'RightForeArm', 'RightHand', 'RightFingerBase', 'RightHandFinger1', 'RThumb']
BI = {b: i for i, b in enumerate(BONES)}


# ---------------------------------------------------------------- raw data
@functools.lru_cache(None)
def _base():
    V, G, g = [], {}, None
    for l in open(f'{MPFB}/3dobjs/base.obj'):
        if l.startswith('v '):
            V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '):
            g = l.split()[1]
        elif l.startswith('f '):
            q = [int(p.split('/')[0]) - 1 for p in l.split()[1:]]
            G.setdefault(g, []).append(q if len(q) == 4 else q + [q[-1]])
    return np.array(V), {k: np.array(v) for k, v in G.items()}


@functools.lru_cache(None)
def _target(name):
    p = f'{MPFB}/targets/{name}.target.gz'
    idx, d = [], []
    for l in gzip.open(p, 'rt'):
        s = l.split()
        if len(s) == 4 and not l.startswith('#'):
            idx.append(int(s[0])); d.append([float(x) for x in s[1:]])
    return np.array(idx, int), np.array(d, float).reshape(-1, 3)


@functools.lru_cache(None)
def _rig():
    rig = json.load(open(f'{MPFB}/rigs/standard/rig.cmu_mb.json'))
    w = json.load(open(f'{MPFB}/rigs/standard/weights.cmu_mb.json'))['weights']
    nv = len(_base()[0])
    W = np.zeros((nv, len(BONES)))
    for b, lst in w.items():
        a = np.array(lst); W[a[:, 0].astype(int), BI[b]] = a[:, 1]
    # LHipJoint/RHipJoint barely move relative to the pelvis: keep as is
    s = W.sum(1, keepdims=True); s[s == 0] = 1
    return rig, W / s


# ---------------------------------------------------------------- small geometry kit
def vnoise(p, seed=0):
    """Cheap smooth 3-D value noise in [-1, 1]."""
    p = np.asarray(p, float); i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f)
    def h(a, b, c):
        n = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ (seed * 2654435761 & 0x7fffffff)
        n = (n ^ (n >> 13)) * 1274126177 & 0x7fffffff
        return (n ^ (n >> 16)) % 65536 / 32767.5 - 1
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                r = r + w * h(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz)
    return r


def normals(V, T):
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    N = np.zeros_like(V)
    for k in range(3): np.add.at(N, T[:, k], n)
    l = np.linalg.norm(N, axis=1, keepdims=True); l[l == 0] = 1
    return N / l


def tri(Q):
    t = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
    return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def adj(n, Q):
    e = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]); e = e[e[:, 0] != e[:, 1]]
    A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = ((A + A.T) > 0).astype(float)
    d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1
    return sp.diags(1 / d) @ A


def boundary(n, Q):
    e = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]); e = e[e[:, 0] != e[:, 1]]
    k, c = np.unique(np.sort(e, 1), axis=0, return_counts=True)
    b = np.zeros(n, bool); b[k[c == 1].ravel()] = True
    return b


def compact(Q):
    u, inv = np.unique(Q, return_inverse=True)
    return u, inv.reshape(Q.shape)


def subdivide(n, Q):
    """Catmull-style topology split. Returns sparse interpolation matrix and new quads."""
    e = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]); s = np.sort(e, 1)
    k, inv = np.unique(s, axis=0, return_inverse=True); inv = inv.reshape(4, -1) if inv.ndim == 1 else inv.ravel().reshape(4, -1)
    ne, nf = len(k), len(Q)
    r = np.concatenate([np.arange(n), n + np.repeat(np.arange(ne), 2), n + ne + np.repeat(np.arange(nf), 4)])
    c = np.concatenate([np.arange(n), k.ravel(), Q.ravel()])
    w = np.concatenate([np.ones(n), np.full(2 * ne, .5), np.full(4 * nf, .25)])
    M = sp.coo_matrix((w, (r, c)), (n + ne + nf, n)).tocsr()
    f = n + ne + np.arange(nf); E = n + inv
    q = np.concatenate([np.stack([Q[:, i], E[i], f, E[(i - 1) % 4]], 1) for i in range(4)])
    return M, q


def grid_dist(V, Q, seed_mask, it=60):
    """Approximate distance (in rings) from a seed set over the mesh graph."""
    A = (adj(len(V), Q) > 0).astype(float); d = np.where(seed_mask, 0., np.inf); cur = seed_mask.copy()
    for i in range(1, it):
        nxt = (A @ cur.astype(float) > 0) & ~np.isfinite(d)
        if not nxt.any(): break
        d[nxt] = i; cur = nxt
    d[~np.isfinite(d)] = it
    return d


# ---------------------------------------------------------------- the human
class Part:
    def __init__(s, V, T, W, col, rough=.85, kind=0, hem=None):
        s.V, s.T, s.W = V, T, W
        s.C = np.broadcast_to(np.asarray(col, float), (len(V), 3)).copy()
        s.R = np.full(len(V), rough); s.K = np.full(len(V), float(kind)); s.H = np.zeros(len(V)) if hem is None else hem


def morph(gender='male', age='young', weight='average', muscle='average', height=0.0, extra=()):
    V, _ = _base(); V = V.copy()
    def add(n, w):
        if abs(w) > 1e-4:
            i, d = _target(n); V[i] += d * w
    add(f'macrodetails/asian-{gender}-{age}', 1)
    wn = {'min': 'minweight', 'average': 'averageweight', 'max': 'maxweight'}[weight]; mn = {'min': 'minmuscle', 'average': 'averagemuscle', 'max': 'maxmuscle'}[muscle]
    add(f'macrodetails/universal-{gender}-{age}-{mn}-{wn}', 1)
    if height: add(f'macrodetails/height/{gender}-{age}-{mn}-{wn}-{"maxheight" if height > 0 else "minheight"}', abs(height))
    for n, w in extra: add(n, w)
    return V * .1


def joints(V):
    _, G = _base(); rig, _ = _rig()
    cen = lambda n: V[np.unique(G[n])].mean(0)
    H, T = {}, {}
    for b, r in rig.items():
        for key, D in (('head', H), ('tail', T)):
            if r[key]['strategy'] == 'CUBE': D[b] = cen(r[key]['cube_name'])
    mid = (cen('joint-neck') + cen('joint-head')) / 2; T['Neck'] = mid; H['Neck1'] = mid
    return np.array([H[b] for b in BONES]), np.array([T[b] for b in BONES])


def build(seed=0, gender='male', age='young', weight='average', muscle='average', height=0.0, top='jacket', bottom='trousers', hair='short',
          backpack=False, ragged=0.0, cols=None, detail=1):
    rng = np.random.default_rng(seed)
    V = morph(gender, age, weight, muscle, height); _, G = _base(); _, W = _rig()
    Hd, Tl = joints(V); floor = V[np.unique(G['body'])][:, 1].min()
    V = V - [0, floor, 0]; Hd = Hd - [0, floor, 0]; Tl = Tl - [0, floor, 0]
    J = {b: Hd[i] for b, i in BI.items()}
    hip_y, waist_y, knee_y, ank_y = J['LeftUpLeg'][1], J['LowerBack'][1] + .03, J['LeftLeg'][1], J['LeftFoot'][1]
    col = dict(skin=(.36, .27, .22), top=(.10, .11, .13), bottom=(.06, .065, .08), shoe=(.05, .05, .05), hair=(.015, .013, .012), bag=(.12, .09, .05)); col.update(cols or {})
    parts = []
    N0 = normals(V, tri(np.concatenate([G['body'], G['helper-tights'], G['helper-skirt'], G['helper-hair']])))

    def shell(Q, mask_v, off, relax=4, sub=1, wr=.004, wfreq=16, color=(0, 0, 0), hem_r=.0, inflate=None, flare=None, kind=1):
        q = Q[mask_v[Q].all(1)]; u, q = compact(q)
        v, n, w = V[u].copy(), N0[u], W[u]
        o = off(v) if callable(off) else off; v = v + n * np.reshape(o, (-1, 1))
        for _ in range(sub):
            M, q = subdivide(len(v), q); v, n, w, = M @ v, M @ n, M @ w
        A = adj(len(v), q); b = boundary(len(v), q); rings = grid_dist(v, q, b, 40)
        for _ in range(relax):
            lv = A @ v; v = np.where(b[:, None], .7 * v + .3 * lv, .45 * v + .55 * lv)
        nn = normals(v, tri(q)); nn[np.einsum('ij,ij->i', nn, n) < 0] *= -1
        if inflate is not None: v = v + nn * np.reshape(inflate(v), (-1, 1))
        if flare is not None: v = flare(v)
        # drape wrinkles: stretched noise, stronger near joints
        jd = np.min([np.linalg.norm(v - J[k], axis=1) for k in ('LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg', 'LowerBack', 'LeftArm', 'RightArm', 'LeftFoot', 'RightFoot')], 0)
        amp = wr * (.55 + 1.3 * np.exp(-(jd / .13) ** 2))
        wrk = vnoise(v * [wfreq * .40, wfreq * 1.15, wfreq * .40] + seed * 7.1, seed) + .30 * vnoise(v * wfreq * 1.7 + 3.3, seed + 5)
        v = v + nn * (amp * wrk)[:, None]
        t = tri(q); fl = normals(v, t); t = t if np.einsum('ij,ij->i', fl, n).mean() > 0 else t[:, ::-1]
        hem = np.clip(1 - rings / (14 if sub else 7), 0, 1) * hem_r
        p = Part(v, t, w, color, .92, kind, hem)
        p.C *= (1 + .16 * vnoise(v * 9 + seed, seed + 2) + .10 * vnoise(v * 40, seed + 3))[:, None]
        parts.append(p); return p

    tQ = G['helper-tights']; sQ = G['helper-skirt']; bQ = G['body']
    arm = W[:, [BI[b] for b in BONES if 'Arm' in b or 'Hand' in b or 'Thumb' in b or 'Finger' in b]].sum(1)
    hand = W[:, [BI[b] for b in BONES if 'Hand' in b or 'Thumb' in b or 'Finger' in b]].sum(1)
    headw = W[:, [BI['Head'], BI['Neck1'], BI['Neck']]].sum(1); y = V[:, 1]
    neck_y = J['Neck'][1]
    crotch = hip_y - .06
    # ---- garments
    long_sleeve = top in ('jacket', 'hoodie', 'coat', 'shirt')
    ftl = np.linalg.norm(V - J['LeftHand'], axis=1); ftr = np.linalg.norm(V - J['RightHand'], axis=1)
    el = np.linalg.norm(V - J['LeftForeArm'], axis=1); er = np.linalg.norm(V - J['RightForeArm'], axis=1)
    if long_sleeve: arm_ok = (hand < .55)
    else: arm_ok = (W[:, [BI['LeftForeArm'], BI['RightForeArm'], BI['LeftHand'], BI['RightHand']]].sum(1) < .35)
    thick = dict(jacket=.030, hoodie=.034, coat=.036, shirt=.018, tee=.016)[top]
    topmask = (y > crotch - .005) & arm_ok & (y < neck_y + (.035 if top in ('hoodie', 'coat', 'jacket') else .005))
    def topoff(v):
        am = np.clip((np.abs(v[:, 0]) - .15) / .06, 0, 1); t = thick * (1 - .52 * am); t = t + .016 * np.exp(-((v[:, 1] - waist_y) / .13) ** 2) * (np.abs(v[:, 0]) < .22)
        return t
    boxy = dict(jacket=.75, hoodie=.8, coat=.85, shirt=.55, tee=.45)[top]
    def drape(v, k):
        """Fabric spans hollows instead of following them: pull the torso towards its smoothed outer envelope."""
        from scipy.ndimage import maximum_filter, gaussian_filter
        c = np.array([0, 0, J['Spine'][2] + .01]); d = v - c; r = np.hypot(d[:, 0], d[:, 2]); a = np.arctan2(d[:, 0], d[:, 2]); body = (np.abs(v[:, 0]) < .235) & (v[:, 1] < J['LeftArm'][1] - .035)
        yi = np.clip(((v[:, 1] - .3) / 1.3 * 47).astype(int), 0, 47); ai = ((a + np.pi) / (2 * np.pi) * 47.999).astype(int); E = np.zeros((48, 48)); np.maximum.at(E, (yi[body], ai[body]), r[body])
        E = maximum_filter(E, (5, 9), mode=('nearest', 'wrap')); E = gaussian_filter(E, (2.2, 2.6), mode=('nearest', 'wrap')); g = E[yi, ai]; q = np.where(body & (g > r), r + (g - r) * k, r) / np.maximum(r, 1e-6); fade = np.clip((J['LeftArm'][1] - .035 - v[:, 1]) / .10, 0, 1); q = 1 + (q - 1) * fade
        w = v.copy(); w[:, 0] = c[0] + d[:, 0] * q; w[:, 2] = c[2] + d[:, 2] * q; return w
    def topflare(v):
        v = drape(v, boxy)
        k = np.clip((waist_y + .05 - v[:, 1]) / .25, 0, 1) * (np.abs(v[:, 0]) < .30); c = np.array([0, 0, J['Hips'][2]])
        v = v.copy(); v[:, 0] *= 1 + .10 * k; v[:, 2] = c[2] + (v[:, 2] - c[2]) * (1 + .14 * k)
        return v
    if bottom in ('trousers', 'shorts'):
        lo = ank_y + .015 if bottom == 'trousers' else knee_y - .03
        def trf(v):
            k = np.clip((knee_y + .05 - v[:, 1]) / .4, 0, 1); v = v.copy()
            for s, kn, an in ((1, J['LeftLeg'], J['LeftFoot']), (-1, J['RightLeg'], J['RightFoot'])):
                m = v[:, 0] * s > 0; tt = np.clip((v[:, 1] - an[1]) / (kn[1] - an[1]), 0, 1)[:, None]; ax = an + (kn - an) * tt
                f = (1 + .28 * k)[:, None]; w2 = ax + (v - ax) * f; w2[:, 1] = v[:, 1]; v[m] = w2[m]
            return v
        shell(tQ, (y < waist_y + .06) & (y > lo) & (arm < .3), .016, relax=5, wr=.006, wfreq=13, color=col['bottom'], hem_r=ragged, flare=trf)
    else:  # skirt / dress
        ylo = {'skirt': knee_y + .02, 'longskirt': ank_y + .16}[bottom]
        shell(sQ, y > ylo, .008, relax=3, wr=.010, wfreq=9, color=col['bottom'], hem_r=ragged, flare=lambda v: v * [1.0, 1, 1.0])
    if top == 'coat':
        def cf(v):
            k = np.clip((hip_y - v[:, 1]) / .5, 0, 1); v = drape(v, .9); v[:, 0] *= 1 + .12 * k + .05; v[:, 2] *= 1 + .1 * k + .08; return v
        shell(sQ, y > knee_y - .06, .030, relax=3, wr=.012, wfreq=7, color=col['top'], hem_r=ragged, flare=cf)
    shell(tQ, topmask, topoff, relax=5, wr=.0055, wfreq=15, color=col['top'], hem_r=ragged, flare=topflare)
    nk = J['Neck']
    if top in ('hoodie', 'jacket', 'coat', 'shirt'):  # hood lying on the back, or a stand-up collar
        th = np.linspace(0, 2 * np.pi, 40, endpoint=False); ph = np.linspace(0, 2 * np.pi, 12, endpoint=False); P = []; hd = top == 'hoodie'
        for g in th:
            bk = np.clip(-np.cos(g), 0, 1); R0 = np.array([.080 * np.sin(g), 0, .078 * np.cos(g) - (.030 * bk if hd else 0)]); rr = (.017 + .034 * bk ** 1.2) if hd else .008; ry_ = (.020 + .052 * bk) if hd else .024
            n0 = np.array([np.sin(g), 0, np.cos(g)])
            for q0 in ph: P.append(nk + R0 + n0 * rr * np.cos(q0) + np.array([0, (.012 if hd else .028) - (.050 * bk if hd else 0) + (.022 * bk - .018 * np.clip(np.cos(g), 0, 1)) * (0 if hd else 1) + ry_ * np.sin(q0), -.006]))
        P = np.array(P) + .005 * vnoise(np.array(P) * 22, seed)[:, None]; Q = np.array([[i * 12 + j, i * 12 + (j + 1) % 12, ((i + 1) % 40) * 12 + (j + 1) % 12, ((i + 1) % 40) * 12 + j] for i in range(40) for j in range(12)])
        w = np.zeros((len(P), 31)); w[:, BI['Neck']] = .35; w[:, BI['Spine1']] = .65; t = tri(Q); fl = normals(P, t); t = t if (fl[:, 1] * (P[:, 1] - nk[1])).mean() > 0 else t[:, ::-1]; parts.append(Part(P, t, w, col['top'], .92, 1))
    # ---- skin (only what clothes do not hide)
    inner_leg = (bottom in ('trousers',)) & (y < waist_y) & (y > ank_y + .05)
    inner_leg = inner_leg | ((bottom == 'shorts') & (y < waist_y) & (y > knee_y + .03)) | ((bottom in ('skirt', 'longskirt')) & (y < waist_y) & (y > {'skirt': knee_y + .12, 'longskirt': ank_y + .3}.get(bottom, 9)))
    inner_top = (y > crotch) & (y < neck_y - .03) & (arm < .5) & (headw < .5)
    inner_arm = (arm > .5) & (hand < .25) & (np.minimum(ftl, ftr) > .11) if long_sleeve else (arm > .5) & (np.minimum(el, er) > .12) & (np.minimum(ftl, ftr) > .30)
    feet = y < ank_y + .035
    inner_leg &= arm < .3                       # in the bind pose the hands hang below the waist: keep the fingers
    vis = ~(inner_leg | inner_top | inner_arm | feet)
    q = bQ[vis[bQ].any(1)]; u, q = compact(q); v = V[u]
    c = np.array(col['skin']) * (1 + .12 * vnoise(v * 30, seed + 9))[:, None]
    p = Part(v, tri(q), W[u], c, .55, 2); parts.append(p)
    for e in ('helper-l-eye', 'helper-r-eye'):
        u, q = compact(G[e]); parts.append(Part(V[u], tri(q), W[u], (.5, .5, .48), .15, 3))
    # ---- shoes: lofted, flat-soled
    for sd in ('Left', 'Right'):
        A0, T0, E0 = J[sd + 'Foot'], J[sd + 'ToeBase'], Tl[BI[sd + 'ToeBase']]; f = (T0 - A0) * [1, 0, 1]; f /= np.linalg.norm(f); rt = np.array([f[2], 0, -f[0]]); L0 = np.linalg.norm((E0 - A0) * [1, 0, 1]) + .115; o = A0 * [1, 0, 1] - f * .062
        ss = np.array([0, .03, .10, .22, .36, .50, .64, .78, .90, .97, 1.]); ww = np.array([.012, .026, .035, .037, .037, .041, .047, .048, .040, .025, .008]) * 1.06; hh = np.array([.05, .085, .108, .118, .108, .088, .070, .060, .050, .038, .022])
        th = np.linspace(0, 2 * np.pi, 22, endpoint=False); P = []
        for q0, w0, h0 in zip(ss, ww, hh):
            for g in th: P.append(o + f * (q0 * L0) + rt * (w0 * np.sign(np.cos(g)) * abs(np.cos(g)) ** .75) + np.array([0, h0 * max(np.sin(g), 0) ** .8 if np.sin(g) > 0 else -.001, 0]))
        P = np.array(P); Q = np.array([[i * 22 + j, i * 22 + (j + 1) % 22, (i + 1) * 22 + (j + 1) % 22, (i + 1) * 22 + j] for i in range(10) for j in range(22)]); w = np.zeros((len(P), 31)); k = np.clip((np.repeat(ss, 22) - .60) / .14, 0, 1); w[:, BI[sd + 'Foot']] = 1 - k; w[:, BI[sd + 'ToeBase']] = k
        t = tri(Q); fl = normals(P, t); cen = P.mean(0); t = t if np.einsum('ij,ij->i', fl, P - cen).mean() > 0 else t[:, ::-1]
        sh = Part(P, t, w, col['shoe'], .5, 1); sh.C[P[:, 1] < .016] = np.array(col['shoe']) * 3 + .02; parts.append(sh)
    # ---- hair
    hv = V[:13380][W[:13380, BI['Head']] > .9]; hc = np.array([0, hv[:, 1].max() - .102, (hv[:, 2].max() + hv[:, 2].min()) / 2 - .004])
    d = V - hc; r = np.linalg.norm(d, axis=1); az = np.arctan2(np.abs(d[:, 0]), d[:, 2])
    scalp = (headw > .6) & (r < .20) & (d[:, 1] > np.interp(az, [0, .55, 1.0, 1.35, 1.75, 2.2, np.pi], [.060, .056, .034, .022, -.004, -.052, -.066]))
    if hair in ('short', 'messy', 'bun', 'bob', 'pony', 'long'):
        m = scalp
        q = bQ[m[bQ].all(1)]; u, q = compact(q); v = V[u]; n = N0[u]
        A = adj(len(v), q)
        for _ in range(8): v = .4 * v + .6 * (A @ v)
        n = v - hc; n /= np.linalg.norm(n, axis=1, keepdims=True); b = boundary(len(v), q); rg = np.clip(grid_dist(v, q, b, 20) / 5, 0, 1)
        lift = dict(short=.017, messy=.030, bun=.013, bob=.024, pony=.014, long=.020)[hair]; st = vnoise(v * [55, 38, 55] + seed, seed) * .5 + .5 * vnoise(v * [120, 60, 120], seed + 1)
        v = v + n * ((.004 + lift * rg) * (1 + (.75 if hair == 'messy' else .30) * st))[:, None]; v[:, 1] += .006 * rg
        parts.append(Part(v, tri(q), W[u], col['hair'], .45, 4))
        if hair in ('bun', 'pony'):
            t = np.linspace(0, np.pi, 14); f = np.linspace(0, 2 * np.pi, 20, endpoint=False); P = [];
            if hair == 'bun':
                for a in t:
                    for g in f: P.append([.042 * np.sin(a) * np.cos(g), .040 * np.cos(a), .036 * np.sin(a) * np.sin(g)])
                P = np.array(P) + hc + [0, .045, -.118]
            else:
                for i, a in enumerate(t):
                    s = i / 13; rr = .030 * np.sin(np.pi * min(1, s * 1.15 + .12)) ** .7 + .004
                    for g in f: P.append([rr * np.cos(g), .01 - .26 * s, -.03 * np.sin(np.pi * s) - .012 + rr * .8 * np.sin(g)])
                P = np.array(P) + hc + [0, .030, -.112]
            P += .004 * vnoise(P * 60, seed)[:, None]; Q = [[i * 20 + j, i * 20 + (j + 1) % 20, (i + 1) * 20 + (j + 1) % 20, (i + 1) * 20 + j] for i in range(13) for j in range(20)]
            w = np.zeros((len(P), 31)); w[:, BI['Head']] = 1; T = tri(np.array(Q)); parts.append(Part(P, T[:, ::-1], w, col['hair'], .45, 4))
    if hair in ('long', 'bob'):
        cut = {'long': J['Spine1'][1] + .10, 'bob': J['Neck1'][1] - .01}[hair]
        q = G['helper-hair']; fc = V[q].mean(1) - hc; q = q[(V[q][..., 1] > cut).any(1) & ~((fc[:, 2] > .012) & (fc[:, 1] < .075) & (np.abs(fc[:, 0]) < .078))]; u, q = compact(q); v, w = V[u], W[u]; v = hc + (v - hc) * [1.10, 1.02, 1.12]
        for _ in range(2): M, q = subdivide(len(v), q); v, w = M @ v, M @ w
        A = adj(len(v), q)
        for _ in range(3): v = .5 * v + .5 * (A @ v)
        n = normals(v, tri(q)); st = vnoise(v * [70, 7, 70] + seed, seed); v = v + n * (.010 * st + .004)[:, None]
        v[:, 1] = np.maximum(v[:, 1], cut + .03 * vnoise(v * [40, 0, 40], seed + 4))
        parts.append(Part(v, tri(q), w, col['hair'], .4, 4, np.clip((cut + .10 - v[:, 1]) / .12, 0, 1) * .55))
    if hair == 'cap':
        m = scalp & (d[:, 1] > .030); q = bQ[m[bQ].all(1)]; u, q = compact(q); v = V[u]; A = adj(len(v), q)
        for _ in range(12): v = .4 * v + .6 * (A @ v)
        n = v - hc; n /= np.linalg.norm(n, axis=1, keepdims=True); v = v + n * .017; parts.append(Part(v, tri(q), W[u], col['bag'], .9, 1))
        a = np.linspace(-1.15, 1.15, 16); P = []
        for rr in (.0, 1.):
            for g in a: P.append([np.sin(g) * (.088 + .012 * rr), .046 - .020 * rr * np.cos(g) + .004, np.cos(g) * (.098 + .085 * rr) - .004])
        P = np.array(P) + hc; Q = np.array([[i, i + 1, 17 + i, 16 + i] for i in range(15)]); P2 = P + [0, .006, 0]
        Q = np.concatenate([Q, Q[:, ::-1] + 32]); w = np.zeros((64, 31)); w[:, BI['Head']] = 1; parts.append(Part(np.concatenate([P, P2]), tri(Q), w, col['bag'], .9, 1))
    # ---- backpack
    if backpack:
        c = (J['Spine1'] + J['Spine']) / 2 + [0, .02, -.178]; P, Q = [], []; nu, nv = 24, 14
        for i in range(nv + 1):
            for j in range(nu):
                a, g = np.pi * i / nv, 2 * np.pi * j / nu; sg = lambda x, e: np.sign(x) * np.abs(x) ** e
                P.append([.145 * sg(np.sin(a), .5) * sg(np.cos(g), .5), .215 * sg(np.cos(a), .55), .086 * sg(np.sin(a), .5) * sg(np.sin(g), .5)])
        P = np.array(P); P[:, 2] *= 1 + .25 * np.clip(-P[:, 1] / .23, 0, 1); P += .006 * vnoise(P * 18, seed)[:, None]; P += c
        for i in range(nv):
            for j in range(nu): Q.append([i * nu + j, i * nu + (j + 1) % nu, (i + 1) * nu + (j + 1) % nu, (i + 1) * nu + j])
        w = np.zeros((len(P), 31)); w[:, BI['Spine1']] = .75; w[:, BI['Spine']] = .25; T = tri(np.array(Q)); parts.append(Part(P, T[:, ::-1], w, col['bag'], .9, 1))
    return finish(parts, Hd, Tl)


def finish(parts, Hd, Tl):
    off, Vs, Ts, Ns, Ws, Cs, Rs, Ks, Hs = 0, [], [], [], [], [], [], [], []
    for p in parts:
        n = normals(p.V, p.T); Vs.append(p.V); Ts.append(p.T + off); Ns.append(n); Ws.append(p.W); Cs.append(p.C); Rs.append(p.R); Ks.append(p.K); Hs.append(p.H); off += len(p.V)
    return dict(V=np.concatenate(Vs), T=np.concatenate(Ts), N=np.concatenate(Ns), W=np.concatenate(Ws), C=np.clip(np.concatenate(Cs), 0, 1), R=np.concatenate(Rs), K=np.concatenate(Ks), H=np.concatenate(Hs), head=Hd, tail=Tl)


def lod(m, target):
    """Quadric decimation, attributes re-projected from the full-resolution mesh."""
    import fast_simplification
    if len(m['T']) <= target: return m
    v, t = fast_simplification.simplify(m['V'].astype('f4'), m['T'].astype('i4'), target_reduction=1 - target / len(m['T']), agg=5)
    _, i = cKDTree(m['V']).query(v); r = {k: m[k][i] for k in ('W', 'C', 'R', 'K', 'H')}
    r.update(V=v.astype(float), T=t.astype(int), N=normals(v.astype(float), t), head=m['head'], tail=m['tail'])
    f = np.einsum('ij,ij->i', r['N'], m['N'][i]) < 0; r['N'][f] = m['N'][i][f]
    return r


def pack(m):
    """Interleaved vertex buffer: pos3 nrm3 col3 rough kind hem | bones4(u8) weights4(u8)."""
    w = m['W']; idx = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, idx, 1); ww /= ww.sum(1, keepdims=True)
    f = np.concatenate([m['V'], m['N'], m['C'], m['R'][:, None], m['K'][:, None], m['H'][:, None], ww], 1).astype('f4')
    return f, idx.astype('f4'), m['T'].astype('i4')


# ---------------------------------------------------------------- the cast
CAST = {
    # the survivor – "you"
    'you':   dict(seed=1, gender='male', weight='average', top='hoodie', bottom='trousers', hair='messy', backpack=True, cols=dict(top=(.17, .15, .12), bottom=(.07, .075, .09), bag=(.16, .11, .05))),
    'you_np': dict(seed=1, gender='male', weight='average', top='hoodie', bottom='trousers', hair='messy', cols=dict(top=(.17, .15, .12), bottom=(.07, .075, .09))),
    'girl':  dict(seed=2, gender='female', weight='average', top='jacket', bottom='trousers', hair='pony', cols=dict(top=(.20, .08, .06), bottom=(.05, .06, .09))),
    'elder': dict(seed=3, gender='male', age='old', weight='average', top='coat', bottom='trousers', hair='cap', height=-.3, cols=dict(top=(.10, .10, .09), bottom=(.05, .05, .05), bag=(.10, .10, .09))),
    # the crowd / the dead
    'z0': dict(seed=10, gender='male', weight='average', top='shirt', bottom='trousers', hair='short', ragged=.9, cols=dict(top=(.20, .20, .19), skin=(.24, .23, .20))),
    'z1': dict(seed=11, gender='female', weight='min', top='tee', bottom='skirt', hair='long', ragged=1., cols=dict(top=(.16, .13, .12), bottom=(.07, .07, .09), skin=(.25, .24, .21))),
    'z2': dict(seed=12, gender='male', weight='max', top='tee', bottom='trousers', hair='short', ragged=.7, cols=dict(top=(.13, .15, .16), skin=(.25, .23, .20))),
    'z3': dict(seed=13, gender='male', weight='min', top='jacket', bottom='trousers', hair='messy', ragged=.9, height=.18, cols=dict(top=(.09, .09, .10), skin=(.22, .22, .19))),
    'z4': dict(seed=14, gender='female', weight='average', top='coat', bottom='trousers', hair='bob', ragged=.8, cols=dict(top=(.13, .10, .08), skin=(.25, .23, .21))),
    'z5': dict(seed=15, gender='male', age='old', weight='average', top='shirt', bottom='trousers', hair='none', ragged=.8, height=-.4, cols=dict(top=(.17, .17, .15), skin=(.24, .22, .19))),
    'z6': dict(seed=16, gender='female', weight='average', top='shirt', bottom='longskirt', hair='bun', ragged=1., cols=dict(top=(.18, .16, .15), bottom=(.10, .06, .06), skin=(.25, .24, .21))),
    'z7': dict(seed=17, gender='male', weight='average', muscle='max', top='hoodie', bottom='shorts', hair='short', ragged=.8, height=.3, cols=dict(top=(.10, .12, .14), skin=(.24, .22, .19))),
}


def cast(name, cache=os.environ.get('CAST_CACHE', '/tmp/claude-0/s/328614251981/scratchpad/cast')):
    os.makedirs(cache, exist_ok=True); p = f'{cache}/{name}.npz'
    if os.path.exists(p) and os.path.getmtime(p) > os.path.getmtime(__file__): return {k: v for k, v in np.load(p).items()}
    m = build(**CAST[name]); out = {}
    for L, n in (('0', 10 ** 9), ('1', 9000), ('2', 2600), ('3', 900)):
        f, b, t = pack(lod(m, n)); out[f'f{L}'], out[f'b{L}'], out[f't{L}'] = f, b, t
    out['head'], out['tail'] = m['head'], m['tail']; q = f'{p}.{os.getpid()}.npz'; np.savez(q, **out); os.replace(q, p)
    return out


if __name__ == '__main__':
    import time
    for n in CAST:
        t = time.time(); c = cast(n); print(n, 'tris', [len(c[f't{L}']) for L in '0123'], 'height %.2f' % c['f0'][:, 1].max(), round(time.time() - t, 1), 's', flush=True)
