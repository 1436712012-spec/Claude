"""三小时 · 消失. Three of them watch the last lit window. Three boards, one blanket: nothing left to watch."""
from .facade import *

HIT = (2.75, 3.45, 4.15); BLIND = 5.10


class Set:
    dur = 12.0

    def __init__(s, K):
        facade(K); bodies(K, ['z1', 'z3', 'z6', 'z2'] + ZED); s.d = []
        for i, (x, z, b) in enumerate(((-2.7, 4.0, 'z3'), (.12, 4.7, 'z1'), (2.6, 3.6, 'z6'))): s.d.append(Dead((1507, 1503, 1506)[i], (x, 0, z), np.pi + (-.45, 0, .45)[i] * -1, dur=9., lod=0, body=b, stand=True, slump=.55, haste=1.25))

    def at(s, t):
        tq = np.floor(t * 24 + .5) / 24; n = sum(tq >= h - 1e-4 for h in HIT); bl = smooth(BLIND, BLIND + .34, t); lit = 1 - bl; fl = 1 + .025 * np.sin(t * 8) * np.sin(t * 3.1); w = wobble(t, 2, .2); k = ease(t / 10.5, 1.3)
        cam = Cam((.02 * w[0], 1.55 + .01 * w[1], 19.8 - 1.5 * k), (0, 3.08, 0), 41, focus=18, f=3.2, shift=(0, 0)); col = np.array((1., .56, .20))
        L = [Light((0, WY + 1.95, -1.22), (0, 1.0, 4.4), col, 560 * lit * fl, 62, .3, .10, near=.12, far=30, vol=1.5, bias=.0008)] if lit > .01 else []
        L += [Light((-24, 25, 17), (0, 3, 0), (.36, .60, 1.), 1500, 34, .7, .8, near=4, far=70, vol=.18, bias=.0012)]
        pr = [('block', None), ('cell', None), ('pane', IN, (1, 1, 1, float(lit > .01)))]
        for j, nm in enumerate('ABC'):
            if n > j: pr += [(f'bd{nm}', IN), (f'bdc{j}', IN)]
        if bl > 0: pr.append(('blind', IN @ T(0, 1.75 * (1 - bl), 0)))
        ch = []; lk = lambda u: smooth(6.0 + u, 6.9 + u, t)
        for i, d in enumerate(s.d):
            a = d.a; u = (.25, .0, .55)[i]; dn = lk(u); go = max(0., t - (7.0, 6.75, 7.25)[i]); yaw = (1.75, -1.35, -1.9)[i] * smooth(0, 1.25, go); tw = d.w0 + t * .04 + max(0, go - .35) * 1.15 * smooth(0, .9, go); r0 = a.Ry @ ((a._root(a._f(d.w0 + .27)) - a.o) * [1, 0, 1]) * a.u; r1 = a.Ry @ ((a._root(a._f(tw)) - a.o) * [1, 0, 1]) * a.u; off = (ry(np.array(yaw)) @ (r1 - r0)) - (r1 - r0) if go > 0 else None
            add = d.add(d.h + yaw, t); R = face_right(d.h + yaw); add['Head'] = axis(R, -.50 * (1 - dn) + .30 * dn) @ add['Head']; add['Neck'] = axis(R, -.30 * (1 - dn)) @ add['Neck']; ch.append((d.name, 0, a.pose(t, tw=tw, add=add, yaw=yaw, offset=off, look=((.10, 0, -.08)[i] * (1 - dn), 0)), (1., 1., 1.)))
        hit = max([np.exp(-(t - h) * 12) for h in HIT if t >= h] or [0]); sp = dust(300, ((-3, .3, .4), (3, 5.5, 8)), t, 3, .0045, (1., .60, .26), 5. * lit, (.05, -.03, .05), lambda p: np.exp(-((p[:, 1] - 4.6 + .42 * p[:, 2]) / 1.1) ** 2) * np.exp(-(p[:, 0] / (1.1 + .25 * p[:, 2])) ** 2)) if lit > .02 else None
        return Shot(cam, L, [((0, WY + 1.5, .55), col * 1.0 * lit * (1 - .25 * n), 3.5)] if lit > .01 else [], Fog(.030, (.0040, .0070, .0110), .66, 9., 0, .7, .22, (.35, .02, .1), 60), ((.0065, .0110, .0175), (.0025, .0035, .0050)), None, ch, pr, sp, P=[[]] * 15 + [[.52, .9, 0, 0]], ssr=1., ao=.8)

    def drift(s, cam, q, t): cam.eye = cam.eye + np.array([.35, .22, -2.9]) * q; cam.focus = cam.focus - 2.9 * q; return cam

    def look(s, t): return Look(ev=.55, blm=.15, hal=.32, stk=.03, stc=(1., .7, .4), sat=1.12, con=1.26, lift=(0, .005, .011), gain=(1.02, 1., .97))
