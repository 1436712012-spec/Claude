"""6 The house was only the door. Inside, shelves go up until they are weather. The books have started to leave."""
from props import *


def openbook(rng, paper, cover, s=1., spread=.6):
    """A book caught mid-flight: two wings of paper."""
    v = []; f = []; n = 12; L = .17; H = .24
    for sd in (-1, 1):
        for q in range(4):
            b = len(v); lift = spread + .12 * q; m = 10
            for i in range(m + 1): t = i / m; x = sd * L * t * math.cos(lift * (1 - .5 * t)); z = L * t * math.sin(lift * (1 - .5 * t)) + .02 * math.sin(pi * t); v += [(x, -H / 2, z), (x, H / 2, z)]
            f += [(b + 2 * i, b + 2 * i + 1, b + 2 * i + 3, b + 2 * i + 2) for i in range(m)]
    a = bigmesh("pages", v, f, paper); v = []; f = []
    for sd in (-1, 1): b = len(v); l = spread - .10; v += [(0, -H * .53, -.006), (0, H * .53, -.006), (sd * L * 1.05 * math.cos(l), H * .53, L * 1.05 * math.sin(l) - .006), (sd * L * 1.05 * math.cos(l), -H * .53, L * 1.05 * math.sin(l) - .006)]; f += [(b, b + 1, b + 2, b + 3)]
    return join([a, bigmesh("cover", v, f, cover, False)])


