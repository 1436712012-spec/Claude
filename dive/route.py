"""One road through all the rooms. Every way in is glued to the next room's threshold by a change of size, so the road never breaks.
Depth z counts how many e-folds of size the camera has gone through; the director only draws dz/dt."""
import numpy as np, json, os, glob
HERE = os.path.dirname(os.path.abspath(__file__)); BUILD = os.path.normpath(HERE + "/../build/dive")
BEAT = .5; FPS = 30
# id, beats it lasts, pace at the moment it fills the picture (e-folds a second), pace while one looks around, where one stops to look
CUE = [(1, 5, 6, .22, .35), (2, 5, 6, .20, .35), (3, 4, 6, .24, .40), (4, 4, 6, .22, .35), (5, 4, 6.5, .22, .35), (6, 4, 7, .28, .40), (7, 3, 7, .30, .40), (8, 3, 7.5, .30, .40), (9, 4, 8, .20, .30),
       (10, 2, 9, 1.0, .6), (11, 2, 9, 1.0, .6), (12, 1.5, 9.5, 1.0, .6), (13, 1.5, 10, 1.0, .6), (14, 1, 10, 1.0, .6), (15, 9, 11, .10, .25), (16, 6, 5, .20, .35)]


def q_of(R):
    from scipy.spatial.transform import Rotation; return Rotation.from_matrix(R).as_quat()
def R_of(q):
    from scipy.spatial.transform import Rotation; return Rotation.from_quat(q / np.linalg.norm(q)).as_matrix()
def look(o, at, roll=0., up=(0, 0, 1)):
    f = np.asarray(at, float) - o; f /= np.linalg.norm(f); r = np.cross(f, up); r /= np.linalg.norm(r); u = np.cross(r, f); c, s = np.cos(roll), np.sin(roll); return np.stack([c * r + s * u, -s * r + c * u, -f], 1)


class Layer:
    """entry: frame E and half width aE; exit: frame X and half width aX; between them, places the camera should pass: [x, y, z], [look x, y, z], roll."""
    def __init__(s, d):
        s.d = d; s.id = d["id"]; s.E = np.array(d["E"], float); s.X = np.array(d["X"], float); s.aE = d["aE"]; s.aX = d["aX"]; s.b = d.get("b", s.aX); s.lens = [d.get("lens", [.62, .30])[0], .92 - d.get("lens", [.62, .30])[0]]; s.keys()
        s.z, s.at = s.table()
        s.T = float(s.z[-1])
    def keys(s):
        P = [s.E[:3, 3]] + [np.array(m[0], float) for m in s.d.get("mid", [])] + [s.X[:3, 3]]; Q = [q_of(s.E[:3, :3])] + [q_of(look(np.array(m[0], float), m[1], m[2] if len(m) > 2 else 0.)) for m in s.d.get("mid", [])] + [q_of(s.X[:3, :3])]
        for i in range(1, len(Q)): Q[i] = Q[i] if Q[i] @ Q[i - 1] > 0 else -Q[i]
        P = np.array(P); Q = np.array(Q); d = np.linalg.norm(np.diff(P, axis=0), axis=1); u = np.r_[0, np.cumsum(d)]; TP = np.zeros_like(P); TQ = np.zeros_like(Q)
        TP[0] = -s.E[:3, 2]; TP[-1] = -s.X[:3, 2]
        for i in range(1, len(P) - 1): TP[i] = (P[i + 1] - P[i - 1]) / (u[i + 1] - u[i - 1]); TQ[i] = (Q[i + 1] - Q[i - 1]) / (u[i + 1] - u[i - 1])
        U = np.linspace(0, u[-1], 1601); s.pu = s.herm(u, P, TP, U); s.qu = s.herm(u, Q, TQ, U); s.S = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.pu, axis=0), axis=1))]; s.L = s.S[-1]
    @staticmethod
    def herm(u, P, T, x):
        i = np.clip(np.searchsorted(u, x, side="right") - 1, 0, len(u) - 2); h = (u[i + 1] - u[i])[:, None]; t = ((x - u[i]))[:, None] / h; return (2 * t ** 3 - 3 * t ** 2 + 1) * P[i] + (t ** 3 - 2 * t ** 2 + t) * h * T[i] + (-2 * t ** 3 + 3 * t ** 2) * P[i + 1] + (t ** 3 - t ** 2) * h * T[i + 1]
    def sigma(s, x): p = 3.; a = s.aE + .9 * np.maximum(x, 0); b = s.aX + 1.0 * np.maximum(s.L - x, 0); return (a ** -p + b ** -p) ** (-1 / p)
    def table(s): x = s.L * (1 - np.r_[1, np.geomspace(1, s.aX * .02 / s.L, 4000)[1:], 0]); m = .5 * (x[1:] + x[:-1]); return np.r_[0, np.cumsum(np.diff(x) / s.sigma(m))], x
    def pose(s, z):
        """Camera frame at depth z of this room; before the threshold it stands further back on the threshold's axis."""
        if z < 0: o = s.E[:3, 3] + s.E[:3, 2] * s.aE * -z; return np.c_[s.E[:3, :3], o]
        x = np.interp(z, s.z, s.at); o = np.array([np.interp(x, s.S, s.pu[:, i]) for i in range(3)]); q = np.array([np.interp(x, s.S, s.qu[:, i]) for i in range(4)]); return np.c_[R_of(q), o]
    def wide(s, z):
        """Half height of the picture at distance one: the lens opens near every threshold, like a held breath let go."""
        k = np.exp(-(max(z, 0) / .9) ** 2) + np.exp(-(max(s.T - z, 0) / .9) ** 2); return s.lens[0] + s.lens[1] * min(k, 1.)
    def end(s): """The depth from which nothing of this room is left in the picture."""; d = min(s.aX, s.b * .5625) / (.5625 * (s.lens[0] + s.lens[1])) * .92; return float(np.interp(s.L - d, s.at, s.z))


