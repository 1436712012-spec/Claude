"""7 The theatre. The curtain is up, the house is full, and nobody under the sheets is breathing. On the stage there is only a door."""
from props import *


def build(k):
    rng = np.random.default_rng(7); Y = 15.0; W = 5.4; sy = 10.6; sz = 1.02
    vel = cloth("velvet", (.30, .012, .018), 360, 1., .80, .3); seat = cloth("seat", (.20, .014, .018), 320, .9, .8, .3); oak = wood("oak", (.05, .018, .008), (.17, .065, .026), 1.2, .28, "z", gloss=.6); st = wood("stage", (.030, .014, .008), (.11, .050, .024), 1., .30, "y", .14, .55); gilt = metal("gilt", (.86, .55, .20), .24, .55); wal = wall("wall", (.17, .030, .030), None, 1, .6, .3); dark = plain("dark", (.010, .008, .008), .7); sheet = cloth("linen", (.62, .59, .54), 420, .3, .9, .5)
    # raked floor and the runner down the middle
    mesh("rake", [(-W, -1, .42), (W, -1, .42), (W, 9.0, 0), (-W, 9.0, 0)], [(0, 1, 2, 3)], wood("fl", (.02, .01, .006), (.07, .03, .015), 1., .35, "y", .14)); rk = lambda y: .42 * (9 - y) / 10; mesh("run", [(-.62, -1, .432), (.62, -1, .432), (.62, 9.2, .006), (-.62, 9.2, .006)], [(0, 1, 2, 3)], cloth("runner", (.15, .010, .014), 260, .9))
    # one seat, one shape under a sheet
    a = box((0, 0, .44), (.50, .46, .10), seat, .045, seg=5); b = box((0, .27, .80), (.50, .10, .66), seat, .05, (-.14, 0, 0), seg=6); c = [box((s * .285, .02, .60), (.05, .42, .045), oak, .015) for s in (-1, 1)] + [box((s * .285, .05, .30), (.04, .40, .60), oak, .01) for s in (-1, 1)]; bpy.context.view_layer.update(); chair = join([a, b, *c]); chair.location = (0, 0, -30)
    def ghost(seed):
        r = np.random.default_rng(seed); n, m = 90, 46; A = np.linspace(0, 2 * pi, n, endpoint=False); rows = []; tilt = r.normal(0, .035)
        for j in range(m):
            t = j / (m - 1); s_ = t * 1.55
            if s_ < .30: q = s_ / .30; R_ = .115 * math.sin(q * pi / 2) ** .8; z = 1.36 - .115 * (1 - math.cos(q * pi / 2)); e = 0
            elif s_ < .62: q = (s_ - .30) / .32; R_ = .115 + .135 * q ** 1.6; z = 1.245 - .19 * q; e = .10 * q
            else: q = (s_ - .62) / .93; R_ = .25 + .16 * q ** .8; z = 1.055 - .74 * q; e = .10 + 1.1 * q
            f = (np.sin(A * 7 + seed) * .6 + np.sin(A * 13 + seed * 2.) * .4) * .045 * e; wx = 1. + .30 * min(1, max(0, (s_ - .3) / .3)); rows.append(np.stack([(R_ + f) * np.cos(A) * wx + tilt * (z - .5), (R_ + f) * np.sin(A) * .92 - .02, np.full(n, z) + .012 * np.sin(A * 5 + seed) * e], 1))
        v = np.concatenate(rows); i = np.arange(n * m).reshape(m, n); k_ = np.roll(i, -1, 1); return bigmesh("ghost", v, np.stack([i[:-1], i[1:], k_[1:], k_[:-1]], -1).reshape(-1, 4), sheet)
    gs = [ghost(s) for s in range(5)]; [setattr(g, "location", (0, 0, -30)) for g in gs]
    for i, y in enumerate(np.arange(1.1, 8.6, .92)):
        for s in (-1, 1):
            for j in range(7): x = s * (1.02 + .60 * j); again(chair, (x, y, rk(y)), (0, 0, pi)); (again(gs[int(rng.integers(5))], (x, y + .02, rk(y)), (0, 0, rng.normal(0, .10)), rng.uniform(.94, 1.10)) if rng.uniform() < .82 and not (i == 0 and j == 0 and s > 0) else None)
    for s in (-1, 1): 
        for y in np.arange(1.1, 8.6, 1.84): ball((s * .70, y, rk(y) + .12), .028, glow("aisle", (1, .5, .16), 14) if "aisle" not in D.materials else D.materials["aisle"], 16); lamp("POINT", (s * .64, y, rk(y) + .12), 1.6, (1, .5, .18), .03)
    # the walls, the boxes with their small lamps
    [box((s * (W + .1), Y / 2, 4), (.2, Y + 2, 8.6), wal, 0) for s in (-1, 1)]; box((0, Y / 2, 8.3), (2 * W + 1, Y + 2, .2), dark, 0)
    for s in (-1, 1):
        for z in (2.5, 4.9):
            for y in (3.2, 6.0, 8.6):
                t = np.linspace(-pi / 2, pi / 2, 24); P = [(s * (W - .95 * math.cos(q) * 1.0), y + 1.15 * math.sin(q)) for q in t]; n = len(P); 
                for z0, z1, mt in ((0, .62, vel), (.62, .74, gilt), (-.12, 0, gilt), (.26, .32, gilt)): e = .035 if mt is gilt else 0; Q = [(x - s * e, y_) for x, y_ in P]; mesh("front", [(x, y_, z + zz) for zz in (z0, z1) for x, y_ in Q], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], mt, True)
                mesh("fl", [(x, y_, z) for x, y_ in P], [tuple(range(n))], dark); mesh("cap", [(x, y_, z + .74) for x, y_ in P] + [(x + s * .10, y_, z + .74) for x, y_ in P], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], gilt); box((s * (W + .02), y, z + 1.15), (.06, 1.7, 2.0), dark, .02); c = curtain(y - .85, y - .35, 0, z + .1, z + 2.1, vel, 4, .035, 0, int(y * 3 + z)); c.rotation_euler = (0, 0, pi / 2); c.location = (s * (W - .06), 0, 0); ball((s * (W - 1.02), y, z + .50), .05, glow("sconce", (1, .52, .20), 16) if "sconce" not in D.materials else D.materials["sconce"], 20); lamp("POINT", (s * (W - 1.12), y, z + .50), 14, (1, .50, .20), .05); again(gs[1], (s * (W - .55), y, z - .20), (0, 0, s * pi / 2))
    # the gilded mouth of the stage
    pw, ph = 3.15, 5.2
    for s in (-1, 1): box((s * (pw + 1.2), sy - .2, 4), (2.4, .4, 8.4), wal, .02); box((s * (pw + .16), sy - .44, sz + ph / 2 - .4), (.30, .16, ph + .8), gilt, .04); [box((s * (pw + .16), sy - .54, sz + ph / 2 - .4), (.12, .08, ph + .6), vel, .02)]; [ball((s * (pw + .16), sy - .57, sz + .2 + .5 * i), (.10, .05, .10), gilt, 24) for i in range(11)]
    box((0, sy - .2, sz + ph + 1.6), (2 * pw + 4, .4, 3.2), wal, .02); t = np.linspace(-1, 1, 80); tube(np.stack([t * pw, 0 * t + sy - .44, sz + ph - .35 * t ** 2 + .1], 1), .15 + .02 * np.cos(t * 60), gilt, 16); [ball((x * pw, sy - .55, sz + ph - .35 * x * x + .1), (.09, .06, .09), gilt, 20) for x in np.linspace(-.95, .95, 19)]; ball((0, sy - .56, sz + ph + .45), (.55, .12, .42), gilt, 40)
    box((0, sy + 2.3, sz / 2), (2 * W, 5.4, sz), st, .02); box((0, sy - .42, sz / 2), (2 * W, .06, sz), oak, .01); [lathe([(0, 0), (.09, 0), (.10, .05), (.075, .11), (0, .13)], gilt, 24, (x, sy - .28, sz - .01)) for x in np.linspace(-2.7, 2.7, 10)]; [ball((x, sy - .22, sz + .055), (.04, .03, .04), glow("foot", (1, .6, .28), 20) if "foot" not in D.materials else D.materials["foot"], 16) for x in np.linspace(-2.7, 2.7, 10)]; lamp("AREA", (0, sy - .10, sz + .10), 55, (1, .58, .28), 5.6, look=(0, sy + 2.5, sz + 1.6), sy=.1)
    # curtains drawn aside, a swagged top, the back cloth
    [curtain(s * pw * 1.02, s * 1.75, sy + .15, sz + .0, sz + ph + .3, vel, 11, .13, .30, 3 + s) for s in (-1, 1)]
    for i in range(5): x0 = -pw + i * 2 * pw / 5; U, V = np.meshgrid(np.linspace(0, 1, 60), np.linspace(0, 1, 26)); X = x0 + U * 2 * pw / 5; Z = sz + ph + .3 - .35 - V * (.55 + .75 * np.sin(U * pi)) ; Yy = sy + .02 - .10 * np.sin(V * 26 + 0 * U) * np.sin(U * pi) - .16 * np.sin(V * pi) ; j = np.arange(U.size).reshape(U.shape); bigmesh("swag", np.stack([X, Yy, Z], -1).reshape(-1, 3), np.stack([j[:-1, :-1], j[:-1, 1:], j[1:, 1:], j[1:, :-1]], -1).reshape(-1, 4), vel)
    t = np.linspace(0, 1, 90); [tube(np.stack([-pw + (i + t) * 2 * pw / 5, 0 * t + sy - .10, sz + ph - .60 - .75 * np.sin(t * pi)], 1), .028, gilt, 10) for i in range(5)]; curtain(-4.4, 4.4, sy + 4.6, sz, sz + 7, cloth("back", (.035, .010, .016), 300, .7), 26, .10, 0, 9)
    # the door, standing by itself in the light
    dy = sy + 2.6; da, db = .47, 1.02; dz = sz + db + .02; fr = paint("frame", (.055, .15, .13), .30, .55); [box((s * (da + .06), dy, sz + db + .04), (.12, .16, 2 * db + .1), fr, .012) for s in (-1, 1)]; box((0, dy, sz + 2 * db + .10), (2 * da + .30, .18, .13), fr, .014); box((0, dy, sz + 2 * db + .19), (2 * da + .40, .24, .05), fr, .012); box((0, dy, sz + .012), (2 * da + .24, .22, .025), oak, .006)
    lf = Matrix.Translation((-da, dy - .06, sz + .03)) @ Matrix.Rotation(-rad(112), 4, "Z"); bpy.context.view_layer.update()
    for c_, s_, mt in (((da, .02, db), (2 * da, .045, 2 * db), fr), ((da, -.006, .48), (.62, .02, .62), fr), ((da, -.006, 1.40), (.62, .02, .92), fr), ((da, .046, .48), (.62, .02, .62), fr), ((da, .046, 1.40), (.62, .02, .92), fr)): q = box(c_, s_, mt, .010); bpy.context.view_layer.update(); q.matrix_world = lf @ q.matrix_world
    q = ball((2 * da - .08, -.05, 1.0), .032, gilt, 24); bpy.context.view_layer.update(); q.matrix_world = lf @ q.matrix_world; way = way_in(frame((0, dy, dz), (0, 1, 0)), da, db, k, "rect", 1.8)
    # hands come down out of the dark, holding the strings
    hand = plain("hand", (.30, .24, .20), .5, 0., .25, .15, 5, Subsurface_Weight=.25, Subsurface_Radius=(.05, .02, .01))
    for s in (-1, 1):
        HD = Stir(amp=(.03, 0, .06), f=.31); HD.__enter__(); c_ = np.array((s * 1.42, dy - .35, sz + 4.15)); ball(tuple(c_), (.34, .17, .30), hand, 40, rot=(0, s * .2, 0)); tube([tuple(c_ + (s * .1, .05, .15)), tuple(c_ + (s * .3, .1, .9)), tuple(c_ + (s * .5, .15, 2.4))], [.20, .19, .26], hand, 24)
        for i in range(5):
            x0 = (-.27 + .135 * i) if i < 4 else -s * .34; ln = (.52, .62, .60, .46, .34)[i]; b_ = c_ + np.array((x0, -.02, -.16 if i < 4 else .02)); p = [b_, b_ + (x0 * .12, -.08, -ln * .40), b_ + (x0 * .14, -.05, -ln * .75), b_ + (x0 * .10, .02, -ln)]; tube(np.array(p), [.068, .060, .052, .036], hand, 18); [ball(tuple(p[q]), .066 - .006 * q, hand, 20) for q in (1, 2)]; ball(tuple(p[3]), .036, hand, 20); tip = p[3]; en = np.array((s * (.05 + .13 * i), dy + .02, sz + 2 * db + .2)); tube([tuple(tip), tuple(en)], .0028, sheet, 5)
        HD.__exit__()
    Stir(amp=(.012, .007, .004), f=.21, n=80, clean=False).each([o for o in D.objects if o.data in [g.data for g in gs]])
    # light
    world((.02, .008, .010), .5); lamp("SPOT", (2.6, 1.2, 7.8), 5200, (1, .86, .66), .10, look=(0, dy, sz + .9), spot=rad(17), blend=.35); lamp("SPOT", (-2.8, 1.2, 7.8), 2300, (.62, .72, 1.), .10, look=(0, dy, sz + .7), spot=rad(18), blend=.5); lamp("AREA", (0, sy + 1.4, sz + 5.4), 240, (1, .20, .14), 4, sy=2); lamp("AREA", (0, dy - .1, dz), 40, (.9, .35, .22), .8, look=(0, dy - 4, sz), sy=1.8); lamp("AREA", (0, 9.4, 3.4), 90, (1, .42, .24), 5, look=(0, 3, .6), sy=1.5); lamp("AREA", (0, 5, 7.9), 40, (.7, .35, .4), 6)
    beam = lambda o, a, r, c, k_: dict(o=o, u=(r, 0, 0), v=(0, 0, r), d=[float(x) for x in (Vector(a) - Vector(o)).normalized()], c=c, k=k_)
    return dict(E=frame((.0, 0, 1.72), (0, 1, .02)), aE=1.25, aspect=1.53, exit=way, mid=[((.12, 5.4, 1.62), (0, dy, sz + 1.35), .015)], ev=.35, fog=[(.055, .012, .014), .010], shafts=[beam((2.6, 1.2, 7.8), (0, dy, sz + .9), .42, [1, .82, .60], .035), beam((-2.8, 1.2, 7.8), (0, dy, sz + .7), .42, [.45, .55, .95], .018)], live=[1.2, .006, .006], focus=8., motes=[dict(n=700, r=.0032, box=(3, 5, 2.5), v=(.02, .0, -.01), c=(1., .72, .5), k=.55)], lens=[.68, .28])
