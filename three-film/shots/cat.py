"""An orange cat, sitting. Lofted along a spine, so it breathes and turns its head."""
from .common import *

FUR, CREAM = np.array((.42, .165, .035)), np.array((.62, .46, .30))


def loft(m, P, rx, rz, col, seg=28, mat=(12, .95, 0, 0), stripe=0.):
    """Ellipses of half widths rx, rz strung along the curve P."""
    P = np.asarray(P, float); n = 26; u = np.linspace(0, len(P) - 1, n); f = lambda v: np.interp(u, range(len(P)), v); Q = np.stack([f(P[:, i]) for i in range(3)], 1); k = np.array([.25, .5, .25])
    for _ in range(3): Q[1:-1] = Q[:-2] * .25 + Q[1:-1] * .5 + Q[2:] * .25
    rx, rz = f(np.asarray(rx, float)), f(np.asarray(rz, float)); t = np.gradient(Q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); X = np.array([1., 0, 0]); a = np.linspace(0, 2 * np.pi, seg + 1); V, N, C = [], [], []
    for i in range(n):
        w = np.cross(X, t[i]); w /= np.linalg.norm(w); V.append(Q[i] + np.outer(np.cos(a) * rx[i], X) + np.outer(np.sin(a) * rz[i], w)); q = np.outer(np.cos(a) / max(rx[i], 1e-3), X) + np.outer(np.sin(a) / max(rz[i], 1e-3), w); N.append(q / np.linalg.norm(q, axis=1, keepdims=True))
        s = .5 + .5 * np.sin(i * 1.9 + .8 * np.cos(a * 2)); C.append(np.asarray(col) * (1 - stripe * (s ** 3))[:, None])
    V, N, C = np.concatenate(V), np.concatenate(N), np.concatenate(C); i = np.arange(n - 1)[:, None] * (seg + 1) + np.arange(seg); i = i.ravel(); F = np.concatenate([np.stack([i, i + 1, i + seg + 2], 1), np.stack([i, i + seg + 2, i + seg + 1], 1)]); m.add(V, N, np.stack([V[:, 0] * 4, V[:, 1] * 4], 1), F, C, mat); return m


def cat(K):
    """Faces +z, sits on y = 0, about 34 cm tall."""
    b = Mesh(); loft(b, [(0, .012, -.075), (0, .035, -.080), (0, .085, -.070), (0, .145, -.045), (0, .200, -.015), (0, .238, .012), (0, .262, .022)], [.05, .088, .094, .082, .062, .046, .036], [.05, .092, .098, .082, .060, .046, .036], FUR, stripe=.55)      # back, belly, neck
    loft(b, [(0, .060, .012), (0, .120, .030), (0, .175, .038), (0, .222, .034)], [.018, .040, .044, .030], [.012, .022, .026, .020], CREAM)                                                                                            # shirt front
    for sx in (-1, 1): loft(b, [(sx * .030, .178, .026), (sx * .031, .110, .046), (sx * .030, .045, .054), (sx * .030, .012, .058)], [.026, .021, .016, .017], [.030, .022, .017, .018], FUR, 16, stripe=.4); b.sphere((sx * .030, .013, .070), .019, CREAM, (12, .95, 0, 0), 14, (.95, .70, 1.25)); b.sphere((sx * .068, .062, -.036), .055, FUR * .92, (12, .95, 0, 0), 18, (.62, 1.05, 1.25)); b.sphere((sx * .074, .012, .012), .020, CREAM * .9, (12, .95, 0, 0), 12, (.9, .62, 1.7))
    K.add_set('catb', b.done()); h = Mesh(); fu = (12, .95, 0, 0); h.sphere((0, 0, 0), .058, FUR, fu, 30, (1.10, .90, .92)); h.sphere((0, .010, .030), .034, FUR * 1.05, fu, 20, (1.05, .75, .80)); e_ = Mesh(); pu = Mesh(); l = Mesh()
    for sx in (-1, 1):
        h.sphere((sx * .0125, -.0185, .0500), .0155, CREAM, fu, 18, (1.05, .85, .90)); h.sphere((sx * .034, -.016, .022), .026, FUR * 1.1, fu, 18, (1., .85, .9))       # muzzle, cheeks
        a, c, d, tip = np.array([sx * .012, .040, .010]), np.array([sx * .060, .010, .004]), np.array([sx * .036, .030, -.028]), np.array([sx * .057, .104, .004]); mid = (a + c) / 2 + [0, .012, .010]
        for p, q in ((a, mid), (mid, c), (c, d), (d, a)): h.quad(p, q, tip, tip, FUR * .80, fu); h.quad(q, p, tip, tip, FUR * .80, fu)
        h.quad(a * .85 + c * .15 + [0, .012, .009], a * .15 + c * .85 + [0, .010, .007], tip * [.97, .86, 1] + [0, 0, .007], tip * [.97, .86, 1] + [0, 0, .007], (.42, .20, .16), (12, .9, 0, 0))
        e_.sphere((sx * .0245, .0085, .0440), .0135, (.34, .40, .06), (0, .05, 0, 0), 22, (1., .94, .70)); pu.sphere((sx * .0250, .0085, .0508), .0062, (.004, .004, .004), (0, .04, 0, 0), 14, (.62, 1.30, .58)); l.sphere((sx * .0245, .0085, .0442), .0146, FUR * .85, fu, 18, (1.02, .96, .74))
        for i in range(4): e = np.array([sx * (.088 + .008 * i), -.024 + .011 * i, .060 - .007 * i]); h.tube([(sx * .020, -.016 + .003 * i, .060), e * [.6, 1, 1.05], e], .00042, (.70, .66, .60), (0, .5, 0, 0), 4)
        for i in range(3): h.tube([(sx * (.006 + .007 * i), .040 + .002 * (i == 0), .040 - .002 * i), (sx * (.007 + .009 * i), .051 - .003 * i, .022 - .003 * i), (sx * (.008 + .011 * i), .054 - .005 * i, .004 - .003 * i)], .0022, FUR * .34, fu, 6)                         # the M on the forehead
    h.sphere((0, -.0065, .0635), .0056, (.44, .13, .11), (0, .35, 0, 0), 12, (1.25, .8, .7)); K.add_set('cath', h.done()); K.add_set('cate', e_.done()); K.add_set('catp', pu.done())
    K.add_set('catlid', l.done())
    for i in range(6): t = Mesh(); f = i / 5.; tl = [(.05, .020, -.125), (.115, .022, -.105), (.150, .022, -.035), (.140, .022, .035), (.105, .024 + .020 * f, .080 + .010 * f), (.070 - .012 * f, .026 + .055 * f, .098 + .006 * f)]; loft(t, tl, [.022, .021, .020, .019, .018, .010], [.020, .020, .019, .018, .017, .010], FUR, 14, stripe=.6); K.add_set(f'tail{i}', t.done())


def draw(X, t, yaw=0., pitch=0., blink=0., flick=0., tint=(1., 1., 1.), shine=0.):
    """Props for one cat at transform X."""
    c = (*tint, 0.); N = X @ T(0, .294, .036) @ Ry(np.degrees(yaw)) @ Rx(np.degrees(pitch)) @ S(1.10); br = 1 + .012 * np.sin(t * 2.4)
    return [('catb', X @ S(br, 1, br), c), ('cath', N, c), (f'tail{int(np.clip(round(flick * 5), 0, 5))}', X, c)] + ([('catlid', N, c)] if blink > .5 else [('cate', N, (*np.array(tint) * 1.2, shine)), ('catp', N, (1., 1., 1., 0.))])
