"""5 Blue hour in the snow. One window is lit. What stands behind the firs has been standing there since before the firs."""
from props import *


def ground(X, Y): h = .5 * np.sin(X * .21 + 1.) * np.cos(Y * .17) + .26 * np.sin(X * .55 + Y * .31 + 2) + .10 * np.sin(X * 1.3 - Y * .9) + .035 * np.sin(X * 3.1 + Y * 2.3); r = np.exp(-((X - .15 * np.sin(Y * .5)) / 1.0) ** 2); h = h * (1 - .8 * r) - .05 * r; far = np.clip((Y - 26) / 30, 0, 1); h = h + far ** 1.4 * 9 * (1 + .5 * np.sin(X * .13)); return h * np.clip((Y + 1) / 4, .2, 1)
def steps(X, Y):
    n = np.round((Y - 1.2) / .52); y = 1.2 + n * .52; x = .15 * np.sin(y * .5) + np.where(n % 2 == 0, -.12, .12); r = ((X - x) / .085) ** 2 + ((Y - y) / .155) ** 2; k = (n >= 0) & (n < 26); return np.where(k, -.085 * np.exp(-r ** 2) + .018 * np.exp(-(np.sqrt(r) - 1.35) ** 2 * 9), 0)


def fir(rng, h, snow, needle, bark):
    """Branches in whorls, needles as cards of fur, snow lying on every one."""
    v = []; f = []; vs = []; fs = []; n = int(h * 9)
    for i in range(n):
        t = i / n; z = h * (.10 + .88 * t); R = h * .24 * (1 - t) ** .85 + .05; m = int(6 + 6 * (1 - t))
        for j in range(m):
            a = rng.uniform(0, 2 * pi); L = R * rng.uniform(.75, 1.15); dz = -.42 * L * (1 - .3 * t); w = L * .30; ca, sa = math.cos(a), math.sin(a); pts = 5
            for (V, F, up, ww) in ((v, f, 0., 1.), (vs, fs, .035 * h / 5, .82)):
                b = len(V)
                for q in range(pts + 1): s = q / pts; r = L * s; ws = w * math.sin(pi * min(1, .12 + .88 * s)) ** .7 * ww; zz = z + dz * s ** 1.5 + up * math.sin(pi * min(1, s * .9 + .1)) + .02 * rng.normal(); V += [(r * ca - ws * sa, r * sa + ws * ca, zz - .10 * w), (r * ca, r * sa, zz + (.03 * h / 5 if up else 0)), (r * ca + ws * sa, r * sa - ws * ca, zz - .10 * w)]
                for q in range(pts): F += [(b + 3 * q, b + 3 * q + 3, b + 3 * q + 4, b + 3 * q + 1), (b + 3 * q + 1, b + 3 * q + 4, b + 3 * q + 5, b + 3 * q + 2)]
    a = bigmesh("needles", v, f, needle); b = bigmesh("snowload", vs, fs, snow); c = lathe([(.035 * h, 0), (.02 * h, h * .5), (.004 * h, h)], bark, 12); return join([a, b, c])


