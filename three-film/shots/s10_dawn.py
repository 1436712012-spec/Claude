"""The first morning. Three people, three beds of earth: 三."""
from .roof import *


def can():
    m = Mesh(); c = (.30, .33, .33); g = (7, .35, .7, 0); m.lathe([(0, 0), (.098, 0), (.102, .01), (.092, .20), (.084, .22), (.05, .222), (0, .222)], c, g, 26); m.tube([(0, .05, .09), (0, .11, .19), (0, .21, .31), (0, .245, .36)], [.017, .014, .012, .012], c, g, 10); m.lathe([(0, 0), (.036, .012), (.036, .018), (.010, .035)], c, g, 18, T(0, .245, .375) @ Rx(62)); a = np.linspace(-.1, np.pi - .25, 12); m.tube([(0, .20 + .10 * np.sin(b), -.02 - .085 * np.cos(b)) for b in a], .0075, c, g, 8); return m.done()


class Set:
    dur = 6.0

    def __init__(s, K):
        city(K); roof(K, True); bodies(K, ['you_np', 'girl', 'elder']); s.n = [curl(K, 'you_np', 1.15, 1.15), curl(K, 'girl', .4, 1.15)]; K.add_set('can', can()); m = Mesh(); m.cyl((0, 0, 0), (0, 0, 1.), .019, (.52, .34, .17), (3, .6, 0, .4), 10); K.add_set('pole', m.done()); m = Mesh(); m.box((0, 0, 0), (.36, .022, .03), (.16, .16, .17), (7, .4, .8, 0))
        for x in np.linspace(-.165, .165, 9): m.cyl((x, 0, 0), (x, -.085, .012), .0042, (.16, .16, .17), (7, .4, .8, 0), 6)
        K.add_set('rake', m.done()); s.h = np.array([1.35, -1.05, 1.95])
        s.a = Actor(BODY['you_np'], '80_34', 6.9, s.h[0], (-2.42, 0, -.62), stay=True, rate=.62, window=5.); s.b = Actor(BODY['girl'], '80_20', 6.6, s.h[1], (2.36, 0, .80), stay=True, rate=.6, window=5.); s.c = Actor(BODY['elder'], '80_09', 6.2, s.h[2], (1.05, 0, -2.86), stay=True, rate=.55, window=5.); s.r = np.random.default_rng(12).uniform(0, 1, (170, 4))

    def at(s, t):
        k = ease(t / 6., 1.2); w = wobble(t, 3, .14); cam = Cam((-.30 + .45 * k, 2.35 + .70 * k + .01 * w[1], 7.3 + .6 * k), (0, 1.22 + .14 * k, -4.), 29, focus=11.5, f=0., near=.1, far=2600); sun = np.array((-.045, .205, -.975)); sun /= np.linalg.norm(sun); sd = nrm((-.020, .078, -1.)); F = [np.array([np.sin(h), 0, np.cos(h)]) for h in s.h]
        col = np.array((1., .66, .36)); L = [Light(np.array((0, .5, -2)) + sun * 36, (0, .5, -2), col, 13., extent=13, near=2, far=70, kind='dir', size=.35, vol=0., res=3072, bias=.0011)]
        sky = np.array([[.20, .34, .60, .7], [1.30, .82, .52, .34], [*sd, .99990], [1.0, .74, .46, 26.], [1.1, .46, .17, 5.0], [.42, .003, .44, .24]]); P = [[]] * 16; P[0] = [-9, -9, -9, -9]; P[3] = [0, 0]; P[15] = [.9, 0, 0, 0]
        # he rakes: both hands ride the pole
        q = np.sin(t * 2.05); RA = face_right(s.h[0]); s.a.pose(t); top = s.a.pos + F[0] * (.30 - .07 * q) + RA * .10 + [0, 1.10 + .02 * q, 0]; end = s.a.pos + F[0] * (1.62 - .20 * q) + [0, .345 + .055 * max(0, -np.cos(t * 2.05)), -.10]; ln = end - top; A = s.a.pose(t, add={'LowerBack': axis(RA, .10 - .05 * q)}, look=(0, -.10), reach={'Right': (top + ln * .06, (-.5, -.8, .2)), 'Left': (top + ln * .36 + F[0] * -.03, (.3, -.8, .3))}, palm={'Right': (F[0], -ln), 'Left': (nrm(F[0] - RA * .6), ln)}, grip={'Right': (.95, .8), 'Left': (.95, .8)}); Q = aim(top - nrm(ln) * .22, ln); Q = Q @ S(1, 1, np.linalg.norm(ln) + .22); H = aim(end, F[0])
        # she waters
        sw = np.sin(t * .8); up = smooth(3.4, 4.6, t); RB = face_right(s.h[1]); hp = s.b.pos + F[1] * (.46 + .03 * sw) + RB * .06 * sw + [0, 1.02, 0]; B = s.b.pose(t, look=(-.10 * sw + .5 * up, -.12 + .22 * up), reach={'Right': (hp, (.3, -.8, .3)), 'Left': (hp + F[1] * -.02 - RB * .10 + [0, -.16, 0], (-.4, -.8, .2))}, palm={'Right': (nrm(F[1] * .5 - np.array([0, .85, 0])), F[1]), 'Left': (nrm(RB + F[1] * .4), (0, 1, 0))}, grip={'Right': (.95, .8), 'Left': (.3, .2)}); C_ = T(*(hp + [0, -.30, 0])) @ Ry(np.degrees(s.h[1])) @ T(0, .20, 0) @ Rx(38) @ T(0, -.20, 0); ro = (C_ @ np.array([0, .262, .40, 1]))[:3]
        u = (s.r[:, 0] + t * 2.1) % 1 * .46; v = F[1] * (1.05 + .5 * s.r[:, 1:2]) + RB * (.55 * (s.r[:, 2:3] - .5)) + np.array([0, .25, 0]) + .35 * (s.r[:, 3:4] - .5); wp = ro + v * u[:, None] - np.array([0, 4.9, 0]) * (u ** 2)[:, None]; vel = (v - np.array([0, 9.8, 0]) * u[:, None]); ok = wp[:, 1] > .34; wp, vel = wp[ok], vel[ok]; n = len(wp); drops = np.concatenate([wp, np.full((n, 1), .0030), vel * .012, np.full((n, 1), .02), np.tile([[5.2, 3.7, 2.2]], (n, 1)), np.full((n, 1), 1.)], 1).astype('f4')
        C = s.c.pose(t, look=(.10 * np.sin(t * .7), 0)); sm = np.random.default_rng(2); pol = np.concatenate([sm.uniform((-9, .3, -7), (9, 4.5, 5), (260, 3)) + np.array([.12, .04, .03]) * t, np.full((260, 1), .0035), np.zeros((260, 3)), np.full((260, 1), .05), np.outer(sm.uniform(.3, 2.4, 260), (1., .74, .42)), np.zeros((260, 1))], 1).astype('f4')
        sp = cam.eye + sd * 1700; pol = np.concatenate([pol, drops, np.array([[*sp, 95, 0, 0, 0, 1., 9., 6.2, 3.4, 0], [*sp, 420, 0, 0, 0, 1., .62, .36, .17, 0], [*sp, 950, 0, 0, 0, 1., .20, .105, .045, 0]], 'f4')])
        return Shot(cam, L, [], Fog(.0017, (.92, .62, .44), .6, 120., G, .6, .006, (1.5, 0, .5), 1200, .0), ((.19, .235, .33), (.105, .088, .075)), sky, [(s.n[0], 0, A, (1.2, 1.2, 1.2)), (s.n[1], 0, B, (1.2, 1.15, 1.1)), ('elder', 0, C, (1.2, 1.2, 1.2))], [('roof', None), ('garden', None), ('city', None), ('pole', Q), ('rake', H), ('can', C_)], pol, P=P, ssr=0, ao=.9)

    def look(s, t): return Look(ev=.22, blm=.20, hal=.16, stk=.04, stc=(1., .7, .4), sat=1.14, con=1.12, lift=(.004, .010, .020), gain=(1.03, 1., .95), vig=.55)
