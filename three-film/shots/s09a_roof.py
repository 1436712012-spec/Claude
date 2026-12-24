"""三个月 · 找到人. A sky nobody has seen for a century, and one man under it."""
from .roof import *


class Set:
    dur = 7.5

    def __init__(s, K):
        city(K); roof(K); bodies(K, ['you']); s.me = Actor(BODY['you'], '77_02', .3, np.pi, (.0, 0, PZ + .62), stay=True, rate=.5)

    def at(s, t):
        k = ease(t / 7.5, 1.2); w = wobble(t, 2, .15); cam = Cam((-.10 + .02 * w[0], .95 + .01 * w[1] + .10 * k, 5.6 - 1.5 * k), (0, 3.05 - .20 * k, PZ), 26, focus=11, f=0., near=.1, far=2600); R = face_right(np.pi); M = s.me.pose(t, look=(.35 * np.sin(t * .45 + 1.2), -.06 - .16 * smooth(2.8, 4.8, t)), add={'LowerBack': axis(R, .03)}); hd = s.me.P[BI['RightHand']]
        P = [[]] * 16; P[0] = [-9, -9, -9, -9]; P[3] = [0, 0]; P[15] = [.9, 0, 0, 0]; L = [Light((22, 26, -16), (0, .6, -4), (.46, .68, 1.08), 1150, 26, .6, .6, near=6, far=70, vol=0., bias=.0012)]
        X = aim(hd + np.array([0, -.03, .02]), (0, -1, -.15)); return Shot(cam, L, [], Fog(.0021, (.0066, .0105, .0165), .5, 150., G, .5, .006, (1.5, 0, .5), 1100, .0), ((.0050, .0086, .0145), (.0024, .0032, .0042)), DARK['sky'], [('you', 0, M, (.85, .85, .9))], [('roof', None), ('city', None), ('torch', X)], np.concatenate([stars(t, 1.25, 5200, eye=cam.eye), milky(t, 1.5)]), P=P, ssr=0, ao=.6)

    def look(s, t): return Look(ev=1.25, blm=.11, hal=.14, stk=.02, sat=1.12, con=1.20, lift=(0, .004, .011), gain=(1., 1., 1.02))
