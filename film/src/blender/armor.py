"""金甲兵：花苞盔、瓣形肩甲、灯杖。材质槽：0 铜甲 1 内衬 2 金面罩 3 披风 4 琥珀灯 5 金边 6 暗甲。面朝 +Y"""
import math, numpy as np; from bl import *; from props import *
def surf(ax, d, off, n=2.35): r = sum(np.abs(d[..., i] / ax[i]) ** n for i in range(3)) ** (-1 / n); return d * (r + off)[..., None]
def sph(az, el): return np.stack([np.sin(az) * np.cos(el), np.cos(az) * np.cos(el), np.sin(el)], -1)
def patch(ax, az0, el0, A, B, off, p=3.2, bulge=0., skirt=.012, M=9, N=48, tip=0.):
    """贴在超椭球上的圆角甲片；tip 把下端收成花瓣尖。返回 顶点,面,边线"""
    th = np.linspace(0, 2 * np.pi, N, endpoint=False); k = (np.abs(np.cos(th)) ** p + np.abs(np.sin(th)) ** p) ** (-1 / p); ro = np.r_[np.linspace(0, 1, M), 1.0]; x = ro[:, None] * k * np.cos(th); y = ro[:, None] * k * np.sin(th)
    if tip: x = x * (1 - tip * np.clip(-y, 0, 1) ** 1.6)
    o = off + bulge * (1 - ro ** 2); o[-1] = off - skirt; v = surf(ax, sph(az0 + A * x, el0 + B * y), np.repeat(o[:, None], N, 1)); return v.reshape(-1, 3), grid_faces(1, M + 1, N, True), v[-2]
def crest(ax, psi, f0, f1, wd, off, U=26, C=11, skirt=.014):
    """盔顶的瓣：从眉心越过头顶伸到后颈，中脊隆起，边缘微翘"""
    u = np.r_[0., np.linspace(0, 1, U), 1.]; c = np.r_[-1., np.linspace(-1, 1, C), 1.]; ph = f0 + (f1 - f0) * u; w = wd * np.sin(np.pi * np.clip(.13 + .845 * u, 0, 1)) ** .62; X = np.array([math.cos(psi), 0, -math.sin(psi)]); Z = np.array([math.sin(psi), 0, math.cos(psi)]); d = np.cos(ph)[:, None] * np.array([0, 1., 0]) + np.sin(ph)[:, None] * Z; q = d[:, None] + X * np.tan(w[:, None] * c[None])[..., None]; q /= np.linalg.norm(q, axis=-1, keepdims=True)
    o = np.full((len(u), len(c)), off) + .010 * np.exp(-(c / .16) ** 2)[None] * np.sin(np.pi * np.clip(u, .04, .96))[:, None] + .006 * (np.abs(c) ** 3)[None] + .016 * np.clip(u - .72, 0, 1)[:, None] ** 1.5 * 3; o[0] -= skirt; o[-1] -= skirt; o[:, 0] -= skirt; o[:, -1] -= skirt; v = surf(ax, q, o); m = v[1:-1, 1:-1]; rim = np.concatenate([m[:, 0], m[-1, 1:], m[::-1, -1][1:], m[0, ::-1][1:-1]]); return v.reshape(-1, 3), grid_faces(1, len(u), len(c)), rim
