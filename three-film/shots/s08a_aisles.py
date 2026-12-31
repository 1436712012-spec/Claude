"""The dolly. He is in one aisle. They are in the next. The shelf between them says 出去看看."""
from .market import *
from .roof import aim

LIT = (11.50, 11.80, 12.18, 12.50)       # the four syllables, local seconds
TIN = np.array([-.34, 1.50, Z0 + .31])


class Set:
    dur = 13.0

    def __init__(s, K):
        market(K); bodies(K, ['you'] + ZED); s.n = curl(K, 'you', .30, 1.15); s.d = dead(); s.you = Actor(BODY['you'], '77_05', .15, 0., (0, 0, 0), rate=.62, window=4.)

    def walk(s, t):
        """Down the aisle, round the end of the shelf, up to the last tin."""
        a = ease(np.clip(t / 9.7, 0, 1), 1.12); b = smooth(9.0, 10.9, t); p = np.array([-SX / 2 + .06, 0, -7.0 + 6.55 * a]); return lerp(p, (-.86, 0, .40), b), b * 1.32

    def at(s, t):
        k = ease(np.clip((t - .2) / 9.7, 0, 1), 1.35); w = wobble(t, 9, .15); cx = lerp(-7.35, .02, k); cam = Cam((cx + .01 * w[0], 1.40 + .008 * w[1], 5.30 - .75 * smooth(8.6, 13., t)), (cx + .02 * w[2], 1.27 - .04 * smooth(9, 13, t), 0), 30, focus=lerp(8.2, 4.35, smooth(8.6, 10.8, t)), f=2.4)
        pos, yaw = s.walk(t); u = min(t, 10.6); scan = np.sin(t * .95 + .4) * .80 * (1 - smooth(8.6, 9.8, t)); lk = (scan * .55 + .12 * smooth(9.4, 10.4, t), -.05 + .02 * smooth(10, 11, t)); s.you.pose(t, tw=u, yaw=yaw); off = pos - s.you.P[0] * [1, 0, 1]; s.you.pose(t, tw=u, offset=off, yaw=yaw); S0, S1 = s.you.P[BI['RightArm']].copy(), s.you.P[BI['LeftArm']].copy(); h = yaw + scan * 1.15 + .20 * (1 - smooth(9, 10, t)) - .10 * smooth(9, 10.5, t); d = nrm([np.sin(h), -.10 + .05 * np.sin(t * 1.9) * (t < 9) - .02, np.cos(h)]); g = S0 + np.array([.04, -.12, .02]) + d * .40; rc = smooth(10.9, 12.7, t); hang = S1 + np.array([.10, -.50, .05])
        M = s.you.pose(t, tw=u, offset=off, yaw=yaw, look=lk, reach={'Right': (g, (-.7, -.7, 0)), 'Left': (lerp(hang, TIN + [-.155, .050, .045], rc), (-.3, -.9, -.3))}, palm={'Right': (nrm(d * .55 - np.array([0, .83, 0])), d), 'Left': hold('Left', lerp((0, -1., .1), (.95, .05, -.30), rc), lerp((-1, 0, 0), (.25, 0, -1), rc))}, grip={'Right': (.95, .8), 'Left': (.10 + .55 * smooth(12.5, 12.9, t), .1 + .5 * smooth(12.5, 12.9, t))}); hp = s.you.fist['Right'][0]; X = aim(hp + d * .02, d); tip = X[:3, 3] + d * .11
        warm = np.array((1., .86, .64)); fl = tube(t); on = [smooth(q, q + .05, t) * (1 - .55 * (np.sin((t - q) * 95) > .2) * (t - q < .20)) for q in LIT]; red = np.array((1., .13, .07)); gl = max(d[2], .0) ** 3
        L = [Light(tip, tip + d, warm, 62, 25, .8, .02, near=.05, far=26, vol=.75 - .45 * smooth(9.4, 10.6, t), bias=.0010), Light((SX / 2 + .1, 2.9, -15.3), (SX / 2, .8, -3), COLD, 620 * fl, 42, .7, .30, near=.3, far=26, vol=.85, bias=.0012), Light((-SX * 2.5, 2.9, -15.3), (-SX * 2.5, .5, -4), COLD, 170, 42, .7, .30, near=.3, far=26, vol=.8, bias=.0012), Light((-SX / 2, 3.2, -12.5), (-SX / 2, .7, -2), COLD, 60, 40, .7, .30, near=.3, far=26, vol=.8, bias=.0012)]
        pts = [(tip + d * .10, warm * .22, 3.), ((SX / 2, 1.3, -14.9), COLD * 3.2 * fl, 9.), ((cx - 1.2, 2.9, 3.0), np.array((.34, .54, .74)) * 1.5, 9.), ((cx + 1.6, 2.2, 3.6), np.array((.34, .54, .74)) * .8, 8.)] + [(X_[:3, 3] + [0, 0, .28], red * .42 * o, 2.6) for X_, o in zip(WORDS, on) if o > 0]
        return Shot(cam, L, pts, Fog(.022, (.0016, .0030, .0038), .55, 1e9, 0, .4, .4, (.04, .02, .05), 22), ((.0072, .0115, .0138), (.0036, .0054, .0062)), None, [(s.n, 0, M, (1.1, 1.1, 1.1))] + [q.draw(t) for q in s.d], [('market', None), ('chill', None), ('alive', None, (1, 1, 1, 1.9 * fl)), ('torch', X), ('tin', T(*TIN) @ Ry(-14))] + [(f'w{i}', X_, (1, 1, 1, 1.55 * o)) for i, (X_, o) in enumerate(zip(WORDS, on))], np.array([[*tip, .03, 0, 0, 0, .05, *(warm * 7 * gl), 0], [*tip, .13, 0, 0, 0, .3, *(warm * .10 * gl), 0]], 'f4'), P=[[]] * 15 + [[.9, 0, .9, 0]], ssr=1., ao=.6)

    def drift(s, cam, q, t): return orbit(cam, TIN, -8 * q, .95 * q, 0., .45 * q)

    def look(s, t): return Look(ev=1.10, blm=.13, hal=.24, stk=.05, sat=1.12, con=1.22, lift=(0, .006, .009), gain=(1.0, 1.01, .99))
