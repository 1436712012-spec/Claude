"""先吃冷藏，再吃冷冻，罐头留到最后。 Seen from above: sunlight writes 三, stroke by stroke, and each stroke is a shelf life."""
from .common import *

ROW = (-.285, .0, .285); HALF = (.66, .50, .90); TH = .098          # the three strokes: z on the table, half length, half height
LIT = (.55, 1.72, 3.10)                                             # 冷藏 / 冷冻 / 罐头
EAT1 = (1.12, 1.26, 1.40, 1.54, 1.68); EAT2 = (2.36, 2.52, 2.68, 2.84)
SUN = np.array([-1.35, 5.2, 1.15]); GY = 3.1


def pillow(m, c, sx, sz, h, col, mat, uv=None, yaw=0., seed=0):
    """A bag seen from above: flat seams, soft middle."""
    n = 17; u = np.linspace(-1, 1, n); X, Z = np.meshgrid(u, u); r = np.random.default_rng(seed); w = sum(r.uniform(.3, 1) * np.sin(X * r.uniform(2, 7) + Z * r.uniform(-7, 7) + r.uniform(0, 6)) for _ in range(6)); Y = h * np.clip((1 - X ** 4) * (1 - Z ** 4), 0, 1) ** .6 * (1 + .10 * w) + .002
    P = np.stack([X * sx, Y, Z * sz], -1); gx, gz = np.gradient(P, axis=1), np.gradient(P, axis=0); N = np.cross(gz, gx); i = np.arange(n * n).reshape(n, n); a, b, c_, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    U = np.stack([(X + 1) / 2, 1 - (Z + 1) / 2], -1)
    if uv: (u0, v0), _, (u1, v1), _ = props.uv(uv); U = np.stack([lerp(u0, u1, U[..., 0]), lerp(v0, v1, U[..., 1])], -1)
    m.add(P.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2), np.concatenate([np.stack([a, d, c_], 1), np.stack([a, c_, b], 1)]), col, mat, T(*c) @ Ry(yaw))


def can(m, label, M, r=.0425, h=.088):
    n = 41; a = np.linspace(0, 2 * np.pi, n); q = props.uv(label); u = np.linspace(q[0][0], q[1][0], n) if label == 'tin' else q[0][0] + (q[1][0] - q[0][0]) * ((a / np.pi) % 1.0001)
    P = np.concatenate([np.stack([r * np.sin(a), np.full(n, y), r * np.cos(a)], 1) for y in (.006, h - .006)]); N = np.concatenate([np.stack([np.sin(a), a * 0, np.cos(a)], 1)] * 2); U = np.concatenate([np.stack([u, np.full(n, q[0][1])], 1), np.stack([u, np.full(n, q[2][1])], 1)]); i = np.arange(n - 1)
    if label != 'tin': k = np.array([j for j in i if abs(U[j + 1, 0] - U[j, 0]) < .1]); i = k
    m.add(P, N, U, np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)]), (1., 1., 1.), (14, .32, 0, 0), M); st = (.55, .54, .52); mt = (0, .24, 1., 0)
    m.lathe([(0, 0), (r * .92, 0), (r * 1.02, .002), (r * 1.02, .007), (r * .99, .009)], st, mt, 36, M); m.lathe([(r * .99, h - .009), (r * 1.02, h - .007), (r * 1.02, h - .001), (r * .97, h), (r * .93, h - .004), (r * .60, h - .0035), (r * .57, h - .0045), (0, h - .0045)], st, mt, 36, M)
    m.tube([(np.cos(b) * r * .22 + r * .40, h - .001, np.sin(b) * r * .20) for b in np.linspace(0, 2 * np.pi, 15)], .0016, st, mt, 6, M)


