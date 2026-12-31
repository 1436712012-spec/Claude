"""Then block it. The strip of light under the door is eaten by a chest of drawers - and something on the other side had been standing in it."""
from .flat import *

DOCK = 3.15


class Set:
    dur = 4.67

    def __init__(s, K):
        flat(K, gap=.030); chest(K); bodies(K, ['you_np']); s.n = curl(K, 'you_np', .20, .20); s.me = Actor(BODY['you_np'], '81_05', 4.6, np.pi, (-.02, 0, 0), rate=1.30, window=4.); s.me.pose(DOCK); h = (s.me.P[BI['LeftHand']] + s.me.P[BI['RightHand']]) / 2; s.shift = .30 + .24 + .02 - h[2]
        m = Mesh(); m.lathe([(0, 0), (.021, 0), (.021, .015), (.016, .02), (.016, .15), (.024, .175), (.026, .20), (0, .20)], (.05, .05, .055), (0, .3, .5, 0), 20); K.add_set('torchf', m.done()); q = Mesh(); q.box((0, .03, 0), (.090, .07, .02), (.004, .004, .004), (0, .9, 0, 0)); K.add_set('shoe', q.done())
        e = Mesh(); e.quad((-DW, -.02, -.10), (DW, -.02, -.10), (DW, .034, -.10), (-DW, .034, -.10), tuple(GREEN), (6, 1, 0, 1)); K.add_set('strip', e.done())

    def at(s, t):
        u = min(t, DOCK) + .10 * (1 - np.exp(-max(0, t - DOCK) / .12)); off = np.array([0, 0, s.shift]); s.me.pose(t, tw=u, offset=off); h = (s.me.P[BI['LeftHand']] + s.me.P[BI['RightHand']]) / 2; cz = max(.30, h[2] - .26); R = face_right(np.pi); rel = smooth(DOCK + .45, DOCK + 1.4, t)
        M = s.me.pose(t, tw=u, offset=off, add={'Neck': axis(R, -.10 + .25 * rel), 'Head': axis(R, .22 * rel)}, reach={'Right': ((.27, .87, cz + .20), (.7, -.6, .4)), 'Left': ((-.27, .87, cz + .20), (-.7, -.6, .4))}, palm={'Right': hold('Right', (-.12, .10, -1), (0, -1, -.1)), 'Left': hold('Left', (.12, .10, -1), (0, -1, -.1))}, grip={'Right': .06, 'Left': .06})
        w = wobble(t, 6, .4); hit = np.exp(-max(0, t - DOCK) * 11) * (t >= DOCK); k = smooth(0, 3.3, t); q = 1 - smooth(DOCK - .5, DOCK, t)
        g = smooth(.8, 3.0, t); eye = lerp((1.42, .26, 1.62), (1.60, .95, 1.12), g) + [.010 * w[0], .008 * w[1] + .010 * hit * np.sin(t * 85), 0]; at = lerp((-.02, .13, .02), (0, .72, .58), smooth(.7, 2.9, t)) + np.array([0, .006 * hit * np.cos(t * 77), 0])
        cam = Cam(eye, at, lerp(34, 18.5, g), focus=lerp(2.05, 1.62, smooth(1.4, 3.0, t)), f=2.2)          # from the crack under the door up to the side view: man, chest and door in one line, so the push can be read
        tp = np.array([-1.15, .06, 3.3]); td = nrm(np.array([.30, .78, 0]) - tp); L = [Light(tp, tp + td, (1., .74, .44), 92, 36, .8, .03, near=.05, far=9, vol=.55, bias=.0012), Light((0, .16, -1.7), (0, -.02, .6), tuple(GREEN), 260, 30, .4, .012, near=.3, far=6, vol=1.2, bias=.0002), Light((.9, 2.3, 2.7), (.25, .45, .15), (1., .80, .56), 11 * smooth(1.0, 2.8, t) + .02, 70, .9, .10, near=.1, far=8, vol=0)]
        fx = lerp(-.62, .06, smooth(.35, 1.35, t)); st = .012 * np.sin(max(0, t - .3) * 7) * (t < 1.4); pr = [('flat', None), ('steel', None), ('strip', None, (1, 1, 1, 3.2)), ('chest', T(0, 0, cz) @ Ry(180 + .8 * np.sin(t * 9) * (t < DOCK))), ('torchf', aim_(tp, td))] + [('shoe', T(fx + dx + st * sg, .0, -.075)) for dx, sg in ((-.10, 1), (.10, -1))]
        sp = dust(170, ((-1.5, .05, .2), (1.5, 1.6, 2.6)), t, 4, .0012, (1., .74, .44), .8, (.03, -.02, -.03), lambda p: np.exp(-((p[:, 1] - .10 - .22 * (3.3 - p[:, 2])) / .4) ** 2))
        if t > DOCK: r = np.random.default_rng(4); n = 140; u = t - DOCK; p = r.uniform((-.55, .01, .08), (.55, .05, .6), (n, 3)); p += u * r.normal(0, 1, (n, 3)) * [.25, .12, .25] * np.exp(-u * 1.2); p[:, 1] = np.abs(p[:, 1]) + .10 * u * r.uniform(0, 1, n); sp = np.concatenate([sp, np.concatenate([p, np.full((n, 1), .0016), np.zeros((n, 3)), np.full((n, 1), .02), np.outer(r.uniform(.3, 1.6, n) * np.exp(-u * 1.1), (1., .74, .44)), np.zeros((n, 1))], 1).astype('f4')])
        return Shot(cam, L, [((0, .10, .42), GREEN * .055 * q, 1.0), (tp + td * .12, np.array((1., .74, .44)) * .10, 1.5)], Fog(.045, (.0016, .0026, .0026), .60, 1e9, 0, .4, .5, (.05, .03, .02), 8), ((.0050, .0070, .0078), (.0030, .0036, .0036)), None, [(s.n, 0, M, (1.1, 1.1, 1.1))], pr, sp, P=[[]] * 15 + [[.9, 0, 0, 0]], ssr=1., ao=.8)

    def look(s, t): return Look(ev=1.0, blm=.14, hal=.28, stk=.05, stc=(.8, .9, .7), sat=1.12, con=1.25, lift=(0, .005, .008), gain=(1.02, 1., .96))


def aim_(p, d):
    """Matrix that lays a +Y object along d."""
    y = nrm(d); x = nrm(np.cross(y, [0, 1., 0] if abs(y[1]) < .9 else [1., 0, 0])); X = np.eye(4); X[:3, 0], X[:3, 1], X[:3, 2], X[:3, 3] = x, y, np.cross(x, y), np.asarray(p) - y * .19; return X