HX = (.122, .150, .160)
def helmet(J, at, s=1.0, fine=1.0, up=0.):
    D = math.radians; UP = rot('x', up); piv = np.array([0, -.02, -.17]); add = lambda v, f, m: J.add(((v - piv) @ UP.T + piv) * s, f, at, m=m); n = lambda k: max(int(k * fine), 6)
    az, el = np.meshgrid(np.linspace(-np.pi, np.pi, n(48)), np.linspace(-1.12, np.pi / 2, n(26))); add(surf(HX, sph(az, el), np.zeros_like(az)).reshape(-1, 3), grid_faces(1, *az.shape), 6)
    v, f, e = patch(HX, 0, D(-5), D(77), D(27), .008, 3.0, .012, .012, n(14), n(72)); add(v, f, 2); w, g = tube(e, .0062, 8, True); add(w, g, 0); v2, f2, e2 = patch(HX, 0, D(-5), D(83), D(32), .004, 3.0, 0, .010, n(6), n(72)); add(v2, f2, 0)
    for sd in (-1, 1): 
        v, f, e = patch(HX, sd * D(112), D(-20), D(33), D(33), .013, 2.4, .004, .016, n(7), n(40)); add(v, f, 0); w, g = tube(e, .0026, 6, True); add(w, g, 5)
        v, f = lathe([(-.03, .044), (.006, .044), (.012, .038), (.012, .030), (.005, .028), (.005, .015), (.014, .013), (.014, 0)], n(26)); add(v * [sd, 1, 1] + [sd * .132, -.004, -.012], f if sd > 0 else f[:, ::-1], 6); v, f = lathe([(0, .012), (.004, .010), (.006, 0)], 14); add(v * [sd, 1, 1] + [sd * .146, -.004, -.012], f if sd > 0 else f[:, ::-1], 4)
    v, f, e = patch(HX, 0, D(-53), D(56), D(15), .017, 2.6, .006, .018, n(7), n(48)); add(v, f, 0); w, g = tube(e, .0026, 6, True); add(w, g, 5); b, bf = box()
    for k in range(-3, 4): d = sph(np.array(D(11.5 * k)), np.array(D(-52))); p = surf(HX, d, np.array(.0225)); add(b * [.0065, .008, .030] @ rot('x', D(-36)).T @ rot('z', -D(11.5 * k)).T + p, bf, 1)
    for psi, f0, f1, wd, off in ((-66, 20, 152, .30, .010), (66, 20, 152, .30, .010), (-33, 25, 160, .31, .019), (33, 25, 160, .31, .019), (0, 29, 168, .30, .029)): v, f, e = crest(HX, D(psi), D(f0), D(f1), wd, off, n(28), n(11)); add(v, f, 0); w, g = tube(e[::max(int(2 / fine), 1)], .0024, 5, True); add(w, g, 5)
    UP = np.eye(3)
    for k in range(11):                                                           # 颈甲：托着花苞的萼
        a0 = 2 * np.pi * (k + .5) / 11; lo = .58 if abs(math.sin(a0 / 2)) < .5 else 1.; u, c = np.linspace(0, 1, 7)[:, None], np.linspace(-1, 1, 7)[None]; a = a0 + c * .345 * np.sin(np.pi * np.clip(.20 + .76 * u, 0, 1)) ** .6; r = .112 + .080 * (u * lo) ** 1.3 + .006 * (k % 2) + .010 * u * c * c; z = -.205 + .112 * u * lo; add(np.stack([np.sin(a) * r, np.cos(a) * r * 1.03, np.broadcast_to(z, a.shape)], -1).reshape(-1, 3), grid_faces(1, 7, 7), 0)
    v, f = lathe([(-.26, .10), (-.12, .098)], n(24)); add(v @ rot('y', -np.pi / 2).T, f, 1); return J
def badge(J, at, R, tilt=0.):
    """胸前的小金菊：13+8 瓣，中心一点灯"""
    for L, (m, r0, r1, w, h) in enumerate(((13, .22, 1.0, .20, .0), (8, .12, .62, .26, .10))):
        for k in range(m): a = 2 * np.pi * (k + .5 * L) / m; u, c = np.linspace(0, 1, 6)[:, None], np.linspace(-1, 1, 5)[None]; rr = r0 + (r1 - r0) * u; x = c * w * np.sin(np.pi * np.clip(.12 + .82 * u, 0, 1)) ** .7; y = h + .16 * np.sin(np.pi * u) + .05 * c * c; J.add(np.stack([rr * math.sin(a) + x * math.cos(a), y, rr * math.cos(a) - x * math.sin(a)], -1).reshape(-1, 3) * R, grid_faces(1, 6, 5)[:, ::-1], at, m=5)
    v, f = lathe([(.10, .15), (.20, .11), (.24, 0)], 14); J.add(v @ rot('z', np.pi / 2).T * R, f, at, m=4)
