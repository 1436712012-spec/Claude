"""三分钟 · 上锁. Twelve floors of square spiral, one torch, and what is waiting at the bottom."""
from .common import *

A, B, FH = 1.05, 2.30, 2.9     # half-width of the void, half-width of the shaft, storey height


def flight(s_):
    """Point on the walking line: s_ in storeys (4 flights per storey)."""
    c = (A + B) / 2; k = s_ * 4; i = int(np.floor(k)); u = np.clip((k - i - .16) / .68, 0, 1); q = [np.array(p, float) for p in ((c, c), (c, -c), (-c, -c), (-c, c))]; a, b = q[i % 4], q[(i + 1) % 4]; p = a + (b - a) * (k - i); return np.array([p[0], (i + u) * FH / 4, p[1]])


class Set:
    dur = 6.5

    def __init__(s, K):
        m = Mesh(); N = 13; w = (.34, .345, .33); mt = (2, .8, 0, 0); H = N * FH; c = (A + B) / 2
        for a, b in (((-B, -B), (B, -B)), ((B, -B), (B, B)), ((B, B), (-B, B)), ((-B, B), (-B, -B))): m.quad((a[0], -.1, a[1]), (b[0], -.1, b[1]), (b[0], H, b[1]), (a[0], H, a[1]), w, mt)
        m.quad((-B, 0, -B), (B, 0, -B), (B, 0, B), (-B, 0, B), (.30, .30, .29), (4, .4, 0, .30))
        q = [np.array(p, float) for p in ((c, c), (c, -c), (-c, -c), (-c, c))]; W = B - A; st = 7; g = (.42, .42, .40)
        for k in range(N * 4):
            a, b = q[k % 4], q[(k + 1) % 4]; y0 = k * FH / 4; d = (b - a) / np.linalg.norm(b - a); L = 2 * A
            m.box((a[0], y0 - .07, a[1]), (W, .14, W), g, mt, None, .012); st0 = a + d * W / 2
            for i in range(st):
                p = st0 + d * L * (i + .5) / st; sz = (W, FH / 4 / st, L / st + .02) if abs(d[1]) > .5 else (L / st + .02, FH / 4 / st, W); m.box((p[0], y0 + (i + .5) * FH / 4 / st, p[1]), sz, g, mt)
                m.box((p[0], y0 + (i + 1) * FH / 4 / st - .012, p[1]), (sz[0] * (1 if abs(d[1]) > .5 else .10), .026, sz[2] * (.10 if abs(d[1]) > .5 else 1)), (.10, .09, .07), (0, .6, 0, 0), T(*( -d[0] * L / st * .42, 0, -d[1] * L / st * .42)))
            n = np.array([-d[1], d[0]]); n = n if (st0 @ n) < 0 else -n; e0, e1 = st0 + n * (W / 2 - .03), st0 + d * L + n * (W / 2 - .03)       # handrail on the void side
            m.tube([(e0[0], y0 + .95, e0[1]), (e1[0], y0 + FH / 4 + .95, e1[1])], .030, (.36, .10, .06), (7, .4, .2, 0), 8)
            for i in range(8): u = i / 7; p = e0 + (e1 - e0) * u; m.cyl((p[0], y0 + FH / 4 * u, p[1]), (p[0], y0 + FH / 4 * u + .95, p[1]), .009, (.10, .11, .12), (7, .5, .5, 0), 5, caps=False)
            if k % 4 == 1: f = k // 4; X = T(c, y0 + 1.55, -B + .012); m.quad((-.42, -.2, 0), (.42, -.2, 0), (.42, .2, 0), (-.42, .2, 0), (.05, .30, .16), (0, .6, 0, 0), None, X @ T(-c * 1, 0, 0))
        K.add_set('shaft', m.done()); bodies(K, ['you'] + ZED); r = np.random.default_rng(6); s.pit = []
        for i in range(15): p = r.uniform(-1.9, 1.9, 2); s.pit.append(Dead(900 + i, (p[0], 0, p[1]), r.uniform(-3, 3), 'idle', 7., lod=1).hear(1.0 + r.uniform(0, .9), p * .2, 0, .3, .8))
        s.you = Actor(BODY['you'], '16_35' if False else '77_10', .4, 0., (0, 0, 0), stay=True, rate=1.25)

    def at(s, t):
        k = t / 6.5; f0 = 5.6 + t * .42; p = flight(f0); p2 = flight(f0 + .03); h = np.arctan2(p2[0] - p[0], p2[2] - p[2]); top = 12.2 * FH; D = lerp(1.0, 0., ease(k, 1.6)); z = top + 0.8 - 0 * D; depth = 8.6; mm = lerp(21, 38, ease(k, 1.5)); ey = p[1] + depth * (mm / 21.) * .82; ey = min(ey, H_ := 1e3); w = wobble(t, 4, .25)
        cam = Cam((.03 * w[0], ey, .03 * w[1]), (0, 0, 0), mm, focus=ey - p[1], f=0., roll=-.5 + .42 * k); M = s.you.pose(t, yaw=h, offset=p); hd = s.you.P[BI['Head']]; hand = s.you.P[BI['RightHand']] + [0, .05, 0]; q = flight(f0 + .30) + [0, .5, 0]; w2 = wobble(t, 9, 1.1) * .25
        L = [Light(hand, q + w2, (1., .90, .72), 260, 50, .75, .02, near=.12, far=26, vol=1.2, bias=.0012), Light((0, .9, 0), (0.05, 30, 0), (1., .08, .035), 520 * (1 + .12 * np.sin(t * 5.7)), 62, .7, .3, near=.05, far=44, vol=.8), Light((3.0, ey + 9, -2.0), (0, p[1], 0), (.45, .72, 1.), 330, 30, .8, .5, near=1, far=60, vol=.25)]
        return Shot(cam, L, [(hand + [0, .25, 0], (4.2, 3.7, 2.8), 5.), ((0, 1.6, 0), (5.5, .45, .16), 8.)], Fog(.020, (.004, .006, .009), .35, 1e9, 0, .6, .22, (.02, .15, 0), 60), ((.020, .030, .042), (.012, .007, .006)), None, [('you', 1, M, (1.3, 1.3, 1.35))] + [d.draw(t) for d in s.pit], [('shaft', None)], None, P=[[]] * 15 + [[.9, 0, .5, 0]], ssr=0, ao=.7)

    def look(s, t): return Look(ev=1.0, blm=.14, hal=.32, stk=.03, sat=1.08, con=1.26, lift=(0, .005, .010))
