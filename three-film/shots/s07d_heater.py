"""热水器里，还有六十升。 Three handles in a row: pull the plug, shut the inlet, open the drain. Then boil it for a minute."""
from .water import *

PLUG = np.array([-.335, 1.455, -.565]); INLET = np.array([.0, 1.450, -.545]); DRAIN = np.array([.335, 1.450, -.535]); BOIL = np.array([-.10, .535, -.30]); PAIL = np.array([.345, .30, -.42])
T1, T2, T3 = 3.55, 5.00, 6.60          # off, shut, open: the three actions fall on the three words


class Set:
    dur = 10.5

    def __init__(s, K):
        s.fist = [curl(K, limb(K, 'you_np'), 0, g) for g in np.linspace(.12, 1.02, 7)]; m = Mesh(); tl = (.24, .26, .26); wh = (.60, .61, .60); br = (.55, .43, .24); mt = (0, .22, 1., 0); W = -.62; r = np.random.default_rng(4)
        m.quad((-3, 0, W), (3, 0, W), (3, 2.9, W), (-3, 2.9, W), tl, (4, .20, 0, .15)); m.quad((-3, 0, 4), (3, 0, 4), (3, 0, W), (-3, 0, W), (.20, .205, .20), (4, .24, 0, .30))
        c = np.array([.0, 1.985, W + .27]); m.lathe([(0, -.62), (.16, -.612), (.215, -.575), (.24, -.52), (.24, .52), (.215, .575), (.16, .612), (0, .62)], wh, (0, .20, 0, 0), 56, T(*c) @ Rz(90)); s.c = c
        (u0, v0), _, (u1, v1), _ = props.uv('litre'); ys = np.linspace(-.060, .040, 13); zs = np.sqrt(.24 ** 2 - ys ** 2) + .0016
        for i in range(12): a, b = i / 12, (i + 1) / 12; m.quad((-.113, c[1] + ys[i], c[2] + zs[i]), (.113, c[1] + ys[i], c[2] + zs[i]), (.113, c[1] + ys[i + 1], c[2] + zs[i + 1]), (-.113, c[1] + ys[i + 1], c[2] + zs[i + 1]), (1., 1., 1.), (14, .3, 0, 0), ((u0, lerp(v0, v1, a)), (u1, lerp(v0, v1, a)), (u1, lerp(v0, v1, b)), (u0, lerp(v0, v1, b))))
        for x in (0, .335): m.cyl((x, 1.72, W + .10), (x, 1.80, W + .16), .026, wh, (0, .25, 0, 0), 18); m.cyl((x, 1.505, W + .075), (x, 1.75, W + .13), .0115, br, mt, 14)
        for x, col in ((0, (.02, .10, .55)), (.335, (.50, .02, .015))): m.cyl((x, 1.655, W + .108), (x, 1.68, W + .114), .0145, col, (0, .4, 0, 0), 16)                   # the blue ring and the red ring
        for x in (0, .335):                                                                              # brass bodies
            m.cyl((x, 1.405, W + .072), (x, 1.505, W + .072), .0185, br, mt, 20); m.cyl((x, 1.490, W + .072), (x, 1.510, W + .072), .0235, br, mt, 6); m.cyl((x, 1.395, W + .072), (x, 1.413, W + .072), .0235, br, mt, 6); m.cyl((x, 1.450, W + .070), (x, 1.450, W + .100), .0125, br, mt, 16)
        m.tube([(0, 1.40, W + .072), (0, 1.33, W + .070), (0, 1.27, W + .045), (0, 1.25, W - .01)], .0115, br, mt, 14); m.tube([(.335, 1.40, W + .072), (.335, 1.375, W + .076), (.336, 1.350, W + .092), (.338, 1.335, W + .115)], [.0125, .0125, .0120, .0125], br, mt, 16)          # drain spout
        m.box((-.335, 1.468, W + .010), (.150, .150, .020), (.62, .62, .60), (0, .22, 0, 0), None, .012); m.box((-.335, 1.468, W + .021), (.118, .118, .004), (.55, .55, .53), (0, .25, 0, 0), None, .004)
        for dx, dy, a in ((-.022, -.006, 0), (.022, -.006, 0), (0, .032, 0)): m.box((-.335 + dx, 1.458 + dy, W + .0235), (.005, .018, .003), (.01, .01, .01), (0, .9, 0, 0))
        # a stool, a camping stove, a pot; a pail under the spout
        m.box((-.10, .335, -.30), (.46, .03, .38), (.26, .16, .09), (3, .5, 0, .3), None, .006, True); [m.box((-.10 + a * .19, .16, -.30 + b * .15), (.03, .32, .03), (.22, .13, .075), (3, .6, 0, .2), None, .003, True, 'Y') for a in (-1, 1) for b in (-1, 1)]
        X = T(-.10, .35, -.30); m.box((-.10, .372, -.30), (.27, .044, .22), (.06, .065, .07), (7, .35, .3, 0), None, .010); m.cyl((-.10, .394, -.30), (-.10, .408, -.30), .046, (.16, .16, .17), mt, 28)
        for a in np.arange(4) * np.pi / 2 + .4: m.tube([(-.10 + np.cos(a) * .050, .400, -.30 + np.sin(a) * .050), (-.10 + np.cos(a) * .060, .428, -.30 + np.sin(a) * .060), (-.10 + np.cos(a) * .112, .428, -.30 + np.sin(a) * .112)], .0042, (.07, .07, .07), (0, .4, .6, 0), 8)
        h, R = .125, .118; P0 = T(-.10, .432, -.30); m.lathe([(0, .0), (R * .92, .0), (R, .018), (R, h), (R * 1.04, h + .002), (R * 1.035, h + .008), (R * .975, h + .004), (R * .97, .02), (0, .008)], (.60, .60, .57), (0, .13, 0, 0), 56, P0); m.lathe([(R * .985, h - .001), (R * 1.045, h + .003), (R * 1.045, h + .010), (R * .98, h + .010)], (.05, .10, .30), (0, .15, 0, 0), 56, P0)
        for sg in (-1, 1): m.tube([(sg * R * .99, h * .72, -.040), (sg * (R + .042), h * .76, -.036), (sg * (R + .042), h * .76, .036), (sg * R * .99, h * .72, .040)], .0065, (.05, .05, .05), (0, .4, 0, 0), 10, P0)
        disc(m, -.10, .432 + h * .82, -.30, R * .965, .10, .31, (.10, .13, .15)); s.yb = .432 + h * .82; s.Rb = R * .93
        Rp = .150; hp = .27; m.lathe([(0, .0), (Rp * .74, .0), (Rp * .97, hp * .93), (Rp * 1.04, hp * .94), (Rp * 1.04, hp), (Rp * .985, hp), (Rp * .95, hp * .9), (Rp * .72, .01), (0, .01)], (.03, .09, .30), (0, .28, 0, 0), 44, T(PAIL[0], .0, PAIL[2])); disc(m, PAIL[0], .155, PAIL[2], Rp * .84, .15, .47, (.10, .13, .15)); s.yp = .155; m.tube([(PAIL[0] + np.cos(b) * Rp * 1.03, hp * .95 + np.sin(b) * Rp * .35, PAIL[2] - np.sin(b) * Rp * .9) for b in np.linspace(0, np.pi, 20)], .0045, (.5, .5, .5), (0, .3, .9, 0), 8)
        K.add_set('hset', m.done())
        for n, col in (('levb', (.02, .10, .55)), ('levr', (.50, .02, .015))):                       # quarter-turn handles, pivot at the origin
            g = Mesh(); g.cyl((0, 0, .0), (0, 0, .012), .011, br, mt, 16); g.box((0, .032, .010), (.021, .078, .0055), col, (0, .28, 0, 0), None, .0025); g.cyl((0, .066, .0075), (0, .066, .0128), .0112, col, (0, .28, 0, 0), 18); g.cyl((0, 0, .012), (0, 0, .017), .006, (.5, .5, .5), mt, 6); K.add_set(n, g.done())
        p = Mesh(); p.lathe([(0, 0), (.0225, 0), (.0245, .006), (.0225, .024), (.0135, .036), (.0085, .042), (.0070, .062), (0, .062)], (.07, .07, .075), (0, .38, 0, 0), 26, Rx(90) @ S(1.15, 1, .9))
        for dx, dy in ((-.0110, -.003), (.0110, -.003), (0, .012)): p.box((dx, dy, -.0085), (.0035, .0085, .019), br, mt)
        K.add_set('plug', p.done()); f = Mesh(); f.sphere((0, 0, 0), 1., (.75, .82, .88), (0, .03, .1, 0), 14); K.add_set('bub', f.done()); j = Mesh(); j.lathe([(0, 0), (.0062, 0), (.0056, .3), (.0046, 1.), (0, 1.)], (.45, .55, .64), (0, .03, .35, 0), 16); K.add_set('hjet', j.done()); led = Mesh(); led.sphere((0, 0, 0), .0055, (1., .10, .05), (6, .3, 0, 0), 14); K.add_set('hled', led.done())
        c_ = Mesh(); c_.cyl((0, 0, 0), (0, 1, 0), 1., (.05, .05, .055), (0, .45, 0, 0), 10, caps=False); K.add_set('cordseg', c_.done())
        s.me = Grab('you_np:Right'); s.arm_home = np.array([-.20, 1.10, -.36])

    def hand(s, t):
        """Where the hand is, how far the plug is out, and how far the handles have turned."""
        pull = smooth(T1 - .02, T1 + .22, t); g1 = PLUG + [0, -.015, .058] + np.array([-.02, -.05, .10]) * pull; up = [.0, .058, .022]; a2 = smooth(T2, T2 + .34, t) * 90; a3 = smooth(T3, T3 + .34, t) * 90; tip = lambda c, a: c + np.array([np.sin(np.radians(a)) * .058, np.cos(np.radians(a)) * .058, .026])
        g2, g3 = tip(INLET + [0, 0, .01], a2), tip(DRAIN + [0, 0, .01], a3); w1, w2 = smooth(2.75, 3.35, t), smooth(T1 + .55, T2 - .12, t); w3 = smooth(T2 + .62, T3 - .12, t); w4 = smooth(T3 + .55, T3 + 1.3, t)
        p = lerp(s.arm_home, g1, w1); drop = smooth(T1 + .30, T1 + .62, t); p = lerp(p, g2, w2) + np.array([0, -.02, .05]) * np.sin(np.pi * w2); p = lerp(p, g3, w3) + np.array([0, -.02, .05]) * np.sin(np.pi * w3); p = lerp(p, [.36, 1.02, -.22], w4)
        grip = (smooth(3.25, 3.45, t) * (1 - smooth(T1 + .30, T1 + .42, t)) + smooth(T2 - .16, T2, t) * (1 - smooth(T2 + .45, T2 + .6, t)) + smooth(T3 - .16, T3, t) * (1 - smooth(T3 + .45, T3 + .6, t))); return p, pull, a2, a3, grip

    def at(s, t):
        p, pull, a2, a3, grip = s.hand(t); w = wobble(t, 5, .22); pr = [('hset', None)]; q = []; fl = smooth(T3 + .18, T3 + .55, t); k = smooth(7.05, 8.25, t); k0 = ease(np.clip(t / 7., 0, 1), 1.3)
        eye = lerp(lerp((.10, 1.84, 1.10), (.03, 1.485, .62), smooth(.9, 3.0, t)) + [0, 0, -.05 * k0], (.13, .80, .62), k) + np.array([.004, .004, 0]) * w; at = lerp(lerp((.0, 1.935, -.45), (.02, 1.468, -.55), smooth(.9, 3.0, t)), (.075, .455, -.33), k); cam = Cam(eye, at, lerp(36, 32, k), focus=np.linalg.norm(at - eye), f=5.0)
        d = smooth(T1 + .34, T1 + .60, t); sw = np.exp(-max(0, t - T1 - .6) * 1.6) * np.sin((t - T1 - .6) * 9) * (t > T1 + .6) * .35     # the plug drops and swings on its cord
        root = np.array([-.52, 1.62, -.59]); P0 = lerp(PLUG, p + [0, .015, -.058], pull) if t < T1 + .34 else None
        hang = root + np.array([.05 + .10 * sw, -.36, .035]); Pp = P0 if P0 is not None else lerp(PLUG + np.array([-.02, -.05, .10]), hang, d); Rp = Rx(lerp(0., -82., d)); pr.append(('plug', T(*Pp) @ Rz(np.degrees(sw) * .4) @ Rp)); tail = (T(*Pp) @ Rp @ [0, 0, .06, 1])[:3]; c1 = tail + (Rp @ [0, 0, .10, 0])[:3]
        u = np.linspace(0, 1, 90)[:, None]; b = (1 - u) ** 3 * tail + 3 * (1 - u) ** 2 * u * c1 + 3 * (1 - u) * u ** 2 * (root + [0, -.10, .04]) + u ** 3 * root;
        s.cord(pr, b); pr += [('levb', T(*INLET) @ Rz(-a2)), ('levr', T(*DRAIN) @ Rz(-a3)), ('hled', T(.30, 1.785, -.62 + .27 + .118 + .006), (1., .12, .06, 5. * (1 - smooth(T1 + .04, T1 + .10, t))))]
        if fl > 0:                                                                                     # sixty litres, set free
            r = np.random.default_rng(3); n = 420; a, rd, ph, bb = r.uniform(0, 6.28, n), .0062 * np.sqrt(r.random(n)), r.random(n), r.uniform(.25, 1., n) ** 2; H = 1.332 - s.yp; u = (ph + t * 4.4) % 1; fall = u * H; keep = fall < H * np.clip((t - T3 - .15) / .38, 0, 1) ** 2; x = .338 + .02 * u; z = -.505 + .085 * np.sqrt(u); wd = 1 - .3 * u
            q.append(np.stack([x + np.cos(a) * rd * wd, 1.334 - fall, z + np.sin(a) * rd * wd, np.full(n, .0013), np.zeros(n), .012 + .03 * u, np.zeros(n), np.full(n, .012), *np.outer((.95, .92, .86), bb * .85 * fl), np.ones(n)], 1)[keep])
            f = np.floor(t * 24 + .5); r = np.random.default_rng(int(f)); n = 70; a = r.uniform(0, 6.28, n); v = r.uniform(.2, .8, n); vy = r.uniform(.3, 1.3, n); dt = r.uniform(0, .16, n); q.append(np.stack([.36 + np.cos(a) * v * dt, s.yp + vy * dt - 4.9 * dt * dt, -.42 + np.sin(a) * v * dt, np.full(n, .0009), np.cos(a) * v * .007, (vy - 9.8 * dt) * .007, np.sin(a) * v * .007, np.full(n, .012), *np.outer((.95, .92, .86), r.uniform(.1, .8, n) * (t > T3 + .5)), np.ones(n)], 1))
        # the stove: a crown of blue flames, a rolling boil, steam
        r = np.random.default_rng(8); n = 34; a = np.arange(n) / n * 2 * np.pi; hh = .024 * (1 + .25 * np.sin(t * 23 + a * 7) + .15 * np.sin(t * 41 + a * 3)); ex = np.concatenate([np.stack([-.10 + np.cos(a) * (.050 + .034 * k_ ** 1.4), .408 + hh * k_ ** .7, -.30 + np.sin(a) * (.050 + .034 * k_ ** 1.4), np.full(n, .0042 * (1 - .55 * k_)), np.cos(a) * .002, hh * .30, np.sin(a) * .002, np.full(n, .01), *np.outer(np.array((.40, 1.1, 4.6)) * (1.3 - .8 * k_), np.ones(n)), np.ones(n)], 1) for k_ in (.15, .5, .85)]); q.append(ex)
        bt = np.random.default_rng(12); n = 46; ph = bt.random(n); rr = s.Rb * np.sqrt(bt.random(n)); th = bt.uniform(0, 6.28, n); sp = bt.uniform(2.2, 4.2, n)
        for i in range(n):
            u = (ph[i] + t * sp[i]) % 1; c_ = np.floor(ph[i] + t * sp[i]); th_ = th[i] + c_ * 2.4; rr_ = s.Rb * np.sqrt((bt.random() * .0 + ((c_ * .618 + ph[i]) % 1))); sz = (.004 + .010 * ((i * .37) % 1)) * np.sin(np.pi * min(1, u * 1.15)) ** .6
            if u < .87: pr.append(('bub', T(-.10 + np.cos(th_) * rr_, s.yb - sz * .25, -.30 + np.sin(th_) * rr_) @ S(sz, sz * .72, sz)))
        n = 90; ph = r.random(n); u = (ph + t * .42 * r.uniform(.8, 1.2, n)) % 1; a0 = r.uniform(0, 6.28, n); r0 = s.Rb * np.sqrt(r.random(n)); sx = -.10 + np.cos(a0) * r0 * (1 - .3 * u) + .05 * u * np.sin(t * 1.3 + a0) + .06 * u; q.append(np.stack([sx, s.yb + .01 + u * .62, -.30 + np.sin(a0) * r0 * (1 - .3 * u) + .03 * u, .022 + .075 * u, np.zeros(n), np.zeros(n), np.zeros(n), np.full(n, .10), *np.outer((.95, .86, .72), .13 * np.sin(np.pi * np.clip(u * 1.02, 0, 1)) ** 1.3 * r.uniform(.4, 1.2, n)), np.zeros(n)], 1))
        M = s.me.pose(t, p, p + [.13, -.40, .27], (-.30, .84, -.42), (-.10, -.45, -.88), .10 + .62 * grip, (.8, -.5, .3), .15 + .85 * grip)
        P = slits_at(-2.0, env=(.014, .018, .024), power=4.5, cy=1.9, sc=.6); hz = (np.floor(t / .19 - np.arange(3) / 3.) + np.arange(3) / 3.) * .19
        for i in range(3): P[11 + i] = [(.345, -.13, -.06)[i], (-.42, -.27, -.34)[i], max(hz[i], .01), .22]
        tgt = lerp(lerp(lerp([.0, 1.96, -.4], PLUG, smooth(1.3, 2.9, t)), INLET, smooth(T1 + .5, T2 - .2, t)), DRAIN, smooth(T2 + .6, T3 - .2, t)); tgt = lerp(tgt, [.10, .42, -.35], k); lp = lerp([-.62, 1.72, .70], [-.55, 1.35, .75], k)       # a torch in the other hand leads the eye: off, shut, open
        L = [Light(lp, tgt, (1., .76, .50), 7.2, lerp(15, 23, k), .95, .012, near=.2, far=6, vol=.35, bias=.0006), Light((1.7, 2.7, .9), (.0, 1.3, -.6), tuple(MOON), 9.0, 40, .9, .10, near=.4, far=8, vol=0., bias=.0015)]
        return Shot(cam, L, [((-.10, .42, -.26), np.array((.10, .30, 1.0)) * .035, .35)], Fog(.03, (.0016, .0026, .0042), .4, 1e9, 0, 0, .5, (0, 0, 0), 6), ((.0072, .0100, .0148), (.0050, .0072, .0100)), None, [(s.fist[int(round(np.clip(grip, 0, 1) * 6))], 0, M, (1., 1., 1.))] if t > 2.6 and k < .98 else [], pr, np.concatenate(q).astype('f4'), P=P, ssr=0, ao=.5)

    def cord(s, pr, b):
        for i in range(0, 88, 2): d = b[i + 2] - b[i]; L_ = np.linalg.norm(d); Y = d / L_; X_ = nrm(np.cross(Y, [.3, .1, 1.])); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = X_ * .0040, d * 1.06, np.cross(X_, Y) * .0040, b[i]; pr.append(('cordseg', M))

    def look(s, t): return Look(ev=1.05, blm=.13, hal=.18, stk=.04, sat=1.14, con=1.22, lift=(0, .005, .011))
