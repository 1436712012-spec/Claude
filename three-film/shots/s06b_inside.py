"""夜里的一盏灯，就是你的地址. Moonlight writes 三 across the wall; he sits inside the character and puts out the last lamp."""
from .common import *

OFF = 4.45; WZ = 2.72


class Set:
    dur = 8.92

    def __init__(s, K):
        room(K); boards(K); bodies(K, ['you_np']); s.n = curl(K, 'you_np', .60, .60); m = Mesh(); w = (.36, .345, .315); mt = (2, .85, 0, .72); m.quad((-4, 0, WZ), (4, 0, WZ), (4, 3, WZ), (-4, 3, WZ), w, mt); m.box((0, .05, WZ - .01), (8, .10, .02), (.12, .08, .05), (0, .6, 0, 0))
        m.quad((-1.02, 1.12, WZ - .004), (-1.42, 1.10, WZ - .004), (-1.40, 1.66, WZ - .004), (-1.00, 1.68, WZ - .004), (.75, .75, .75), (14, .8, 0, 0), props.uv('poster')); m.box((1.50, .30, WZ - .22), (.74, .60, .40), (.13, .085, .05), (3, .5, 0, .33), None, .012, True); r = np.random.default_rng(3)
        for i, (x, z) in enumerate(((1.28, WZ - .20), (1.39, WZ - .27), (1.47, WZ - .17))): m.lathe([(0, 0), (.040, 0), (.043, .02), (.043, .18), (.017, .225), (.017, .25), (0, .25)], (.20, .30, .34), (0, .10, 0, 0), 18, T(x, .60, z))
        for x, y in ((1.64, .60), (1.75, .60), (1.695, .692)): m.lathe([(0, 0), (.048, 0), (.05, .004), (.05, .088), (.046, .092), (0, .09)], (.40, .40, .40), (0, .25, .85, 0), 22, T(x, y, WZ - .2))
        m.box((-1.30, .09, WZ - .20), (.34, .18, .11), (.06, .06, .065), (0, .4, .2, 0), None, .012); m.cyl((-1.17, .18, WZ - .20), (-1.02, .66, WZ - .20), .003, (.5, .5, .5), (0, .2, .9, 0), 6); m.ground(-.95, 1.05, .9, WZ - .02, (44, 36), .0, (.085, .080, .088), (12, .95, 0, 0), lambda X, Z: .012 + .020 * np.sin(X * 9 + np.sin(Z * 7)) ** 2 + .012 * np.sin(Z * 13 + X * 3) ** 2); m.box((.02, .175, WZ - .48), (1.75, .35, .86), (.15, .14, .15), (12, .95, 0, 0), None, .03); m.sphere((-.62, .24, WZ - .20), .20, (.16, .15, .14), (12, .95, 0, 0), 20, (1.3, .9, .7)); K.add_set('nook', m.done())
        s.me = Actor(BODY['you_np'], '82_05', t0=7., heading=np.pi, pos=(.04, .355, WZ - .50), stay=True, rate=.35); p = Mesh(); p.box((0, 0, 0), (.076, .160, .009), (.02, .02, .022), (0, .15, .2, 0), None, .003); p.quad((-.034, -.074, .0052), (.034, -.074, .0052), (.034, .074, .0052), (-.034, .074, .0052), (1, 1, 1), (14, .2, 0, 1.6), props.uv('phone')); K.add_set('phone', p.done())

    def at(s, t):
        k = ease(np.clip(t / 8.92, 0, 1), 1.2); w = wobble(t, 7, .22); on = 1 - (np.floor(t * 24 + .5) / 24 >= OFF - 1e-4); cam = Cam((-.10 + .012 * w[0], .84 + .010 * w[1], -.02 + .22 * k), (0, .90, WZ), 23, focus=2.2 - .22 * k, f=1.6)
        R = face_right(np.pi); lo = smooth(OFF + .12, OFF + .85, t); base = dict(add={'Neck': axis(R, .20 - .16 * lo), 'Head': axis(R, .16 - .26 * lo)}); s.me.pose(t, **base); c = s.me.P[BI['Head']]; ph = c + np.array([.02, -.30, -.36]) + np.array([0, -.07, .02]) * smooth(OFF - .1, OFF + .5, t); n = nrm(c + [0, .02, 0] - ph); M = s.me.pose(t, reach={'Right': (ph + np.array([.070, -.135, -.026]), (.8, -.6, .2)), 'Left': (ph + np.array([-.070, -.140, -.026]), (-.8, -.6, .2))}, palm={'Right': hold('Right', (-.55, .84, 0), n), 'Left': hold('Left', (.55, .84, 0), n)}, grip={'Right': (.35, .5), 'Left': (.35, .5)}, **base)
        y = nrm(np.array([0, 1., 0]) - n * n[1]); X = np.eye(4); X[:3, 0], X[:3, 1], X[:3, 2], X[:3, 3] = np.cross(y, n), y, n, ph
        L = [Light((-.55, 3.88, -7.0), (.02, .80, WZ), (.46, .70, 1.12), 1000, 14, .5, .035, near=4.5, far=13, vol=.8, bias=.0006)]
        if on: L.append(Light(ph + n * .02, c, (.60, .80, 1.18), 0.62, 74, .8, .03, near=.03, far=6, vol=.5, bias=.002))
        return Shot(cam, L, [(ph + n * .06, np.array((.60, .80, 1.18)) * .035, 2.2)] if on else [], Fog(.030, (.0010, .0018, .0030), .30, 1e9, 0, .45, .55, (.06, .03, .08), 8), ((.0026, .0042, .0066), (.0018, .0025, .0034)), None, [(s.n, 0, M, (.95, .95, 1.))], [('room', None), ('nook', None), ('bdA', None), ('bdB', None), ('bdC', None), ('bdc0', None), ('bdc1', None), ('bdc2', None), ('phone', X, (1, 1, 1, float(on)))], dust(260, ((-1.4, .1, .4), (1.4, 1.9, 2.6)), t, 4, .0012, (.55, .8, 1.2), .8, (.02, -.02, .03)), P=[[]] * 15 + [[.9, 0, 0, 0]], ssr=0, ao=.5)

    def look(s, t): return Look(ev=1.05, blm=.13, hal=.16, stk=.03, sat=1.08, con=1.26, lift=(0, .005, .012))
