"""三周 · 别出门. A supermarket is a machine for hiding things one shelf away."""
from .common import *

SX = 3.0; SW = .92; ZL = -13.0; Z0 = 0.; SH = 2.02          # shelf spacing, width, far end, near end, height


def tin(m, X=None, label=True):
    r, h = .036, .088; m.lathe([(0, 0), (r * .94, 0), (r, .003), (r * .985, .006)], (.55, .55, .55), (0, .22, 1., 0), 36, X); m.lathe([(r * .985, h - .006), (r, h - .003), (r * .97, h), (r * .92, h - .004), (0, h - .004)], (.60, .60, .60), (0, .20, 1., 0), 36, X)
    a = np.linspace(0, 2 * np.pi, 49); n = 49; P = np.concatenate([np.stack([r * .985 * np.sin(a), np.full(n, y), r * .985 * np.cos(a)], 1) for y in (.006, h - .006)]); N = np.concatenate([np.stack([np.sin(a), a * 0, np.cos(a)], 1)] * 2); q = props.uv('tin'); u = np.linspace(q[0][0], q[1][0], n); U = np.concatenate([np.stack([u, np.full(n, q[0][1])], 1), np.stack([u, np.full(n, q[2][1])], 1)]); i = np.arange(n - 1); m.add(P, N, U, np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)]), (.9, .9, .9), (14, .32, 0, 0), X)


