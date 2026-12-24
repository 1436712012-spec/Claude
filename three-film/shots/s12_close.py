"""三，二，一. The bodies come up the wall; the three strokes go out from the bottom."""
from .common import *

GO = (.62, 1.80, 3.02)       # bottom, middle, top stroke covered


class Set:
    dur = 4.0

    def __init__(s, K):
        room(K); boards(K); bodies(K, ZED); m = Mesh(); m.quad((-14, -6, -16), (14, -6, -16), (14, 12, -16), (-14, 12, -16), (.30, .52, .90), (6, 1, 0, 1.)); K.add_set('night', m.done()); s.d = []; r = np.random.default_rng(66)
        for row, (cx, cy, hw, hh) in enumerate(SLIT[::-1]):
            for i in range(5 if row != 1 else 4): x = cx + (i - (2 if row != 1 else 1.5)) * (.46 if row != 1 else .42) + r.uniform(-.05, .05); s.d.append((row, x, cy, Dead(6000 + row * 10 + i, (x, 0, -.43 - .05 * (i % 2)), r.normal() * .10, dur=4., lod=0, stand=True, slump=.5, scale=1.), r.uniform(0, .22), r.uniform(-1, 1, 4)))

        for row, (cx, cy, hw, hh) in enumerate(SLIT[::-1]):      # fingers hook over the boards
            q = Mesh(); e = cy - hh
            for h in range(3 if row != 1 else 2):
                x0 = cx + ((h - 1) * .52 if row != 1 else (h - .5) * .48) + r.uniform(-.08, .08)
                for f in range(4): x = x0 + (f - 1.5) * .0215; l = (.030, .040, .038, .026)[f] + r.uniform(-.004, .004); a = r.uniform(-.006, .006); q.tube([(x + a, e - .10, -.055), (x + a * .5, e - .012, -.040), (x, e + .011, -.004), (x, e + .012, .040), (x + a, e + .004, .096), (x + a, e - l * .55, .106), (x + a, e - l, .103)], [.0092, .0092, .0088, .0085, .0082, .0078, .0052], (.20, .17, .15), (0, .5, 0, 0), 10)
            K.add_set(f'fing{row}', q.done())
        for row, (cx, cy, hw, hh) in enumerate(SLIT[::-1]):      # and behind the hands, the crowd itself
            q = Mesh(); c = (.055, .05, .05); xs = np.arange(-1.25, 1.3, .33) + r.uniform(-.06, .06, 8) + .16 * (row == 1)
            for x in xs: h = r.uniform(-.035, .03); q.sphere((x, .155 + h, -.40), .098, c, (12, .9, 0, 0), 18, (.86, 1.18, 1.)); q.sphere((x + .02, -.075 + h * .3, -.42), .19, c, (12, .9, 0, 0), 18, (1.18, .72, .7))
            q.quad((-1.5, -.62, -.44), (1.5, -.62, -.44), (1.5, .035, -.44), (-1.5, .035, -.44), c, (12, .9, 0, 0)); K.add_set(f'mass{row}', q.done())
        f = BODY['z1']['f0']; s.up = f[np.round(f[:, 10]) == 3][:, 1].mean() - BODY['z1']['head'][BI['Head']][1]      # eye line above the skull joint
        s.eye = Dead(6100, (.02, 0, -.27), 0., dur=4., lod=0, body='z1', stand=True, slump=0., scale=1.)

    def at(s, t):
        k = ease(t / 4., 1.2); w = wobble(t, 3, .9); jolt = sum(np.exp(-(t - g) * 9) * np.sin((t - g) * 70) for g in GO if t >= g); z = smooth(GO[2] + .02, 3.98, t) ** 1.3; cam = Cam((.012 * w[0] * (1 - z) + .006 * jolt, 1.50 + .010 * w[1] + .008 * jolt + .40 * z, 3.55 - .55 * k - 2.02 * z), (.02 * z, 1.56 + .47 * z, 0), 30, focus=3.6 - .55 * k - 1.90 * z, f=2.0, roll=.004 * jolt); ch = []
        for row, x, cy, d, lag, q in s.d:
            u = t - GO[row] + .55 - lag
            if u < -.05 or (row == 2 and abs(x) < .3): continue
            rise = 1 - (1 - np.clip(u / .75, 0, 1)) ** 2.2; y = cy - 1.52 - .95 * (1 - rise) + .025 * np.sin(t * 5 + q[0] * 9) * rise; R = face_right(d.h); hy = cy + .012 * q[1]; g = smooth(.35, .75, u);
            add = d.add(d.h, t); M = d.a.pose(t, tw=d.w0, add=add, offset=np.array([0, y, 0]), look=(q[3] * .5, -.10), reach={'Left': (np.array([x + .17, lerp(y + 1.2, hy, g), -.12]), (.7, -.7, 0)), 'Right': (np.array([x - .17, lerp(y + 1.1, hy - .006, g), -.12]), (-.7, -.7, 0))}); ch.append((d.name, 0, M, (.7, .7, .75)))
        u = t - GO[2] + .30; pr = [(f'fing{i}', T(0, -.075 * (1 - g), -.03 * (1 - g))) for i in range(3) for g in [smooth(-.22 + .1 * i, .0 + .1 * i, t - GO[i])] if g > 0]
        pr += [(f'mass{i}', T(0, SLIT[2 - i][1] + (-.05, .01, .10)[i] - .42 + .455 * smooth(GO[i] - .34, GO[i] + .10, t) + .010 * np.sin(t * 7 + i) * smooth(GO[i], GO[i] + .3, t), 0)) for i in range(3) if t > GO[i] - .36]
        if u > -.1: rise = 1 - (1 - np.clip(u / .55, 0, 1)) ** 2.4; d = s.eye; M = d.a.pose(t, tw=d.w0, look=(.0, .0)); hy = d.a.P[BI['Head']][1]; M = d.a.pose(t, tw=d.w0, offset=np.array([0, 2.052 - hy - s.up - .5 * (1 - rise), 0]), look=(0, 0)); ch.append((d.name, 0, M, (1.5, 1.45, 1.4), .9))
        L = [Light((1.6, 6.6, -7.2), (0, 1.0, .6), (.50, .74, 1.14), 3000, 20, .5, .12, near=4.5, far=12, vol=2.4, bias=.0008), Light((-3.0, 2.2, -7.5), (0, 1.55, .6), (.50, .74, 1.14), 1500, 22, .6, .18, near=4.5, far=12, vol=2.6, bias=.0008)]
        return Shot(cam, L, [((0, 1.62, 1.3), np.array((.62, .84, 1.2)) * .30 * smooth(GO[2] - .3, GO[2] + .3, t), 4.), ((.03, 1.985, .035), np.array((.62, .84, 1.2)) * .055 * smooth(GO[2] + .02, GO[2] + .40, t), .62)], Fog(.075, (.0010, .0018, .0030), .64, 1e9, 0, .45, .55, (.08, .04, .10), 12), ((.0020, .0034, .0054), (.0014, .0020, .0028)), None, ch, [('room', None), ('night', None, (1, 1, 1, 1.5)), ('bdA', None), ('bdB', None), ('bdC', None), ('bdc0', None), ('bdc1', None), ('bdc2', None)] + pr, dust(300, ((-1.6, .1, .15), (1.6, 2.4, 3.2)), t, 4, .0016, (.55, .8, 1.2), 2.4, (.02, -.02, .03), lambda p: np.exp(-((p[:, 1] - 1.5 + .4 * p[:, 2]) / .7) ** 2)), P=[[]] * 15 + [[.9, 0, 0, 0]], ssr=0, ao=.5)

    def look(s, t): return Look(ev=.75, blm=.16, hal=.22, stk=.06, sat=1.06, con=1.26, lift=(0, .004, .010), fade=1 - smooth(3.86, 3.95, t))