def pauldron(J, s, at, k=1.0):
    ax = (.118, .112, .150); R = rot('z', -s * np.pi / 2)
    for i, (el, B, off, tp) in enumerate(((-52, 30, .000, .75), (-20, 30, .012, .70), (14, 30, .024, .62), (52, 34, .036, .45))): v, f, e = patch(ax, 0, math.radians(el), math.radians(82), math.radians(B), off, 2.3, .006, .016, 7, 36, tp); J.add(v * k, f, at, R); w, g = tube(e, .0030, 5, True); J.add(w * k, g, at, R, m=5)
LAMP = (-.36, .10, 2.62)
def staff(J, x=LAMP[0], y=LAMP[1]):
    """灯杖：每个士兵都举着一盏灯"""
    v, f = lathe([(.02, .017), (2.42, .015), (2.44, .030), (2.47, .034), (2.50, .020)], 10); J.add(v @ rot('y', -np.pi / 2).T, f, (x, y, 0), m=6)
    for k in range(5): a = 2 * np.pi * k / 5; h = np.linspace(0, 1, 9); r = .024 + .062 * np.sin(np.pi * np.clip(h * .93, 0, 1)) ** .8; w, g = tube(np.stack([x + np.cos(a) * r, y + np.sin(a) * r, 2.49 + .27 * h], -1), .0048, 5); J.add(w, g, m=5)
    v, f = lathe([(-.075, 0), (-.05, .026), (0, .040), (.05, .026), (.09, 0)], 12); J.add(v @ rot('y', -np.pi / 2).T, f, LAMP if (x, y) == LAMP[:2] else (x, y, 2.62), m=4)
def soldier(seed=0, fine=1.0, cloak=True, pole=True, legs=True, up=0.):
    B = soldier_mesh(seed, cloak=cloak, rifle=not pole, head=False, paul=False); J = Join(); r = np.random.default_rng(900 + seed)
    for v, f, m in zip(B.v, B.f, B.m): J.v.append(v * [1.0, 1.0, 1.13]); J.f.append(f); J.m.append(m)
    J.n = B.n; [pauldron(J, s, (.232 * s, -.005, 1.515), 1.05) for s in (-1, 1)]; helmet(J, (0, .012, 1.80), 1.0, fine, up); badge(J, (0, .176, 1.445), .058); 
    if pole: staff(J)
    return J
def mats(k=9., gold=(.36, .25, .12)):
    n = NT_('cloak2'); g = n('Coord').outputs['Object']; w = n('Noise', {'Vector': g, 'Scale': 26., 'Detail': 6.}); cl = n.out(n('Principled', {'Base Color': (.050, .0045, .004), 'Roughness': .85, 'Sheen Weight': .25, 'Normal': n('Bump', {'Height': w, 'Strength': .3, 'Distance': .01})}))
    n = NT_('visor2'); g = n('Coord').outputs['Object']; a = n('Noise', {'Vector': g, 'Scale': 14., 'Detail': 5.}); b = n('Noise', {'Vector': n('Map', {0: g, 3: (60., 60., 400.)}), 'Scale': 1., 'Detail': 3.}); vs = n.out(n('Principled', {'Base Color': (1.0, .50, .17), 'Metallic': 1., 'Roughness': n.math('ADD', n.rng(a.outputs[0], .52, .75, .035, .16), n.rng(b.outputs[0], .66, .74, 0, .10))}))
    return [hull_mat('arm2', gold, scale=20., rough=.34, metal=.95, rust=.35, bump=.035), pbr('under2', (.012, .012, .014), .7, 0.), vs, cl, lit('lamp2', k), pbr('trim2', (.95, .60, .20), .24, 1.), hull_mat('dark2', (.045, .046, .050), scale=22., rough=.42, metal=.85, rust=.15, bump=.03)]
