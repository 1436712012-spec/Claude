"""因为电梯到了，会—— (ding)"""
from .corridor import *

DING = 3.70


class Set:
    dur = 10.5

    def __init__(s, K):
        corridor(K); lift(K); bodies(K, ['girl'] + ZED); r = np.random.default_rng(12); s.dead = []
        for i, (x, z, h) in enumerate(((-.70, 2.5, .4), (.72, 3.5, 2.6), (-.66, 4.7, -.3), (.62, 5.9, 2.2), (-.74, 7.0, .9), (.74, 8.4, 2.9), (-.62, 9.9, -.6))): s.dead.append(Dead(1300 + i, (x, 0, z), h, dur=9., lod=0 if z > 7 else 1, stand=True, haste=1.5 + .5 * r.random(), slump=1.15).hear(DING + .08 + z * .018, (0, -1.), r.uniform(0, .10), .12, 1., r.uniform(1.0, 1.6)))
        s.n = curl(K, 'girl', .25, .80); s.girl = Actor(BODY['girl'], '77_02', .3, .0, (.08, 0, -.92), stay=True, rate=.7)

    def at(s, t):
        op = smooth(DING + .25, DING + 1.35, t) * (1 - smooth(DING + 3.0, DING + 5.35, t)); op = op if t < DING + 3 else op + 0.; ov = .60 * op; k = ease(np.clip(t / 9.5, 0, 1), 1.3); w = wobble(t, 6, .25)
        cam = Cam((.012 * w[0], 1.36 + .008 * w[1], 14.6 - 1.7 * k), (.008 * w[2], 1.20, 0), 32, focus=lerp(9.5, 7., k), f=4.5, roll=0.)
        fl = (.75 + .25 * np.sign(np.sin(t * 47) * np.sin(t * 13.7))) if .4 < (t * .37) % 1 < .62 and t < DING else 1.
        L = [Light((0, 2.05, -1.28), (0, .95, 3.2), (.80, .95, 1.16), 560, 58, .35, .16, near=.12, far=22, vol=.62, bias=.0010), Light((0, HT - .36, 7.75), (0, 0, 12.8), (.10, 1., .48), (13 - 5 * op) * fl, 74, .7, .16, near=.05, far=12, vol=1., bias=.002)] if ov > .004 else [Light((0, HT - .36, 7.75), (0, 0, 12.8), (.10, 1., .48), (13 - 5 * op) * fl, 74, .7, .16, near=.05, far=12, vol=1., bias=.002)]
        ding = np.exp(-max(t - DING, 0) * 2.2) * (t >= DING); pts = [((0, 2.42, .35), np.array((1., .06, .03)) * (.34 + .9 * ding), 5.), ((0, HT - .36, 7.72), np.array((.10, 1., .48)) * .14 * fl, 5.)]
        if ov > .004: pts.append(((0, 1.6, .25), np.array((.80, .95, 1.16)) * .8 * op, 4.)); pts.append(((0, 1.9, -.95), np.array((.80, .95, 1.16)) * 1.6, 2.2))
        fear = smooth(DING + 1.1, DING + 1.5, t); push = smooth(DING + 2.1, DING + 2.5, t); R = face_right(0.); M = s.girl.pose(t, offset=np.array([.30, 0, .10]) * push - np.array([0, 0, .25]) * fear * (1 - push), add={'Spine1': axis(R, -.10 * fear + .12 * push), 'Neck': axis(R, -.05)}, look=(0, .05), reach={'Right': (lerp((-.02, 1.22, -.70), (-.05, 1.20, -.78), fear), (-.7, -.6, .1)), 'Left': (lerp((.22, 1.20, -.70), (.60, 1.16, -.24 + .02 * np.sin(t * 40)), push), (.7, -.5, 0))}, palm={'Right': hold('Right', (.55, .8, .1), (.2, 0, -1)), 'Left': hold('Left', lerp((-.5, .85, .1), (.1, 1., .15), push), lerp((-.2, 0, -1), (1, 0, .1), push))}, grip={'Right': (.55, .4), 'Left': .45 - .40 * push})
        pr = [('hall', None), ('exit', None, (1, 1, 1, fl)), ('lift', None), ('cablight', None, (1, 1, 1, 3.)), ('floor3', None, (1, 1, 1, 1 + 1.5 * ding)), ('dl', T(-ov, 0, 0)), ('dr', T(ov, 0, 0))]; ch = [d.draw(t) for d in s.dead] + ([(s.n, 0, M, (1.5, 1.3, 1.2))] if ov > .004 else [])
        sp = dust(260, ((-1.1, .1, .3), (1.1, 2.5, 11)), t, 9, .0016, (.8, .95, 1.15), 1.1 * op, (.02, -.02, .06), lambda p: np.exp(-(p[:, 0] / (.25 + .12 * p[:, 2] + ov)) ** 2)) if op > .02 else None
        return Shot(cam, L, pts, Fog(.055, (.0022, .0036, .0040), .60, 1e9, 0, .4, .5, (.05, .03, .08), 18), ((.0040, .0062, .0066), (.0040, .0050, .0050)), None, ch, pr, sp, P=[[]] * 15 + [[.9, 0, 1., 0]], ssr=1., ao=.7)

    def drift(s, cam, q, t): cam.eye = cam.eye - [0, .02 * q, 3.7 * q]; cam.focus = cam.focus - 1.2 * q; return cam

    def look(s, t): return Look(ev=.75, blm=.15, hal=.28, stk=.06, sat=1.10, con=1.26, lift=(0, .006, .008), gain=(1.0, 1.01, .99), fade=1. - smooth(DING + 5.30, DING + 5.42, t))
