"""The reversal. The chapter mark was never a graphic: it is a window. Yours. And everyone has come."""
from .facade import *

STEP = (16.35, 20.95, 23.35)      # three steps, all of them together


class Set:
    dur = 24.5

    def __init__(s, K):
        facade(K); bodies(K, ZED); r = np.random.default_rng(303); pts = []
        while len(pts) < 400:
            z = 3.0 + 39.5 * r.random() ** .95; x = r.uniform(-1, 1) * (15 + (43 - z) * .12); x = x * abs(x / 16) ** .25
            if any(np.hypot(x - a, z - b) < .86 for a, b in pts): continue
            pts.append((x, z))
        pts.sort(key=lambda p: p[1]); D = []
        for i, (x, z) in enumerate(pts):
            h = np.arctan2(-x, -z - 1.); lod = 1 if z > 37 else 2 if z > 27 else 3; d = Dead(4000 + i, (x, 0, z), h + r.normal() * .10, dur=2., lod=lod, stand=True, slump=.75, scale=r.uniform(.95, 1.08)); d.up = -np.arctan2(4.6 - 1.6, np.hypot(x, z)) * r.uniform(.8, 1.15); d.lag = z * .006 + r.uniform(0, .05); D.append(d)
        s.d = D; s.cache = {}

    def _pose(s, i, tk):
        d = s.d[i]; a = d.a; st = sum(smooth(q + d.lag, q + d.lag + .50, tk) for q in STEP); tw = d.w0 + .02 * tk + st * .62; R = face_right(d.h); add = d.add(d.h, tk); add['Head'] = axis(R, d.up * .75) @ add['Head']; add['Neck'] = axis(R, d.up * .45) @ add['Neck']; return a.pose(tk, tw=tw, add=add)

    def crowd(s, t, vis):
        """Poses on a coarse grid, blended - except during the steps, when every frame is computed."""
        mv = any(q - .05 < t < q + .85 for q in STEP); g = 1 / 24. if mv else .75; k = int(np.floor(t / g + 1e-6)); a = t / g - k; key = (mv, k); out = []
        if key not in s.cache: s.cache = {q: v for q, v in s.cache.items() if q[0] == mv and q[1] >= k - 1}; s.cache[key] = {}
        c = s.cache[key]
        for i in vis:
            if i not in c: c[i] = (s._pose(i, k * g), s._pose(i, (k + 1) * g))
            A, B = c[i]; d = s.d[i]; out.append((d.name, d.lod, A * (1 - a) + B * a, d.tint))
        return out

    def at(s, t):
        k = ease(np.clip((t - 1.2) / 20.5, 0, 1), 1.9); w = wobble(t, 2, .16); D0 = 1.84 * 30 / 36 * 1920 / MARK['w']; hz = D0 * (45.2 / D0) ** k; wy = WY + 1.555
        c = 1 - ease(np.clip((t - 1.2) / 13.5, 0, 1), 1.8); ey = lerp(wy, 2.42, ease(np.clip((t - 2.5) / 19, 0, 1), 1.8)); ty = lerp(wy, 4.35, 1 - c); sh = ((1 - 2 * MARK['cx'] / 1920) * c, (2 * MARK['cy'] / 804 - 1) * c)
        cam = Cam((.03 * w[0] * k * 3, ey + .02 * w[1] * k * 2, hz - .12), (0, ty, -.12), 30, focus=lerp(hz, 38., k), f=5. * k, shift=sh, near=.2, far=400); moon = smooth(4.6, 12.5, t)
        n1 = np.sin(t * 7.3) * np.sin(t * 2.9 + 1) + .5 * np.sin(t * 17.1 + 2) * np.sin(t * 4.7); fl = .82 + .20 * n1 + .22 * (np.sin(np.floor(t * 1.7) * 12.9898) * .5); fl = max(.32, fl); hue = .5 + .5 * np.sin(np.floor(t * 1.7) * 78.2); col = lerp((.50, .76, 1.22), (.72, .92, 1.08), hue)
        L = [Light((0, WY + 1.9, -1.2), (0, 1.2, 6.0), col, 620 * fl * (.05 + .95 * smooth(3, 10, t)), 64, .3, .08, near=.10, far=46, vol=1.9, bias=.0008), Light((-24, 25, 17), (0, 5, 0), (.30, .52, .95), 820 * moon, 40, .7, .8, near=4, far=90, vol=.10, bias=.0012), Light((7, 34, -30), (0, 0, 22), (.40, .64, 1.05), 9500 * moon, 48, .6, 1.0, near=20, far=120, vol=.30, shadow=False, clip=1.3)]
        vis = [i for i, d in enumerate(s.d) if d.a.pos[2] < hz - 1.6 and abs(d.a.pos[0]) < (hz - d.a.pos[2]) * (.66 + .5 * abs(sh[0])) + 1.5] if t > 3.5 else []
        ch = s.crowd(t, vis); pr = [('block', None), ('cell', None), ('screen', IN, (1, 1, 1, fl))]
        for j, nm in enumerate('ABC'): pr += [(f'bd{nm}', IN), (f'bdc{j}', IN)]
        sp = dust(420, ((-9, .3, .6), (9, 7.5, 26)), t, 3, .005, col, 2.6 * fl, (.05, -.03, .05), lambda p: np.exp(-((p[:, 1] - 4.7 + .20 * p[:, 2]) / 1.5) ** 2) * np.exp(-(p[:, 0] / (1.2 + .5 * p[:, 2])) ** 2) * np.exp(-p[:, 2] / 9)) if t > 6 else None
        return Shot(cam, L, [((0, WY + 1.5, .45), col * .9 * fl, 3.2)], Fog(.022, np.array((.0030, .0056, .0095)) * moon, .66, 10., 0, .7, .16, (.35, .02, .1), 70), (np.array((.0050, .0090, .0150)) * moon, np.array((.0022, .0032, .0046)) * moon), None, ch, pr, sp, P=[[]] * 15 + [[.52, .9, 0, 0]], ssr=1., ao=.8)

    def look(s, t): return Look(ev=.80 + .55 * smooth(5, 16, t), blm=.15, hal=.20, stk=.05, sat=1.10, con=1.28, lift=(0, .005, .012), gain=(.99, 1., 1.02))