class Route:
    def __init__(s, ids=None, cue=None):
        have = {json.load(open(f))["id"]: json.load(open(f)) for f in sorted(glob.glob(BUILD + "/layers/*.json"))}; s.cue = [c for c in (cue or CUE) if c[0] in have and (ids is None or c[0] in ids)]; s.L = [Layer(have[c[0]]) for c in s.cue]; s.n = len(s.L); s.t0 = np.r_[0, np.cumsum([c[1] * BEAT for c in s.cue])]; s.dur = float(s.t0[-1]); s.tail = [L.T - L.end() for L in s.L]; s.seg = [s.solve(i) for i in range(s.n)]
        s.sim = [s.glue(s.L[i], s.L[(i + 1) % s.n]) for i in range(s.n)]
    @staticmethod
    def g(x): e = .35; return np.exp(-(np.sqrt(x * x + e * e) - e))
    def solve(s, i):
        """A beat falls when a room has just filled the picture. From there: brake, look, hold one's breath, fall."""
        D = s.cue[i][1] * BEAT; v0 = s.cue[i][2]; v1 = s.cue[(i + 1) % s.n][2]; r = s.cue[i][3]; t = np.linspace(0, D, int(D * 480) + 1); pre = s.tail[i - 1]; T = s.L[i].end() + pre; A = min(pre + s.cue[i][4], .6 * T); dt = t[1] - t[0]; area = lambda p: float(np.sum((p[1:] + p[:-1]) * .5) * dt)
        def width(f, goal):
            lo, hi = .004, 4.
            for _ in range(50): w = (lo * hi) ** .5; lo, hi = (w, hi) if area(f(w)) < goal else (lo, w)
            return w
        a = lambda w: (v0 - r) * s.g(t / w); w1 = width(a, A); p1 = a(w1); b = lambda w: (v1 - r) * s.g((D - t) / w); rest = T - area(p1) - r * D
        w2 = width(b, max(rest, .05)); p2 = b(w2); breath = -.7 * r * np.exp(-((t - (D - 3.6 * w2)) / (.8 * w2)) ** 2) if D > 1.6 else 0 * t; p = r + p1 + p2 + breath; p = np.maximum(p, .02); p *= T / area(p); return t, np.r_[0, np.cumsum((p[1:] + p[:-1]) * .5) * dt], p, w2
    @staticmethod
    def glue(a, b): k = b.aE / a.aX; R = b.E[:3, :3] @ a.X[:3, :3].T; return k, R, b.E[:3, 3] - k * R @ a.X[:3, 3]
    def where(s, t):
        t = t % s.dur; i = min(int(np.searchsorted(s.t0, t, side="right") - 1), s.n - 1); q, z, p, _ = s.seg[i]; u = t - s.t0[i]; z = float(np.interp(u, q, z)) - s.tail[i - 1]; p = float(np.interp(u, q, p)); return (i, z, p) if z >= 0 or s.n == 1 else ((i - 1) % s.n, s.L[i - 1].T + z, p)
    def views(s, t, deep=3):
        """The same camera, told in the measure of the room it is in and of the rooms inside that one: [(index, frame 3x4, metres here per metre there)]"""
        i, z, p = s.where(t); C = s.L[i].pose(z); out = [(i, C, 1.)]; k = 1.
        for j in range(deep): a, R, o = s.sim[i]; C = np.c_[R @ C[:, :3], a * R @ C[:, 3] + o]; k /= a; i = (i + 1) % s.n; out.append((i, C, k))
        return out, s.L[s.where(t)[0]].wide(z), p


def stops(L, step=.65):
    """Where the photographs of a room are taken: outside the threshold, on it, where one stands to look, then evenly in size until the next room fills the picture."""
    c = next(c for c in CUE if c[0] == L.id); e = L.end(); step = step if c[1] > 2 else .9; z = [-2.1, 0., c[4]]; n = max(1, int(np.ceil((e - c[4]) / step - .15))); return z + [float(x) for x in np.linspace(c[4], e, n + 1)[1:]]
if __name__ == "__main__":
    r = Route()
    for i, L in enumerate(r.L): print(f"{L.id:2d}  from {r.t0[i]:5.1f}s  {r.cue[i][1] * BEAT:.1f}s  length {L.L:5.2f} m  depth {L.T:.2f}  ends {L.end():.2f}  rush {r.seg[i][3]:.2f}  slowest {r.seg[i][2].min():.2f}")
    print("total", r.dur, "s", int(r.dur * FPS), "frames; e-folds", round(sum(L.T for L in r.L), 1))