def build(k):
    rng = np.random.default_rng(6); W = 2.35; Y = 13.0; H = 17.5; fh = 2.62
    oak = wood("oak", (.045, .018, .008), (.17, .072, .028), 1.1, .30, "y", gloss=.6); oakz = wood("oakz", (.045, .018, .008), (.17, .072, .028), 1.1, .32, "z", gloss=.5); fl = wood("floor", (.035, .014, .007), (.12, .050, .022), 1., .20, "y", .16, .8); brass = metal("brass", (.80, .54, .22), .20, .5); iron = metal("iron", (.10, .10, .10), .45, .5); paper = M("paper"); paper = paper.done(paper.n("MixShader", 0, None, i0=.4, i1=paper.n("BsdfDiffuse", 0, None, Color=(.78, .68, .50, 1)), i2=paper.n("BsdfTranslucent", 0, None, Color=(.80, .62, .38, 1))))
    cols = [(.20, .035, .025), (.05, .09, .06), (.03, .05, .11), (.24, .12, .04), (.11, .045, .022), (.32, .24, .13), (.045, .035, .03), (.16, .02, .04), (.07, .10, .11), (.38, .30, .19)]; ms = []
    for i, c in enumerate(cols):
        m = M(f"bk{i}"); o = m.sep(m.n("TexCoord", "Generated")); gild = m.math("MAXIMUM", m.mul(m.ss(m.math("ABSOLUTE", m.math("SUBTRACT", o[2], .80)), .022, .016), 1.), m.math("MAXIMUM", m.ss(m.math("ABSOLUTE", m.math("SUBTRACT", o[2], .14)), .016, .011), m.mul(m.ss(m.math("ABSOLUTE", m.math("SUBTRACT", o[2], .66)), .07, .06), m.math("GREATER_THAN", m.noise(90, 2, .5, m.pos((1, 1, 2))), .52)))); r = m.n("ObjectInfo", 4 if False else "Random"); c_ = m.mix(r, tuple(a * .6 for a in c), tuple(min(1, a * 1.3) for a in c)); wear = m.grime(12, .5, .7); c_ = m.mix(m.mul(wear, .4), c_, tuple(a * .4 + .06 for a in c)); ms.append(m.done(m.bsdf(m.mix(m.mul(gild, .8), c_, (.75, .50, .20)), m.mixf(gild, .55, .3), m.mul(gild, .8), m.bump(m.noise(40, 4, .6), .2, .004))))
    box((0, Y / 2, -.05), (2 * W + 1.4, Y + 1.4, .1), fl, 0); quad((0, Y / 2 - .3, .006), 1.25, Y - 1.6, cloth("runner", (.17, .026, .024), 240, .8, .9, .2)); [quad((s * .56, Y / 2 - .3, .008), .05, Y - 1.62, cloth("edge", (.48, .30, .10), 240, .4)) for s in (-1, 1)]
    # one run of shelf is built once and used everywhere
    def bay(w, h, seed):
        r = np.random.default_rng(seed); o = [box((s * w / 2, .18, h / 2), (.05, .36, h), oakz, .006) for s in (-1, 1)] + [box((0, .35, h / 2), (w, .02, h), oakz, 0)]; z = .06; n = 6 if h > 2 else 3
        for i in range(n + 1): o.append(box((0, .18, z), (w - .05, .34, .032), oak, .004)); z += (h - .10) / n
        z = .076
        for i in range(n): o += books(-w / 2 + .03, w / 2 - .03, .05, z, ms, r, .19, (h - .10) / n - .075); z += (h - .10) / n
        bpy.context.view_layer.update(); return join(o)
    bays = [bay(1.42, fh - .22, i) for i in range(4)]; [setattr(b, "location", (0, 0, -40)) for b in bays]
    for fl_ in range(6):
        z0 = fl_ * fh
        for s in (-1, 1):
            for i in range(9):
                y = .55 + i * 1.44
                if fl_ == 0 and abs(y - 7.75) < .5: pass
                q = again(bays[int(rng.integers(4))], (s * (W + (.0 if fl_ == 0 else .50) + .36), y, z0 + .02), (0, 0, -s * pi / 2 + pi * 0)); q.rotation_euler = (0, 0, s * -pi / 2 if s > 0 else pi / 2)
            if fl_: 
                g = W + .50; box((s * (g - .22 + .0), Y / 2, z0 - .06), (.62, Y + .5, .10), oak, .02); box((s * (g - .55), Y / 2, z0 - .12), (.05, Y + .5, .20), oakz, .012); tube([(s * (g - .52), -.2, z0 + .92), (s * (g - .52), Y, z0 + .92)], .022, brass, 14); tube([(s * (g - .52), -.2, z0 + .12), (s * (g - .52), Y, z0 + .12)], .012, iron, 10)
                bal = lathe([(.010, 0), (.018, .05), (.009, .15), (.016, .40), (.009, .62), (.018, .75), (.010, .80)], iron, 14, (0, 0, -40)); [again(bal, (s * (g - .52), y, z0 + .10)) for y in np.arange(.1, Y, .155)]; [box((s * (g - .52), y, z0 + .46), (.055, .055, .98), oakz, .008) for y in np.arange(.55 - .72, Y, 2.88)]
        [box((s * (W + (0. if fl_ == 0 else .5) + .02), y, z0 + fh / 2), (.12, .10, fh), oakz, .012) for s in (-1, 1) for y in np.arange(.55 - .72, Y + .3, 1.44)]
    # the end wall: an arch of dark panelling and a mirror in gilt
    ye = Y - .55; box((0, ye + .25, H / 2), (2 * W + 1.6, .3, H), oakz, 0); [box((s * 1.62, ye + .06, 2.6), (.34, .16, 5.2), oakz, .03) for s in (-1, 1)]; box((0, ye + .05, 5.3), (3.8, .26, .3), oak, .04)
    [box((x, ye + .085, z), (.82, .05, h), oak, .02) for x in (-.86, 0, .86) for z, h in ((.45, .60),)]; ma, mb, mz = .62, .95, 1.98; t = np.linspace(0, 2 * pi, 160, endpoint=False); gilt = metal("gilt", (.86, .56, .20), .22, .5)
    tube(np.stack([(ma + .055) * np.cos(t), 0 * t + ye - .02, mz + (mb + .055) * np.sin(t)], 1), .058 + .010 * np.cos(t * 28), gilt, 20, 0, True); tube(np.stack([(ma + .012) * np.cos(t), 0 * t + ye - .035, mz + (mb + .012) * np.sin(t)], 1), .016, gilt, 12, 0, True)
    for i in range(24): a = i * 2 * pi / 24; big = 1.5 if i in (6, 18) else 1.; [ball(((ma + .125 + .03 * b) * math.cos(a + b * .05), ye - .015, mz + (mb + .125 + .03 * b) * math.sin(a + b * .05)), (.034 * big, .03, .034 * big), gilt, 20) for b in (-1, 0, 1)]
    for s in (-1, 1): p = np.linspace(0, 1, 40); tube(np.stack([s * (.10 + .34 * p + .05 * np.sin(p * 7)), 0 * p + ye - .03, mz + mb + .17 + .17 * np.sin(p * pi) * (1 - .3 * p)], 1), .032 * (1 - .75 * p) + .004, gilt, 14)
    ball((0, ye - .04, mz + mb + .30), (.09, .05, .13), gilt, 40); way = way_in(frame((0, ye - .03, mz), (0, 1, 0)), ma, mb, k, "disc", 1.3); lamp("AREA", (0, ye - .12, mz), 30, (1., .25, .18), .8, look=(0, ye - 3, .6), sy=1.4)
    # ladders, a desk lamp in green glass, stacks that nobody has put back
    for s, y, z0 in ((-1, 4.6, 0), (1, 8.6, 0)):
        for d in (-.20, .20): tube([(s * (W - .62), y + d, z0), (s * (W + .02), y + d, z0 + 2.85)], .022, oakz, 12)
        [tube([(s * (W - .62 + .64 * q / 9.5), y - .20, z0 + 2.85 * q / 9.5), (s * (W - .62 + .64 * q / 9.5), y + .20, z0 + 2.85 * q / 9.5)], .014, brass, 10) for q in range(1, 9)]
    def stack(x, y, n):
        z = 0.
        for i in range(n): h = rng.uniform(.025, .06); box((x + rng.normal(0, .012), y + rng.normal(0, .012), z + h / 2), (rng.uniform(.15, .20), rng.uniform(.21, .28), h), ms[int(rng.integers(10))], .003, (0, 0, rng.normal(.1, .25))); z += h
        return z
    for x, y, n in ((-1.35, 2.1, 9), (-1.62, 2.5, 5), (1.45, 3.5, 13), (1.2, 3.75, 4), (-1.5, 6.3, 15), (1.5, 6.2, 7), (-1.3, 9.6, 6), (1.35, 10.2, 11)): z = stack(x, y, n); (lathe([(0, 0), (.05, 0), (.055, .01), (.010, .02), (.010, .12), (0, .12)], brass, 32, (x, y, z)), lathe([(0, .12), (.016, .12), (.017, .22), (0, .23)], glow("candle", (1, .55, .2), 5) if "candle" not in D.materials else D.materials["candle"], 20, (x, y, z)), lamp("POINT", (x, y, z + .28), 9, (1, .55, .22), .02)) if n in (9, 13, 15, 11) else None
    # lamps hanging down the shaft
    op = glow("opal", (1, .62, .28), 6.)
    for y, z in ((2.4, 4.4), (4.8, 6.0), (7.2, 4.0), (9.6, 6.4), (11.2, 4.6), (3.6, 8.6), (8.4, 9.0), (6., 11.6), (9.8, 13.2)): tube([(.0, y, z + .2), (.0, y, H)], .006, brass, 8); ball((0, y, z), .16, op, 40); lathe([(.05, .15), (.07, .14), (.03, .22), (.0, .24)], brass, 32, (0, y, z)); lamp("POINT", (0, y, z), 330, (1, .58, .24), .17)
    # and the books, leaving
    fly_ = [openbook(rng, paper, ms[i], 1, sp) for i, sp in ((0, .15), (2, .55), (3, .95), (5, 1.25), (7, .35))]; [setattr(b, "location", (0, 0, -30)) for b in fly_]
    BK = Stir(v=(0, 0, .07), amp=(.05, .05, .10), f=.23, n=70); PG = Stir(v=(.02, 0, .05), amp=(.10, .08, .07), f=.31, n=70)
    for i in range(120): u = rng.uniform(0, 1) ** .8; a = u * 19 + rng.normal(0, .25); r = .45 + .75 * u + rng.normal(0, .12); again(fly_[int(rng.integers(5))], (r * math.cos(a), 3.0 + 7.4 * rng.uniform(0, 1), 1.9 + 11.5 * u), (rng.normal(.2, .4), rng.normal(0, .5), a + rng.normal(0, .5)), rng.uniform(.7, 1.35), BK.next())
    pg = mesh("sheet", [(x * .1, y * .14, .03 * math.sin(x * 2.2 + y)) for y in np.linspace(-1, 1, 7) for x in np.linspace(-1, 1, 6)], [(j * 6 + i, j * 6 + i + 1, j * 6 + i + 7, j * 6 + i + 6) for j in range(6) for i in range(5)], paper, True, loc=(0, 0, -30))
    for i in range(110): again(pg, (rng.uniform(-1.7, 1.7), rng.uniform(1.2, 11.5), rng.uniform(.4, 7.5)), tuple(rng.uniform(0, 6.3, 3)), rng.uniform(.6, 1.1), PG.next())
    for i in range(16): again(pg, (rng.uniform(-1.6, 1.6), rng.uniform(1.2, 11), .03), (rng.normal(0, .1), rng.normal(0, .1), rng.uniform(0, 6.3)), rng.uniform(.8, 1.1))
    box((0, Y / 2, H + .1), (2 * W + 3, Y + 2, .2), glow("oculus", (.16, .24, .42), .7), 0)
    # moonlight from a roof nobody can see
    world((.02, .03, .06), .6); lamp("SPOT", (1.2, 4.5, 17.2), 15000, (.50, .66, 1.), .35, look=(-.5, 7.0, 0), spot=rad(26), blend=.9); lamp("AREA", (0, .2, 3.6), 110, (1, .6, .3), 1.5, look=(0, 6, 2))
    sd = Vector((-1.7, 2.5, -14.5)).normalized(); return dict(E=frame((0, 0, 1.62), (0, 1, .10)), aE=1.05, aspect=1.25, exit=way, mid=[((-.22, 5.2, 1.75), (0, ye, 2.05), .03)], ev=.70, fog=[(.10, .055, .030), .012], shafts=[dict(o=(1.2, 4.5, 12.), u=(1.1, 0, 0), v=(0, 1.0, 0), d=[float(x) for x in sd], c=[.40, .52, .85], k=.030)], skin=2, shut=True, live=[1.2, .006, .010], focus=6., motes=[dict(n=600, r=.0030, box=(2, 4, 2.5), v=(.02, .0, .03), c=(1., .72, .40), k=.7)], lens=[.70, .26])
