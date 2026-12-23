"""3 The platform that went under. The lights still work. The last train waits with its door shut and its passengers have become something that drifts."""
from props import *


def jelly(c, r, rng, col, glow_, id=21):
    b = M("bell"); lw = b.n("LayerWeight", 1, None, Blend=.35); v = b.sep(b.n("TexCoord", "Object")); rib = b.math("ABSOLUTE", b.math("SINE", b.mul(b.math("ARCTAN2", v[1], v[0]), 8.))); e = b.add(b.mul(lw, .9), b.mul(b.ss(rib, .22, .0), .5)); b = b.done(b.n("MixShader", 0, None, i0=b.add(.18, b.mul(e, .55)), i1=b.n("BsdfTransparent", 0, None, Color=(.92, .96, 1, 1)), i2=b.n("AddShader", 0, None, i0=b.emit(col, b.mul(b.add(e, .12), glow_)), i1=b.bsdf(col, .25, 0., None, Subsurface_Weight=.5))))
    a = np.linspace(.0, 1.75, 22); p = [(math.sin(t) * (1 - .10 * max(0, t - 1.4)), math.cos(t) * .82 + (.05 * math.sin(6 * t) if t > 1.4 else 0)) for t in a]; p += [(q[0] * .90, q[1] - .03) for q in p[::-1][:12]]; o = lathe(p, b, 56, c, (rng.normal(0, .16), rng.normal(0, .16), 0), id, "bell", scale=(r,) * 3); core = glow("core", tuple(min(1, x * 1.2 + .1) for x in col), glow_ * 5); ball((c[0], c[1], c[2] + .30 * r), (.24 * r, .24 * r, .17 * r), core, 24, id)
    t = np.linspace(0, 1, 26)
    for i in range(16): q = i * 2 * pi / 16 + rng.normal(0, .1); L = r * rng.uniform(2.2, 4.4); ph = rng.uniform(0, 6.3); w = r * .16; tube(np.stack([c[0] + np.cos(q) * r * .86 * (1 - .35 * t) + w * t * np.sin(t * 7 + ph), c[1] + np.sin(q) * r * .86 * (1 - .35 * t) + w * t * np.cos(t * 6 + ph * 2), c[2] - .15 * r - L * t], 1), r * (.011 * (1 - .7 * t)), b, 6, id)
    for i in range(5): q = i * 2 * pi / 5; L = r * rng.uniform(1.6, 2.6); ph = rng.uniform(0, 6.3); tube(np.stack([c[0] + np.cos(q) * r * .18 + r * .10 * np.sin(t * 16 + ph), c[1] + np.sin(q) * r * .18 + r * .10 * np.cos(t * 14 + ph), c[2] - L * t], 1), r * .055 * (1 - t) ** .7 + .001, b, 8, id)
    lamp("POINT", (c[0], c[1], c[2] + .1 * r), glow_ * 9 * r * r + 1, col, r * .6)