def build(k):
    rng = np.random.default_rng(5)
    sn = M("snow"); w = sn.n("NewGeometry", "Position"); sp = sn.voro(240, w, out=1); g = sn.math("GREATER_THAN", sn.sep(sp)[0], .985); sn = sn.done(sn.bsdf((.80, .86, .93), sn.mixf(g, .62, .12), 0., sn.bump(sn.add(sn.mul(sn.noise(9, 7, .6, w), .5), sn.mul(sn.noise(90, 3, .6, w), .06)), .5, .05), Subsurface_Weight=.5, Subsurface_Radius=(.06, .10, .16), Specular_IOR_Level=.4)); nd = M("needle"); c = nd.noise(60, 4, .7); h_ = nd.ss(nd.noise(150, 2, .5, nd.pos((1, 1, .3))), .42, .5); nd = nd.done(nd.n("MixShader", 0, None, i0=h_, i1=nd.n("BsdfTransparent"), i2=nd.bsdf(nd.mix(c, (.006, .022, .018), (.020, .055, .038)), .6))); bark = plain("bark", (.05, .032, .022), .9, 0., .5, .6, 6)
    grid(-46, 46, -1.5, 90, 260, 280, lambda X, Y: ground(X, Y) - .16 * (np.abs(X) < 2.2) * (Y < 17.5), sn); near = grid(-2.6, 2.6, -1., 18, 260, 900, lambda X, Y: ground(X, Y) - .10 * np.clip((np.abs(X) - 2.0) / .6, 0, 1) ** 2 + .012 * np.sin(X * 9 + np.sin(Y * 5) * 1.4) * np.sin(Y * 7) + steps(X, Y), sn)
    kinds = [fir(rng, h, sn, nd, bark) for h in (5.2, 6.6, 4.2)]; [setattr(q, "location", (0, 0, -80)) for q in kinds]; pl = []
    for i in range(600):
        x = rng.uniform(-30, 30); y = rng.uniform(5, 60)
        if abs(x) < 2.3 + .10 * y and y < 30 or abs(x) > 6 + y * .8: continue
        if any((x - a) ** 2 + (y - b) ** 2 < 2.4 for a, b in pl): continue
        pl.append((x, y)); again(kinds[int(rng.integers(3))], (x, y, float(ground(np.array(x), np.array(y))) - .1), (rng.normal(0, .02), rng.normal(0, .02), rng.uniform(0, 6.3)), rng.uniform(.6, 1.35))
        if len(pl) > 120: break
    for x, y, q in ((-2.5, 3.6, .62), (2.6, 5.2, .8), (-3.4, 8.0, 1.1)): again(kinds[1], (x, y, float(ground(np.array(x), np.array(y))) - .1), (0, 0, x), q)
    # the house: logs, a loaded roof, one warm window, a stove that is lit
    hx, hy = .0, 17.4; hz = float(ground(np.array(hx), np.array(hy))) - .05; log = wood("log", (.035, .017, .009), (.13, .062, .028), 1.2, .6, "x", gloss=.1); logy = wood("logy", (.035, .017, .009), (.13, .062, .028), 1.2, .6, "y", gloss=.1); fr = paint("frame", (.42, .36, .26), .5, .5); hw, hd, hh = 2.1, 1.6, 2.15; wa, wb, wz = .40, .50, hz + 1.16; wx = hx - .05
    for i in range(12):
        z = hz + .09 + .18 * i
        for x0, x1 in ((hx - hw - .2, wx - wa - .05), (wx + wa + .05, hx + hw + .2)) if abs(z - wz) < wb + .10 else ((hx - hw - .2, hx + hw + .2),): r = .1; o = lathe([(0, 0), (r, 0), (r, x1 - x0), (0, x1 - x0)], log, 20, (x0, hy, z), (0, pi / 2, 0)); o.data.materials.clear(); o.data.materials.append(logy if False else log)
        [lathe([(0, 0), (.1, 0), (.1, 2 * hd + .4), (0, 2 * hd + .4)], logy, 20, (s * hw + hx, hy - .2, z), (-pi / 2, 0, 0)) for s in (-1, 1)]
    rz = hz + 2.15; pk = hz + 3.55; mesh("gable", [(hx - hw, hy + .02, rz - .05), (hx + hw, hy + .02, rz - .05), (hx, hy + .02, pk)], [(0, 1, 2)], log)
    U, V = np.meshgrid(np.linspace(-1, 1, 90), np.linspace(-.55, 2 * hd + .5, 50)); a_ = np.abs(U); Z = pk + .30 - (pk - rz + .32) * (a_ ** 1.0) * 1.12 + .16 * np.sqrt(np.clip(1 - a_ ** 6, 0, 1)) - .10 * (1 - np.sqrt(np.clip(1 - a_ ** 2 * .0 - 0, 0, 1))) + .02 * np.sin(U * 9 + V * 4); i = np.arange(U.size).reshape(U.shape); t_ = np.stack([hx + U * (hw + .55), hy + V, Z], -1).reshape(-1, 3); b_ = t_ - (0, 0, .30); N = len(t_); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); e0 = np.stack([i[0, :-1], i[0, 1:], i[0, 1:] + N, i[0, :-1] + N], -1); e1 = np.stack([i[:-1, 0], i[1:, 0], i[1:, 0] + N, i[:-1, 0] + N], -1); e2 = np.stack([i[:-1, -1], i[1:, -1], i[1:, -1] + N, i[:-1, -1] + N], -1); bigmesh("roofsnow", np.r_[t_, b_], np.r_[F, F[:, ::-1] + N, e0, e1, e2], sn)
    [box((wx + s * (wa + .035), hy - .10, wz), (.08, .10, 2 * wb + .16), fr, .008) for s in (-1, 1)]; [box((wx, hy - .10, wz + s * (wb + .035)), (2 * wa + .16, .10 if s > 0 else .18, .08), fr, .008) for s in (-1, 1)]; q = ball((wx, hy - .12, wz - wb + .03), (wa + .06, .09, .05), sn, 40); box((hx + 1.15, hy - .02, hz + .95), (.72, .08, 1.8), wood("door", (.05, .02, .01), (.16, .07, .03), 1.2, .5, "z", .12), .01); box((hx + 1.2, hy + 1.6, pk + .15), (.42, .42, 1.3), concrete("chim", (.20, .12, .09)), .03); ball((hx + 1.2, hy + 1.6, pk + .82), (.27, .27, .10), sn, 32)
    way = way_in(frame((wx, hy - .045, wz), (0, 1, 0)), wa, wb, k, "rect", 2.6); lamp("AREA", (wx, hy - .16, wz), 170, (1, .56, .20), .8, look=(wx + .1, hy - 5, hz - .3), sy=1.0); lamp("POINT", (hx + 1.75, hy - .35, hz + 1.75), 26, (1, .52, .18), .05); ball((hx + 1.75, hy - .35, hz + 1.75), (.045, .045, .06), glow("lantern", (1, .55, .2), 40), 20)
    # a fence half gone under, a lamp post by the path, tracks that stop halfway
    post = box((0, 0, -60), (.09, .09, 1.2), log, .01)
    for i in range(9):
        for s in (-1, 1): y = 5.2 + i * 1.35; x = s * (1.75 + .12 * math.sin(i * 1.7)); z = float(ground(np.array(x), np.array(y))); again(post, (x, y, z + .28), (rng.normal(0, .05), rng.normal(0, .07), 0)); again(ball((0, 0, -70), (.075, .075, .05), sn, 20), (x, y, z + .90))
    # it: legs like trunks, a small far head, and a forest on the head
    hide = plain("hide", (.030, .026, .030), .85, 0., .4, .5, 2.); dx, dy = -3.4, 27.; gz = float(ground(np.array(dx), np.array(dy))); J = lambda p, r: tube(np.array(p), np.array(r), hide, 20)
    def smooth(p, r, n=40): t = np.linspace(0, 1, len(p)); q = np.linspace(0, 1, n); from scipy.interpolate import PchipInterpolator as I; return I(t, np.array(p, float))(q), I(t, np.array(r, float))(q)
    st = Stir(amp=(.26, 0, .10), k=(0, 0, .10), f=.11); st.__enter__()
    for lx, ly, b in ((-1.0, 0, .3), (.9, .3, -.2), (-.75, 3.2, .3), (1.0, 3.5, -.3)): J(*smooth([(dx + lx, dy + ly, gz - .5), (dx + lx + b * .2, dy + ly - .1, gz + 2.2), (dx + lx - b * .4, dy + ly + .1, gz + 4.6), (dx + lx * .80, dy + ly, gz + 6.9), (dx + lx * .45, dy + ly, gz + 8.4)], [.15, .12, .20, .50, .60]))
    J(*smooth([(dx, dy - 1.75, gz + 8.5), (dx, dy - 1.4, gz + 8.5), (dx, dy - .5, gz + 8.4), (dx, dy + 1.4, gz + 8.2), (dx, dy + 3.2, gz + 8.3), (dx, dy + 4.6, gz + 8.4), (dx, dy + 5.0, gz + 8.4)], [.05, .62, 1.12, 1.28, 1.14, .62, .05], 60)); J(*smooth([(dx, dy - .1, gz + 8.4), (dx + .12, dy - 1.0, gz + 9.7), (dx + .55, dy - 1.6, gz + 10.8), (dx + .95, dy - 2.0, gz + 11.6)], [1.02, .74, .46, .38])); hd_ = (dx + 1.1, dy - 2.5, gz + 11.7); ball(hd_, (.42, .95, .48), hide, 48, rot=(-.35, 0, -.25)); 
    for s in (-1, 1):
        ey = (hd_[0] + s * .33, hd_[1] - .38, hd_[2] + .12); ball(ey, .085, glow("eye", (1., .86, .55), 26) if s < 0 else D.materials["eye"], 20); base = np.array((hd_[0] + s * .16, hd_[1] + .45, hd_[2] + .38))
        def ant(p, d, L, r, n):
            m = 10; pts = [p]; 
            for q in range(m): d = d + rng.normal(0, .09, 3) + np.array((0, 0, .06)); d /= np.linalg.norm(d); pts.append(pts[-1] + d * L / m)
            tube(np.array(pts), np.linspace(r, r * .35, m + 1), bark, 10)
            if n: [ant(pts[int(j)], d + rng.normal(0, .5, 3) + np.array((s * .25, 0, .25)), L * rng.uniform(.5, .72), r * .6, n - 1) for j in (3, 6, 9)]
        ant(base, np.array((s * .75, .1, .9)), 2.7, .11, 3)
    st.__exit__()
    # evening
    wd = world((0, 0, 0), 1.); t = wd.node_tree; g = M.__new__(M); g.t = t; bg = next(n for n in t.nodes if n.type == "BACKGROUND"); d = g.n("TexCoord", "Generated"); x, y, z = g.sep(d); fw = g.math("MAXIMUM", y, .12); az = g.math("DIVIDE", x, fw); el = g.math("DIVIDE", z, fw)
    c = g.ramp(g.math("MAXIMUM", z, 0.), [(0, (.20, .17, .26)), (.10, (.075, .115, .23)), (.30, (.016, .042, .115)), (.75, (.004, .010, .040))])
    for sc, hi, lo_, k in ((150, .050, .012, 1.6), (62, .034, .010, 3.2)): v = g.voro(sc, d); c = g.mix(1., c, g.mix(g.mul(g.ss(v, hi, lo_), g.ss(g.noise(3.1, 2, .5, d), .42, .66)), (0, 0, 0), (.80 * k, .90 * k, 1.05 * k)), "ADD")
    # the northern lights: three curtains, a sharp hem, threads that run upwards and let go
    for q, (h0, a1, f1, ln, k, sd) in enumerate(((.34, .13, 1.7, .30, .92, 1.3), (.58, .16, 1.15, .34, .60, 6.1), (.22, .05, 2.3, .16, .30, 11.7))):
        w1 = g.math("SUBTRACT", g.noise(f1, 3, .55, g.xyz(az, sd, 0.)), .5); hem = g.add(h0, g.add(g.mul(w1, a1 * 4.2), g.mul(g.math("SINE", g.add(g.mul(az, 4.1), sd)), a1 * .32))); up = g.math("SUBTRACT", el, hem); body = g.mul(g.ss(up, -.018, .022), g.math("EXPONENT", g.mul(g.math("MAXIMUM", up, 0.), -1. / (ln * .42))))
        ray = g.add(.35, g.mul(1.35, g.ss(g.noise(23., 3, .6, g.xyz(g.add(az, g.mul(w1, .5)), g.mul(el, .05), sd)), .36, .70))); far = g.ss(g.noise(1.2, 2, .5, g.xyz(az, sd + 4., 0.)), .36, .62); col = g.ramp(g.math("DIVIDE", up, ln), [(0, (.10, 1.0, .46)), (.30, (.05, .70, .62)), (.62, (.20, .24, .85)), (1., (.62, .12, .70))]); c = g.mix(1., c, g.n("VectorMath", 0, dict(operation="SCALE"), i0=col, Scale=g.mul(g.mul(body, ray), g.mul(far, k))), "ADD")
    t.links.new(c, bg.inputs[0]); bg.inputs[1].default_value = .80
    lamp("SUN", (0, 0, 30), 1.0, (.50, .68, 1.), rot=Vector((-.55, .35, -.62)).to_track_quat("-Z", "Y").to_euler(), angle=rad(3)); lamp("AREA", (dx + 4, dy + 14, gz + 12), 3600, (.30, .95, .72), 12, look=(dx, dy, gz + 8))
    return dict(E=frame((0, 0, 1.45), (0, 1, .035)), aE=1.1, aspect=1., exit=way, mid=[((.25, 8.6, 1.10), (wx, hy, wz + .15), .02)], ev=.55, fog=[(.12, .17, .30), .011], mist=[.0, .55, .35, .035], focus=9., motes=[dict(n=3600, r=.0085, box=(5, 8, 4), v=(.35, -.1, -1.0), c=(.85, .92, 1.), k=.55, kind=1), dict(n=700, r=.016, box=(1.8, 2.5, 1.8), v=(.4, -.1, -1.1), c=(.8, .9, 1.), k=.22, kind=1)], lens=[.64, .28])
