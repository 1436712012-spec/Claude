"""停电那天晚上，全城的人做了同一件事. One slow push over a stranger's shoulder: a city goes out, looks up, and asks."""
from .city import *

BOOM = (3.80, 4.70, 5.60)                  # far, middle, near (local seconds)
PH = 6.55; SCREAM = 15.0


class Set:
    dur = 21.375

    def __init__(s, K):
        city(K); balcony(K); bodies(K, ['you_np']); s.me = Actor(BODY['you_np'], '77_02', .2, np.pi - .10, (.34, 0, -.98), stay=True, rate=.34)
        r = np.random.default_rng(8); s.fires = [(x, z, r.uniform(0, 9)) for x, z in ((-19, -132), (46, -196), (13, -262), (-88, -290), (70, -400), (-34, -520), (150, -470))]

    def at(s, t):
        k = ease(np.clip(t / 21.4, 0, 1), 1.25); w = wobble(t, 1, .16); off = (BOOM[0] - .12, BOOM[0] + .10, BOOM[1], BOOM[2]); near = t < BOOM[2]; jolt = sum(np.exp(-(t - b - d) * 7) * np.sin((t - b - d) * 60) * a for b, d, a in zip(BOOM, (.0, .0, .0), (.10, .25, .8)) if t >= b + d)
        z = lerp(4.9, 1.15, k); cam = Cam((-.42 + .30 * k + .020 * w[0], 1.62 + .012 * w[1] + .004 * jolt, z), (-.30 + .42 * k + .02 * w[2], 1.72 - .10 * k + .006 * jolt, -8.), 30, focus=lerp(z + 1.0, 60., smooth(2.2, 5.0, t)), f=2.4, near=.1, far=2400, roll=.002 * w[0])
        R = face_right(np.pi - .1); up = smooth(5.9, 6.6, t); lean = smooth(9.6, 11., t); out = smooth(15.0, 15.25, t); M = s.me.pose(t, add={'LowerBack': axis(R, .10 + .10 * lean - .10 * out), 'Spine1': axis(R, .06 + .08 * lean - .10 * out)}, look=(.10 * np.sin(t * .5) + .55 * smooth(6.6, 7.6, t) - .75 * smooth(8.2, 9.4, t) - .35 * out, .10 - .12 * up + .18 * lean), reach={'Left': ((.03, 1.13, -1.36), (-.8, -.5, .2)), 'Right': ((.68, 1.13, -1.36), (.8, -.5, .2))}, palm={'Left': hold('Left', (-.25, -.22, -1), (0, -1, .1)), 'Right': hold('Right', (.25, -.22, -1), (0, -1, .1))}, grip={'Left': .55, 'Right': .55})
        warm = np.array((1., .66, .34)); L = [Light((18, 30, 14), (0, .5, -1), (.46, .66, 1.), 700, 20, .7, .5, near=6, far=70, vol=0., bias=.0015)]; pts = []
        if near: fl = 1 if t < BOOM[2] - .14 else (.3 + .7 * (np.sin(t * 160) > 0)); L.append(Light((-1.9, 2.3, 3.4), (.3, .8, -1.2), warm, 7. * fl, 62, .6, .16, near=.2, far=14, vol=.2)); pts.append(((-1.9, 2.0, 3.0), warm * .10 * fl, 8.))
        city_on = sum((t < b) * a for b, a in zip(BOOM, (.35, .35, .30))); burn = smooth(15.6, 20.5, t); hz = np.array((.0062, .0088, .0135)) + np.array((.030, .019, .009)) * city_on + np.array((.020, .0075, .0022)) * burn
        sky = night(hor=np.array((.010, .015, .024)) + np.array((.020, .012, .005)) * city_on, glow=np.array((.050, .029, .013)) * city_on + np.array((.060, .022, .006)) * burn, moon=(.62, .50, -.60), mp=.7, cloud=.8 - .5 * smooth(5.6, 9., t))
        P = [[]] * 16; P[0] = [off[0], off[1], off[2], off[3]]; P[1] = [.34, PH, 2.4, 9.]; P[2] = [SCREAM + .25, 1.35]; P[3] = [.60, 2.1]; P[15] = [.9, 0, 0, 0]
        sp = [streets(t, off=(off[0], off[1], off[2], off[3]))]; g = smooth(15.6, 19.5, t); r = np.random.default_rng(3); q = []
        for x, zf, ph in s.fires:
            a = g * smooth(0, 1, g * 3 - ph * .2) * (1 + .25 * np.sin(t * 9 + ph) * np.sin(t * 4.1 + ph * 2)); q += [[x, G + 40, zf, 7, 0, 0, 0, 2., 3.4 * a, 1.05 * a, .20 * a, 0], [x, G + 58, zf, 34, 0, 0, 0, 9., .16 * a, .052 * a, .012 * a, 0]]
        sp.append(np.array(q, 'f4')); da = smooth(5.8, 10.5, t) * (1 - .45 * burn); sp += [stars(t, da, eye=cam.eye), milky(t, da)] if da > 0 else []; return Shot(cam, L, pts, Fog(.0022, hz * .9, .5, 190., G, .35, .006, (1.5, 0, .5), 900, .0), ((.0060, .0092, .0148), (.0030, .0036, .0044)), sky, [('you_np', 0, M, (.8, .8, .85))], [('flat', None), ('city', None)] + ([('led', None)] if near else []), np.concatenate(sp), P=P, ssr=0, ao=.5)

    def look(s, t): return Look(ev=.65 + .75 * smooth(5.7, 9.5, t), blm=.12, hal=.20, stk=.02, sat=1.10, con=1.20, lift=(0, .004, .010), gain=(1.02, 1., .98))