def build(k):
    rng = np.random.default_rng(3); Y = 24.; pw = -4.6; pe = 1.05
    white = tile("wtile", (.62, .66, .60), (.20, .26, .25), .16, .12, stain=1.0, vary=.14); green = tile("gtile", (.03, .20, .17), (.10, .15, .14), .12, .10, stain=.9, vary=.3); fl = concrete("plat", (.13, .17, .165), .6); steel = metal("steel", (.62, .64, .62), .26, .5, .25); rail_ = metal("rail", (.36, .24, .16), .4, .5, .8); body = paint("body", (.36, .06, .045), .26, .45); cream = paint("cream", (.62, .55, .38), .28, .45); dark = plain("dark", (.02, .024, .026), .5); weed = plain("weed", (.035, .12, .055), .4, 0., .5, .1, 6, Subsurface_Weight=.2)
    # platform, trench, a barrel vault with ribs
    box(((pw + pe) / 2, Y / 2, -.55), (pe - pw, Y + 2, 1.1), fl, .03); box((pe - .16, Y / 2, .002), (.30, Y + 2, .02), plain("edge", (.60, .42, .06), .6, 0., .4, .2), .004); box((2.7, Y / 2, -1.15), (3.4, Y + 2, .1), concrete("bed", (.12, .12, .11), .9), 0); [box((x, Y / 2, -1.02), (.07, Y + 2, .15), rail_, .01) for x in (1.95, 3.4)]; sl = box((2.68, .0, -1.085), (2.3, .22, .12), dark, .01); [again(sl, (2.68, y, -1.085)) for y in np.arange(.5, Y, .62)]
    R = 4.7; cx = -.35; a = np.linspace(-.28, pi + .28, 61); P = [(cx + R * 1.0 * math.cos(t), .35 + R * .86 * math.sin(t)) for t in a]; v = [(x, y, z) for y in (-1., Y + 1) for x, z in P]; n = len(P); mesh("vault", v, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], white, True)
    for y in np.arange(1.6, Y, 3.2): tube([(cx + (R - .06) * math.cos(t), y, .35 + (R - .06) * .86 * math.sin(t)) for t in a], .16, green, 12)
    box((pw + .02, Y / 2, .55), (.12, Y + 2, 1.1), green, .02); mesh("end", [(-6, Y - .5, -2), (6, Y - .5, -2), (6, Y - .5, 6), (-6, Y - .5, 6)], [(0, 1, 2, 3)], dark)
    for y in np.arange(3.2, Y, 3.2): box((-1.55, y, 1.5), (.42, .42, 3.0), green, .04); lathe([(.36, 2.9), (.36, 3.05), (.44, 3.15), (.44, 3.4)], steel, 40, (-1.55, y, 0)); box((-1.55, y - .22, 1.75), (.40, .03, .52), cream, .01)
    for y in (2.4, 5.6, 8.8, 12.): box((-1.62, y, .45), (.42, 1.3, .05), wood("bench", (.05, .03, .02), (.18, .10, .05), 1.4, .5, "y"), .01); [box((-1.62, y + s * .5, .22), (.38, .05, .44), steel, .01) for s in (-1, 1)]
    # the clock and the board that has nothing left to say
    tube([(-.10, 5.2, 4.1), (-.10, 5.2, 3.05)], .02, steel); cl = plain("face", (.72, .70, .60), .3); lathe([(0, .09), (.30, .09), (.34, .06), (.34, -.06), (.30, -.09), (0, -.09)], dark, 64, (-.10, 5.2, 2.74), (pi / 2, 0, 0)); lathe([(0, 0), (.29, 0)], glow("clockface", (1, .80, .48), 1.5), 48, (-.10, 5.105, 2.74), (pi / 2, 0, 0)); [box((-.10 + .25 * math.sin(i * pi / 6), 5.10, 2.74 + .25 * math.cos(i * pi / 6)), (.012, .004, .045), dark, 0, (0, i * pi / 6, 0)) for i in range(12)]; box((-.10 + .05, 5.098, 2.80), (.018, .004, .16), dark, 0, (0, .7, 0)); box((-.10 - .07, 5.096, 2.70), (.012, .004, .22), dark, 0, (0, -2.1, 0))
    # lamps still burning
    tubeg = glow("tube", (1, .86, .62), 9)
    for y in np.arange(1.6, Y - 1, 3.2): box((-.75, y + 1.0, 3.72), (.10, 1.3, .06), tubeg if int(y) != 8 else dark, .02); lamp("AREA", (-.75, y + 1., 3.66), 13 if int(y) != 8 else 3, (1, .78, .48), .3, sy=1.3)
    # the train, seen from behind, and the window at its back
    tx = 2.72; ty = 11.2; tw = 1.42; tz0 = -.72; tz1 = 2.55; m = 28
    def sec(e): t = np.linspace(0, 2 * pi, 72, endpoint=False); p = 5; return [(tx + (tw + e) * np.sign(math.cos(q)) * abs(math.cos(q)) ** (2 / p), (tz0 + tz1) / 2 + (tz1 - tz0 + 2 * e) / 2 * np.sign(math.sin(q)) * abs(math.sin(q)) ** (2 / p)) for q in t]
    s0 = sec(0); v = [(x, y, z) for y in (ty, ty + 12.) for x, z in s0]; N = len(s0); mesh("side", v, [(i, (i + 1) % N, N + (i + 1) % N, N + i) for i in range(N)], body, True); wx, wz_, wa, wb = tx, 1.12, .50, .62
    an = np.linspace(0, 2 * pi, 72, endpoint=False); hole = [(wx + (wa + .05) * np.sign(math.cos(q)) * abs(math.cos(q)) ** (2 / 7), wz_ + (wb + .05) * np.sign(math.sin(q)) * abs(math.sin(q)) ** (2 / 7)) for q in an]; v = [(x, ty, z) for x, z in s0] + [(x, ty - .02, z) for x, z in hole] + [(x, ty + .10, z) for x, z in hole]; mesh("back", v, [(i, (i + 1) % N, N + (i + 1) % N, N + i) for i in range(N)] + [(N + i, N + (i + 1) % N, 2 * N + (i + 1) % N, 2 * N + i) for i in range(N)], [body, cream], True, mi=[0] * N + [1] * N)
    box((tx, ty - .03, .16), (2 * tw - .1, .05, .16), cream, .02); box((tx, ty - .02, 2.12), (.9, .06, .22), dark, .02); [lathe([(0, .05), (.10, .05), (.13, .03), (.14, 0)], steel, 40, (tx + s * 1.0, ty - .01, -.05), (pi / 2, 0, 0)) for s in (-1, 1)]; [lathe([(0, 0), (.098, 0)], glow("tail", (1, .05, .02), 26), 32, (tx + s * 1.0, ty - .065, -.05), (pi / 2, 0, 0)) for s in (-1, 1)]; [lamp("POINT", (tx + s * 1.0, ty - .25, -.05), 14, (1, .06, .02), .1) for s in (-1, 1)]
    way = way_in(frame((wx, ty + .06, wz_), (0, 1, 0)), wa, wb, k, "rect", 1.6); lamp("AREA", (wx, ty - .02, wz_), 45, (1, .66, .30), .9, look=(wx - .8, ty - 4, .2), sy=1.1); [box((tx - tw - .005, ty + 1.2 + 1.5 * i, 1.35), (.02, 1.0, .8), glow("win", (1, .62, .26), 2.2), .01) for i in range(7)]; lamp("AREA", (tx - tw - .06, ty + 5, 1.3), 90, (1, .62, .28), .8, rot=(0, -pi / 2, 0), sy=9.)
    # the sea has moved in: weed, stones, silt
    lf = leaf_mesh(1.5, .085, weed, -.05, 14)
    lf.location = (0, 0, -50)
    cl_ = [(rng.choice([rng.uniform(pw + .2, -2.3), rng.uniform(1.5, 3.7), rng.uniform(pe + .12, 1.25)], p=[.34, .50, .16]), rng.uniform(1.6, 17)) for _ in range(34)]
    for i in range(420):
        c_ = cl_[i % 34]; x = c_[0] + rng.normal(0, .16); y = c_[1] + rng.normal(0, .22); z = 0 if x < pe else -1.08
        if x > 1.2 and y > ty - .5: continue
        if -2.2 < x < pe + .1: continue
        g_ = rng.uniform(.3, 1.15) * (1.15 if x > pe else .75); q = again(lf, (x, y, z - .36 * g_), (pi / 2 - rng.uniform(.0, .35), 0, rng.uniform(0, 6.3)), g_, 21)          # rooted: a blade leaves the ground where it is already wide
    rock = ball((0, 0, -50), .2, concrete("rock", (.14, .16, .13)), 48); displace(rock, .16, .16); [again(rock, (rng.uniform(1.3, 4), rng.uniform(1, 11), -1.1), tuple(rng.uniform(0, 6, 3)), rng.uniform(.3, 1.4)) for _ in range(40)]; [again(rock, (rng.uniform(pw, -2.2), rng.uniform(1, 18), 0.), tuple(rng.uniform(0, 6, 3)), rng.uniform(.15, .7)) for _ in range(26)]
    [ripples((x_, y_, 3.35), e_, (.45, .95, 1.), 5.6, look=(x_ + .1, y_ + 1.2, 0), spot=140, sharp=7., seed=y_, floor=.02) for x_, y_, e_ in ((-1.2, 1.2, 420), (-.6, 5.2, 420), (-1.4, 9.6, 380))]          # the surface is somewhere above the roof
    pink = (1., .22, .42); amb = (1., .46, .14); lil = (.55, .35, 1.)
    JL = Stir(v=(0, 0, .03), amp=(.04, .03, .075), k=(0, 0, 2.2), f=.33, n=12); FS = Stir(v=(.10, .05, 0), amp=(.10, .22, .05), f=.21, n=60)
    for c, r, col, g in (((-.45, 3.4, 2.35), .27, pink, 2.2), ((.95, 4.9, 1.45), .20, amb, 2.2), ((-2.5, 6.4, 2.5), .42, lil, 1.8), ((.55, 7.8, 2.75), .52, pink, 2.0), ((1.75, 9.4, 1.95), .17, amb, 2.2), ((-1.0, 11.0, 1.9), .32, amb, 1.8), ((-3.0, 12.6, 2.2), .6, pink, 1.6), ((3.2, 7.2, 1.2), .22, lil, 2.2), ((.1, 15, 2.6), .5, lil, 1.6), ((-1.9, 2.4, 1.2), .12, amb, 2.4)):
        with JL: jelly(c, r, rng, col, g)
    # fish, a turning silver crowd
    fm = metal("fish", (.62, .74, .78), .22, .2); fs = ball((0, 0, -50), (.012, .06, .024), fm, 14); tl = mesh("tail", [(0, -.055, 0), (0, -.095, .028), (0, -.08, 0), (0, -.095, -.028)], [(0, 1, 2, 3)], fm, loc=(0, 0, -50))
    for i in range(230): t = rng.uniform(0, 2 * pi); r = 1.15 + .35 * rng.normal(); p = (-.9 + r * math.cos(t) * .8, 9.4 + r * math.sin(t) * 1.6, 1.55 + .45 * rng.normal() + .25 * math.sin(t * 2)); ro = (0, 0, t + pi / 2 + rng.normal(0, .15) + pi / 2 * 0); q = rng.uniform(.8, 1.5); FS.whole([again(fs, p, ro, q), again(tl, p, ro, q)])
    # light from the surface through a moving net of water
    net = M("net"); w = net.pos(1., kind="Object"); d1 = net.voro(1.5, net.n("VectorMath", 0, dict(operation="ADD"), i0=w, i1=net.n("VectorMath", 0, dict(operation="SCALE"), i0=net.noise(1.2, 2, .5, w, out="Color"), Scale=.7)), "SMOOTH_F1"); c = net.math("POWER", net.ss(d1, .30, .78), 2.2); net = net.done(net.n("BsdfTransparent", 0, None, Color=net.n("CombineXYZ", 0, None, i0=c, i1=c, i2=c))); quad((0, 8, 6.5), 26, 40, net)
    for y, x in ((3.0, -2.2), (8.2, .9), (14, -2.0)): lamp("SPOT", (x + 1.2, y - .5, 8.5), 26000, (.26, .86, .98), .05, look=(x - .3, y + .8, 0), spot=rad(42), blend=.8)
    world((.010, .055, .070), 1.0); lamp("AREA", (-1, 3, 4.0), 110, (.10, .55, .62), 5, look=(-1, 6, 0), sy=8)
    sh = [dict(o=(x + 1.0, y - .4, 6.4), u=(.55, 0, 0), v=(0, .55, 0), d=[float(q) for q in Vector((-.30, .16, -1)).normalized()], c=[.22, .80, .84], k=.055) for y, x in ((3.0, -2.2), (8.2, .9), (14, -2.0))]
    return dict(E=frame((-.1, .0, 1.62), (0, 1, -.03)), aE=.9, aspect=1., exit=way, mid=[((-.35, 5.6, 1.62), (1.7, ty, 1.25), .05)], ev=.55, fog=[(.012, .105, .130), .062], shafts=sh, live=[1.2, .006, .022], focus=5., motes=[dict(n=900, r=.0045, box=(4, 5, 2.6), v=(.02, .0, -.03), c=(.55, .95, .95), k=.35), dict(n=130, r=.016, box=(3, 4, 2.2), v=(.0, .0, .55), c=(.6, .95, 1.), k=.22, kind=1)], lens=[.66, .28])
