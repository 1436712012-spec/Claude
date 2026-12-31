"""电影里，被咬了就没救。现实里 - a horned shadow climbs the tiles; the camera pulls back, and there sits the monster."""
from .wound import *
from .cat import cat, draw

SEAT = np.array([1.04, .90, .66]); LAMP = np.array([1.70, 1.135, 1.86])


class Set:
    dur = 6.92; close = True

    def __init__(s, K):
        tub(K); bodies(K, ['you_tee']); s.n = curl(K, 'you_tee', .5, .3); cat(K); s.me = Actor(BODY['you_tee'], '77_02', t0=.4, heading=3.02, pos=(-.36, -.44, .74), scale=1.08, stay=True, rate=.3); m = Mesh(); tl = (.24, .26, .26)
        m.quad((-3, 0, 5), (3, 0, 5), (3, 0, -.62), (-3, 0, -.62), (.20, .205, .20), (4, .24, 0, .30)); m.quad((-3, 1.0, -.80), (3, 1.0, -.80), (3, 2.75, -.80), (-3, 2.75, -.80), tl, (4, .20, 0, .15)); m.quad((-1.5, 0, 5), (-1.5, 0, -.8), (-1.5, 2.75, -.8), (-1.5, 2.75, 5), tl, (4, .20, 0, .15)); m.quad((-3, 2.75, -.8), (3, 2.75, -.8), (3, 2.75, 5), (-3, 2.75, 5), (.25, .25, .24), (0, .9, 0, 0))
        c = SEAT - [0, .45, 0]; m.box(c, (.62, .90, .58), (.52, .53, .52), (0, .28, 0, 0), None, .02); m.cyl(c + [0, -.05, .285], c + [0, -.05, .300], .19, (.10, .11, .12), (0, .10, .4, 0), 36); m.cyl(c + [0, -.05, .300], c + [0, -.05, .312], .215, (.45, .46, .46), (0, .2, .8, 0), 36, r2=.20); m.box(c + [0, .36, .291], (.50, .09, .008), (.16, .17, .18), (0, .3, 0, 0))       # the washing machine
        K.add_set('wash', m.done())

    def at(s, t):
        w = wobble(t, 6, .3); k = ease(np.clip((t - .55) / 3.45, 0, 1), 2.1); eye = lerp((-.02, 1.16, 1.98), (1.30, 1.22, 2.62), k); at = lerp((.02, 1.075, -.40), (.36, 1.065, -.10), k); f0 = np.linalg.norm(np.array([-.05, 1.0, -.4]) - eye); f1 = np.linalg.norm(SEAT + [0, .28, 0] - eye); cam = Cam(eye + np.array([.006, .005, 0]) * w, at, lerp(40, 41, k), focus=lerp(f0, f1, smooth(2.6, 3.7, t)), f=3.2)
        R = face_right(3.02); st = np.sin(t * 7.5); lk = smooth(4.55, 5.15, t); M = s.me.pose(t, add={'LowerBack': axis(R, .42), 'Spine1': axis(R, .26), 'LeftLeg': axis(R, 1.52), 'RightLeg': axis(R, 1.48)}, look=(.0 - 1.0 * lk, .22 - .30 * lk), reach={'Right': ((.00, .665, .075), (.9, -.5, .3)), 'Left': ((-.075 + .02 * st, .715, .115 - .02 * st), (-.9, -.5, .4))}, palm={'Right': hold('Right', (-.15, -.2, -1), (0, -1, .2)), 'Left': hold('Left', (.75, -.3, -.6), (0, -1, .1))}, grip={'Right': .1, 'Left': (.3, .5)})
        q = []; r = np.random.default_rng(21); n = 150; H = TAP[1] - .66; a, d, ph, b = r.uniform(0, 6.28, n), .008 * np.sqrt(r.random(n)), r.random(n), r.uniform(.2, .8, n); u = (ph + t * 9) % 1; q.append(np.stack([TAP[0] + np.cos(a) * d, TAP[1] - u * H, TAP[2] + np.sin(a) * d, np.full(n, .0016), np.zeros(n), np.full(n, .02), np.zeros(n), np.full(n, .012), *np.outer((.62, .84, 1.12), b), np.ones(n)], 1))
        X = T(*SEAT) @ Ry(-124) @ S(1.12, 1.12 * (.30 + .70 * smooth(.15, 1.45, t)), 1.12); turn = smooth(3.52, 3.86, t); yaw = lerp(-.50 + .16 * np.sin(t * 1.7), 2.02, turn) + .04 * np.sin(t * .9); bl = float(4.95 < t < 5.22 or 1.2 < t < 1.3 or 6.3 < t < 6.4); fl = .5 + .5 * np.sin(t * 2.6 + 1.5 * np.sin(t * 1.1)); ct = draw(X, t, yaw, .10 - .16 * turn, bl, fl, (.50, .48, .48), .55 * turn)
        L = [Light(LAMP, (.18, 1.14, -.8), (1., .72, .43), 19, 25, .9, .012, near=.2, far=8, vol=.30, bias=.0006), Light((.55, 2.6, -.70), (-.1, .62, .3), tuple(MOON), 9, 50, .8, .10, near=.3, far=9, vol=.0, bias=.0015)]
        P = slits_at(-2.35, env=(.012, .020, .033), power=5.5, cy=1.50, sc=.52)
        for i in range(3): h = (np.floor(t / .24 - i / 3.) + i / 3.) * .24; P[11 + i] = [(-.05, .06, .0)[i], (.06, .0, .12)[i], max(h, .01), .28]
        return Shot(cam, L, [((.9, 1.7, 1.6), MOON * .05, 1.6)], Fog(.024, (.0016, .0026, .0042), .4, 1e9, 0, 0, .5, (0, 0, 0), 8), ((.0072, .0100, .0148), (.0042, .0062, .0088)), None, [(s.n, 0, M, (1., 1., 1.))], [('tub', None), ('wash', None, (.52, .52, .52, 0.))] + ct, np.concatenate(q).astype('f4'), P=P, ssr=0, ao=.6)

    def look(s, t): return Look(ev=1.05, blm=.13, hal=.18, stk=.04, sat=1.12, con=1.22, lift=(0, .005, .011))
