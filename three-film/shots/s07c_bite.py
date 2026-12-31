"""附加题：被咬了，怎么办？ Three scratches and four holes; then fifteen minutes of soap and running water."""
from .wound import *

OPEN_ = 1.95; RUB = (3.1, 7.4); DROP = 1.605          # story seconds: the tap, the soap, one drop of blood


class Set:
    dur = 8.55; close = True

    def __init__(s, K):
        tub(K); bodies(K, ['you_tee']); s.n = curl(K, 'you_tee', .55, .28); s.me = Actor(BODY['you_tee'], '77_02', t0=.4, heading=np.pi / 2, pos=(-.60, -.72, -.024), scale=1.2, stay=True, rate=.3); M = s.pose(1.6); s.arm = Arm('you_tee', M, nrm([.02, .62, 1.])); wound(K, s.arm); wound(K, s.arm, False, 'clean'); foam(K, s.arm)
        g = Mesh(); g.sphere((0, 0, 0), 1., RED, (0, .10, 0, 0), 20); K.add_set('gore', g.done())

    def pose(s, t):
        rub = smooth(RUB[0], RUB[0] + .5, t) * (1 - smooth(RUB[1] - .4, RUB[1] + .3, t)); tr = .0016 * np.sin(t * 31) * (t < 1.7); g = np.array([.115, .580 + tr, -.070 + .010 * np.sin(t * 1.4) * (t > OPEN_)]); st = np.sin((t - RUB[0]) * 8.5); R = face_right(np.pi / 2)
        return s.me.pose(t, add={'LowerBack': axis(R, .40), 'Spine1': axis(R, .20)}, reach={'Right': (g, (-.3, -.9, 0)), 'Left': (lerp((-.24, .86, -.30), (-.105 + .050 * st, .705 + .005 * np.cos(t * 17), -.055), rub), (-.1, .6, -.9))},
                         palm={'Right': hold('Right', (1., -.12, -.25), (0, -1, .1)), 'Left': hold('Left', (.80, -.34, .46), (.1, -1, -.3))}, grip={'Right': (.10, .1), 'Left': (.05 + .30 * rub, .2 + .4 * rub)})

    def at(s, t):
        w = wobble(t, 5, .25); k = smooth(1.9, 8.4, t); cam = Cam((.03 + .004 * w[0] - .05 * k, .98 + .003 * w[1] - .03 * k, 1.02 + .08 * k), (.0, .612, .0), 52, focus=np.hypot(1.02, .38) - .03, f=3.0); M = s.pose(t); X = m4(M, 'RightForeArm'); pr = [('tub', None)]; q = []; wash = smooth(OPEN_ + .1, OPEN_ + 1.4, t)
        pr.append(('wound' if t < RUB[0] + 1.6 else 'clean', X)); on = t > OPEN_
        if t < OPEN_ + .45: pr.append(('blood', X))
        for g in range(6):
            a = RUB[0] + .35 + g * .42; z = smooth(a, a + .5, t) * (1 - smooth(6.6 + g * .16, 7.5 + g * .14, t))
            if z > .02: c = s.arm.at(.60 + .05 * (g % 3), .0, 0); pr.append((f'foam{g}', X @ T(*c) @ S(z ** .5) @ T(*-c)))
        low = (X @ np.append(s.arm.at(.60, 1.75, 0), 1))[:3]; top = (X @ np.append(s.arm.at(.72, -.55, 0), 1))[:3]; P = slits_at(-2.35, env=(.012, .020, .033), power=5.5, cy=1.50, sc=.52)
        for i, h in enumerate((DROP - 1.3, DROP)):                    # drops gather under the arm, and let go
            u = t - h; y = low[1] - .006 - 4.905 * max(0, u) ** 2
            if u < 0 and u > -.9: z = smooth(-.9, 0, u); pr.append(('gore', T(low[0], low[1] - .0035 * z, low[2]) @ S(.0034 * z, .0046 * z, .0034 * z)))
            elif 0 <= u and y > LV: st = 1 + .2 * np.sin(u * 60); pr.append(('gore', T(low[0], y, low[2]) @ S(.0056 / st ** .5, .0056 * st, .0056 / st ** .5)))
            if u > 0: P[11 + i] = [low[0], low[2], h + np.sqrt(2 * (low[1] - LV) / 9.81), .34]
        if on:
            r = np.random.default_rng(21); y1 = lerp(TAP[1], top[1], min(1, (t - OPEN_) / .10)); H0 = TAP[1] - y1 + .012
            def fall(c0, c1, y0, h, n, rad, br, sp=1.6, ln=.020):     # water is light in thin moving strokes, never a pipe
                a, d, ph, b = r.uniform(0, 6.28, n), rad * np.sqrt(r.random(n)), r.random(n), br * r.uniform(.25, 1., n) ** 2; u = (ph + t * sp * r.uniform(.8, 1.2, n) / max(h, .03)) % 1; x = np.outer(1 - u, c0) + np.outer(u, c1); w_ = 1 - .35 * u; q.append(np.stack([x[:, 0] + np.cos(a) * d * w_, y0 - u * h, x[:, 1] + np.sin(a) * d * w_, np.full(n, max(.0007, rad * .20)), np.zeros(n), np.full(n, ln), np.zeros(n), np.full(n, .012), *np.outer((.62, .84, 1.12), b), np.ones(n)], 1))
            fall((TAP[0], TAP[2]), (lerp(TAP[0], top[0], .3), lerp(TAP[2], top[2], .3)), TAP[1] + .004, H0, 230, .0085, .95)
            if t > OPEN_ + .14:
                for i, (u, ph) in enumerate(((.42, 1.9), (.50, 1.9), (.58, 1.75), (.66, 2.0), (.74, 1.8), (.82, 1.9), (.90, 1.9), (.56, -2.4), (.76, -2.5))): p = (X @ np.append(s.arm.at(u + .012 * np.sin(t * 3.1 + i * 2), ph, 0), 1))[:3]; fall((p[0], p[2]), (p[0], p[2]), p[1] + .002, p[1] - LV, 16, .0024, .8, 1.1, .012)
                n = 30; f = np.floor(t * 24 + .5); r = np.random.default_rng(int(f)); a = r.uniform(0, 6.28, n * 3); v = np.tile(r.uniform(.25, 1.0, n), 3); vy = np.tile(r.uniform(.2, 1.0, n), 3); d = r.uniform(.0, .16, n * 3); q.append(np.stack([top[0] - .02 + np.cos(a) * v * d * .8, top[1] + vy * d - 4.9 * d * d, top[2] + .03 + np.sin(a) * v * d * .8, np.full(n * 3, .0007), np.cos(a) * v * .006, (vy - 9.8 * d) * .006, np.sin(a) * v * .006, np.full(n * 3, .015), *np.outer((.62, .84, 1.12), r.uniform(.1, .7, n * 3)), np.ones(n * 3)], 1))
                for i in range(3): h = (np.floor((t - OPEN_) / .24 - i / 3.) + i / 3.) * .24 + OPEN_; P[11 + i] = [low[0] + (-.10, .04, .14)[i], low[2], max(h, OPEN_ + .1), .30]
        if RUB[0] < t < RUB[1] + .3: p, _, n = s.me.fist['Left']; pr.append(('soap', T(*(p + n * .004)) @ Ry(12) @ Rx(6)))
        L = [Light((.55, 2.3, -2.6), (-.02, .62, 0), tuple(MOON), 96, 15, .7, .08, near=.6, far=9, vol=.35, bias=.0008), Light((.62, 1.10, 1.02), (-.02, .59, .0), (1., .74, .48), 5.0, 14, .9, .03, near=.2, far=6, vol=.25, bias=.0008)]
        return Shot(cam, L, [((.25, 1.0, -.35), MOON * .05, 1.2)], Fog(.02, (.0016, .0026, .0042), .4, 1e9, 0, 0, .5, (0, 0, 0), 6), ((.0082, .0112, .0160), (.0050, .0072, .0100)), None, [(s.n, 0, M, (1., 1., 1.))], pr, np.concatenate(q).astype('f4') if q else None, P=P, ssr=0, ao=.5)

    def drift(s, cam, q, t): return orbit(cam, np.array([-.01, .600, .0]), -13 * q, .40 * q, -.06 * q, .8 * q)

    def look(s, t): return Look(ev=1.0, blm=.13, hal=.18, stk=.05, sat=1.12, con=1.22, lift=(0, .005, .011))
