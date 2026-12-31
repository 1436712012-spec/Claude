"""The other side of the door. Four feet in the strip of light, two of them small - and a pair of slippers that has not decided yet."""
from .flat import *

ICE = np.array((.34, .62, 1.12)); STEP = 1.55


class Set:
    dur = 4.34

    def __init__(s, K):
        flat(K, gap=.034); bodies(K, ['elder']); s.old = Actor(BODY['elder'], '77_05', .15, np.pi, (0, 0, 0), rate=.62, window=4.); s.old.pose(STEP); s.end = s.old.P[0][[0, 2]].copy()
        for n, w, h in (('shoeL', .092, .07), ('shoeS', .062, .05)): q = Mesh(); q.box((0, h / 2 - .004, 0), (w, h, .02), (.003, .003, .003), (0, .9, 0, 0), None, .008); K.add_set(n, q.done())
        e = Mesh(); e.quad((-DW, -.02, -.10), (DW, -.02, -.10), (DW, .038, -.10), (-DW, .038, -.10), tuple(ICE), (6, 1, 0, 1)); K.add_set('strip', e.done())

    def at(s, t):
        k = ease(np.clip(t / 4.34, 0, 1), 1.2); w = wobble(t, 5, .25); eye = np.array([.98 - .16 * k, .165, 1.42 - .30 * k]) + np.array([.005, .004, 0]) * w; at = np.array([-.10 + .06 * k, .155 - .03 * k, .04]); cam = Cam(eye, at, 40, focus=np.linalg.norm(at - eye) * .99, f=2.8)
        u = lerp(0, STEP, smooth(.9, 2.9, t)); s.old.pose(t, tw=u); off = np.array([-.24 - s.end[0], 0, .47 - s.end[1]]); R = face_right(np.pi); M = s.old.pose(t, tw=u, offset=off, add={'LowerBack': axis(R, -.10)})
        fl = 1 + .05 * np.sin(t * 9) * np.sin(t * 3.3); BL = np.array([-1.30, 1.05, 2.5]); L = [Light(BL, (.05, .22, 0), (1., .56, .22), 44 * fl, 34, .7, .05, near=.1, far=9, vol=.35, bias=.0012), Light((.05, .16, -1.7), (0, -.02, .7), tuple(ICE), 640, 32, .4, .010, near=.3, far=6, vol=1.6, bias=.0002)]
        tip = smooth(1.9, 2.3, t) * (1 - smooth(3.3, 3.7, t)); pr = [('flat', None), ('steel', None), ('strip', None, (1, 1, 1, 4.6)), ('shoeL', T(-.30 + .004 * np.sin(t * 1.3), 0, -.075)), ('shoeL', T(-.12, 0, -.075)), ('shoeS', T(.14 + .012 * tip, .010 * tip, -.075)), ('shoeS', T(.25 + .012 * tip, .010 * tip, -.075))]
        return Shot(cam, L, [((0, .10, .42), ICE * .050, 1.1)], Fog(.045, (.0014, .0018, .0026), .60, 1e9, 0, .4, .5, (.05, .03, .02), 8), ((.0030, .0042, .0060), (.0022, .0022, .0024)), None, [('elder', 0, M, (1., .95, .9))], pr, dust(120, ((-1.2, .02, .05), (1.2, .8, 1.2)), t, 6, .0009, (.5, .75, 1.2), .6, (.02, -.01, .03)), P=[[]] * 15 + [[.9, 0, 0, 0]], ssr=1., ao=.8)

    def look(s, t): return Look(ev=1.0, blm=.15, hal=.24, stk=.06, stc=(.7, .85, 1.), sat=1.12, con=1.26, lift=(.001, .004, .010), gain=(1.01, 1., .99))
