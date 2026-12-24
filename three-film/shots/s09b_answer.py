"""全世界的求救信号，都是三下. Three flashes. Nothing. Then the city blinks back."""
from .roof import *

FLASH = (6.05, 7.30, 8.50, 15.55, 16.05, 16.55); REPLY = 17.9       # three, a minute's rest, three more; then somebody answers
D = REPLY - 11.5


class Set:
    dur = 23.25

    def __init__(s, K):
        pl = city(K); roof(K); bodies(K, ['you']); s.n = curl(K, 'you', .20, 1.15); c = [(x, z, d, G + fl * 3) for x, z, w_, fl, d in pl if -345 < z < -200 and -46 < x < 10 and G + fl * 3 > 14]; c = max(c, key=lambda q: q[3] / -q[1]) if c else (-10, -228, 14, 20); s.first = np.array([c[0] + 1.2, c[3] - 5.2, c[1] + c[2] / 2 + .6]); s.me = Actor(BODY['you'], '77_02', .3, np.pi + .06, (.66, 0, PZ + .56), stay=True, rate=.38)

    def at(s, t):
        k = ease(np.clip(t / 23.25, 0, 1), 1.25); w = wobble(t, 4, .22); v = t - D; rise = smooth(10.8, 17.5, v); cam = Cam((-.05 + .34 * k + .015 * w[0], 1.66 + .010 * w[1] + .10 * rise, PZ + 3.35 - .85 * k), (-.20 + .25 * k, 1.72 + .06 * rise, PZ - 6), 36, focus=lerp(2.9 - .85 * k, 60., smooth(10.9, 12.2, v)), f=2.6, near=.1, far=2600)
        arm = smooth(3.9, 5.2, t) * (1 - smooth(9.4, 10.6, t)) + smooth(14.3, 15.3, t) * (1 - smooth(16.95, 17.8, t)); fl = sum(smooth(q, q + .03, t) * (1 - smooth(q + (.30 if q < 9 else .20), q + (.38 if q < 9 else .28), t)) for q in FLASH); R = face_right(np.pi); gasp = smooth(12.0, 12.8, v); s.me.pose(t); S0 = s.me.P[BI['RightArm']]; hand = lerp(S0 + [.10, -.46, -.20], S0 + [-.02, .10, -.50], arm); hand = lerp(hand, S0 + [-.05, .02, -.36], smooth(12.1, 13., v) * .6); d = nrm(lerp((0, -1, -.3), (-.10, .02, -1), arm))
        M = s.me.pose(t, add={'LowerBack': axis(R, -.02 + .05 * gasp)}, look=(.10 * np.sin(t * .6) * (1 - gasp) + .38 * smooth(12.2, 12.9, v) - .75 * smooth(14.2, 15.4, v), -.04), reach={'Right': (hand, (.7, -.7, .1)), 'Left': (lerp((.16, 1.10, PZ + .10), (.20, 1.13, PZ + .05), gasp), (-.8, -.5, .1))}, palm={'Right': (nrm(d * .55 + nrm(np.cross(d, [1., 0, 0])) * .83), d), 'Left': hold('Left', (-.3, -.1, -1), (0, -1, 0))}, grip={'Right': (.95, .8), 'Left': .08}); h = s.me.fist['Right'][0]; X = aim(h + d * .02, d); tip = X[:3, 3] + d * .11
        P = [[]] * 16; P[0] = [-9, -9, -9, -9]; P[3] = [0, 0]; P[4] = [REPLY + 2.55, 3.6, .125, .55]; P[5] = [2.65, 11.]; P[15] = [.9, 0, 0, 0]
        L = [Light((22, 26, -16), (0, .6, -4), (.46, .68, 1.08), 950, 26, .6, .6, near=6, far=70, vol=0., bias=.0012)]; pts = []; q = [stars(t, 1.1, 4200, eye=cam.eye), milky(t, 1.3)]
        if fl > 0: col = np.array((1., .93, .80)); pts.append((tip + d * .05, col * .55 * fl, 5.)); L.append(Light(tip, tip + d, col, 1500 * fl, 1.7, .9, .012, near=.03, far=700, vol=.55, falloff=1.72, shadow=False, res=64)); q.append(np.array([[*tip, .035, 0, 0, 0, .05, *(col * 40 * fl), 0], [*tip, .22, 0, 0, 0, .3, *(col * .35 * fl), 0]], 'f4'))
        u = t - REPLY; u = u % 2.65 if u > 0 else -1; bl = sum(smooth(0, .03, u - i * .52) * (1 - smooth(.20, .27, u - i * .52)) for i in range(3))
        if bl > 0: q.append(np.array([[*s.first, 1.15, 0, 0, 0, 1., 46 * bl, 27 * bl, 11 * bl, 0], [*s.first, 5.5, 0, 0, 0, 40., .16 * bl, .09 * bl, .032 * bl, 0], [*s.first, 16., 0, 0, 0, 40., .030 * bl, .017 * bl, .006 * bl, 0]], 'f4'))
        warm = smooth(13.5, 17.5, v); return Shot(cam, L, pts, Fog(.0024, np.array((.0062, .0100, .0160)) + np.array((.010, .0062, .0022)) * warm, .62, 150., G, .5, .006, (1.5, 0, .5), 1100, .0), ((.0046, .0080, .0136), (.0024, .0032, .0042)), DARK['sky'], [(s.n, 0, M, (.8, .8, .85))], [('roof', None), ('city', None), ('torch', X)], np.concatenate(q), P=P, ssr=0, ao=.6)

    def look(s, t): return Look(ev=1.20 - .15 * smooth(13, 17, t - D), blm=.14, hal=.22, stk=.05, stc=(.9, .85, .8), sat=1.14, con=1.20, lift=(0, .004, .011))
