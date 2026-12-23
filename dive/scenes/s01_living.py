"""1 The living room. Rain at the window, the set left on. Something with long ears is watching; it has not turned round."""
from props import *


def build(k):
    rng = np.random.default_rng(1); w2 = 2.05; y1 = 5.0; H = 2.72
    green = wall("green", (.46, .50, .38), (.10, .22, .18), 1.12, .55, .45); floor = terrazzo("floor", (.30, .20, .14), ((.62, .55, .44), (.16, .09, .06), (.42, .20, .12), (.08, .08, .08)), 30, .10, 1.0); oak = wood("oak", (.055, .022, .010), (.21, .095, .038), 1.6, .28, "x", gloss=.6); oakz = wood("oakz", (.055, .022, .010), (.19, .085, .034), 1.6, .30, "z", gloss=.5); dark = plain("bakelite", (.022, .020, .019), .30, 0., .3, .05, 8); chrome = metal("chrome", (.80, .78, .74), .16, .4); brass = metal("brass", (.72, .46, .17), .24, .55); lace = cloth("lace", (.78, .72, .60), 420, .3); white = plain("white", (.72, .70, .64), .5, 0., .15, .05)
    box((0, y1 / 2, -.05), (2 * w2 + .4, y1 + 1, .1), floor, 0); box((0, y1 / 2, H + .05), (2 * w2 + .4, y1 + 1, .1), wall("ceil", (.52, .50, .43), None, 1, .8, .9), 0); box((0, y1 + .1, H / 2), (2 * w2 + .4, .2, H), green, 0); box((w2 + .1, y1 / 2, H / 2), (.2, y1 + 1, H), green, 0)
    # the window side: the wall stands around an opening
    a, b, z0, z1 = 2.1, 3.7, .92, 2.25
    for c, s in (((-w2 - .1, a / 2 - .3, H / 2), (.2, a + .6, H)), ((-w2 - .1, (b + y1) / 2 + .1, H / 2), (.2, y1 - b + .2, H)), ((-w2 - .1, (a + b) / 2, z0 / 2), (.2, b - a, z0)), ((-w2 - .1, (a + b) / 2, (z1 + H) / 2), (.2, b - a, H - z1))): box(c, s, green, 0)
    fr = paint("sash", (.10, .20, .16), .35, .5)
    for y in np.linspace(a + .02, b - .02, 4): box((-w2 - .05, y, (z0 + z1) / 2), (.07, .045, z1 - z0), fr, .006)
    for z in (z0 + .02, 1.78, z1 - .02): box((-w2 - .05, (a + b) / 2, z), (.07, b - a, .045), fr, .006)
    m = M("wet"); p = m.pos(kind="World"); dr = m.ss(m.voro(38, p), .22, .10); quad(None, b - a, z1 - z0, m.done(m.bsdf((1, 1, 1), .02, 0., m.bump(m.add(dr, m.mul(m.noise(14, 3, .5, m.pos((1, 1, .12), kind="World")), .8)), .6, .01), Transmission_Weight=1., IOR=1.45)), Matrix.Translation((-w2 - .06, (a + b) / 2, (z0 + z1) / 2)) @ Matrix.Rotation(pi / 2, 4, "Z") @ Matrix.Rotation(pi / 2, 4, "X"))
    m = M("night"); u, v, _ = m.sep(m.n("TexCoord", "UV")); c = m.ramp(v, [(0, (.03, .10, .16)), (.5, (.05, .20, .32)), (1, (.02, .07, .14))]); lit = m.mul(m.math("GREATER_THAN", m.voro(9, m.n("TexCoord", "UV"), out=0, rnd=.9), .05), 0.); blob = m.ss(m.voro(6, m.n("TexCoord", "UV")), .16, .05); quad(None, 6, 4, m.done(m.emit(m.mix(blob, c, (1.0, .42, .10)), m.mixf(blob, 1.6, 5.))), Matrix.Translation((-w2 - 1.6, 3.2, 1.7)) @ Matrix.Rotation(pi / 2, 4, "Z") @ Matrix.Rotation(pi / 2, 4, "X")); lamp("AREA", (-w2 - .5, 2.9, 2.0), 150, (.28, .55, 1.), 1.6, look=(1.0, 3.2, .3), sy=1.3)
    sheer = M("sheer"); sheer = sheer.done(sheer.n("MixShader", 0, None, i0=.42, i1=sheer.n("BsdfTransparent", 0, None, Color=(1, 1, 1, 1)), i2=sheer.n("MixShader", 0, None, i0=.6, i1=sheer.n("BsdfDiffuse", 0, None, Color=(.62, .60, .50, 1)), i2=sheer.n("BsdfTranslucent", 0, None, Color=(.6, .62, .56, 1)))))
    for y0, y2, g in ((a - .25, a + .42, .0), (b - .42, b + .25, 0.)): q = curtain(y0, y2, 0, .45, 2.42, sheer, 6, .045, 0, int(y0 * 10)); q.rotation_euler = (0, 0, pi / 2); q.location = (-w2 + .11, 0, 0)
    tube([(-w2 + .10, a - .3, 2.44), (-w2 + .10, b + .3, 2.44)], .012, brass)
    # the set and the cabinet under it
    ty = 4.36; tz = .60; box((0, ty + .20, tz - .02), (1.75, .52, .04), oak, .008); box((0, ty + .20, .10), (1.70, .48, .05), oak, .006); [box((x, ty + .20, tz / 2), (.035, .48, tz - .06), oakz, .005) for x in (-.85, -.29, .29, .85)]; box((0, ty + .42, tz / 2), (1.7, .02, tz - .1), oak, .003)
    for i, x in enumerate((-.57, .57)): box((x, ty - .035, tz / 2 + .02), (.52, .018, tz - .16), oak, .004); lathe([(0, .025), (.014, .022), (.010, 0)], brass, 24, (x + (.2 if i == 0 else -.2), ty - .045, tz / 2 + .05), (pi / 2, 0, 0))
    box((0, ty + .14, .20), (.44, .30, .10), dark, .008); box((0, ty - .015, .20), (.36, .01, .035), glow("clock", (.05, .8, .55), 1.2), .002); [box((-.12 + .06 * i, ty + .10, .38), (.026, .19, .11), plain(f"vhs{i}", c, .35), .003, (0, .0 if i < 4 else .25, 0)) for i, c in enumerate(((.02, .02, .02), (.30, .05, .03), (.03, .03, .035), (.5, .42, .28), (.02, .05, .12)))]
    cl = quad((0, ty + .17, tz + .004), 1.0, .5, lace)
    way = crt((.0, ty - .02, tz + .345), .62, k, oak, dark, chrome)
    # what stands on and around it
    top = tz + .345 + .62 * .75 * .68; quad((.0, ty + .16, top + .004), .52, .30, lace, rot=(0, 0, .02)); lathe([(0, 0), (.035, 0), (.055, .05), (.045, .11), (.020, .16), (.028, .19), (.024, .19), (.016, .16), (0, .02)], plain("celadon", (.22, .42, .34), .08, 0., .2, 0, 6, Coat_Weight=.6), 64, (.20, ty + .15, top)); gr = plain("stem", (.05, .16, .04), .5)
    pet = plain("plum", (.70, .10, .12), .5, 0., .3, Subsurface_Weight=.4, Subsurface_Radius=(.01, .004, .002))
    for i in range(6):
        d = rng.normal(0, .5, 2); L = rng.uniform(.16, .30); pts = np.array([(.20 + d[0] * L * t * (.5 + .5 * t), ty + .15 + .5 * d[1] * L * t, top + .18 + L * t) for t in np.linspace(0, 1, 9)]); tube(pts, .0022, gr, 6)
        for t in (3, 5, 6, 8): q = pts[t] + rng.normal(0, .008, 3); [ball(tuple(q + .009 * np.array((math.cos(a_), .4 * math.sin(2 * a_), math.sin(a_)))), (.0085, .005, .0085), pet, 10) for a_ in np.arange(5) * 2 * pi / 5]
    for s in (-1, 1): tube([(-.10, ty + .15, top), (-.10 + s * .05, ty + .15, top + .05), (-.10 + s * .23, ty + .12, top + .44)], .0028, chrome, 8)
    ball((-.10, ty + .15, top + .006), (.04, .04, .022), dark, 32)
    # pictures, a calendar, a clock that has stopped
    ph = plain("photo", (.30, .24, .17), .25, 0., .8, 0, 9)
    for x, z, w, h in ((-1.38, 1.85, .34, .26), (-1.02, 1.62, .22, .30), (-1.45, 1.50, .24, .20), (1.28, 1.78, .42, .56)): box((x, y1 - .012, z), (w, .025, h), oak, .006); quad((x, y1 - .0255, z), w - .05, h - .05, ph if w < .4 else plain("scroll", (.62, .52, .36), .6, 0., .5, 0, 5), rot=(pi / 2, 0, 0))
    lathe([(0, .0), (.15, .0), (.16, .02), (.145, .035), (.138, .022), (0, .02)], brass, 64, (.0, y1, 2.14), (pi / 2, 0, 0)); lathe([(0, 0), (.138, 0)], white, 48, (0, y1 - .021, 2.14), (pi / 2, 0, 0)); box((.02, y1 - .026, 2.17), (.007, .003, .09), dark, 0, (0, .6, 0)); box((-.03, y1 - .027, 2.12), (.004, .002, .12), dark, 0, (0, -2.0, 0)); [box((.115 * math.sin(i * pi / 6), y1 - .024, 2.14 + .115 * math.cos(i * pi / 6)), (.004, .002, .018), dark, 0, (0, i * pi / 6, 0)) for i in range(12)]
    # a standing lamp, a plant, a fan
    sh = M("shade"); fold = m.n; sh = sh.done(sh.n("MixShader", 0, None, i0=.62, i1=sh.n("BsdfDiffuse", 0, None, Color=(.85, .62, .36, 1)), i2=sh.n("BsdfTranslucent", 0, None, Color=(1., .62, .30, 1)))); floor_lamp((1.55, 4.35, 0), 1.62, sh, brass, 34, (1, .55, .24))
    pot = plain("pot", (.32, .14, .08), .6, 0., .3, .2); lathe([(0, 0), (.13, 0), (.19, .30), (.205, .31), (.205, .34), (.18, .34), (.17, .28), (0, .28)], pot, 56, (-1.55, 4.42, 0)); lm = plain("leaf", (.035, .12, .035), .28, 0., .35, .15, 7, Subsurface_Weight=.15); lf = leaf_mesh(.55, .062, lm, .55, 12)
    lf.location = (-1.55, 4.42, .32); lf.rotation_euler = (.9, 0, 0)
    for i in range(26): again(lf, (-1.55 + rng.normal(0, .02), 4.42 + rng.normal(0, .02), .30 + .016 * i), (rng.uniform(.35, 1.15), 0, i * 2.4 + rng.uniform(-.3, .3)), rng.uniform(.8, 1.5))
    # the low table: tea still steaming, a peeled orange, a remote
    box((-.12, 2.72, .40), (1.0, .52, .03), oak, .008); [box((-.12 + sx * .44, 2.72 + sy * .21, .195), (.04, .04, .39), oakz, .005) for sx in (-1, 1) for sy in (-1, 1)]; quad((-.12, 2.72, .4165), .62, .40, lace, rot=(0, 0, .06)); cer = plain("enamel", (.72, .70, .64), .12, 0., .12, 0, 9, Coat_Weight=.7); cup((.16, 2.66, .418), 1., cer, plain("tea", (.16, .05, .012), .02)); red = plain("thermos", (.42, .04, .03), .2, 0., .2, 0, 6, Coat_Weight=.6); lathe([(0, 0), (.062, 0), (.066, .01), (.066, .25), (.045, .29), (.036, .30), (.036, .335), (.030, .345), (0, .345)], red, 64, (-.42, 2.80, .418)); lathe([(.067, .20), (.069, .205), (.069, .225), (.067, .23)], chrome, 64, (-.42, 2.80, .418)); box((.02, 2.60, .425), (.05, .16, .02), dark, .006, (0, 0, .5)); orm = plain("orange", (.80, .26, .03), .38, 0., .2, .5, 5, Subsurface_Weight=.3, Subsurface_Radius=(.02, .008, .002)); [ball((-.18 + dx, 2.70 + dy, .45), .036, orm, 40) for dx, dy in ((0, 0), (.075, .02), (.03, .07))]
    # the sofa from behind, and the one who sits in it
    vel = cloth("velvet", (.26, .055, .045), 300, 1., .85, .4); sy = 1.62
    s = [box((-.02, sy, .62), (1.62, .22, .62), vel, .09, (-.10, 0, 0), seg=6), box((-.02, sy + .42, .34), (1.60, .72, .22), vel, .08, seg=6), box((-.90, sy + .34, .42), (.22, .86, .46), vel, .10, seg=6), box((.86, sy + .34, .42), (.22, .86, .46), vel, .10, seg=6)]; [displace(q, .012, .5) for q in s]
    for x in np.linspace(-.66, .62, 7): ball((x, sy - .125, .70 + .06 * math.sin(x * 9)), .012, brass, 16)
    U, V = np.meshgrid(np.linspace(-.44, .44, 60), np.linspace(0, 1, 40)); a_ = np.clip((V - .42) / .16, 0, 1) * pi; r_ = .118; Y = np.where(V < .42, -r_ - .004 * np.sin(U * 40), np.where(V > .58, r_, -r_ * np.cos(a_))); Z = np.where(V < .42, .845 - (.42 - V) * .62, np.where(V > .58, .845 - (V - .58) * .5, .845 + r_ * np.sin(a_))) - .022 * np.abs(np.sin(U * 28)) * np.clip(1 - V / .10, 0, 1); i_ = np.arange(2400).reshape(40, 60); q = bigmesh("doily", np.stack([U - .02, Y + sy + .03, Z], -1).reshape(-1, 3), np.stack([i_[:-1, :-1], i_[:-1, 1:], i_[1:, 1:], i_[1:, :-1]], -1).reshape(-1, 4), lace)
    hm = hair_mat("fur", (.30, .27, .25), .4, .5); skin = plain("skin", (.10, .085, .08), .8); hx, hy, hz = -.30, sy + .30, 1.10
    br = Stir(amp=(.002, .004, .007), f=.27, clean=False); br.__enter__(); body = ball((hx, hy + .02, .74), (.30, .25, .36), skin, 48, id=9); head = ball((hx, hy, hz + .07), (.185, .17, .17), skin, 48, id=9); ears = []
    for s_ in (-1, 1):
        pts = np.array([(hx + s_ * (.075 + .035 * t + .10 * max(0, t - .55) ** 1.4 * (2.4 if s_ > 0 else .5)), hy - .01 - .02 * t, hz + .20 + .40 * t - (.30 * max(0, t - .6) ** 1.3 if s_ > 0 else 0)) for t in np.linspace(0, 1, 14)]); ears.append(tube(pts, .050 * np.sin(np.linspace(.35, 3.0, 14)) ** .7 + .004, skin, 18, 9))
    bpy.context.view_layer.update(); fur(head, 26000, .055, hm, .0007, .0001, .25, 3); fur(body, 26000, .07, hm, .0008, .0001, .25, 4); [fur(e, 9000, .032, hm, .0006, .0001, .2, 5 + i, (0, 0, .4)) for i, e in enumerate(ears)]
    br.__exit__()
    # slippers, a cable, the bulb's reflection on wax
    for x, y, r in ((.98, 2.2, .3), (1.14, 2.32, .7)): ball((x, y, .03), (.045, .12, .03), red, 32, rot=(0, 0, r))
    tube([(.5, ty + .3, .02), (1.0, ty + .25, .012), (1.3, ty + .1, .012), (1.55, 4.3, .015)], .005, dark, 8)
    world((.010, .016, .026), 1.0); lamp("AREA", (0, .2, 2.5), 14, (.35, .5, .8), 1.4, look=(0, 2.5, .8)); lamp("AREA", tuple(np.array(way["frame"])[:3, 3] + np.array((0, -.03, 0))), 16, (.45, .85, 1.0), .56, look=(0, 0, 1.0), sy=.40)
    return dict(E=frame((.06, .0, 1.42), (0, 1, -.075)), aE=.62, aspect=1.6, exit=way, mid=[((.34, 1.50, 1.36), (.04, ty, 1.02), .015)], ev=1.35, tint=(1.05, 1.0, .96), fog=[(.07, .16, .20), .020], lens=[.66, .26])
