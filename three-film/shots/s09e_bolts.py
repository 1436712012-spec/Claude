"""Three steel bars slide back, one after the other. 它们，不会数数."""
from .s05c_lock import *
from . import s05c_lock

BACK = (.45, .95, 1.45); AJAR = 1.80; ICE = np.array((.42, .66, 1.05))


class Set(s05c_lock.Set):
    dur = 2.34

    def __init__(s, K): super().__init__(K); m = Mesh(); m.quad((-2, -1, -1.5), (3, -1, -1.5), (3, 3, -1.5), (-2, 3, -1.5), (.055, .125, .34), (6, 1, 0, 1)); K.add_set('hallb', m.done())

    def at(s, t):
        v = max(0, t - AJAR); a = 5.2 * smooth(0, .75, v); hinge = np.array([-DW, 0, -.03]); D = T(*hinge) @ Ry(a) @ T(*-hinge); w = wobble(t, 14, .4); hit = .5 * sum(np.exp(-(t - q) * 22) * (t >= q) for q in BACK)
        k = ease(np.clip(t / 2.34, 0, 1), 1.2); c = np.array([.442, C[1], C[2]]); r = .345 + .030 * k; cam = Cam(c + [-.050 + .030 * k + .0008 * w[0], .020 + .014 * k + .0008 * w[1] + .0014 * hit * np.sin(t * 95), r], c + [0, .0011 * hit * np.cos(t * 81), 0], 50, focus=r - .004, f=1.7, near=.02, far=20); pr = [('leaf', D), ('case', D), ('frame', None), ('hallb', None)]
        for (y, l), q in zip(BAR, BACK): u = max(0, t - q); e = np.exp(-u / .022) if t >= q else 1.; pr.append(('bolt', D @ T(X0 - .134 + .092 * e, C[1] + y, C[2])))
        L = [Light((-.55, 1.95, 1.7), (.43, 1.16, .03), (1., .62, .30), 34, 18, .7, .06, near=.1, far=5, vol=.1, bias=.0008), Light((.40, 1.42, -.9), (.482, 1.14, .3), tuple(ICE), 60., 34, .6, .05, near=.1, far=4, vol=1.2, bias=.0005)]
        return Shot(cam, L, [((.30, 1.32, .32), np.array((1., .62, .30)) * .022, .8), ((.482, 1.16, .012), ICE * .0022, .16)], Fog(.12, (.0018, .0020, .0022), .5, 1e9, 0, 0, .5, (0, 0, 0), 3), ((.0110, .0100, .0090), (.0070, .0050, .0036)), None, [], pr, None, P=[[]] * 15 + [[.9, 0, 0, 0]], ssr=0, ao=.0)

    def look(s, t): return Look(ev=.75, blm=.14, hal=.28, stk=.05, stc=(1., .8, .6), sat=1.10, con=1.24, lift=(.002, .004, .007), gain=(1.03, 1., .95))