def market(K, n0=-3, n1=4):
    m = Mesh(); r = np.random.default_rng(77); m.quad((-14, 0, 9), (16, 0, 9), (16, 0, -17), (-14, 0, -17), (.19, .195, .19), (8, .3, 0, 0)); m.quad((-14, 3.6, -17), (16, 3.6, -17), (16, 3.6, 9), (-14, 3.6, 9), (.05, .05, .052), (0, .9, 0, 0)); m.quad((-14, 0, -17), (16, 0, -17), (16, 3.6, -17), (-14, 3.6, -17), (.16, .165, .16), (2, .8, 0, .6)); fr = (.34, .34, .33)
    for i in range(n0, n1 + 1):
        x = i * SX; m.box((x, SH / 2, (ZL + Z0) / 2), (.05, SH, Z0 - ZL), fr, (7, .5, .3, 0)); m.box((x, .08, (ZL + Z0) / 2), (SW, .16, Z0 - ZL), (.10, .10, .10), (0, .6, 0, 0)); L = [.20, .62, 1.02, 1.40, 1.76]
        for j, y in enumerate(L):
            w = SW - (0 if j == 0 else .10); m.box((x, y - .015, (ZL + Z0) / 2), (w, .03, Z0 - ZL), fr, (7, .45, .3, 0))
            for sx in (-1, 1): m.box((x + sx * (w / 2 + .006), y - .012, (ZL + Z0) / 2), (.012, .045, Z0 - ZL), (.42, .40, .34), (0, .5, 0, 0))
            hh = (L[j + 1] if j < 4 else SH + .12) - y - .07
            for sx in (-1, 1):       # what looters left
                z = Z0 - .05
                while z > ZL + .4:
                    ln = r.uniform(.25, 1.5); fill = r.random() < (.50 if j in (0, 4) else .34); ln = min(ln, z - ZL)
                    if fill:
                        h = hh * r.uniform(.55, .98); d = r.uniform(.14, .30); bw = r.uniform(.07, .16); xf = x + sx * (w / 2 - .02 - r.uniform(0, .08)); sd = r.random(); nc = max(1, round(ln / bw)); a, b = (z, z - ln) if sx > 0 else (z - ln, z)
                        m.quad((xf, y, a), (xf, y, b), (xf, y + h, b), (xf, y + h, a), (.5, .5, .5), (9, .4, 0, sd), ((0, 0), (nc, 0), (nc, 1), (0, 1))); m.quad((xf - sx * d, y + h, a), (xf - sx * d, y + h, b), (xf, y + h, b), (xf, y + h, a), (.10, .10, .095), (0, .6, 0, 0))
                        for e in (a, b): m.quad((xf - sx * d, y, e), (xf, y, e), (xf, y + h, e), (xf - sx * d, y + h, e), (.12, .11, .10), (0, .6, 0, 0))
                    z -= ln + (0 if r.random() < .5 else r.uniform(.1, .8))
        # end cap facing us
        m.box((x, SH / 2 + .03, Z0 + .03), (SW + .04, SH + .06, .05), (.24, .24, .23), (7, .5, .3, 0)); m.box((x, .08, Z0 + .22), (SW, .16, .38), (.10, .10, .10), (0, .6, 0, 0))
        for j, y in enumerate((.20, .66, 1.10, 1.50)): m.box((x, y - .015, Z0 + .22), (SW, .03, .36), fr, (7, .45, .3, 0)); m.box((x, y - .012, Z0 + .405), (SW, .045, .012), (.42, .40, .34), (0, .5, 0, 0))
        if i != 0:
            for j, y in enumerate((.20, .66, 1.10, 1.50)):
                if r.random() < .55:
                    a = x + r.uniform(-.42, 0); ln = r.uniform(.15, .40); h = r.uniform(.16, .30); m.quad((a, y, Z0 + .36), (a + ln, y, Z0 + .36), (a + ln, y + h, Z0 + .36), (a, y + h, Z0 + .36), (.5, .5, .5), (9, .4, 0, r.random()), ((0, 0), (max(1, round(ln / .1)), 0), (max(1, round(ln / .1)), 1), (0, 1))); m.quad((a, y + h, Z0 + .36), (a + ln, y + h, Z0 + .36), (a + ln, y + h, Z0 + .12), (a, y + h, Z0 + .12), (.10, .10, .095), (0, .6, 0, 0))
        m.box((x + SX / 2, 2.78, -2.2), (1.05, .36, .04), (.05, .10, .20), (0, .5, 0, 0)); m.cyl((x + SX / 2 - .4, 2.96, -2.2), (x + SX / 2 - .4, 3.6, -2.2), .006, fr, (0, .5, 0, 0), 5); m.cyl((x + SX / 2 + .4, 2.96, -2.2), (x + SX / 2 + .4, 3.6, -2.2), .006, fr, (0, .5, 0, 0), 5); m.quad((x + SX / 2 - .36, 2.62, -2.175), (x + SX / 2 + .36, 2.62, -2.175), (x + SX / 2 + .36, 2.94, -2.175), (x + SX / 2 - .36, 2.94, -2.175), (.7, .7, .7), (14, .5, 0, 0), props.uv('seven'))
        for z in (-1, -5, -9, -13): m.box((x + SX / 2, 3.5, z), (.16, .06, 2.4), (.22, .22, .22), (0, .5, 0, 0))
    for _ in range(190): x, z = r.uniform(-10, 13), r.uniform(-13, 4.5); m.box((0, 0, 0), (r.uniform(.06, .26), r.choice([.003, .003, .05]), r.uniform(.05, .20)), np.array((.34, .32, .28)) * r.uniform(.25, 1) * [1, r.uniform(.6, 1), r.uniform(.4, 1)], (0, .7, 0, 0), T(x, .012, z) @ Ry(r.uniform(0, 180)))
    # a trolley on its side
    X = T(-4.6, .30, -3.4) @ Ry(28) @ Rz(84); st = (.45, .46, .47); sm = (0, .25, .95, 0)
    for u in np.linspace(-.25, .25, 7): m.cyl((u, 0, -.42), (u, .0, .42), .004, st, sm, 5) if False else m.add(*_rod((u, 0, -.42), (u, 0, .42), .004), st, sm, X); m.add(*_rod((u, 0, .42), (u * 1.15, .48, .47), .004), st, sm, X); m.add(*_rod((u, 0, -.42), (u * 1.15, .48, -.47), .004), st, sm, X)
    for v in np.linspace(-.42, .42, 9): m.add(*_rod((-.25, 0, v), (-.29, .48, v * 1.1), .004), st, sm, X); m.add(*_rod((.25, 0, v), (.29, .48, v * 1.1), .004), st, sm, X); m.add(*_rod((-.25, 0, v), (.25, 0, v), .004), st, sm, X)
    for h in (.16, .32, .48):
        q = .25 + h * .083; w = .42 + h * .104
        for a, b in (((-q, h, -w), (q, h, -w)), ((q, h, -w), (q, h, w)), ((q, h, w), (-q, h, w)), ((-q, h, w), (-q, h, -w))): m.add(*_rod(a, b, .0055), st, sm, X)
    K.add_set('market', m.done()); t = Mesh(); tin(t); K.add_set('tin', t.done())
    q = Mesh(); q.cyl((0, 0, -.09), (0, 0, .06), .017, (.05, .05, .055), (0, .35, .5, 0), 14); q.cyl((0, 0, .06), (0, 0, .10), .017, (.05, .05, .055), (0, .35, .5, 0), 16, r2=.026); K.add_set('torch', q.done())
    c = Mesh()       # chiller cabinets at the back, one tube still alive
    for i in range(-3, 5): x = i * SX - 1.5; c.box((x, 1.1, -16.4), (2.7, 2.2, .9), (.22, .23, .24), (7, .4, .3, 0), None, .02); c.quad((x - 1.25, .35, -15.94), (x + 1.25, .35, -15.94), (x + 1.25, 2.05, -15.94), (x - 1.25, 2.05, -15.94), (.010, .014, .018), (0, .06, 0, 0))
    K.add_set('chill', c.done()); g = Mesh(); x = .5 * SX       # the one cabinet that still has power, behind the dead
    g.quad((x - 1.22, .38, -15.93), (x + 1.22, .38, -15.93), (x + 1.22, 2.02, -15.93), (x - 1.22, 2.02, -15.93), (.42, .74, .86), (6, 1, 0, 1.))
    for u in (-.61, 0, .61): g.box((x + u, 1.2, -15.90), (.05, 1.7, .03), (.03, .035, .04), (0, .5, 0, 0))
    for v in (.75, 1.15, 1.55): g.box((x, v, -15.91), (2.44, .03, .03), (.05, .06, .07), (0, .5, 0, 0))
    K.add_set('alive', g.done())
    for i, y in enumerate((1.50, 1.10, .66, .20)):               # light boxes on the end of the shelf between him and them
        b = Mesh(); b.box((0, 0, 0), (.46, .385, .05), (.03, .03, .032), (0, .4, .2, 0), None, .006); b.quad((-.215, -.18, .027), (.215, -.18, .027), (.215, .18, .027), (-.215, .18, .027), (1, 1, 1), (14, .25, 0, 1.), props.uv(f'w{i}')); K.add_set(f'w{i}', b.done())


def _rod(a, b, r):
    q = Mesh(); q.cyl(a, b, r, seg=6, caps=False); v = q.v[0]; return v[:, :3], v[:, 3:6], v[:, 6:8], q.t[0]


WORDS = [T(.06, y + .195, Z0 + .30) for y in (1.50, 1.10, .66, .20)]


def dead(seed=41, n=24):
    r = np.random.default_rng(seed); pts = []; out = []
    while len(pts) < n:
        x, z = SX / 2 + r.uniform(-.72, .72), -.9 - 10.5 * r.random() ** .8
        if any(np.hypot(x - a, z - b) < .60 for a, b in pts): continue
        pts.append((x, z))
    for i, (x, z) in enumerate(sorted(pts, key=lambda p: -p[1])): out.append(Dead(7000 + i, (x, 0, z), r.uniform(-3.1, 3.1), dur=3., lod=0 if z > -4 else 1, stand=True, slump=1.05))
    return out


COLD = np.array((.58, .88, 1.10))
def tube(t): return .62 + .38 * float(np.sin(t * 31) * np.sin(t * 12.7) > -.35)      # a ballast on its last legs
