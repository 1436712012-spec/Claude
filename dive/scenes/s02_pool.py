"""2 The pools. Noon falls through the roof onto water nobody has ever got into. Something that size should not fit under it."""
from props import *


def build(k):
    rng = np.random.default_rng(2); W = 4.6; Y = 17.; H = 5.2; wz = -.30
    white = tile("white", (.40, .54, .53), (.22, .30, .30), .15, .07, stain=.45, vary=.06, tint2=(.26, .47, .49)); aqua = tile("aqua", (.13, .46, .46), (.32, .45, .43), .10, .06, stain=.4, vary=.20, tint2=(.05, .30, .34)); band = tile("band", (.03, .20, .24), (.30, .38, .36), .10, .06, vary=.25); chrome = metal("chrome", (.82, .82, .80), .12, .35)
    # the basin: a walk on both sides, steps going down, a floor that sinks out of sight
    box((0, Y / 2, -2.6), (2 * W, Y + 2, .2), aqua, 0); [box((s * (W - .55), Y / 2, -1.25), (1.1, Y + 2, 2.5), white, .02) for s in (-1, 1)]; box((0, Y + .4, -1.25), (2 * W, 1.0, 2.5), white, .02)
    [box((s * (W - 1.115), Y / 2, -.12), (.03, Y + 2, .20), band, .0) for s in (-1, 1)]
    for i in range(6): box((-2.35, 6.4 + .32 * i, -.55 - .34 * i), (2.3, .34, 1.1), white, .012)
    water_ = water("water", (.03, .52, .54), .42, (1.1, .075), (6.5, .010)); g = quad((0, Y / 2, wz), 2 * W - 2.2, Y + 2, water_, id=20)
    box((0, Y / 2, wz - 1.2), (2 * W - 2.21, Y + 1.9, 2.39), water_, 0).hide_render = True
    # walls with round holes of light, a vaulted roof cut by skylights
    [box((s * (W + .1), Y / 2, H / 2), (.2, Y + 2, H), white, 0) for s in (-1, 1)]
    sky = [(3.6, 1.3), (7.6, 1.3), (11.6, 1.3), (15.4, 1.1)]; e = [0] + [q for c, h in sky for q in (c - h, c + h)] + [Y + 1]
    for y0, y1 in zip(e[::2], e[1::2]): box((0, (y0 + y1) / 2, H + .25), (2 * W + .4, y1 - y0, .5), white, .03)
    for c, h in sky: [box((s * 3.35, c, H + .25), (2.6, 2 * h + .02, .5), white, .03) for s in (-1, 1)]
    # columns and arches marching to the end
    for y in (2.2, 5.6, 9.6, 13.4):
        for s in (-1, 1):
            lathe([(.30, -2.5), (.30, .0), (.34, .0), (.34, .10), (.29, .13), (.29, H - .5), (.36, H - .42), (.36, H - .3), (.29, H - .3), (.29, H)], white if y != 5.6 else aqua, 48, (s * (W - 1.75), y, 0))
    n = 40
    for y in (5.6, 9.6, 13.4):
        r = W - 1.75 - .28; an = np.linspace(0, pi, n); out = [(r * math.cos(a), 2.55 + r * .62 * math.sin(a)) for a in an]; o = [(W, 2.55), (W, H + .1), (-W, H + .1), (-W, 2.55)]; sweep_box(out + [(-r - .5, 2.55), (-W, 2.55), (-W, H + .1), (W, H + .1), (W, 2.55), (r + .5, 2.55)], y - .18, y + .18, white)
    # the far wall is a wall of a slide's mouth: rings of candy plastic going into the dark
    y = yw = Y - .9; pz = 1.28; R = .92
    out = [(R * math.cos(a), pz + R * math.sin(a)) for a in np.linspace(0, 2 * pi, 96, endpoint=False)]; a = np.linspace(0, 2 * pi, 96, endpoint=False); ro = np.minimum(np.where(np.abs(np.cos(a)) > 1e-6, W / np.maximum(np.abs(np.cos(a)), 1e-6), 1e9), np.where(np.sin(a) > 0, (H - pz) / np.maximum(np.sin(a), 1e-6), (pz + 2.5) / np.maximum(-np.sin(a), 1e-6))); v = [(R * math.cos(t), y, pz + R * math.sin(t)) for t in a] + [(r * math.cos(t), y, pz + r * math.sin(t)) for r, t in zip(ro, a)]; mesh("end", v, [(i, 96 + i, 96 + (i + 1) % 96, (i + 1) % 96) for i in range(96)], white)
    pk = [plain("pink", (.85, .24, .32), .16, 0., .10, 0, 3, Subsurface_Weight=.35, Subsurface_Radius=(.10, .03, .03), Coat_Weight=.5), plain("cream", (.86, .74, .50), .16, 0., .10, 0, 3, Subsurface_Weight=.35, Subsurface_Radius=(.10, .06, .03), Coat_Weight=.5)]
    for i in range(7): t = np.linspace(0, 2 * pi, 80, endpoint=False); r = R - .05 - .012 * i; tube(np.stack([r * np.cos(t), np.full(80, y - .05 + .17 * i), pz + r * np.sin(t)], 1), .095 if i else .15, pk[i % 2], 18, 0, True)
    way = way_in(frame((0, y + 1.02, pz), (0, 1, 0)), .72, .72, k, "disc", 1.2)
    # what lies about: ladder, rings, a ball, chairs that face the water
    for s in (-1, 1): tube([(-W + 1.35 - .0, 4.3 + s * .24, -1.4), (-W + 1.35, 4.3 + s * .24, .55), (-W + 1.25, 4.3 + s * .24, .78), (-W + 1.02, 4.3 + s * .24, .86), (-W + .80, 4.3 + s * .24, .76), (-W + .74, 4.3 + s * .24, .0)], .022, chrome, 14)
    for i in range(4): tube([(-W + 1.35, 4.06, .1 - .34 * i), (-W + 1.35, 4.54, .1 - .34 * i)], .018, chrome, 12)
    beach = M("beach"); p = beach.sep(beach.n("TexCoord", "Object")); ang = beach.math("ARCTAN2", p[1], p[0]); beach = beach.done(beach.bsdf(beach.ramp(beach.math("FRACT", beach.math("ADD", beach.math("DIVIDE", ang, 2 * pi), .5)), [(0, (.80, .06, .05)), (.1666, (.82, .80, .74)), (.3333, (.02, .22, .60)), (.5, (.82, .80, .74)), (.6666, (.90, .52, .03)), (.8333, (.82, .80, .74))], "CONSTANT"), .22, 0., None, Coat_Weight=.4, Subsurface_Weight=.1)); Stir(amp=(.015, .02, .016), f=.31, v=(-.02, .03, 0)).whole([ball((1.25, 4.4, wz + .17), .27, beach, 64, rot=(.5, .35, .2))])
    rg = plain("ring", (.90, .42, .05), .22, 0., .08, 0, 3, Coat_Weight=.4); t = np.linspace(0, 2 * pi, 72, endpoint=False); q = tube(np.stack([.30 * np.cos(t), .30 * np.sin(t), 0 * t], 1), .10, rg, 24, 0, True); q.location = (-1.15, 7.4, wz + .03); q.rotation_euler = (.05, .04, 0); Stir(amp=(.015, .015, .014), f=.27, v=(.03, .01, 0)).whole([q])
    ch = plain("chair", (.78, .76, .70), .3, 0., .12)
    for y in (3.4, 6.9, 10.6):
        for s in (1,):
            x = s * (W - .5); box((x, y, .40), (.46, .44, .035), ch, .015); box((x + .23, y, .72), (.03, .42, .5), ch, .012, (0, .16, 0)); [box((x + a_ * .19, y + b_ * .18, .2), (.035, .035, .4), ch, .008) for a_ in (-1, 1) for b_ in (-1, 1)]
    # the shape under the water: far too long, and it has an eye
    sk = plain("skin", (.012, .022, .03), .5); s_ = np.linspace(0, 1, 40); body = tube(np.stack([-.1 + .9 * np.sin(s_ * 3.6), 5.4 + 7.4 * s_, wz - .95 - .25 * np.sin(s_ * 3)], 1), .62 * np.sin(np.clip(s_ * 1.08 + .03, 0, 1) ** .55 * pi) ** .8 + .01, sk, 32)
    # light: the sun through the roof, the sky, a lift from the water
    world((.42, .66, .95), .30); sun = Vector((.32, .30, -1.)).normalized(); lamp("SUN", (0, 0, 20), 11.0, (1, .90, .72), rot=sun.to_track_quat("-Z", "Y").to_euler(), angle=rad(.8))
    for c, h in sky: lamp("AREA", (0, c, H + .45), 85 * h, (.52, .80, 1.0), 4.0, sy=2 * h)
    lamp("AREA", (0, 8, wz - .4), 60, (.12, .85, .85), 6, rot=(pi, 0, 0), sy=14); lamp("POINT", (0, yw + .7, pz), 14, (1, .55, .5), .3)
    [ripples((sx, c + 1.7, wz + .03), 1500 * h, scale=4.2, sharp=7., floor=.03, seed=c, look=(sx - .5, c + 2.6, 5)) for (c, h), sx in zip([(.6, 1.3)] + sky, (1.7, 1.5, 1.3, 1.5, 1.2))]          # the sun, thrown back up by the water
    sh = [dict(o=(0, c, H), u=(2.05, 0, 0), v=(0, h, 0), d=[float(x) for x in sun], c=[1.0, .88, .62], k=.012) for c, h in sky]
    return dict(E=frame((.0, .0, 1.35), (0, 1, -.06)), aE=1.0, aspect=.75, exit=way, mid=[((-.55, 6.4, .95), (0, yw, 1.10), -.05), ((.12, 12.2, 1.1), (0, yw, pz), .02)], ev=-.42, fog=[(.24, .46, .47), .0040], shafts=sh, lens=[.66, .28])
