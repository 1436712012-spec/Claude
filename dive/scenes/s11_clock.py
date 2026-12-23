"""11 Behind the dial. Everything that keeps the time is still turning, and the whole of it turns round you."""
from props import *


def gear(r, n, t, mat, hole=.12, spokes=5, rim=.16, z=.0):
    """A wheel: teeth, a rim, curved arms, a hub."""
    th = 2 * pi / n; d = r * 2.1 / n; out = []
    for i in range(n):
        for a, q in ((-.50, r - d), (-.27, r - d), (-.14, r + d * .72), (0, r + d), (.14, r + d * .72), (.27, r - d)): out.append((q * math.cos(th * (i + a)), q * math.sin(th * (i + a))))
    m = len(out); R1 = r - d - rim * r; inn = [(R1 * math.cos(math.atan2(y, x)), R1 * math.sin(math.atan2(y, x))) for x, y in out]; v = [(x, y, z_) for z_ in (t / 2, -t / 2) for lst in (out, inn) for x, y in lst]; f = []
    for i in range(m): j = (i + 1) % m; f += [(i, j, m + j, m + i), (2 * m + j, 2 * m + i, 3 * m + i, 3 * m + j), (j, i, 2 * m + i, 2 * m + j), (m + i, m + j, 3 * m + j, 3 * m + i)]
    o = [mesh("teeth", v, f, mat)]; h = r * .24; o.append(lathe([(hole * r, t * .9), (h * .8, t * .9), (h, t * .7), (h, -t * .7), (h * .8, -t * .9), (hole * r, -t * .9), (hole * r, t * .9)], mat, 64))
    for s in range(spokes):
        a0 = s * 2 * pi / spokes; q = np.linspace(0, 1, 12); L = h * .9 + (R1 + .01 * r - h * .9) * q; an = a0 + .55 * q ** 1.5; w = r * (.075 - .03 * np.sin(q * pi)); c = np.stack([L * np.cos(an), L * np.sin(an)], 1); d_ = np.gradient(c, axis=0); d_ /= np.linalg.norm(d_, axis=1)[:, None]; nn = np.stack([-d_[:, 1], d_[:, 0]], 1); V = [(*(c[i] + s_ * w[i] * nn[i]), z_) for i in range(12) for s_ in (-1, 1) for z_ in (t * .4, -t * .4)]; F = []
        for i in range(11): b = i * 4; F += [(b, b + 4, b + 6, b + 2), (b + 1, b + 3, b + 7, b + 5), (b, b + 1, b + 5, b + 4), (b + 2, b + 6, b + 7, b + 3)]
        o.append(mesh("arm", V, F, mat))
    return join(o)


