"""The bank. He has his back to a shutter and his forearms over his chest. The living pass, then the others - close enough to smell."""
from .s04_street import *

HERO = np.array([.42, 0, -12.02]); NEAR = 3.45       # when one of them stops in front of him


class Set:
    dur = 6.5

    def __init__(s, K):
        bodies(K, ['you', 'girl', 'elder', 'you_np'] + ZED); r = np.random.default_rng(31); m = Mesh(); m.ground(-60, 60, -40, 20, (2, 2), 0, (.055, .058, .062), (1, .8, 0, 0)); m.box((0, .07, -9.2), (120, .14, 7.6), (.13, .13, .13), (2, .8, 0, 0), None, .02)
        x = -40.
        for i in range(11):
            w = r.uniform(6, 9); c = np.array((.10, .10, .10)) * r.uniform(.6, 1.2); m.box((x + w / 2, 7, -17), (w - .1, 14, 8), c, (2, .85, 0, 0)); x += w
        q = Mesh()                                                                                                # rolling shutters, slat by slat, with what winters do to them
        for i in range(-5, 6):
            cx = i * 2.55; q.box((cx + 1.275, 1.6, -12.36), (.16, 3.2, .34), (.17, .16, .15), (2, .8, 0, 0), None, .012); col = [(.17, .19, .20), (.10, .15, .17), (.20, .17, .13), (.13, .14, .15)][(i * 3) % 4]
            for k in range(30): q.box((cx, .10 + k * .098, -12.33), (2.36, .088, .030), np.array(col) * (1 + .10 * np.sin(k * 7.3 + i)), (7, .42, .55, 0), None, .012)
            q.box((cx, 3.18, -12.24), (2.5, .36, .34), np.array(col) * .7, (7, .5, .4, 0), None, .02)
        q.quad((.98, 1.02, -12.298), (1.36, 1.03, -12.298), (1.35, 1.55, -12.298), (.97, 1.54, -12.298), (.62, .60, .56), (14, .8, 0, 0), props.uv('poster')); K.add_set('shut', q.done())
        for nm, x in (('shopA', -4.6), ('shopB', 5.4)): m.box((x, 3.85, -12.2), (6.0, .95, .3), (.05, .05, .05), (0, .8, 0, 0)); m.quad((x - 2.7, 3.45, -12.04), (x + 2.7, 3.45, -12.04), (x + 2.7, 4.28, -12.04), (x - 2.7, 4.28, -12.04), (1, 1, 1), (14, .5, 0, .06), props.uv(nm))
        for i in range(60): x, z = r.uniform(-6, 6), r.uniform(-12, -4); m.box((0, 0, 0), (r.uniform(.08, .30), .003, r.uniform(.08, .22)), np.array((.42, .41, .38)) * r.uniform(.3, 1), (0, .9, 0, 0), T(x, .146, z) @ Ry(r.uniform(0, 180)))
        K.add_set('kerbw', m.done()); s.run = []
        for i in range(26): z = r.choice([-8.9, -7.9, -6.8, -5.6]) + r.uniform(-.2, .2); s.run.append(Runner(700 + i, (3.2 - 13.5 * (i / 25.) + r.uniform(-.4, .4), .14 if z < -5.4 else 0, z), np.pi / 2 + r.normal() * .04, 0))
        s.dead = []
        for i, (x, z, sd) in enumerate(((-6.4, -8.4, 1), (-7.6, -9.7, 2), (-9.2, -7.4, 3), (-9.6, -9.0, 4), (-11.0, -8.0, 5), (-12.6, -9.6, 7), (-13.4, -7.6, 8), (-14.2, -8.9, 9), (-5.2, -7.9, 11), (-4.4, -9.4, 12), (-6.0, -6.6, 13), (-3.6, -7.0, 14), (-16.0, -8.2, 15), (-17.0, -7.0, 16))): d = Dead(9100 + sd, (x, .14, z), np.pi / 2 + r.normal() * .06, dur=6.5, lod=0, rate=1.25); d.draw(0); x0 = d.xz[0]; d.draw(5.); v = max(.3, (d.xz[0] - x0) / 5.); d.push = max(0, 1.75 - v); tt = np.linspace(3.1, 6.5, 60); xx = x + max(v, 1.75) * tt; cx = -1.55 + 1.45 * (tt / 6.5); ln = cx + (HERO[0] - cx) * (z + 4.7) / (HERO[2] + 4.7); s.dead += [d] if (np.abs(xx - ln) > .62).all() else []
        s.sniff = Dead(9207, (-5.35, .14, -11.30), np.pi / 2, dur=6.5, lod=0, body='z1', clipname='91_16', rate=1.0, slump=.9); s.sniff.p.update(armL=-.10, armR=-.10, roll=.10, side=.02, hunch=.30, neck=.25); d = s.sniff; d.draw(0); x0 = d.xz[0]; d.draw(NEAR); d.v = (d.xz[0] - x0) / NEAR; d.push = (HERO[0] - .86 - d.xz[0]) / NEAR
        s.n = curl(K, 'you', .45, .30); s.you = Actor(BODY['you'], '77_02', .4, .0, HERO, stay=True, rate=.55)

    def at(s, t):
        w = wobble(t, 8, .35); k = .12 * smooth(0, 3.0, t) + .88 * smooth(2.3, 6.1, t); e = np.array([-1.55 + 1.62 * k, 1.50 + .04 * k, -3.9 - 3.3 * k]); cam = Cam(e + np.array([.02, .015, 0]) * w, (.12 - .06 * k, 1.40 + .07 * k, -12), 50, focus=np.linalg.norm(HERO[[0, 2]] - e[[0, 2]]) - .15, f=9.); c = HERO + [0, 0, 0]
        br = .012 * np.sin(t * 2.1) * (1 - smooth(NEAR - .3, NEAR, t)); hush = smooth(NEAR - .5, NEAR + .1, t); R = face_right(0.); s.you.pose(t); ch_ = s.you.P[BI['Spine1']].copy()
        M = s.you.pose(t, add={'LowerBack': axis(R, -.05), 'Spine1': axis(R, -.05 - br), 'Neck': axis(R, -.10)}, look=(-.62 + 1.25 * smooth(1.6, 6.0, t) - .5 * hush * (1 - smooth(5.2, 6.2, t)), -.04), reach={'Left': (ch_ + [.055, .055, .315 + br], (1., -.10, .10)), 'Right': (ch_ + [-.105, .050, .335 + br], (-1., -.10, .10))}, palm={'Left': hold('Left', (-1, .10, .08), (0, -.15, -1)), 'Right': hold('Right', (1, .12, -.10), (0, -.25, -1))}, grip={'Left': (.30, .2), 'Right': (.15, .2)})
        ch = [(s.n, 0, M, (1.25, 1.2, 1.15))]
        for a in s.run:
            n, l, X, tt = a.draw(t)
            if -9 < X[0, 0, 3] + (X[0, 0, :3] @ [0, .95, 0]) < 9: ch.append((n, l, X, tt))
        for d in s.dead: n, l, X, tt = d.draw(t); X = X.copy(); X[:, 0, 3] += d.push * t; ch.append((n, l, X, tt))
        d = s.sniff; u = t - NEAR
        if u < 0: n, l, X, tt = d.draw(t); X = X.copy(); X[:, 0, 3] += d.push * t
        else:                                                   # it stops. It listens. There is nothing to hear.
            a = d.a; g = smooth(1.55, 2.3, u); tw = NEAR + .12 * (1 - np.exp(-u / .1)) + max(0, u - 1.7) * g; ys = -.62 * smooth(.12, .7, u) * (1 - smooth(1.45, 2.2, u)); X = a.pose(t, tw=tw, add=d.add(d.h, t), look=(ys, -.10 * smooth(.3, .8, u) + .05 * np.sin(u * 7) * (u < 1.5))); X = X.copy(); X[:, 0, 3] += d.push * NEAR + d.push * max(0, u - 1.7) * g; n, l, tt = d.name, 0, d.tint
        ch.append((n, 0, X, (1.1, 1.1, 1.1)))
        fl = 1 + .10 * np.sin(t * 9.1) * np.sin(t * 5.3) + .05 * np.sin(t * 23); L = [Light((-8.6, 1.55, -9.9), (.5, 1.35, -12.1), (1., .50, .18), 560 * fl, 24, .9, .22, near=.6, far=30, vol=.75, bias=.0012), Light((6.5, 6.0, -3.0), (0, 1.0, -12), (.40, .62, 1.), 46, 30, .8, .5, near=1, far=30, vol=.10, bias=.0015)]
        q = np.random.default_rng(5); n = 700; p = q.uniform((-6, 0, -11.8), (6, 5, -8.2), (n, 3)); p[:, 1] = (p[:, 1] - t * q.uniform(7.5, 9, n)) % 5; rain = np.concatenate([p, np.full((n, 1), .0015), np.tile([.02, -.28, .01], (n, 1)), np.full((n, 1), .05), np.outer(.30 * np.exp(-((p[:, 0] + 3) / 3.5) ** 2) + .05, (1, .75, .5)), np.ones((n, 1))], 1).astype('f4')
        return Shot(cam, L, [((-.9, 1.9, -10.2), np.array((1., .58, .26)) * .16 * fl, 3.)], Fog(.045, (.005, .006, .008), .70, 5., 0, .6, .16, (.6, .02, .1), 30), ((.0030, .0046, .0074), (.0012, .0016, .0021)), None, ch, [('kerbw', None), ('shut', None)], rain, P=[[]] * 15 + [[.55, .9, 0, 0]], ao=.6)

    def look(s, t): return Look(ev=1.0, blm=.14, hal=.28, stk=.03, sat=1.10, con=1.26, lift=(0, .005, .010), gain=(1.03, 1., .95))
