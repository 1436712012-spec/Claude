"""The river. Seen from above, a stampede is water: you do not outrun it, you do not climb it, you let it carry you and work your way to the bank."""
from .s04_street import *

BANK = -3.50; FROM, TO = np.array([-6.9, 1.55]), np.array([4.1, BANK]); GO = (.9, 7.1)      # he crosses on the diagonal between these seconds
LANES = np.array([-2.55, -1.75, -.95, -.15, .65, 1.45, 2.25, 3.05, 3.85]); WALL = -4.02


def me(t):
    """Where the diagonal has taken him."""
    k = np.clip((t - GO[0]) / (GO[1] - GO[0]), 0, 1); k = k + .012 * np.sin(k * 2 * np.pi * 3); return FROM + (TO - FROM) * k


class Set:
    dur = 9.25

    def __init__(s, K):
        g = Mesh(); g.ground(-60, 60, WALL, 30, (2, 2), 0, (.060, .062, .066), (1, .8, 0, 0)); r = np.random.default_rng(9)
        for i in range(-3, 9): g.quad((-24 + i * 6.4, .004, 1.02), (-21 + i * 6.4, .004, 1.02), (-21 + i * 6.4, .004, .92), (-24 + i * 6.4, .004, .92), (.55, .50, .32), (11, .6, 0, 0))
        g.box((0, .05, WALL + .52), (120, .10, 1.04), (.15, .15, .15), (2, .8, 0, 0), None, .02); g.box((0, 1.6, WALL - 2.6), (120, 3.2, 5.2), (.045, .045, .047), (2, .9, 0, 0))                                   # pavement and the shops
        for i in range(24): g.box((-30 + i * 2.6, 3.24, WALL - .05), (2.5, .07, .26), np.array((.12, .11, .10)) * r.uniform(.5, 1.2), (7, .5, .4, 0))
        for i in range(260): x, z = r.uniform(-15, 15), r.uniform(WALL + .2, 7); g.box((0, 0, 0), (r.uniform(.10, .34), .004, r.uniform(.08, .24)), np.array((.42, .41, .38)) * r.uniform(.3, 1), (0, .9, 0, 0), T(x, .012 if z > WALL + 1.05 else .112, z) @ Ry(r.uniform(0, 180)))
        K.add_set('river', g.done()); bodies(K, ['you', 'girl', 'elder', 'you_np'] + ZED); s.run = []
        for j, z in enumerate(LANES):                            # nine lanes, each at its own pace, so that nobody runs through anybody
            v = 4.15 + .55 * np.sin(j * 2.1); x = 7.2 + r.uniform(0, 1)
            while x > -27:
                q = Runner(int(r.integers(9000)), (0, 0, 0), np.pi / 2 + r.normal() * .03, 1, body=['girl', 'elder', 'z4', 'z0', 'z2', 'z6', 'z3', 'you_np'][int(r.integers(8))]); q.x0, q.z0, q.vx = x, z + r.normal() * .09, v; q.tint = tuple(np.array(q.tint) * r.uniform(.7, 1.15)); x -= r.uniform(1.25, 2.3)
                tt = np.linspace(0, 9.3, 187); h = np.array([me(t) for t in tt]); dx, dz = q.x0 + v * tt - h[:, 0], q.z0 - h[:, 1]
                if (np.hypot(dx / 1.12, dz / .62) < 1).any(): continue           # the pockets he moves through
                s.run.append(q)
        s.dead = []
        for i in range(30): z = r.uniform(-2.5, 4.1); s.dead.append(Dead(860 + i, (-25.5 - 10. * r.random(), 0, z), np.pi / 2 + r.normal() * .08, dur=9.5, lod=1, rate=1.9, tint=tuple(np.array((.55, .72, .82)) * r.uniform(.5, .85)), slump=1.2))
        for d in s.dead:                                          # they follow the noise: faster than they should be able to
            d.draw(0); x0 = d.xz[0]; d.draw(6.); v = max(d.xz[0] - x0, .4) / 6.; d.push = max(0., 3.55 - v)
        s.you = Actor(BODY['you'], '91_18', 1.2, 0., (0, 0, 0), rate=1.35, window=4.); s.still = Actor(BODY['you'], '77_02', .3, np.pi / 2 - .5, (0, 0, 0), stay=True, rate=.6)

    def at(s, t):
        cx = -.4 + 1.1 * smooth(.5, 8.5, t); w = wobble(t, 5, .2); cam = Cam((cx + .05 * w[0], 25.2 - 1.0 * smooth(0, 9.25, t), -.52 + .05 * w[1]), (cx + .05 * w[0], 0, -.52 + .05 * w[1]), 45, focus=25, f=0., roll=.05 - .045 * smooth(0, 9.25, t)); p = me(t); d = TO - FROM; h = np.arctan2(d[0], d[1])
        L = [Light((-22, 5.2, 7.6), (0, .3, -.4), (1., .74, .44), 3500, 32, .5, .10, near=1, far=54, vol=.5), Light((19, 8.5, 7.5), (1, 0, -1), (.36, .62, 1.), 330, 42, .7, .25, near=1, far=48, vol=.3)]
        ch = []
        for q in s.run:
            x = q.x0 + q.vx * t
            if not -14 < x < 14: continue
            q.a.pos[:] = 0; n, l, M, tt = q.draw(t); M = M.copy(); M[:, 0, 3] += x - q.v * q.sp * q.a.scale * t; M[:, 2, 3] += q.z0; ch.append((n, l, M, tt))
        for a in s.dead:
            n, l, M, tt = a.draw(t); M = M.copy(); M[:, 0, 3] += a.push * t
            if -14 < M[0, 0, 3] + (M[0, :, :3] @ [0, .95, 0])[0] < 14: ch.append((n, l, M, tt))
        go = smooth(GO[1] - .35, GO[1] + .25, t)
        if t < GO[1] + .02: s.you.heading = h; s.you.Ry = ry(np.array(h)); s.you.pose(t); o = np.array([p[0], 0, p[1]]) - s.you.P[0] * [1, 0, 1]; c = np.array([p[0], 1.30, p[1]]); f = np.array([np.sin(h), 0, np.cos(h)]); R = face_right(h); M = s.you.pose(t, offset=o, reach={'Right': (c + f * .30 + R * .06, (.3, -1, 0)), 'Left': (c + f * .30 - R * .06 + [0, .05, 0], (-.3, -1, 0))})
        else: c = np.array([p[0], 1.30, p[1]]); M = s.still.pose(t, offset=np.array([p[0], .10, p[1]]), yaw=-.55 * smooth(GO[1], GO[1] + .8, t))
        ch.append(('you', 0, M, (1.5, 1.45, 1.4)))
        q = np.random.default_rng(5); n = 700; rp = q.uniform((-14, 0, -7), (14, 22, 7), (n, 3)); rp[:, 1] = (rp[:, 1] - t * q.uniform(8, 10, n)) % 22; rain = np.concatenate([rp, np.full((n, 1), .004), np.tile([.01, -.34, .01], (n, 1)), np.full((n, 1), .05), np.outer(np.full(n, .20), (1, .92, .8)), np.ones((n, 1))], 1).astype('f4')
        sx = lerp(2.5, 20., smooth(0, 7, t)); rings = [(sx, .8, 3.4 * ((t * .8 + i / 3) % 1) + .8, .55 * (1 - (t * .8 + i / 3) % 1)) for i in range(3)] if t < 6 else []
        return Shot(cam, L, [], Fog(.018, (.006, .010, .015), .3, 3., 0, .5, .2, (.4, 0, .2), 40), ((.0045, .0085, .014), (.002, .003, .004)), None, ch, [('river', None)], rain, rings, P=[[]] * 15 + [[.60, .6, 0, 0]], ssr=0, ao=.5)

    def look(s, t): return Look(ev=1.15, blm=.13, hal=.26, sat=1.08, con=1.34, lift=(0, .006, .012), gain=(1.02, 1., .97))
