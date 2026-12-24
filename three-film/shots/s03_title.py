"""片名。Three blows of a hammer; what is left of the light is the title: 三"""
from .common import *
from kino.human import vnoise

HIT = (.875, 1.875, 2.875)


class Set:
    dur = 6.625

    def __init__(s, K):
        room(K); boards(K); bodies(K, ['you_np']); s.n = curl(K, 'you_np', .10, 1.10); m = Mesh(); X, Y = np.meshgrid(np.linspace(-14, 14, 90), np.linspace(-4, 9, 60)); p = np.stack([X, Y, X * 0 - 16], -1).reshape(-1, 3); q = np.stack([X * .22, Y * .30, X * 0], -1).reshape(-1, 3); sm = .55 * vnoise(q, 3) + .3 * vnoise(q * 2.3, 4) + .15 * vnoise(q * 5.1, 5); h = np.exp(-((p[:, 1] - .2) / 2.6) ** 2) * np.exp(-((p[:, 0] - 1.6) / 6.) ** 2) + .16; b = np.clip(h * (1 + 1.5 * sm), .02, 2.4)[:, None]; hot = np.clip(b - .55, 0, 1); c = b * ((1., .30, .065) + hot * (0, .26, .11)); i = np.arange(90 * 60).reshape(60, 90); a, bb, cc, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); m.add(p, np.tile([0, 0, 1.], (len(p), 1)), p[:, :2], np.concatenate([np.stack([a, bb, cc], 1), np.stack([a, cc, d], 1)]), c, (6, 1, 0, 1.)); m.ground(-14, 14, -16, -.3, (2, 2), -.02, (.05, .04, .035), (0, .9, 0, 0)); K.add_set('glow', m.done())
        bodies(K, ZED); r = np.random.default_rng(8); s.out = [Dead(40 + i, (x, 0, z), h, dur=6.6, lod=1) for i, (x, z, h) in enumerate(((-1.9, -4.6, .5), (.9, -5.4, -.15), (-.5, -7.4, .1), (2.6, -6.6, -.7), (-3.4, -8.2, .75), (1.7, -9.5, -.2), (-1.4, -10.4, .1)))]
        m = Mesh(); m.cyl((0, -.02, 0), (0, .30, 0), .014, (.25, .15, .08), (3, .6, 0, .3)); m.cyl((-.055, .30, 0), (.07, .30, 0), .017, (.25, .25, .26), (0, .3, .9, 0)); K.add_set('hammer', m.done())
        s.man = Actor(BODY['you_np'], '40_10', t0=6., heading=np.pi + .12, pos=(.16, 0, .66), stay=True, rate=.6)

    def at(s, t):
        tq = np.floor(t * 24 + .5) / 24; n = sum(tq >= h - 1e-4 for h in HIT); fl = 1 + .10 * np.sin(t * 9.1) * np.sin(t * 5.3 + 1) + .06 * np.sin(t * 23 + 2); w = wobble(t, 3); hit = max([np.exp(-(t - h) * 11) for h in HIT if t >= h] or [0]); k = ease(np.clip((t - .0) / 6.7, 0, 1), 1.4)
        z = 5.5 - 2.0 * k; cam = Cam((.02 * w[0] + .010 * hit * np.sin(t * 90), 1.44 + .015 * w[1] + .012 * hit * np.cos(t * 77), z), (.01 * w[2], 1.24 + .30 * k, 0), 30, focus=z, f=2.2, roll=.0015 * w[0])
        pr = [('room', None), ('glow', None, (1, 1, 1, 2.6 * fl))]
        if n >= 1: pr += [('bdA', None), ('bdc0', None)]
        if n >= 2: pr += [('bdB', None), ('bdc1', None)]
        if n >= 3: pr += [('bdC', None), ('bdc2', None)]
        ch = [d.draw(t) for d in s.out]
        if n < 3:
            nail = np.array([(.62, 2.02, .12), (.60, 1.72, .12), (.66, 1.02, .12)][n]); hand = np.array([(-.60, 1.98, .10), (-.58, 1.62, .10), (-.60, .98, .10)][n]); p = HIT[n] - t; sw = smooth(.0, .16, p) * (1 - .75 * smooth(.34, .7, p)); up = nail + np.array([.06, .36, .52]) * sw + [0, .02, .06]; bend = (0, .10, .55)[n]
            Rr = face_right(np.pi + .12); M = s.man.pose(t, add={'LowerBack': axis(Rr, bend * .6 + .05 * sw), 'Spine1': axis(Rr, bend * .5 - .10 * sw), 'Neck': axis(Rr, .1)}, look=(-.28, (-.25, -.05, .25)[n]), reach={'Right': (up, (.5, -.8, .5)), 'Left': (hand, (-.6, -.7, .4))}, palm={'Right': (nrm([0, .25 - .5 * sw, -1.]), nrm([.05, .8, -.45 + .9 * sw])), 'Left': hold('Left', (-.25, 1., -.1), (0, 0, -1))}, grip={'Right': (.95, .8), 'Left': .0}); ch.append((s.n, 0, M, (.8, .8, .8)))
            h = s.man.fist['Right'][0]; tip = nail + np.array([.02, .10 + .52 * sw, .02 + .30 * sw]); y = nrm(tip - h); x = nrm(np.cross(y, [1., 0, 0])); H = np.eye(4); H[:3, 1] = y; H[:3, 0] = -x; H[:3, 2] = np.cross(-x, y); H[:3, 3] = h; pr.append(('hammer', H @ S(1.25)))
        L = [Light((.8, 7.6, -6.2), (0, 1.35, .3), (1., .47, .15), 4600 * fl, 22, .5, .16, near=2.6, far=12, vol=2.6, bias=.0009), Light((-3.4, 2.6, -7.5), (.0, 1.5, .6), (1., .36, .10), 1700 * fl, 24, .6, .22, near=2.6, far=12, vol=3.2, bias=.0009)]
        fog = Fog(.085, (.016, .0062, .0030), .62, 1e9, 0, .45, .55, (.10, .05, .12), 14)
        sp = dust(520, ((-1.6, .1, .15), (1.6, 2.5, 4.2)), t, 4, .0019, (1, .52, .2), 5. * fl, (.03, -.02, .05), lambda p: np.exp(-((p[:, 1] - 1.5 + .62 * p[:, 2]) / .75) ** 2)) if n else None
        if hit > .02: r = np.random.default_rng(n); q = r.uniform((-1.1, .9, .1), (1.1, 2.2, .3), (260, 3)); u = t - HIT[n - 1]; q[:, 1] -= 1.2 * u * u + r.uniform(0, .3, 260) * u; q[:, 2] += u * r.uniform(.1, .8, 260); sp = np.concatenate([sp, np.concatenate([q, np.full((260, 1), .0032), np.zeros((260, 3)), np.full((260, 1), .02), np.outer(r.uniform(2, 11, 260) * fl, (1, .5, .2)), np.zeros((260, 1))], 1).astype('f4')])
        return Shot(cam, L, [((0, 1.5, 1.2), np.array((1, .42, .14)) * .10 * fl, 5.)], fog, ((.0050, .0062, .0085), (.0060, .0045, .0040)), None, ch, pr, sp, P=[[]] * 15 + [[.9, 0, .0, 0]], ssr=0, ao=.5)

    def look(s, t): return Look(ev=.1 + .55 * smooth(2.8, 3.6, t), blm=.17, hal=.36, stk=.05, stc=(1., .6, .3), sat=1.22, con=1.26, lift=(.003, .003, .007), gain=(1.03, 1., .92))
