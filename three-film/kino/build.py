"""Set construction: a small procedural carpentry kit.

Vertex layout: pos3 nrm3 uv2 col3 mat4(id, roughness, metal, extra) = 15 floats.
Material ids live in glsl.STATIC_FS (0 plain, 1 asphalt, 2 concrete, 3 timber, 4 tile, 5 facade,
6 emitter, 7 painted metal, 8 polished floor, 9 packaging, 10 earth, 11 road paint, 12 cloth).
"""
import numpy as np


def T(x=0, y=0, z=0): M = np.eye(4); M[:3, 3] = x, y, z; return M
def S(x, y=None, z=None): return np.diag([x, x if y is None else y, x if z is None else z, 1.])
def Rx(d): a = np.radians(d); M = np.eye(4); M[1:3, 1:3] = [[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]; return M
def Ry(d): a = np.radians(d); M = np.eye(4); M[0, 0] = M[2, 2] = np.cos(a); M[0, 2] = np.sin(a); M[2, 0] = -np.sin(a); return M
def Rz(d): a = np.radians(d); M = np.eye(4); M[0:2, 0:2] = [[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]; return M


class Mesh:
    def __init__(s): s.v, s.t, s.n, s.M = [], [], 0, np.eye(4)

    def add(s, P, N, UV, tri, col=(.5, .5, .5), mat=(0, .8, 0, 0), M=None):
        P, N, UV = np.asarray(P, float), np.asarray(N, float), np.asarray(UV, float); X = s.M if M is None else s.M @ M
        P = P @ X[:3, :3].T + X[:3, 3]; N = N @ np.linalg.inv(X[:3, :3]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; k = len(P)
        tri = np.asarray(tri, int); f = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]); bad = np.einsum('ij,ij->i', f, N[tri].sum(1)) < 0
        if bad.any(): tri = tri.copy(); tri[bad] = tri[bad][:, [0, 2, 1]]          # winding always agrees with the normals
        C = np.broadcast_to(np.asarray(col, float), (k, 3)); A = np.broadcast_to(np.asarray(mat, float), (k, 4)); s.v.append(np.concatenate([P, N, UV, C, A], 1).astype('f4')); s.t.append(np.asarray(tri, int) + s.n); s.n += k; return s

    def done(s): return np.concatenate(s.v), np.concatenate(s.t).astype('i4')

    # -- primitives
    def quad(s, a, b, c, d, col=(.5,) * 3, mat=(0, .8, 0, 0), uv=None, M=None):
        a, b, c, d = [np.asarray(p, float) for p in (a, b, c, d)]; n = np.cross(b - a, d - a); n /= np.linalg.norm(n) + 1e-12; w, h = np.linalg.norm(b - a), np.linalg.norm(d - a)
        uv = uv or ((0, 0), (w, 0), (w, h), (0, h)); return s.add([a, b, c, d], [n] * 4, uv, [[0, 1, 2], [0, 2, 3]], col, mat, M)

    def box(s, c, size, col=(.5,) * 3, mat=(0, .8, 0, 0), M=None, bevel=0., wood=False, faces='xXyYzZ'):
        """Chamfered box. wood=True lays uv.x along the longest axis (timber grain)."""
        c, h = np.asarray(c, float), np.asarray(size, float) / 2; b = min(bevel, h.min() * .9); L = int(np.argmax(h)); P, N, U, F = [], [], [], []; n = 0
        ax = {'x': (0, -1), 'X': (0, 1), 'y': (1, -1), 'Y': (1, 1), 'z': (2, -1), 'Z': (2, 1)}
        for f in faces:
            a, sg = ax[f]; o = [i for i in range(3) if i != a]; u, v = (o[0], o[1])
            if wood and v == L: u, v = v, u
            nn = np.zeros(3); nn[a] = sg; q = []
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p = np.zeros(3); p[a] = sg * h[a]; p[u] = su * (h[u] - b); p[v] = sv * (h[v] - b); q.append(p)
            if np.dot(np.cross(q[1] - q[0], q[3] - q[0]), nn) < 0: q = [q[0], q[3], q[2], q[1]]
            P += q; N += [nn] * 4; U += [(p[u] + h[u] + a * .37, p[v] + h[v] + (sg + 1) * .11) for p in q]; F += [[n, n + 1, n + 2], [n, n + 2, n + 3]]; n += 4
        if b > 0:
            for a in range(3):  # edges parallel to axis a
                u, v = [i for i in range(3) if i != a]
                for su in (-1, 1):
                    for sv in (-1, 1):
                        n1, n2 = np.zeros(3), np.zeros(3); n1[u] = su; n2[v] = sv; q = []; nn = []
                        for sa, w in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
                            p = np.zeros(3); p[a] = sa * (h[a] - b); p[u] = su * (h[u] if w == 0 else h[u] - b); p[v] = sv * (h[v] - b if w == 0 else h[v]); q.append(p); nn.append(n1 if w == 0 else n2)
                        if np.dot(np.cross(q[1] - q[0], q[3] - q[0]), n1 + n2) < 0: q = [q[0], q[3], q[2], q[1]]; nn = [nn[0], nn[3], nn[2], nn[1]]
                        P += q; N += nn; U += [(p[L] + h[L], p[u] + p[v]) for p in q]; F += [[n, n + 1, n + 2], [n, n + 2, n + 3]]; n += 4
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1):
                        g = np.array([sx, sy, sz]); q = [np.array([sx * h[0], sy * (h[1] - b), sz * (h[2] - b)]), np.array([sx * (h[0] - b), sy * h[1], sz * (h[2] - b)]), np.array([sx * (h[0] - b), sy * (h[1] - b), sz * h[2]])]; nn = [np.array([sx, 0, 0]), np.array([0, sy, 0]), np.array([0, 0, sz])]
                        if np.dot(np.cross(q[1] - q[0], q[2] - q[0]), g) < 0: q[1], q[2] = q[2], q[1]; nn[1], nn[2] = nn[2], nn[1]
                        P += q; N += nn; U += [(p[L] + h[L], p[0]) for p in q]; F += [[n, n + 1, n + 2]]; n += 3
        return s.add(np.array(P) + c, N, U, F, col, mat, M)

    def lathe(s, prof, col=(.5,) * 3, mat=(0, .5, 0, 0), seg=32, M=None, smooth=True):
        """prof: [(r, y)...] bottom to top, revolved about Y."""
        p = np.asarray(prof, float); a = np.linspace(0, 2 * np.pi, seg + 1); P, N, U, F = [], [], [], []; n = 0
        d = np.diff(p, axis=0); nr = np.stack([d[:, 1], -d[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-12
        for i in range(len(p) - 1):
            n0 = nr[i] if not smooth or i == 0 or nr[i] @ nr[i - 1] < .75 else nr[i] + nr[i - 1]; n1 = nr[i] if not smooth or i == len(p) - 2 or nr[i] @ nr[i + 1] < .75 else nr[i] + nr[i + 1]
            for (r, y), q in ((p[i], n0), (p[i + 1], n1)):
                P.append(np.stack([r * np.cos(a), np.full_like(a, y), r * np.sin(a)], 1)); N.append(np.stack([q[0] * np.cos(a), np.full_like(a, q[1]), q[0] * np.sin(a)], 1)); U.append(np.stack([a / (2 * np.pi), np.full_like(a, y)], 1))
            k = np.arange(seg); F.append(np.concatenate([np.stack([n + k, n + seg + 1 + k, n + seg + 2 + k], 1), np.stack([n + k, n + seg + 2 + k, n + k + 1], 1)])); n += 2 * (seg + 1)
        return s.add(np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(F), col, mat, M)

    def cyl(s, a, b, r, col=(.5,) * 3, mat=(0, .5, 0, 0), seg=16, r2=None, caps=True):
        a, b = np.asarray(a, float), np.asarray(b, float); h = np.linalg.norm(b - a); y = (b - a) / h; x = np.cross(y, [0, 0, 1.] if abs(y[2]) < .9 else [1., 0, 0]); x /= np.linalg.norm(x); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = x, y, np.cross(x, y), a
        r2 = r if r2 is None else r2; pr = ([(0, 0)] if caps else []) + [(r, 0), (r2, h)] + ([(0, h)] if caps else []); return s.lathe(pr, col, mat, seg, M)

    def tube(s, path, r, col=(.5,) * 3, mat=(0, .5, 0, 0), seg=8, M=None):
        p = np.asarray(path, float); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; u = np.cross(t[0], [0, 1., 0] if abs(t[0][1]) < .9 else [1., 0, 0]); P, N, U, F = [], [], [], []; a = np.linspace(0, 2 * np.pi, seg + 1)
        for i in range(len(p)):
            u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u) + 1e-12; w = np.cross(t[i], u); q = np.outer(np.cos(a), u) + np.outer(np.sin(a), w); P.append(p[i] + q * (r if np.isscalar(r) else r[i])); N.append(q); U.append(np.stack([a, np.full_like(a, i)], 1))
        k = np.arange(seg)
        for i in range(len(p) - 1): o = i * (seg + 1); F.append(np.concatenate([np.stack([o + k, o + k + 1, o + seg + 2 + k], 1), np.stack([o + k, o + seg + 2 + k, o + seg + 1 + k], 1)]))
        return s.add(np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(F), col, mat, M)

    def sphere(s, c, r, col=(.5,) * 3, mat=(0, .5, 0, 0), seg=20, sq=(1, 1, 1), M=None):
        a = np.linspace(-np.pi / 2, np.pi / 2, seg // 2 + 1); X = np.eye(4); X[:3, 3] = c; X[:3, :3] = np.diag(np.asarray(sq, float)); return s.lathe(np.stack([np.maximum(r * np.cos(a), 1e-5), r * np.sin(a)], 1), col, mat, seg, X if M is None else M @ X)

    def ground(s, x0, x1, z0, z1, n=(2, 2), y=0., col=(.5,) * 3, mat=(1, .8, 0, 0), h=None):
        X, Z = np.meshgrid(np.linspace(x0, x1, n[0]), np.linspace(z0, z1, n[1])); Y = np.full_like(X, y) if h is None else y + h(X, Z); P = np.stack([X, Y, Z], -1)
        if h is None: N = np.broadcast_to([0, 1., 0], P.shape)
        else: gx = np.gradient(P, axis=1); gz = np.gradient(P, axis=0); N = np.cross(gz, gx)
        i = np.arange(n[0] * n[1]).reshape(n[1], n[0]); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
        return s.add(P.reshape(-1, 3), np.array(N).reshape(-1, 3), np.stack([X, Z], -1).reshape(-1, 2), np.concatenate([np.stack([a, d, c], 1), np.stack([a, c, b], 1)]), col, mat)


def car(m, M=None, col=(.05, .06, .07), seed=0, lamps=False, van=False):
    """A sedan (or van) from lofted sections; length along +Z, ~4.6 m."""
    Z = np.array([-2.28, -2.20, -1.95, -1.35, -1.12, -.45, .25, .78, 1.05, 1.60, 2.05, 2.24, 2.30]); n = len(Z)
    low = np.array([.42, .30, .24, .22, .22, .22, .22, .22, .22, .23, .26, .34, .45])
    top = np.array([.72, .86, .92, .95, 1.30, 1.43, 1.42, 1.18, .96, .90, .82, .70, .58]) if not van else np.array([.8, 1.7, 1.86, 1.9, 1.92, 1.92, 1.92, 1.86, 1.55, 1.05, .95, .80, .62])
    wid = np.array([.74, .84, .89, .91, .91, .91, .91, .91, .91, .90, .87, .80, .70]); belt = np.minimum(top, .93 if not van else 1.05)
    ang = np.linspace(0, 1, 15); P = []
    for i in range(n):
        ring = []
        for sg in (1, -1):
            seq = [(0, low[i]), (wid[i] * .90, low[i]), (wid[i] * .985, low[i] + .10), (wid[i], .55 if belt[i] > .56 else (belt[i] + low[i]) / 2), (wid[i] * .965, belt[i] - .015), (wid[i] * (.80 if top[i] > belt[i] + .05 else .90), belt[i] * .35 + top[i] * .65), (wid[i] * (.70 if top[i] > belt[i] + .05 else .80), top[i] - .02), (0, top[i])]
            ring += [(sg * a, b) for a, b in (seq if sg == 1 else seq[::-1])]
        P.append([(x, y, Z[i]) for x, y in ring])
    P = np.array(P); k = P.shape[1]; F = []
    for i in range(n - 1):
        for j in range(k - 1): a, b, c, d = i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j; F += [[a, b, c], [a, c, d]]
    for e, o in ((0, 1), (n - 1, -1)): c0 = e * k; F += [[c0, c0 + j + 1, c0 + j] if o == 1 else [c0, c0 + j, c0 + j + 1] for j in range(1, k - 1)]
    V = P.reshape(-1, 3); F = np.array(F); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for c in range(3): np.add.at(N, F[:, c], f)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    if np.einsum('ij,ij->i', N, V - [0, .7, 0]).mean() < 0: N = -N
    m.add(V, N, V[:, [2, 1]], F, col, (7, .28, .35, 0), M)
    g = (.008, .010, .012); gm = (0, .06, 0, 0)  # glass
    if not van:
        for sg in (1, -1):
            m.quad((sg * .905, .95, -1.05), (sg * .905, .95, .92), (sg * .74, 1.35, .22), (sg * .74, 1.35, -.80), g, gm, M=M)
        m.quad((-.78, .97, 1.06), (.78, .97, 1.06), (.62, 1.38, .36), (-.62, 1.38, .36), g, gm, M=M); m.quad((-.76, .99, -1.36), (.76, .99, -1.36), (.62, 1.36, -.88), (-.62, 1.36, -.88), g, gm, M=M)
    for x in (-.80, .80):
        for z in (-1.38, 1.40):
            X = np.eye(4); X[:3, :3] = Rz(90)[:3, :3]; X[:3, 3] = x, .33, z; m.lathe([(0, -.11), (.20, -.11), (.21, -.10), (.31, -.11), (.335, -.07), (.335, .07), (.31, .11), (.21, .10), (.20, .11), (0, .11)], (.02, .02, .022), (0, .8, 0, 0), 24, X if M is None else M @ X)
    return m


def tower(m, x, z, w, d, floors, seed, sector=0, bay=3.2, fh=3.0, col=(.16, .17, .18), near=False, yaw=0., y0=0., roof=True):
    """Residential high-rise. uv = (bay index, floor index) so the facade shader can address single windows."""
    r = np.random.default_rng(seed); h = floors * fh; nb, nd = max(2, round(w / bay)), max(2, round(d / bay)); X = T(x, y0, z) @ Ry(yaw); hw, hd = w / 2, d / 2; sd = (seed * .6180339) % 1; c = (sd, (sector + .5) / 8, 0.)
    fac = (5, .85, 0, 0)
    for a, b, n, o in (((-hw, hd), (hw, hd), nb, 0), ((hw, -hd), (-hw, -hd), nb, 100), ((hw, hd), (hw, -hd), nd, 200), ((-hw, -hd), (-hw, hd), nd, 300)):
        m.quad((a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], h, b[1]), (a[0], h, a[1]), np.array(col) * 0 + c, fac, ((o, 0), (o + n, 0), (o + n, floors), (o, floors)), X)
    m.box((0, h + .5, 0), (w + .3, 1., d + .3), col, (0, .9, 0, 0), X)
    if roof:
        m.box((r.uniform(-.2, .2) * w, h + 2.6, r.uniform(-.2, .2) * d), (w * r.uniform(.2, .45), 4.2, d * r.uniform(.3, .6)), col, (0, .9, 0, 0), X)
        if r.random() < .6: m.cyl((hw * .3, h + 4, 0), (hw * .3, h + 4 + r.uniform(4, 12), 0), .10, col, seg=5) if yaw == 0 and x == 0 else m.box((hw * .3, h + 8, 0), (.18, 9, .18), col, (0, .9, 0, 0), X)
    if near:  # balconies, slabs, air-conditioners: silhouettes against the glow
        for f in range(floors):
            for k in range(nb):
                bx = -hw + (k + .5) * w / nb
                if (k + seed) % 3 != 1: m.box((bx, f * fh + .06, hd + .55), (w / nb * .92, .12, 1.1), col, (0, .9, 0, 0), X); m.box((bx, f * fh + .62, hd + 1.08), (w / nb * .92, 1.0, .05), np.array(col) * .8, (0, .9, 0, 0), X)
                elif r.random() < .6: m.box((bx + r.uniform(-.5, .5), f * fh + .5, hd + .2), (.85, .6, .35), (.30, .30, .29), (0, .7, 0, 0), X)
    return m