def build(k):
    rng = np.random.default_rng(11); Y = 8.4
    def turned(name, col, rough): m = M(name); p = m.sep(m.n("TexCoord", "Object")); r = m.math("SQRT", m.add(m.mul(p[0], p[0]), m.mul(p[1], p[1]))); ring = m.noise(130, 3, .6, m.n("CombineXYZ", 0, None, i0=r)); ro = m.add(rough, m.add(m.mul(m.math("SUBTRACT", ring, .5), .22), m.mul(m.grime(3, .5, .75), .22))); c = m.mix(m.grime(2.2, .45, .75), col, tuple(a * .42 for a in col)); return m.done(m.bsdf(c, ro, 1., m.bump(ring, .10, .002), Anisotropic=.6))
    br = turned("brass", (.92, .60, .22), .20); cu = turned("copper", (.88, .40, .20), .22); sl = turned("steel", (.72, .74, .78), .16); gd = turned("gold", (.98, .74, .36), .14); blu = metal("blued", (.05, .10, .34), .16, .2); ruby = M("ruby"); ruby = ruby.done(ruby.bsdf((.95, .02, .06), .02, 0., None, Transmission_Weight=.75, IOR=1.76, Emission_Color=(.9, .01, .04), Emission_Strength=.5))
    g = [gear(1., n, .10, mt, .10, sp) for n, mt, sp in ((48, br, 5), (72, gd, 6), (30, cu, 4), (96, br, 5), (60, sl, 5))]; [setattr(q, "location", (0, 0, -40)) for q in g]
    def put(i, x, y, z, r, tilt=(0, 0)): again(g[i], (x, y, z), (pi / 2 + tilt[0], rng.uniform(0, 1), tilt[1]), (r, r, r if r < 1 else 1.3)); lathe([(0, .5), (.05 * r, .5), (.055 * r, -.5), (0, -.5)], sl, 24, (x, y, z), (pi / 2 + tilt[0], 0, tilt[1]), scale=(1, 1, .9)); lathe([(.045 * r, 0), (.13 * r, 0), (.14 * r, .02 * r), (.045 * r, .03 * r)], ruby, 40, (x, y - .13 * max(r, 1) * .6, z), (pi / 2, 0, 0))
    for i, x, y, z, r in ((1, -1.55, 1.1, 2.6, 1.05), (0, 1.60, 1.5, .55, 1.0), (4, 1.45, 2.3, 2.75, .72), (3, -1.95, 2.8, .35, 1.25), (2, .95, 3.0, -.62, .55), (1, 2.15, 3.8, 1.7, 1.2), (0, -1.45, 4.2, 2.9, .85), (4, -1.40, 4.7, .9, .62), (2, 1.25, 5.0, 3.2, .62), (3, 1.75, 5.6, .25, 1.15), (0, -1.9, 6.2, 2.0, 1.1), (2, -.75, 5.7, -.45, .5), (1, .45, 6.4, 3.6, .9), (4, -.2, 3.6, 4.0, .8), (0, 0, 2.2, -1.3, .9)): put(i, x, y, z, r)
    # the great wheel at the end, open at its heart; screws, bridges, a hairspring
    wy = Y - .3; wz = 1.4; a = .42; big = gear(1., 120, .10, gd, .215, 6, .10); big.location = (0, wy + .12, wz); big.rotation_euler = (pi / 2, 0, 0); big.scale = (2.35, 2.35, 1.6); lathe([(a * 1.0, .16), (a * 1.05, .20), (a * 1.25, .20), (a * 1.32, .15), (a * 1.32, -.2)], ruby, 120, (0, wy, wz), (pi / 2, 0, 0)); lathe([(a * 1.33, .13), (a * 1.6, .13), (a * 1.66, .08), (a * 1.66, -.1)], gd, 120, (0, wy, wz), (pi / 2, 0, 0)); way = way_in(frame((0, wy - .155, wz), (0, 1, 0)), a, a, k, "disc", 1.6)
    q = np.linspace(0, 1, 700); tube(np.stack([(.75 + .75 * q) * np.cos(q * 44), 0 * q + wy - .42, wz + (.75 + .75 * q) * np.sin(q * 44)], 1), .010, blu, 6); plate = M("plate"); p = plate.sep(plate.n("NewGeometry", "Position")); st = plate.math("SINE", plate.mul(plate.add(p[0], plate.mul(p[2], .5)), 34.)); plate = plate.done(plate.bsdf(plate.mix(plate.grime(.8), (.62, .50, .34), (.28, .20, .12)), plate.add(.24, plate.mul(st, .07)), 1., plate.bump(st, .16, .006))); quad((0, Y + .5, 1.5), 12, 12, plate, rot=(pi / 2, 0, 0)); [box((s * 3.3, Y / 2, 1.5), (.3, Y + 2, 9), plate, .05) for s in (-1, 1)]; [box((0, Y / 2, z), (7, Y + 2, .3), plate, .05) for z in (-2.6, 5.6)]
    for y, z, ro in ((2.0, 3.6, .30), (4.4, -.9, -.22), (6.0, 3.9, .1)): box((0, y, z), (6.6, .22, .34), sl, .05, (0, ro, 0)); [lathe([(0, .03), (.09, .03), (.10, .02), (.10, -.05)], blu, 32, (x, y - .12, z - x * math.tan(ro)), (pi / 2, 0, 0)) for x in (-2.4, -1.2, 1.2, 2.4)]
    world((.10, .06, .03), .5); lamp("AREA", (-1.6, .6, 4.2), 210, (1, .74, .42), 1.0, look=(.4, 4.5, 1.2)); lamp("AREA", (2.2, 3.2, 4.4), 130, (1, .66, .34), .8, look=(-.4, 6, 1)); lamp("AREA", (-2.4, 5.0, -1.2), 90, (.32, .55, 1.), .9, look=(0, 6.5, 1.8)); lamp("AREA", (0, wy - 1.6, 3.6), 100, (1, .84, .58), .8, look=(0, wy, wz)); lamp("POINT", (0, wy - .5, wz), 10, (1, .2, .15), .2); lamp("AREA", (0, -.5, 1.4), 34, (1, .8, .55), 1.4, look=(0, 4, 1.4))
    return dict(E=frame((0, 0, 1.4), (0, 1, 0)), aE=1.05, aspect=1., exit=way, mid=[((.05, 4.2, 1.35), (0, wy, wz), 1.25)], ev=.10, fog=[(.22, .11, .04), .022], live=[1.2, 0, 0], motes=[dict(n=420, r=.0035, box=(2, 4, 2), v=(.05, 0, .03), c=(1., .74, .36), k=.9)], lens=[.72, .28])
