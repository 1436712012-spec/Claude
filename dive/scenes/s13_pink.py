"""13 A house made only of stairs, at three in the afternoon, for ever."""
from props import *


def build(k):
    rng = np.random.default_rng(13)
    def st(name, c): m = M(name); w = m.n("NewGeometry", "Position"); a = m.noise(.9, 6, .6, w); r = m.noise(4, 7, .65, m.n("Mapping", 0, None, Vector=w, Scale=(3, 3, .25))); q = m.mix(m.ss(a, .3, .7), tuple(x * .86 for x in c), c); q = m.mix(m.mul(m.ss(r, .55, .8), .18), q, tuple(x * .5 for x in c)); return m.done(m.bsdf(q, .85, 0., m.bump(m.noise(55, 6, .65, w), .22, .006)))
    pk = st("pink", (.86, .34, .30)); co = st("coral", (.88, .22, .15)); li = st("lilac", (.50, .34, .62)); wh = st("cream", (.92, .78, .66)); bl = st("blue", (.03, .30, .52)); wa = water("water", (.02, .50, .62), 0, (2., .03), (9., .006))
    def stairs(x0, x1, y0, z0, dy, dz, n, m): [box(((x0 + x1) / 2, y0 + dy * (i + .5), z0 + dz * (i + 1) / 2 - .5), (x1 - x0, abs(dy), abs(dz) * (i + 1) + 1.0), m, .006) for i in range(n)]
    def stairsx(y0, y1, x0, z0, dx, dz, n, m, base=-1.): [box((x0 + dx * (i + .5), (y0 + y1) / 2, (z0 + dz * (i + 1) + base) / 2), (abs(dx), y1 - y0, z0 + dz * (i + 1) - base), m, .006) for i in range(n)]
    # the canal, the steps up to the door
    box((0, 2.0, -.62), (2.6, 6, .1), bl, 0); quad((0, 2.0, -.10), 2.6, 6, wa, id=20); [box((s * 1.6, 2., -.3), (.6, 6, .8), wh, .01) for s in (-1, 1)]; stairs(-1.05, 1.05, 4.9, 0., .30, .17, 11, pk); box((0, 9.2, .4), (2.9, 2.0, 3.0), co, .01).location.z = .37; [box((s * 1.25, 6.7, .62), (.38, 3.7, 2.6), co, .008, (0, 0, 0)) for s in (-1, 1)]
    wy = 9.3; wa_, wb = .46, .95; wz = 1.87 + wb; H = 5.4
    for c, s in (((-1.35, wy + .3, H / 2), (1.78, .6, H)), ((1.35, wy + .3, H / 2), (1.78, .6, H)), ((0, wy + .3, (wz + wb + H) / 2), (1., .6, H - wz - wb))): box(c, s, pk, .006)
    [box((s * (wa_ + .05), wy - .01, wz), (.10, .10, 2 * wb + .1), wh, .006) for s in (-1, 1)]; box((0, wy - .01, wz + wb + .05), (2 * wa_ + .2, .10, .10), wh, .006); way = way_in(frame((0, wy + .10, wz), (0, 1, 0)), wa_, wb, k, "rect", 1.6)
    # towers left and right, flights running nowhere, windows that are only holes
    for s in (-1, 1):
        stairsx(3.4, 4.5, s * 1.9, .1, s * .26, .19, 13, li if s < 0 else pk); stairsx(5.2, 6.2, s * 5.2, 2.6, -s * .26, .19, 13, co if s < 0 else li, 2.0); box((s * 3.6, 1.0, 2.4), (2.2, 3.2, 7.0), pk if s < 0 else co, .01); box((s * 3.55, 8.1, 3.6), (2.6, 3.0, 9.5), co if s < 0 else pk, .01); box((s * 6.2, 5.0, 4.4), (2.0, 7.0, 13.), li if s > 0 else pk, .01)
        for y, z in ((.6, 2.6), (1.7, 3.9), (.4, 4.9)): box((s * 2.52, y, z), (.10, .50, .72), bl, .004)
        for y, z in ((7.4, 3.9), (8.6, 5.4), (7.4, 6.6)): box((s * 2.27, y, z), (.10, .46, .80), bl, .004)
        box((s * 2.35, 2.55, 4.15), (.5, .28, 8.3), wh, .008)
    n = 40; a = np.linspace(0, pi, n); r = 1.55
    for y, z, m in ((2.6, 3.4, pk), (6.9, 4.7, li)): sweep_box([(r * math.cos(t), z + r * .9 * math.sin(t)) for t in a] + [(-2.6, z), (-2.6, z + 2.1), (2.6, z + 2.1), (2.6, z)], y - .16, y + .16, m)
    for i in range(5): stairsx(10.5, 11.6, -4 + i * .2, 4.4 + i * 1.4, .26 if i % 2 else -.26, .19, 9, (pk, li, co)[i % 3], 3.5 + i * 1.4)
    # a red ball, half way down the steps and in no hurry; a cypress; a white cat-sized moon
    ball((.42, 6.25, 1.06), .17, plain("ball", (.86, .03, .03), .16, 0., .05, 0, 3, Coat_Weight=.6), 48); cy = plain("cypress", (.020, .055, .028), .9, 0., .5, .9, 14)
    for x, y, h in ((-2.0, 4.8, 3.4), (2.05, 3.0, 2.7)): o = lathe([(0, 0), (.06, 0), (.06, .2)] + [(.36 * math.sin(pi * q ** .55) ** .8 * (1 - .3 * q) + .004, .2 + h * q) for q in np.linspace(.02, 1, 40)], cy, 50, (x, y, .0)); displace(o, .10, .10)
    ball((1.2, 26, 12.4), 1.7, glow("moonlet", (1., .92, .86), 1.0), 60)
    sun = Vector((.50, .74, -.66)).normalized(); w = world((.09, .28, .74), .95); lamp("SUN", (0, 0, 9), 5.6, (1, .87, .70), rot=sun.to_track_quat("-Z", "Y").to_euler(), angle=rad(.5)); lamp("AREA", (0, wy - .1, wz), 14, (.7, .3, .2), .8, look=(0, 3, 0), sy=1.7)
    return dict(E=frame((0, -.6, 1.42), (0, 1, .02)), aE=1.05, aspect=1., exit=way, mid=[((.10, 4.2, 1.75), (0, wy, wz), .0)], ev=-.35, fog=[(.55, .55, .75), .0], live=[1.6, .006, .010], lens=[.72, .28])