class Set:
    dur = 7.17

    def __init__(s, K):
        m = Mesh(); r = np.random.default_rng(7)
        for i in range(9): m.box((r.uniform(-.02, .02), -.02, -.98 + i * .245), (3.6, .04, .241), np.array((.150, .085, .046)) * r.uniform(.72, 1.1), (3, .46, 0, r.random()), None, .003, True)
        K.add_set('table', m.done()); en = (.64, .64, .61); cr = (0, .14, 0, 0)
        def item(n, f): g = Mesh(); f(g); K.add_set(n, g.done())
        # 冷藏: milk, eggs, greens, last night's dinner, tofu
        def milk(g): x, y, z = -.50, .036, ROW[0]; g.box((x, y, z + .010), (.092, .070, .165), (.60, .63, .66), (0, .35, 0, 0), None, .003); g.box((x, y - .012, z - .092), (.090, .030, .040), (.60, .63, .66), (0, .35, 0, 0), None, .003); g.quad((x - .0455, y + .0353, z + .0925), (x + .0455, y + .0353, z + .0925), (x + .0455, y + .0353, z - .0245), (x - .0455, y + .0353, z - .0245), (1, 1, 1), (14, .35, 0, 0), props.uv('milk'))
        def milk0(g): x, y, z = -.50, .006, ROW[0]; g.box((x, y, z), (.105, .008, .200), (.60, .63, .66), (0, .35, 0, 0), T(0, 0, 0), .002); g.quad((x - .0455, y + .0045, z + .0925), (x + .0455, y + .0045, z + .0925), (x + .0455, y + .0045, z - .0245), (x - .0455, y + .0045, z - .0245), (.8, .8, .8), (14, .5, 0, 0), props.uv('milk'))
        def tray(g):
            g.box((-.245, .010, ROW[0]), (.292, .018, .124), (.30, .28, .24), (12, .95, 0, 0), None, .006); [g.lathe([(.027, .018), (.025, .030), (.021, .031)], (.33, .31, .27), (12, .95, 0, 0), 20, T(-.245 + (i - 2) * .0555, 0, ROW[0] + (j - .5) * .056)) for i in range(5) for j in range(2)]
        def eggs(g): tray(g); [g.sphere((-.245 + (i - 2) * .0555, .038, ROW[0] + (j - .5) * .056), .0215, np.array((.62, .42, .29)) * r.uniform(.88, 1.12), (0, .42, 0, 0), 22, (1, 1.22, 1)) for i in range(5) for j in range(2)]
        def shells(g):
            tray(g); [g.lathe([(0, -.0215), (.0130, -.0170), (.0195, -.0085), (.0214, .0), (.0205, .0005), (.0180, -.0080), (0, -.0195)], (.62, .44, .31), (0, .45, 0, 0), 18, T(-.245 + (i - 2) * .0555, .036, ROW[0] + (j - .5) * .056) @ Rx(r.uniform(-35, 35)) @ Rz(r.uniform(-35, 35))) for i in range(5) for j in range(2) if r.random() < .75]
        def greens(g):
            for k in range(3):
                x0 = .015 + k * .062; ya = r.uniform(-9, 9); X = T(x0, .0, ROW[0] + .02) @ Ry(ya)
                for q in range(7): a = np.radians((q - 3) * 9.5); e = np.array([np.sin(a), 0, -np.cos(a)]); g.tube([(0, .016, .060), tuple(e * .02 + [0, .022, .04]), tuple(e * .055 + [0, .020 + .004 * (q % 2), .03])], [.012, .0105, .0075], (.55, .60, .44), (0, .35, 0, 0), 10, X); g.sphere(tuple(e * .098 + [0, .020 + .006 * (q % 3), .02]), .030, np.array((.045, .155, .022)) * r.uniform(.8, 1.35), (0, .42, 0, 0), 14, (.80, .26, 1.35), X @ Ry(0))
        def stem(g): [g.box((.05 + r.uniform(-.05, .06), .003, ROW[0] + r.uniform(-.05, .05)), (.012, .004, .030), (.40, .46, .30), (0, .5, 0, 0), T(0, 0, 0), .001) for _ in range(3)]
        def bowl(g): R = .088; g.lathe([(0, .0), (R * .45, .0), (R * .47, .010), (R * .85, .040), (R, .066), (R * .97, .066), (R * .82, .040), (R * .40, .014), (0, .012)], en, cr, 44, T(.315, 0, ROW[0])); g.lathe([(R * .985, .0645), (R * 1.012, .066), (R * .985, .0675)], (.04, .09, .30), cr, 44, T(.315, 0, ROW[0]))
        def dinner(g):
            bowl(g); g.sphere((.315, .040, ROW[0]), .074, (.58, .56, .50), (12, .8, 0, 0), 26, (1, .28, 1))
            for _ in range(15): a, d = r.uniform(0, 6.28), .058 * np.sqrt(r.random()); g.box((0, 0, 0), (.026, .015, .022), np.array((.27, .075, .022)) * r.uniform(.7, 1.3), (0, .16, 0, 0), T(.315 + np.cos(a) * d, .064 + r.uniform(0, .010), ROW[0] + np.sin(a) * d) @ Ry(r.uniform(0, 360)) @ Rx(r.uniform(-25, 25)), .005)
            for _ in range(12): a, d = r.uniform(0, 6.28), .060 * np.sqrt(r.random()); g.cyl((.315 + np.cos(a) * d, .076, ROW[0] + np.sin(a) * d), (.315 + np.cos(a) * d + .006, .0775, ROW[0] + np.sin(a) * d + .003), .0028, (.12, .32, .05), (0, .4, 0, 0), 8)
        def sticks(g): bowl(g); [g.cyl((.232, .069, ROW[0] + .030 + d), (.425, .069, ROW[0] - .042 + d * 1.6), .0032, (.26, .09, .04), (0, .3, 0, 0), 10, r2=.0022) for d in (0, .012)]
        def tofu(g): g.box((.535, .018, ROW[0]), (.150, .034, .112), (.50, .54, .58), (0, .2, 0, 0), None, .008); g.box((.535, .034, ROW[0]), (.128, .014, .092), (.70, .67, .58), (0, .28, 0, 0), None, .005)
        def tofu0(g): g.box((.535, .003, ROW[0]), (.150, .004, .112), (.50, .54, .58), (0, .2, 0, 0), None, .002); [g.box((.535 + sx * .073, .016, ROW[0] + 0), (.004, .030, .112), (.50, .54, .58), (0, .2, 0, 0)) for sx in (-1, 1)]; [g.box((.535, .016, ROW[0] + sz * .054), (.150, .030, .004), (.50, .54, .58), (0, .2, 0, 0)) for sz in (-1, 1)]
        for n, f in (('a0', milk), ('a1', eggs), ('a2', greens), ('a3', dinner), ('a4', tofu), ('b0', milk0), ('b1', shells), ('b2', stem), ('b3', sticks), ('b4', tofu0)): item(n, f)
        # 冷冻: dumplings, a brick of meat, a fish, peas
        fr = (.70, .76, .80)
        def frost(g, x, z, sx, sz, y, n=70): [g.sphere((x + r.uniform(-sx, sx), y + r.uniform(-.001, .002), z + r.uniform(-sz, sz)), r.uniform(.0010, .0034), fr, (0, .3, 0, 0), 6, (1.5, .5, 1.5)) for _ in range(n)]
        def dump(g): pillow(g, (-.355, 0, ROW[1]), .080, .095, .040, (1, 1, 1), (14, .30, 0, 0), 'dump', -4, 3); frost(g, -.355, ROW[1], .070, .085, .036, 90)
        def meat(g): g.box((-.120, .026, ROW[1]), (.190, .050, .125), (.36, .055, .045), (0, .30, 0, 0), T(0, 0, 0), .012); [g.box((-.120 + r.uniform(-.004, .004), .0515, ROW[1] + z), (.176, .0020, w), (.62, .50, .46), (0, .34, 0, 0), None, .0008) for z, w in ((-.040, .010), (-.012, .016), (.020, .007), (.043, .012))]; frost(g, -.120, ROW[1], .085, .055, .052, 150)
        def fish(g):
            n = 24; u = np.linspace(0, 1, n); x = .02 + .235 * u; hw = .034 * np.sin(np.pi * np.clip(u * .93 + .05, 0, 1)) ** .75 + .003; a = np.linspace(0, 2 * np.pi, 25); P = np.stack([np.repeat(x[:, None], 25, 1), .017 + np.sin(a)[None] * hw[:, None] * .45, ROW[1] + np.cos(a)[None] * hw[:, None]], -1); N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); N *= np.sign((N * (P - np.stack([np.repeat(x[:, None], 25, 1), np.full((n, 25), .017), np.full((n, 25), ROW[1])], -1))).sum(-1, keepdims=True) + 1e-9); i = np.arange(n * 25).reshape(n, 25); A, B, C, D = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); c = np.repeat(np.repeat(np.array([[(.42, .45, .48)]]), n, 0), 25, 1) * (1 - .55 * np.clip(-np.cos(a)[None, :, None], 0, 1)); g.add(P.reshape(-1, 3), N.reshape(-1, 3), P.reshape(-1, 3)[:, [0, 2]], np.concatenate([np.stack([A, B, C], 1), np.stack([A, C, D], 1)]), c.reshape(-1, 3), (0, .24, .55, 0)); g.quad((.250, .018, ROW[1] - .004), (.305, .018, ROW[1] - .040), (.292, .018, ROW[1]), (.250, .018, ROW[1] + .004), (.24, .26, .28), (0, .4, .3, 0)); g.quad((.250, .018, ROW[1] - .004), (.292, .018, ROW[1]), (.305, .018, ROW[1] + .040), (.250, .018, ROW[1] + .004), (.24, .26, .28), (0, .4, .3, 0)); g.sphere((.050, .030, ROW[1] - .010), .0045, (.02, .02, .02), (0, .1, 0, 0), 10); frost(g, .14, ROW[1], .10, .020, .031, 90)
        def peas(g): pillow(g, (.400, 0, ROW[1]), .072, .092, .030, (.40, .55, .36), (0, .18, 0, 0), None, 6, 8); [g.sphere((.400 + r.uniform(-.052, .052), .030 + r.uniform(-.004, .004), ROW[1] + r.uniform(-.070, .070)), .0052, (.10, .30, .045), (0, .35, 0, 0), 8) for _ in range(120)]; frost(g, .400, ROW[1], .055, .075, .035, 60)
        def dump0(g): pillow(g, (-.355, 0, ROW[1]), .082, .097, .007, (.92, .92, .92), (14, .34, 0, 0), 'dump', -7, 5)
        def meat0(g): g.box((-.120, .006, ROW[1]), (.200, .008, .135), (.62, .62, .60), (0, .5, 0, 0), None, .004); [g.box((-.120 + sx * .098, .013, ROW[1]), (.006, .018, .135), (.62, .62, .60), (0, .5, 0, 0), None, .002) for sx in (-1, 1)]; [g.box((-.120, .013, ROW[1] + sz * .066), (.200, .018, .006), (.62, .62, .60), (0, .5, 0, 0), None, .002) for sz in (-1, 1)]; [g.sphere((-.120 + r.uniform(-.06, .06), .0105, ROW[1] + r.uniform(-.035, .035)), r.uniform(.004, .012), (.22, .03, .02), (0, .12, 0, 0), 14, (1.5, .06, 1.)) for _ in range(7)]
        def bones(g):                                                      # the joke every cat understands
            b = (.62, .59, .50); mt = (0, .45, 0, 0); g.sphere((.050, .012, ROW[1]), .026, (.36, .38, .40), (0, .28, .4, 0), 20, (1.25, .42, .92)); g.sphere((.040, .0215, ROW[1] - .008), .0042, (.02, .02, .02), (0, .1, 0, 0), 10); g.tube([(.07, .008, ROW[1]), (.14, .010, ROW[1] + .002), (.21, .008, ROW[1]), (.258, .006, ROW[1] - .001)], [.0034, .0030, .0024, .0018], b, mt, 8)
            for k_ in range(9): x = .088 + .0175 * k_; h_ = .031 * np.sin(np.pi * (.18 + .75 * k_ / 9)); [g.tube([(x, .009, ROW[1]), (x + .006, .012, ROW[1] + sg * h_ * .55), (x + .013, .006, ROW[1] + sg * h_)], [.0017, .0014, .0007], b, mt, 6) for sg in (-1, 1)]
            g.quad((.255, .007, ROW[1] - .003), (.305, .007, ROW[1] - .038), (.290, .007, ROW[1]), (.255, .007, ROW[1] + .003), (.24, .26, .28), (0, .4, .3, 0)); g.quad((.255, .007, ROW[1] - .003), (.290, .007, ROW[1]), (.305, .007, ROW[1] + .038), (.255, .007, ROW[1] + .003), (.24, .26, .28), (0, .4, .3, 0))
        def peas0(g): pillow(g, (.400, 0, ROW[1]), .074, .094, .005, (.40, .55, .36), (0, .20, 0, 0), None, 11, 9); [g.sphere((.400 + r.uniform(-.09, .10), .0055, ROW[1] + r.uniform(-.075, .075)), .0052, (.10, .30, .045), (0, .35, 0, 0), 8) for _ in range(5)]
        for n, f in (('c0', dump), ('c1', meat), ('c2', fish), ('c3', peas), ('d0', dump0), ('d1', meat0), ('d2', bones), ('d3', peas0)): item(n, f)
        # 罐头: they can wait
        g = Mesh(); xs = np.linspace(-.80, .80, 9)
        for i, x in enumerate(xs):
            lb = ('tin', 'soup', 'fish')[i % 3]
            if i % 2 == 0: can(g, lb, T(x, .0425, ROW[2] + .052 + r.uniform(-.004, .004)) @ Ry(r.uniform(-4, 4)) @ Rx(-90) @ Ry(-90 + r.uniform(-6, 6)), h=.104)
            else: can(g, lb, T(x, 0, ROW[2] + r.uniform(-.006, .006)) @ Ry(r.uniform(0, 360)), h=.104)
        K.add_set('cans', g.done())
        # the shutters above the lens: three slots, three sliding lids
        k = (SUN[1] - GY) / SUN[1]; s.slot = [((SUN + (np.array([0, 0, z]) - SUN) * k), h * k, TH * k) for z, h in zip(ROW, HALF)]; g = Mesh(); zs = sorted((c[2] - b, c[2] + b) for c, a, b in s.slot); e = [-9.] + [q for p in zs for q in p] + [9.]
        for i in range(0, len(e), 2): g.box((0, GY, (e[i] + e[i + 1]) / 2), (18, .012, e[i + 1] - e[i]), (.05, .05, .05), (0, .9, 0, 0))
        for c, a, b in s.slot:
            for sg in (-1, 1): g.box((c[0] + sg * (a + 4.5), GY, c[2]), (9, .012, b * 2 + .01), (.05, .05, .05), (0, .9, 0, 0))
        K.add_set('mask', g.done()); g = Mesh(); g.box((0, 0, 0), (1, .012, 1), (.05, .05, .05), (0, .9, 0, 0)); K.add_set('lid', g.done())

    def at(s, t):
        w = wobble(t, 4, .2); k = ease(np.clip((t - 3.6) / 3.5, 0, 1), 1.5); c = lerp((.0, 0, -.018), (.0, 0, .150), k); H = lerp(2.50, 1.98, k) - .04 * smooth(0, 3.6, t); cam = Cam((c[0] + .004 * w[0], H, c[2] + .10 + .004 * w[1]), (c[0], 0, c[2]), 40, focus=H - .03, f=9.); pr = [('table', None), ('mask', None)]
        for i, (q, ha, hb) in enumerate(s.slot): o = ease(np.clip((t - LIT[i]) / .48, 0, 1), 1.6); x0 = q[0] - ha - .02 + (2 * ha + .04) * o; x1 = q[0] + ha + .04; pr += [('lid', T((x0 + x1) / 2, GY - .014, q[2]) @ S(max(x1 - x0, 1e-3), 1, hb * 2 + .05))] if o < .999 else []       # each stroke is written from left to right
        f = np.floor(t * 24 + .5) / 24
        pr += [(f'b{i}' if f >= e else f'a{i}', None) for i, e in enumerate(EAT1)] + [(f'd{i}' if f >= e else f'c{i}', None) for i, e in enumerate(EAT2)] + [('cans', None)]
        L = [Light(SUN, (0, 0, .02), (1., .74, .44), 205, 34, .2, .020, near=1., far=9, vol=0., bias=.0006), Light((1.5, 2.9, -1.6), (0, 0, 0), (.42, .58, .84), 7.5, 60, .9, .30, near=.3, far=8, vol=0., bias=.002, shadow=True)]
        q = dust(150, ((-1.1, .25, -.6), (1.1, 1.3, .6)), t, 4, .0011, (1., .8, .55), .9, (.02, -.01, .012))
        return Shot(cam, L, [], Fog(.0), ((.012, .015, .021), (.008, .008, .009)), None, [], pr, None, ssr=0, ao=.7)

    def look(s, t): return Look(ev=1.0, blm=.12, hal=.16, stk=.03, sat=1.14, con=1.22, lift=(0, .004, .008))
