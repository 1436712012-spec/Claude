"""Fly the road through the photographs.
python fly.py film OUT.mkv [--size 1080x1920] [--from s --to s] [--set plates] [--fps 30]    python fly.py at T,T,T OUT.png"""
import os, sys, json, math, subprocess, time; os.environ.setdefault("LP_NUM_THREADS", "4")
import numpy as np, moderngl, cv2, route
HERE = os.path.dirname(os.path.abspath(__file__)); B = route.BUILD
def arg(n, d, f=float): return f(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d
src = lambda n: open(f"{HERE}/shaders/{n}").read()


def unfold(z, eps=.0035):
    """Distances become a mesh: big flat pieces where the picture is flat, small ones where it is not, nothing across an edge."""
    h, w = z.shape; d = 1. / np.maximum(z, 1e-3); up = cv2.dilate(d, np.ones((3, 3), np.uint8))
    def jump(a, ax): g = np.abs(np.diff(a, axis=ax)); p = np.pad(g, [(1, 1) if i == ax else (0, 0) for i in (0, 1)], mode="edge"); s0 = [slice(None)] * 2; s1 = [slice(None)] * 2; s0[ax] = slice(0, -2); s1[ax] = slice(2, None); lo = np.maximum(p[tuple(s0)], p[tuple(s1)]); lo2 = np.minimum(p[tuple(s0)], p[tuple(s1)]); m = np.minimum(np.take(a, range(a.shape[ax] - 1), ax), np.take(a, range(1, a.shape[ax]), ax)); return (g > 2.2 * lo2 + .012 * m) & (g > .02 * m)
    jx = jump(d, 1); jy = jump(d, 0); e = np.zeros_like(d, np.uint8); e[:, :-1] |= jx; e[:, 1:] |= jx; e[:-1] |= jy; e[1:] |= jy; e = cv2.dilate(e, np.ones((3, 3), np.uint8)) > 0; d2 = np.where(e & (up > d * 1.02), up, d); jx = jump(d2, 1); jy = jump(d2, 0); cut = jx[:-1] | jx[1:] | jy[:, :-1] | jy[:, 1:]; H, W = h - 1, w - 1; done = np.zeros((H, W), bool); tri = []; idx = lambda i, j: i * w + j
    for s in (32, 16, 8, 4, 2):
        hh, ww = H // s, W // s; ci = np.arange(hh + 1) * s; cj = np.arange(ww + 1) * s; c = d2[np.ix_(ci, cj)]; t = np.arange(s + 1) / s; a = c[:-1, :-1, None, None] * (1 - t)[:, None] * (1 - t) + c[:-1, 1:, None, None] * (1 - t)[:, None] * t + c[1:, :-1, None, None] * t[:, None] * (1 - t) + c[1:, 1:, None, None] * t[:, None] * t; ii = (ci[:-1, None] + np.arange(s + 1)); jj = (cj[:-1, None] + np.arange(s + 1)); blk = d2[ii[:, None, :, None], jj[None, :, None, :]]; ok = np.abs(blk - a).max((2, 3)) < eps * blk.min((2, 3)); ok &= ~cut[:hh * s, :ww * s].reshape(hh, s, ww, s).any((1, 3)); ok &= ~done[:hh * s, :ww * s].reshape(hh, s, ww, s).any((1, 3)); I, J = np.nonzero(ok); i0, j0 = I * s, J * s; q = np.stack([idx(i0, j0), idx(i0 + s, j0), idx(i0, j0 + s), idx(i0 + s, j0 + s)], 1); tri.append(np.concatenate([q[:, [0, 1, 2]], q[:, [2, 1, 3]]])); done[:hh * s, :ww * s] |= np.repeat(np.repeat(ok, s, 0), s, 1)
    I, J = np.nonzero(~done & ~cut); q = np.stack([idx(I, J), idx(I + 1, J), idx(I, J + 1), idx(I + 1, J + 1)], 1); tri.append(np.concatenate([q[:, [0, 1, 2]], q[:, [2, 1, 3]]])); T = np.concatenate(tri).astype("u4")
    s = 6; ci = np.unique(np.r_[np.arange(0, h, s), h - 1]); cj = np.unique(np.r_[np.arange(0, w, s), w - 1]); g = (ci[:, None] * w + cj); r = np.stack([g[:-1, :-1], g[1:, :-1], g[:-1, 1:], g[1:, 1:]], -1).reshape(-1, 4); R = np.concatenate([r[:, [0, 1, 2]], r[:, [2, 1, 3]]]).astype("u4"); dn = cv2.erode(d2, np.ones((7, 7), np.uint8))
    yy, xx = np.mgrid[:h, :w]; V = np.stack([xx + .5, yy + .5, d2], -1).reshape(-1, 3).astype("f4"); used = np.unique(T); mp = np.zeros(h * w, "u4"); mp[used] = np.arange(len(used)); Vr = V.copy(); Vr[:, 2] = dn.ravel(); ur = np.unique(R); mr = np.zeros(h * w, "u4"); mr[ur] = np.arange(len(ur)); return V[used], mp[T], Vr[ur], mr[R]



def calm(z, ids=None):
    """Grass, fur and pile have as many distances as threads. Where many points disagree with their neighbourhood the distance is made one surface again; edges and single bars stay as they are."""
    d = (1. / np.maximum(z, 1e-3)).astype("f4"); m = d
    for _ in range(3): m = cv2.medianBlur(m, 5)
    e = (np.abs(d - m) > np.maximum(.010 * d, .0015)).astype("f4"); n = 17 if z.shape[1] > 500 else 9; k = cv2.blur(e, (n, n)); g = cv2.GaussianBlur(m, (0, 0), 1.2); m = np.where(np.abs(g - m) < .04 * m, g, m); ok = k > .22; ok = ok if ids is None else ok & (cv2.dilate(((ids >= 25) & (np.bincount(ids.ravel(), minlength=256)[ids] < .02 * ids.size)).astype("u1"), np.ones((5, 5), np.uint8)) == 0); 
    if ids is not None: big = (ids >= 30) & (np.bincount(ids.ravel(), minlength=256)[ids] >= .02 * ids.size); ok |= cv2.erode(big.astype("u1"), np.ones((9, 9), np.uint8)) > 0          # inside a big soft thing there are no holes
    return np.where(ok, m, d), k


def fill(x, w, n=8):
    """Spread what is known into what is not, coarse before fine."""
    P = [(x * w[..., None], w)]
    for _ in range(n): X, W_ = P[-1]; P.append((cv2.pyrDown(X), cv2.pyrDown(W_))); P[-1] = (P[-1][0].reshape(*P[-1][1].shape, -1), P[-1][1])
    y = P[-1][0] / (P[-1][1][..., None] + 1e-6)
    for X, W_ in P[-2::-1]: u = cv2.resize(y, W_.shape[::-1], interpolation=cv2.INTER_LINEAR).reshape(X.shape); k = np.clip(W_ * 3., 0, 1)[..., None]; y = k * X / (W_[..., None] + 1e-6) + (1 - k) * u
    return y


def mend(d, c):
    """Two faces in exactly the same place come out black. Small black spots with hard edges take the colour around them."""
    x = d[c].astype("f4"); m = (x.max(-1) < 2e-4).astype("u1"); n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8); u = x.shape[1] / 1440; ok = np.zeros(n, bool); ok[1:] = (st[1:, 4] > 30 * u * u) & (st[1:, 4] < 6000 * u * u)
    if ok.any(): b = cv2.dilate(ok[lab].astype("u1"), np.ones((9, 9), np.uint8)) > 0; f = fill(x, (~b).astype("f4"), 6); x[b] = f[b]; d[c] = x
    return int(ok.sum())


