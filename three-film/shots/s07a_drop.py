"""三天 · 存水. Three drops; each one breaks the character and lets it heal."""
from .water import *

HITS = (.90, 2.25, 3.60); LV = .46; TAP = np.array([.0, .735, -.02])


def tub(K, name='tub'):
    """Enamel tub under a mixer tap, full to LV; tiled wall behind."""
    m = Mesh(); en = (.62, .63, .62); a = np.linspace(0, 2 * np.pi, 65); prof = [(.62, .0), (.70, .10), (.80, .38), (.835, .56), (.86, .585), (.90, .585), (.905, .56), (.86, .0)]
    P, N, F = [], [], []; n = 65
    for r_, y in prof: P.append(np.stack([np.cos(a) * r_ * 1.02, np.full(n, y), np.sin(a) * r_ * .56], 1))
    P = np.array(P); d = np.gradient(P, axis=0); e = np.gradient(P, axis=1); nn = np.cross(d, e); nn /= np.linalg.norm(nn, axis=2, keepdims=True) + 1e-9; i = np.arange(len(prof) * n).reshape(len(prof), n); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    c = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); m.add(P.reshape(-1, 3), nn.reshape(-1, 3), P.reshape(-1, 3)[:, :2], c, en, (0, .10, 0, 0)); m.quad((-.8, .01, -.5), (.8, .01, -.5), (.8, .01, .5), (-.8, .01, .5), en, (0, .2, 0, 0)); disc(m, 0, LV, 0, .815, .42, 0., (.055, .080, .092), 1.02, .56, 72, own=False)
    m.quad((-3, 0, -.62), (3, 0, -.62), (3, 1.0, -.62), (-3, 1.0, -.62), (.22, .24, .24), (4, .16, 0, .15)); m.box((0, 1.0, -.70), (6, .05, .22), (.30, .30, .29), (0, .3, 0, 0), None, .012)
    ch = (.55, .56, .57); cm = (0, .11, 1., 0); m.cyl((0, .835, -.62), (0, .835, -.54), .034, ch, cm, 28); m.tube([(0, .835, -.56), (0, .84, -.42), (0, .847, -.28), (0, .847, -.16), (0, .84, -.09), (0, .82, -.045), (0, .79, -.024), (0, .77, -.02)], [.021, .021, .020, .0195, .019, .0185, .0175, .017], ch, cm, 22); m.lathe([(.012, 0), (.0185, .0), (.0195, .004), (.0195, .030), (.017, .034)], ch, cm, 28, T(0, .737, -.02))
    for sx in (-1, 1): m.cyl((sx * .12, .835, -.62), (sx * .12, .835, -.54), .024, ch, cm, 20); [m.cyl((sx * .12, .835, -.535), (sx * .12 + .046 * np.cos(b), .835 + .046 * np.sin(b), -.525), .0075, ch, cm, 10) for b in (.4, 1.97, 3.54, 5.11)]
    K.add_set(name, m.done()); d = Mesh(); d.sphere((0, 0, 0), 1., (.30, .36, .42), (0, .02, .35, 0), 24); K.add_set('bead', d.done())


class Set:
    dur = 5.5

    def __init__(s, K):
        tub(K); r = np.random.default_rng(2); s.sp = [(r.uniform(0, 6.28, 16), r.uniform(.25, .75, 16), r.uniform(.5, 1.35, 16)) for _ in HITS]

    def at(s, t):
        k = ease(t / 5.5, 1.2); w = wobble(t, 5, .2); cam = Cam((.010 * w[0] - .02, 1.075 + .006 * w[1] - .02 * k, 1.36 - .20 * k), (.0, .588, .0), 46, focus=np.hypot(1.30 - .2 * k, .5), f=6.5); P = slits_at(-2.35, env=(.012, .020, .033), power=5.5, cy=1.50, sc=.52); pr = [('tub', None)]; q = []
        fallT = np.sqrt(2 * (TAP[1] - LV) / 9.81)
        for i, h in enumerate(HITS):
            P[11 + i] = [TAP[0], TAP[2], h, .52]; u = t - (h - fallT)
            if u < 0 and u > -1.0: g = smooth(-1., -.02, u) ** .8; r = .0062 * g + .0006; pr.append(('bead', T(*(TAP - [0, r * .75 + .0015 * g, 0])) @ S(r, r * (1 + .35 * g), r)))
            elif 0 <= u < fallT:
                st = 1 + .25 * np.sin(u * 60); y = TAP[1] - .006 - .5 * 9.81 * u * u; pr.append(('bead', T(TAP[0], y, TAP[2]) @ S(.0060 / st ** .5, .0060 * st, .0060 / st ** .5))); e = nrm(cam.eye - [TAP[0], y, TAP[2]]); rt = nrm(np.cross([0, 1., 0], e))
                for (cx, cy, hw, hh), dy in zip(SLIT, (-.0021, .0, .0021)):      # a lens turns the window over: 三 reads the same
                    for z in np.linspace(-1, 1, 31): q.append([*(np.array([TAP[0], y + dy * st, TAP[2]]) + rt * z * hw * .0036 + e * .0056), .00038, 0, 0, 0, .004, *(MOON * 1.7), 0])
            v = t - h
            if 0 <= v < .5:
                az, sp, up = s.sp[i]
                for b, c, e in zip(az, sp, up):
                    y = LV + e * v - 4.9 * v * v
                    if y > LV: q.append([TAP[0] + np.cos(b) * c * .30 * v, y, TAP[2] + np.sin(b) * c * .30 * v, .0019, 0, 0, 0, .02, 1.1, 1.6, 2.4, 0])
                jh = .10 * np.sin(np.pi * np.clip((v - .07) / .30, 0, 1))           # the Worthington jet
                if jh > .004: pr.append(('bead', T(TAP[0], LV + jh * .45, TAP[2]) @ S(.0046, jh * .55, .0046))); pr.append(('bead', T(TAP[0], LV + jh, TAP[2]) @ S(.0068)))
        L = [Light((.9, 3.1, -4.4), (0, .55, 0), tuple(MOON), 118, 17, .7, .10, near=.6, far=9, vol=.3, bias=.0012), Light((-1.6, 1.8, 1.4), (0, .7, 0), (.40, .56, .82), 3.2, 40, .8, .4, near=.3, far=6, vol=0., bias=.003)]
        return Shot(cam, L, [((.25, 1.0, -.35), MOON * .05, 1.2)], Fog(.02, (.0016, .0026, .0042), .4, 1e9, 0, 0, .5, (0, 0, 0), 6), ((.0062, .0100, .0155), (.0050, .0072, .0100)), None, [], pr, np.array(q, 'f4') if q else None, P=P, ssr=0, ao=.25)

    def drift(s, cam, q, t):
        """Down to the drop: it hangs in the air with the whole window upside down inside it."""
        q = q * (1 - smooth(10.40, 10.86, t)); D = np.array([TAP[0], .637, TAP[2]]); c = orbit(cam, D, 13 * q, 1.02 * q, .004 * q, q ** .7); r = np.linalg.norm(D - c.eye); c.at = c.at + np.array([-.040, -.004, 0]) * smooth(.3, 1, q); c.focus = lerp(cam.focus, r, min(1, q * 2.2)); c.f = lerp(cam.f, 2.4, q); c.near = .02; return c

    def look(s, t): return Look(ev=1.05, blm=.13, hal=.16, stk=.05, sat=1.10, con=1.24, lift=(0, .005, .012))
