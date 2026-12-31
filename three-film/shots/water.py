"""Still water. Every surface in the flat carries the window: 三."""
from .common import *

MOON = np.array((.50, .74, 1.14))


def disc(m, x, y, z, R, depth=.2, seed=.5, col=(.10, .13, .15), sx=1., sz=1., n=48, own=True):
    a = np.linspace(0, 2 * np.pi, n + 1)[:-1]; ring = lambda k: np.stack([np.cos(a) * R * k * sx, np.zeros(n), np.sin(a) * R * k * sz], 1); V = np.concatenate([[[0, 0, 0]], ring(.5), ring(1.)]); i = np.arange(n); j = (i + 1) % n
    F = np.concatenate([np.stack([i * 0, 1 + j, 1 + i], 1), np.stack([1 + i, 1 + j, 1 + n + j], 1), np.stack([1 + i, 1 + n + j, 1 + n + i], 1)]); m.add(V + [x, y, z], np.tile([0, 1., 0], (len(V), 1)), V[:, [0, 2]], F, col, (13, .03, (np.floor(R * min(sx, sz) * 1000) if own else 0) + min(depth, .95), seed)); return m


def slits_at(z, flip=True, env=(.010, .016, .026), power=9., cy=1.565, sc=1.):
    P = slitP(color=tuple(MOON), power=power, z=z); q = [list(P[7 + i]) for i in range(3)]
    if flip: a, b = q[0][2], q[2][2]; q[0][2], q[2][2] = b, a       # the mirrored sign must still read as 三
    for i in range(3): P[7 + i] = [q[i][0] * sc, cy + (q[i][1] - 1.565) * sc, q[i][2] * sc, q[i][3] * sc * 1.15]
    P[5] = [*env]; return P


def window_wall(K, z, name='wwall', w=(.26, .27, .27), mat=(4, .22, 0, .15), half=2.6, H=2.75):
    """End wall with the boarded window, moon behind it."""
    m = Mesh(); x0, x1, y0, y1 = OPEN
    for a, b, c, d in ((-half, x0, 0, H), (x1, half, 0, H), (x0, x1, 0, y0), (x0, x1, y1, H)): m.quad((a, c, z), (b, c, z), (b, d, z), (a, d, z), w, mat, ((a, c), (b, c), (b, d), (a, d)))
    for a, b in (((x0, y0), (x0, y1)), ((x1, y1), (x1, y0)), ((x0, y1), (x1, y1)), ((x1, y0), (x0, y0))): m.quad((a[0], a[1], z), (b[0], b[1], z), (b[0], b[1], z - .24), (a[0], a[1], z - .24), w, (0, .5, 0, 0))
    for a, b, c, d in ((-9, x0, -2, 5), (x1, 9, -2, 5), (x0, x1, -2, y0), (x0, x1, y1, 5)): m.quad((a, c, z - .25), (b, c, z - .25), (b, d, z - .25), (a, d, z - .25), w, (0, .9, 0, 0))
    m.quad((-14, -6, z - 16), (14, -6, z - 16), (14, 12, z - 16), (-14, 12, z - 16), tuple(MOON * .5), (6, 1, 0, 1.)); K.add_set(name, m.done())


BD = lambda z: [(n, T(0, 0, z)) for n in ('bdA', 'bdB', 'bdC', 'bdc0', 'bdc1', 'bdc2')]