def relight(d):
    """Without the living thing the sun falls where its shadow was. The clean photograph gets the light of the real one, so that no brighter room looks out from behind it."""
    b = d["rgb2"].astype("f4"); h, w = b.shape[:2]; a = cv2.resize(d["rgb"].astype("f4"), (w, h), interpolation=cv2.INTER_AREA); z = cv2.resize(d["z"], (w, h), interpolation=cv2.INTER_NEAREST); i = cv2.resize(d["idx"], (w, h), interpolation=cv2.INTER_NEAREST)
    away = cv2.erode((i < 25).astype("u1"), np.ones((9, 9), np.uint8)) > 0; k = (away & (np.abs(z / np.maximum(d["z2"], 1e-3) - 1) < .02)).astype("f4"); e = .004; R = np.clip(np.log((a + e) / (b + e)), -3.5, 1.); R = np.stack([cv2.medianBlur(R[..., c], 5) for c in range(3)], -1); q = 4; kk = cv2.resize(k, (w // q, h // q), interpolation=cv2.INTER_AREA); Rq = cv2.resize(R * k[..., None], (w // q, h // q), interpolation=cv2.INTER_AREA) / (kk[..., None] + 1e-6); up = lambda x: cv2.resize(x, (w, h), interpolation=cv2.INTER_LINEAR)
    g = up(cv2.GaussianBlur(fill(Rq, kk), (0, 0), 1.2)); o = (b + e) * np.exp(g) - e; L = lambda x: np.log(np.maximum(x @ np.array((.25, .65, .10), "f4"), 1e-3)); T = up(cv2.resize(fill((cv2.resize(L(a) * k, (w // q, h // q), interpolation=cv2.INTER_AREA) / (kk + 1e-6))[..., None], kk), (w // q, h // q))); hid = 1 - cv2.GaussianBlur(k, (0, 0), 2.); l = L(np.maximum(o, 0)); o = np.maximum(o, 0) * np.exp((np.clip(l, T - .7, T + .28) - l) * hid)[..., None]; d["rgb2"] = o


def matte(rgb, z, ids, rgb2):
    """Hair, threads and antlers are finer than a pixel, and the distance picture gives half of them to the wall behind. Whatever near a living thing does not look like the clean photograph belongs to the thing."""
    h, w = z.shape; m = ids >= 30
    if not m.any(): return z, ids
    c2 = rgb2.astype("f4"); K = np.ones((5, 5), np.uint8); lo = cv2.resize(cv2.erode(c2, K), (w, h)); hi = cv2.resize(cv2.dilate(c2, K), (w, h)); odd = ((rgb > hi * 1.12 + .010) | (rgb < lo * .88 - .010)).any(-1)
    dist, lab = cv2.distanceTransformWithLabels((~m).astype("u1"), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); y, x = np.nonzero(m); at = np.zeros(lab.max() + 1, "i8"); at[lab[y, x]] = y * w + x; near = at[lab]; zn = z.ravel()[near]; take = odd & ~m & (dist < .022 * w) & (z > zn * 1.02); _, cc = cv2.connectedComponents((take | m).astype("u1"), connectivity=8); ok = np.zeros(cc.max() + 1, bool); ok[np.unique(cc[m])] = True; take &= ok[cc]          # a hair grows from somebody
    return np.where(take, zn, z).astype("f4"), np.where(take, ids.ravel()[near], ids).astype("u1")


def behind(c4, z, ids, still=4, big=8):
    """What the photograph hides, a quarter of the size: small things that move are taken out and the hole is healed from its rim inwards; under the edges of everything else the far side is carried in a little way."""
    d = 1. / np.maximum(z, 1e-3); K = np.ones((3, 3), np.uint8); mv = ids >= 30; n_ = np.bincount(ids.ravel(), minlength=256); small = mv & (n_[ids] < .02 * ids.size); dm = np.where(cv2.dilate(mv.astype("u1"), K) > 0, d, cv2.medianBlur(d.astype("f4"), 5)); up = cv2.dilate(dm, np.ones((5, 5), np.uint8)); q = np.s_[1::4, 1::4]
    B = dm[q].astype("f4").copy(); C = c4[q].astype("f4").copy(); todo = cv2.dilate(small.astype("u1"), np.ones((7, 7), np.uint8))[q] > 0; mv = mv[q]; rim = up - dm > np.maximum(.012, .10 * dm); todo |= (rim & (cv2.blur(rim.astype("f4"), (21, 21)) < .6))[q]; nb = [(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]
    for it in range(60):
        lo = cv2.erode(np.where(todo, 1e9, B).astype("f4"), K); e = np.maximum(.010, .08 * B); m = (todo & (lo < 1e8)) | (~todo & (B - lo > e) & (it < np.where(mv, big, still)))
        if not m.any(): break
        y, x = np.nonzero(m); s = np.zeros((len(y), 4), "f4"); w = np.zeros((len(y), 1), "f4"); l_ = lo[m]; e_ = np.maximum(.010, .08 * l_) * .5
        for a, b in nb: yy = np.clip(y + a, 0, B.shape[0] - 1); xx = np.clip(x + b, 0, B.shape[1] - 1); g = ((B[yy, xx] - l_ < e_) & ~todo[yy, xx])[:, None]; s += C[yy, xx] * g; w += g
        ok = w[:, 0] > 0; y, x = y[ok], x[ok]; C[y, x] = s[ok] / w[ok]; B[y, x] = l_[ok]; todo[y, x] = False
    return B, C


def shutter_up(d, c, z):
    """A room without windows has no sky: where a crack between two boards looks out of the set there is only a dark board further in."""
    m = d[z] > 3000.
    if not m.any(): return
    q = np.where(m, 0., 1. / np.maximum(d[z], 1e-3)).astype("f4"); w = (~m).astype("f4"); k = max(9, d[z].shape[1] // 14 | 1); x = d[c].astype("f4"); n = cv2.blur(w, (k, k)) + 1e-6; far = cv2.blur(q, (k, k)) / n * .94; col = cv2.blur(x * w[..., None], (k, k)) / n[..., None]; y = np.arange(m.shape[0])[:, None]; g = .16 + .05 * np.sin(y * .9 * 1440 / d[z].shape[1]) * np.sin(y * .23)
    x[m] = (col * g[..., None])[m]; d[c] = x; d[z] = np.where(m, 1. / np.maximum(far, 1e-3), d[z]).astype("f4")


class Plate:
    def __init__(s, f, p, ev, tint, dark=False, mended=False):
        d = dict(np.load(p)); c = f.c; [shutter_up(d, *q) for q in ((("rgb", "z"), ("rgb2", "z2")) if dark else ()) if q[1] in d]; mended and [mend(d, q) for q in ("rgb", "rgb2") if q in d]; "z2" in d and relight(d); d["z"], d["idx"] = matte(d["rgb"].astype("f4"), d["z"], d["idx"], d["rgb2"]) if "z2" in d else (d["z"], d["idx"]); dc, _ = calm(d["z"], d["idx"]); zc = 1. / dc; rgb = np.minimum(d["rgb"].astype("f4") * 2 ** ev * np.array(tint, "f4"), 200.); h, w = rgb.shape[:2]; s.size = (w, h); s.tan = (float(d["tan"]) * w / h, float(d["tan"])); s.C = d["C"]; s.at = float(d["at"]); s.tex = c.texture((w, h), 4, np.dstack([rgb, d["hole"].astype("f4") / 255]).astype("f2").tobytes(), dtype="f2"); s.tex.repeat_x = s.tex.repeat_y = False; ix = d["idx"]; dz = dc; up = cv2.dilate(dz, np.ones((3, 3), np.uint8)); y, x = np.nonzero(up > dz * 1.02); ix = ix.copy(); src_ = ix.copy()
        for a_ in (-1, 0, 1):
            for b_ in (-1, 0, 1): yy = np.clip(y + a_, 0, h - 1); xx = np.clip(x + b_, 0, w - 1); g_ = dz[yy, xx] == up[y, x]; ix[y[g_], x[g_]] = src_[yy[g_], xx[g_]]                       # the rim of a thing belongs to the thing
        s.id = c.texture((w, h), 1, ix.tobytes(), alignment=1); s.id.filter = (moderngl.NEAREST,) * 2; s.id.repeat_x = s.id.repeat_y = False; V, T, Vr, R = unfold(zc); c4 = np.dstack([rgb, d["hole"].astype("f4") / 255]); s.va2 = None; s.more = []; z_, i_, q_ = zc, d["idx"], 1
        if "z2" in d:                                              # a clean photograph, without the things that move, stands behind this one
            z_ = 1. / calm(d["z2"])[0]; hh, ww = z_.shape; q_ = w / ww; c4 = np.dstack([np.minimum(d["rgb2"].astype("f4") * 2 ** ev * np.array(tint, "f4"), 200.), d["hole2"].astype("f4") / 255]); i_ = np.zeros_like(z_, np.uint8); V2, T2, Vr, R = unfold(z_); V2[:, :2] *= (w / ww, h / hh); s.tex2 = c.texture((ww, hh), 4, c4.astype("f2").tobytes(), dtype="f2"); s.tex2.repeat_x = s.tex2.repeat_y = False; b2 = [c.buffer(V2.tobytes()), c.buffer(T2.tobytes())]; s.va2 = c.vertex_array(f.P["plate"], [(b2[0], "3f", "aP")], b2[1]); s.more = [s.tex2, s.va2, *b2]
        Bb, Cb = behind(c4, z_, i_); Vr[:, 2] = Bb[np.minimum((Vr[:, 1] / 4).astype(int), Bb.shape[0] - 1), np.minimum((Vr[:, 0] / 4).astype(int), Bb.shape[1] - 1)]; Vr[:, :2] *= (w / z_.shape[1], h / z_.shape[0]); s.bg = c.texture(Bb.shape[::-1], 4, Cb.astype("f2").tobytes(), dtype="f2"); s.bg.repeat_x = s.bg.repeat_y = False; s.n = len(T); s.own = [c.buffer(V.tobytes()), c.buffer(T.tobytes()), c.buffer(Vr.tobytes()), c.buffer(R.tobytes())]; s.va = c.vertex_array(f.P["plate"], [(s.own[0], "3f", "aP")], s.own[1]); s.vr = c.vertex_array(f.P["plate"], [(s.own[2], "3f", "aP")], s.own[3])
    def free(s): [q.release() for q in (s.va, s.vr, s.tex, s.id, s.bg, *s.own, *s.more)]


class Flight:
    def __init__(s, r, W, H, where="plates"):
        s.r = r; s.W, s.H = W, H; s.asp = W / H; c = s.c = moderngl.create_standalone_context(backend="egl", require=430); s.where = where; full = src("full.vert"); s.P = dict(plate=c.program(vertex_shader=src("plate.vert"), fragment_shader=src("plate.frag")), mote=c.program(vertex_shader=src("mote.vert"), fragment_shader=src("mote.frag"))); [s.P.__setitem__(n, c.program(vertex_shader=full, fragment_shader=src(n + ".frag"))) for n in ("merge", "lens", "down", "up", "print")]
        s.q = {n: c.vertex_array(s.P[n], []) for n in ("merge", "lens", "down", "up", "print")}; s.mv = c.vertex_array(s.P["mote"], []); tx = lambda w=W, h=H, n=4, t="f2": s.t(w, h, n, t)
        s.pl = [[s.fb(2, True) for _ in range(2)] for _ in range(3)]; s.mg = [s.fb(2) for _ in range(3)]; s.ac = c.framebuffer([s.t(W, H, 4, "f4")]); s.glow = []; w, h = W, H
        for _ in range(7): w, h = max(2, w // 2), max(2, h // 2); s.glow.append((c.framebuffer([s.t(w, h)]), c.framebuffer([s.t(w, h)])))
        s.out = c.framebuffer([s.t(W, H, 4, "f1")]); s.have = {}
    def t(s, w, h, n=4, t="f2"): x = s.c.texture((w, h), n, dtype=t); x.repeat_x = x.repeat_y = False; return x
    def fb(s, n, depth=False): return s.c.framebuffer([s.t(s.W, s.H, 4, "f2") if i == 0 else s.t(s.W, s.H, 4, "f4") for i in range(n)], s.c.depth_renderbuffer((s.W, s.H)) if depth else None)
    def set(s, p, **k):
        for a, v in k.items():
            if a in p: p[a].value = v if not isinstance(v, np.ndarray) else tuple(map(float, v.ravel()))
    @staticmethod
    def mat(C): return tuple(float(x) for x in np.asarray(C).T.ravel())
    def plate(s, i, j):
        k = (i, j)
        if k not in s.have: L = s.r.L[i]; s.have[k] = Plate(s, f"{B}/{s.where}/{L.id:02d}/{j:02d}.npz", L.d.get("ev", 0.), L.d.get("tint", (1, 1, 1)), L.d.get("shut", False), L.d.get("mend", False))
        s.have[k].seen = s.now; return s.have[k]
    def tidy(s): [s.have.pop(k).free() for k in [k for k, p in s.have.items() if p.seen < s.now - 2]]
    def stops(s, i):
        L = s.r.L[i]
        if not hasattr(L, "st"): L.st = json.load(open(f"{B}/{s.where}/{L.id:02d}/stops.json"))
        return L.st
    def room(s, n, i, z, C, C2, lens, jit, t, k_in, scale):
        """Draw room i as slot n, with slot n+1 already waiting behind its way in."""
        L = s.r.L[i]; st = s.stops(i); j = int(np.clip(np.searchsorted(st, z, side="right") - 1, 0, len(st) - 1)); two = j + 1 < len(st) and z > st[0]; u = 0. if not two else np.clip((z - st[j]) / (st[j + 1] - st[j]), 0, 1); u = u * u * (3 - 2 * u); P = s.P["plate"]; lv = L.d.get("live", [1.2, .006, .010]); gr = L.d.get("stir", []); lt = (t - s.r.t0[i] + s.r.dur / 2) % s.r.dur - s.r.dur / 2
        for nm, g_ in (("uGa", lambda e: (e["lo"], e["hi"], e["f"], 0.)), ("uGv", lambda e: (*e["v"], 0.)), ("uGm", lambda e: (*e["amp"], 0.)), ("uGk", lambda e: (*e["k"], 0.))): P[nm].value = [tuple(map(float, g_(e))) for e in gr] + [(0.,) * 4] * (8 - len(gr))
        s.set(P, uNst=len(gr), uLt=float(lt), uStill=(*[float(q) for q in L.X[:3, 3]], float(L.aX)))
        fl = s.flick(L, t)
        for a, jj in enumerate((j, j + 1) if two else (j,)):
            p = s.plate(i, jj); f = s.pl[n][a]; f.use(); f.clear(0, 0, 0, 0, depth=1.); s.c.enable(moderngl.DEPTH_TEST); p.tex.use(0); p.id.use(1); s.set(P, uC=s.mat(p.C), uTan=p.tan, uSize=tuple(map(float, p.size)), uV=s.mat(C), uV2=s.mat(C2), uLens=lens, uJit=jit, uTex=0, uId=1, uTime=t, uGain=fl, uLive=(*lv, 0.), uBack=0., uReal=1.); p.va.render(); s.set(P, uNst=0); p.va2 and (p.tex2.use(0), s.set(P, uBack=.004, uReal=.03), p.va2.render()); p.bg.use(0); s.set(P, uBack=.02, uReal=.004, uNst=0); p.vr.render(); s.set(P, uNst=len(gr))
        s.c.disable(moderngl.DEPTH_TEST); M = s.P["merge"]; m = s.mg[n]; m.use(); a, b = s.pl[n]; b = b if two else a; [x.use(q) for q, x in enumerate((*a.color_attachments, *b.color_attachments, *s.mg[min(n + 1, 2)].color_attachments))]
        q = C[:, :3].T @ (L.X[:3, 3] - C[:, 3]); d = max(-q[2], 1e-4); hc = (q[0] / d / lens[0], q[1] / d / lens[1]); hs = (L.aX / d / lens[0], L.b / d / lens[1]); near = float(np.clip((hs[0] - .30) / .75, 0, 1)); near = near * near * (3 - 2 * near); sh = L.d.get("shafts", []); fg = L.d.get("fog", [(.2, .3, .4), 0.]); ms = L.d.get("mist", [0., 1., 1., 0.])
        for nm, g_ in (("uSo", lambda e: e["o"]), ("uSu", lambda e: e["u"]), ("uSv", lambda e: e["v"]), ("uSd", lambda e: e["d"]), ("uSc", lambda e: [*e["c"], e["k"] * fl])): M[nm].value = [tuple(map(float, g_(e))) for e in sh] + [(0.,) * (4 if nm == "uSc" else 3)] * (8 - len(sh))
        s.set(M, uC0=0, uA0=1, uC1=2, uA1=3, uInC=4, uInA=5, uMix=float(u), uIn=1. if k_in else 0., uInScale=float(scale), uNear=near, uTime=t, uAirK=1. - near, uV=s.mat(C), uLens=lens, uJit=jit, uFog=(*[float(x) for x in fg[0]], float(fg[1])), uMist=tuple(map(float, ms)), uSkin=int(L.d.get("skin", 0)), uNs=len(sh), uHole=(*map(float, hc), *map(float, hs)), uHoleC=(float(d), 0., 0.)); s.q["merge"].render(vertices=3); return hs
    def flick(s, L, t):
        k = L.d.get("flicker", 0.); return 1. if not k else 1. + k * (.5 * math.sin(t * 37.) * math.sin(t * 13.7) + .5 * math.sin(t * 91.3 + 2 * math.sin(t * 7.)) * (math.sin(t * 2.3) > .3))
    def sway(s, C, t, sg, p):
        """A hand holds the camera; it is steadier when it hurries, and it is shaken a little when it lands."""
        k = 1 / (1 + .5 * p); a = np.array([math.sin(t * 1.31 + 1) + .5 * math.sin(t * 2.9), math.sin(t * 1.07 + 4) + .5 * math.sin(t * 3.3 + 2), .6 * math.sin(t * .83)]) * .0075 * k; m_ = int(np.searchsorted(s.r.t0, t % s.r.dur, side="right") - 1); u = t % s.r.dur - s.r.t0[m_]; hit = 0. if s.r.L[m_].id in (1, 16) else math.exp(-u / .17) * (1 - math.exp(-u / .02)) * (.55 if s.r.L[m_].id == 15 else 1.); a = a + hit * np.array([.010 * math.sin(u * 71 + m_), .008 * math.sin(u * 57 + 2 * m_), .013 * math.sin(u * 46 + 3 * m_)]); o = np.array([math.sin(t * .9), .8 * math.sin(t * 1.3 + 2), 0.]) * .012 * k * sg; cx, sx, cy, sy, cz, sz = *[f(a[0]) for f in (math.cos, math.sin)], *[f(a[1]) for f in (math.cos, math.sin)], *[f(a[2]) for f in (math.cos, math.sin)]; R = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]); return np.c_[C[:, :3] @ R, C[:, 3] + C[:, :3] @ o]
    def cams(s, t):
        r = s.r; i, z, p = r.where(t); L = r.L[i]; C = L.pose(z); x = float(np.interp(z, L.z, L.at)); near = min(z / .8, (L.T - z) / .8, 1.); C = s.sway(C, t, float(L.sigma(x)) * .3 * max(near, 0.), p); out = [(i, z, C, 1.)]; k = 1.; j = i
        for _ in range(3): a, R, o = r.sim[j]; Lj = r.L[j]; C = np.c_[R @ C[:, :3], a * R @ C[:, 3] + o]; k /= a; j = (j + 1) % r.n; N = r.L[j]; dz = float(N.E[:3, 2] @ (C[:, 3] - N.E[:3, 3])) / N.aE; out.append((j, -max(dz, 0.), C, k))
        if r.n > 1 and z > L.end() + .30: out = [(i_, z_, C_, k_ / out[1][3]) for i_, z_, C_, k_ in out[1:]]                # nothing of this room is left in the picture: stand in the next one
        return out[:3], L.wide(z), p
    def focus(s, V, q=0):
        """Where the lens is sharp and how wide it is open, in metres of room q. The focus is pulled to the next room while the camera goes through."""
        i, z, C, k = V[q]; L = s.r.L[i]; X = L.X[:3, 3]; fd = max(float(np.linalg.norm(X - C[:, 3])), L.aX * .6); foc = L.d.get("focus"); fd = fd if foc is None else fd + (foc - fd) * float(np.clip(1 - z / (.5 * L.T), 0, 1)) ** 1.5; ap = L.d.get("bokeh", .0048) * min(fd, 3.); w = float(np.clip((z - L.end() + .9) / .9, 0, 1)); w = w * w * (3 - 2 * w)
        if w > 0 and q + 1 < len(V): f1, a1 = s.focus(V, q + 1); kr = V[q + 1][3] / k; fd = fd ** (1 - w) * (f1 * kr) ** w; ap = ap ** (1 - w) * (a1 * kr) ** w
        return fd, ap
    def frame(s, t, shutter=.55, warps=None, taps=18):
        s.now = getattr(s, "now", 0) + 1; dt = shutter / route.FPS; A, wide, p = s.cams(t); B_, wide2, _ = s.cams(t + dt); same = A[0][0] == B_[0][0]; e = p * dt; S = warps or int(np.clip(round(3 + e * 44 * (s.H / 1920) ** .7), 4, 20)); s.ac.use(); s.ac.clear(0, 0, 0, 0); rng = np.random.default_rng(int(t * 1000)); jit = [((a + .5) / S, ((a * .618) % 1.), ((a * .7548 + .3) % 1.)) for a in range(S)]
        for a, jx, jy in jit:
            t0 = t + dt * a; t1 = t0 + dt / S; V, w0, pc = s.cams(t0); V2, w1, _ = s.cams(t1); kick = 1.; lens = (w0 * s.asp, w0); jt = ((jx - .5) * 2.2 / s.W, (jy - .5) * 2.2 / s.H)
            if V2[0][0] != V[0][0]: V2 = [V2[0] and (V[q][0], V[q][1], V[q][2], 1.) for q in range(3)]
            on = [True]; 
            for q in (0, 1): L = s.r.L[V[q][0]]; X = L.X[:3, 3]; C = V[q][2]; f = C[:, :3].T @ (X - C[:, 3]); d = max(-f[2], 1e-6); on.append(on[-1] and s.r.n > 1 and L.aX / d / lens[1] * s.H * .5 > (4. if q == 0 else 40.) and abs(f[0] / d) < lens[0] + L.aX / d and abs(f[1] / d) < lens[1] + L.b / d)
            for q in (2, 1, 0):
                if on[q]: i, z, C, k = V[q]; s.room(q, i, z, C, V2[q][2], lens, jt, t0, q < 2 and on[q + 1], V[q + 1][3] / k if q < 2 else 1.)
            Q = s.P["lens"]; fd, ap = s.focus(V); s.ac.use(); s.c.enable(moderngl.BLEND); s.c.blend_func = moderngl.ONE, moderngl.ONE; [x_.use(q) for q, x_ in enumerate(s.mg[0].color_attachments)]; s.set(Q, uC=0, uA=1, uSmear=1., uAp=float(ap), uFocus=fd, uSeed=float(a + (t * 7.3) % 5), uAsp=s.asp, uN=taps); s.q["lens"].render(vertices=3); s.c.disable(moderngl.BLEND)
        s.motes(V, A, B_ if same else None, t, dt, (wide * s.asp, wide), S); return s.finish(t, p, S)
    def motes(s, V, A, B_, t, dt, lens, S):
        """Everything that floats, falls or burns, in the room and in the room beyond."""
        M = s.P["mote"]; s.ac.use(); s.c.enable(moderngl.BLEND); s.c.blend_func = moderngl.ONE, moderngl.ONE; C_, A_ = s.mg[0].color_attachments; C_.use(0); A_.use(1)
        for q in (0, 1):
            i = A[q][0]; L = s.r.L[i]; k = A[q][3]; C0 = A[q][2]; C1 = B_[q][2] if B_ is not None else C0
            for m in L.d.get("motes", []):
                s.set(M, uC=0, uA=1, uV=s.mat(C0), uV2=s.mat(C1), uLens=lens, uTime=t, uDt=dt, uSize=m["r"], uAsp=s.asp, uLay=float(q), uBox=tuple(map(float, m["box"])), uVel=tuple(map(float, m["v"])), uCol=(*[float(x) for x in m["c"]], float(m["k"]) * S), uKind=int(m.get("kind", 0)), uRes=(float(s.W), float(s.H)), uScale=float(k)); s.mv.render(vertices=6 * int(m["n"]))
        s.c.disable(moderngl.BLEND)
    def finish(s, t, p, S):
        D = s.P["down"]; U = s.P["up"]; src_ = s.ac.color_attachments[0]; w, h = s.W, s.H; s.gain = getattr(s, "gain", None) or s.c.framebuffer([s.t(s.W, s.H)]); s.P["norm"] = s.P.get("norm") or s.c.program(vertex_shader=src("full.vert"), fragment_shader="#version 430\nin vec2 vUV; uniform sampler2D uT; uniform float uK; out vec4 oC; void main(){ oC=vec4(min(texture(uT,vUV).rgb*uK,vec3(400.)),1.); }"); s.q.setdefault("norm", s.c.vertex_array(s.P["norm"], [])); s.gain.use(); src_.use(0); s.set(s.P["norm"], uT=0, uK=1. / S); s.q["norm"].render(vertices=3); src_ = s.gain.color_attachments[0]; base = src_
        for n, (a, b) in enumerate(s.glow): a.use(); base.use(0); s.set(D, uT=0, uPx=(1. / w, 1. / h), uFirst=1. if n == 0 else 0.); s.q["down"].render(vertices=3); base = a.color_attachments[0]; w, h = a.size
        up = s.glow[-1][0].color_attachments[0]
        for n in range(len(s.glow) - 2, -1, -1): a, b = s.glow[n]; b.use(); up.use(0); a.color_attachments[0].use(1); s.set(U, uT=0, uB=1, uPx=(1. / up.width, 1. / up.height), uK=.92); s.q["up"].render(vertices=3); up = b.color_attachments[0]
        i, z, _ = s.r.where(t); m_ = int(np.searchsorted(s.r.t0, t % s.r.dur, side="right") - 1); u = t % s.r.dur - s.r.t0[m_]; hit = math.exp(-u / .09) if p > 3 else 0.; g = [s.r.L[i].d.get("grade", {}), {}][0]; rush = float(np.clip((p - .8) / 9, 0, 1)); s.out.use(); src_.use(0); up.use(1); s.set(s.P["print"], uT=0, uG=1, uRush=rush, uSeed=float((t * s.r.n * 3.7) % 9.1), uFlash=.35 * hit + .15 * rush, uAsp=s.asp, uGrain=.024, uFade=1., uLift=tuple(g.get("lift", (.004, .006, .010))), uGainC=tuple(g.get("gain", (1., 1., 1.))), uRes=(float(s.W), float(s.H))); s.q["print"].render(vertices=3); s.tidy(); return np.frombuffer(s.out.read(components=3), np.uint8).reshape(s.H, s.W, 3)[::-1]


if __name__ == "__main__":
    W, H = map(int, arg("--size", "540x960", str).split("x")); r = route.Route(ids=arg("--rooms", None, lambda x: [int(q) for q in x.split(",")])); f = Flight(r, W, H, arg("--set", "plates", str)); m = sys.argv[1]
    if m == "at":
        ims = []; 
        for t in map(float, sys.argv[2].split(",")): t1 = time.time(); ims.append(f.frame(t)); print(f"{t:.2f}s {time.time() - t1:.2f}s", end="  ")
        cv2.imwrite(sys.argv[3], np.hstack(ims)[..., ::-1]); print(f"of {r.dur}")
    else:
        a, b = arg("--from", 0.), arg("--to", r.dur); n0, n1 = round(a * route.FPS), round(b * route.FPS); out = sys.argv[2]; x = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(route.FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", str(arg("--crf", 14, int)), "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE); t1 = time.time()
        for n in range(n0, n1): x.stdin.write(f.frame(n / route.FPS, warps=arg("--warps", None, int), taps=arg("--taps", 18, int)).tobytes())
        x.stdin.close(); x.wait(); print(f"{n1 - n0} frames, {(time.time() - t1) / max(1, n1 - n0):.2f}s each -> {out}")
