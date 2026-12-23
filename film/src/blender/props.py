"""道具库：方舟、舷窗、提灯、人物、墓碑、战舰……全部程序化建模，单位米。"""
import bpy, numpy as np, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl; from bl import NT_, Join, box, lathe, rot, grid_faces, mesh, pbr, emis
AMB = (1.0, .46, .12)
# ---------- 材质 ----------
def hull_mat(name='hull', col=(.20, .21, .22), snow=0., rust=.25, scale=1., rough=.48, metal=.75, win=0., bump=.10, tex='panel', gold=None):
    """舰壳：盒式投影的装甲板贴图；snow>0 时朝上的面积雪；win>0 时亮起贴图里的细小舷窗"""
    import panels
    n = NT_(name); g = n('Coord').outputs['Object']; fs = panels.make(tex); v = n('Map', {0: g, 3: (scale / 8.,) * 3})
    def img(f, data=True):
        i = bpy.data.images.load(f, check_existing=True); i.colorspace_settings.name = 'Non-Color'; t = n('Img', {0: v}, projection='BOX', projection_blend=.12); t.image = i; return t.outputs[0]
    q = n('ShaderNodeSeparateColor', {0: img(fs[0])}); h, al, rg = q.outputs[0], q.outputs[1], q.outputs[2]
    base = n.mix(1.0, col, n.ramp(al, [(.0, (.10, .10, .10)), (.5, (1., 1., 1.)), (1., (2.0, 1.95, 1.9))]), 'MULTIPLY')
    if rust: a = n('Noise', {'Vector': g, 'Scale': .5 * scale, 'Detail': 6., 'Roughness': .65}); base = n.mix(n.rng(a.outputs[0], .55, .78, 0, rust), base, (.15, .075, .035))
    bp = n('Bump', {'Height': h, 'Strength': 1.0, 'Distance': bump / scale}); sh = n('Principled', {'Base Color': base, 'Roughness': n.rng(rg, .1, .9, rough - .16, rough + .22), 'Metallic': metal, 'Normal': bp})
    if win > 0: sh = n('AddS', {0: sh, 1: n('Emission', {0: (1.0, .60, .24), 1: n.math('MULTIPLY', img(fs[1]), win)})})
    if snow > 0:
        nz = n('Sep', {0: n('Geo').outputs['Normal']}).outputs[2]; w = n('Noise', {'Vector': g, 'Scale': .9, 'Detail': 6., 'Roughness': .6}); k = n.rng(n.math('ADD', nz, n.math('MULTIPLY', n.math('SUBTRACT', w.outputs[0], .5), 1.1)), 1.02 - snow, 1.22 - snow); sh = n('MixS', {0: k, 1: sh, 2: n('Principled', {'Base Color': (.78, .83, .92), 'Roughness': .75})})
    return n.out(sh)
def snow_mat(name='snow', col=(.80, .85, .94), scale=1., sparkle=1.):
    n = NT_(name); g = n('Coord').outputs['Object']; a = n('Noise', {'Vector': n('Map', {0: g, 3: (.6 * scale, 1.6 * scale, 1.)}), 'Scale': .9, 'Detail': 9., 'Roughness': .6}); f = n('Noise', {'Vector': g, 'Scale': 46. * scale, 'Detail': 3.})
    h = n.math('ADD', n.math('MULTIPLY', a.outputs[0], .8), n.math('MULTIPLY', f.outputs[0], .06)); bp = n('Bump', {'Height': h, 'Strength': .5, 'Distance': .22 / scale}); sh = n('Principled', {'Base Color': n.mix(n.rng(a.outputs[0], .3, .7), tuple(c * .86 for c in col), col), 'Roughness': .62, 'Specular IOR Level': .35, 'Normal': bp, 'Sheen Weight': .15}); return n.out(sh)
def lit(name, k, col=AMB, core=(1.0, .74, .40)):
    n = NT_(name); f = n('Layer', {0: .3}).outputs['Facing']; return n.out(n('Emission', {0: n.mix(f, core, col), 1: k}))
# ---------- 方舟：花苞形船首 ----------
def bud_r(x): u = np.clip((15 - x) / 9.4, 0, 1); return 2.75 * np.sin(np.pi * u ** .74) ** .86 * (1 - .20 * u ** 6) + .02      # 船首外形
def ark(snow=0., windows=6, seed=5, detail=1.0, name='ark', litk=14., wintex=1.):
    """返回 {'hull':对象, 'win':[按波次分组的舷窗对象], 'root':空物体}；船长 30 单位，船首朝 +X"""
    r = np.random.default_rng(seed); root = bpy.data.objects.new(name, None); bl.link(root); H = hull_mat(name + 'H', (.30, .305, .31), snow=snow, scale=1.5, win=litk * .25 * wintex, rust=.12); PM = hull_mat(name + 'P', (.42, .40, .37), snow=snow, scale=.8, rough=.40, rust=.10, bump=.06); D = hull_mat(name + 'D', (.095, .10, .11), snow=snow * .8, scale=2.4, rough=.55, win=litk * .2 * wintex); G = pbr(name + 'G', (.80, .50, .16), .32, 1.0)
    out = dict(root=root, win=[]); J = Join()
    # 护甲花瓣：四层，每层 8 片，螺旋错位，瓣梢在前
    P = []; PF = []; k0 = 0; S, C = 26, 11
    for L, (x0, x1, m, off, wd) in enumerate([(5.6, 15.4, 5, .02, 1.02), (5.4, 14.5, 8, .12, .74), (5.2, 12.9, 11, .24, .80), (5.0, 10.9, 13, .36, .84), (4.9, 8.6, 13, .47, .88)]):
        s = 1 - (1 - np.linspace(0, 1, S)) ** 1.8; c = np.linspace(-1, 1, C)
        for i in range(m):
            a0 = (i + .5 * (L % 2) + .12 * L) * 2 * np.pi / m; x = x0 + (x1 - x0) * s; w = np.pi / m * wd * np.sqrt(np.clip(1 - np.clip((s - .52) / .48, 0, 1) ** 2.3, 0, 1)) * (1 + .10 * np.sin(np.pi * s)); lift = off + (.10 + .24 * (L > 0)) * s ** 5 * (1 + .3 * r.random()) + .05 * r.random(); a = a0 + w[:, None] * c[None]
            rr = bud_r(np.minimum(x, 14.9))[:, None] + lift[:, None] * np.ones((1, C)) if np.ndim(lift) else 0; rr = rr + .07 * (1 - c[None] ** 2) - .06 * (np.abs(c)[None] > .93)
            P.append(np.stack([np.repeat(x[:, None], C, 1), rr * np.cos(a), rr * np.sin(a)], -1))
    P = np.array(P); o = mesh(name + 'petals', P.reshape(-1, 3), grid_faces(len(P), S, C), PM, True, parent=root); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = .07; md.offset = -1; out['petals'] = o
    cr = np.linspace(-1, 1, 5); ridge = []
    for q in P[:]:                                                          # 每片瓣的铜色中脊
        mid = q[:, C // 2]; nrm = mid * [0, 1, 1]; nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9; t = np.cross(nrm, [1, 0, 0]); w = .045 * (1 - np.linspace(0, 1, S) ** 4)[:, None]
        ridge.append(np.stack([mid - t * w * 1.6 - nrm * .02, mid - t * w + nrm * .055, mid + t * w + nrm * .055, mid + t * w * 1.6 - nrm * .02], 1))
    ed = []
    for q in P[13:]:
        for sd in (0, C - 1): e = q[:, sd]; i2 = q[:, 1 if sd == 0 else C - 2]; d = i2 - e; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; nn = e * [0, 1, 1]; nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; ed.append(np.stack([e - d * .012 - nn * .05, e - d * .012 + nn * .035, e + d * .045 + nn * .035, e + d * .05 - nn * .02], 1))
    mesh(name + 'edge', np.array(ed).reshape(-1, 3), grid_faces(len(ed), S, 4), G, False, parent=root)
    mesh(name + 'ridge', np.array(ridge).reshape(-1, 3), grid_faces(len(ridge), S, 4), G, False, parent=root)
    # 船体回转件
    for prof, m in (([(5.6, 0), (5.6, 2.2), (5.0, 2.45), (4.6, 2.45), (4.4, 2.15), (-.2, 2.05), (-.4, 1.75), (-1.0, 1.7), (-1.0, .8)], 0), ([(-1, .55), (-8.6, .55)], 1), ([(-8.4, .6), (-8.6, 1.9), (-9.2, 2.3), (-11.2, 2.35), (-11.6, 2.0), (-12.0, 1.9), (-12.0, 0)], 0)): v, f = lathe(prof, 72); J.add(v, f, m=m)
    for x, rr, w in ((3.4, 2.75, .42), (1.7, 2.75, .42), (0.2, 2.6, .36)): v, f = lathe([(x - w, 2.0), (x - w, rr - .12), (x - w * .8, rr), (x + w * .8, rr), (x + w, rr - .12), (x + w, 2.0)], 96); J.add(v, f)
    for i in range(7):                                                      # 发动机喷管
        a = i * np.pi / 3; y, z = (0, 0) if i == 6 else (1.35 * np.cos(a), 1.35 * np.sin(a)); v, f = lathe([(0, .30), (-.35, .34), (-1.0, .56), (-1.5, .66), (-1.52, .60), (-.4, .26)], 28); J.add(v, f, (-11.9, y, z), m=1)
    b, bf = box(); 
    for x in np.arange(-8.3, -1.0, .62):                                    # 桁架脊梁
        for a in np.arange(4) * np.pi / 2 + np.pi / 4: J.add(b * [.09, .16, .16], bf, (x, 1.05 * np.cos(a), 1.05 * np.sin(a)), m=1); J.add(b * [.05, 1.5, .06], bf, (x, .74 * np.cos(a + np.pi / 4), .74 * np.sin(a + np.pi / 4)), rot('x', a + 3 * np.pi / 4), m=1)
    for a in np.arange(4) * np.pi / 2 + np.pi / 4: J.add(b * [7.5, .13, .13], bf, (-4.7, 1.05 * np.cos(a), 1.05 * np.sin(a)), m=1)
    for x in (-2.2, -4.1, -6.0):                                            # 货舱
        for i in range(6): a = i * np.pi / 3 + np.pi / 6; v, f = lathe([(-.82, 0), (-.82, .36), (-.74, .44), (.74, .44), (.82, .36), (.82, 0)], 20); J.add(v, f, (x, 1.42 * np.cos(a), 1.42 * np.sin(a)), m=i % 2)
    n = int(2600 * detail)                                                  # 细碎设备：让剪影与高光有"尺度"
    xs = np.concatenate([r.uniform(-.2, 4.4, n // 2), r.uniform(-11.3, -9.1, n // 4), r.uniform(4.7, 5.6, n // 8), r.uniform(-8, -1, n // 8)]); az = r.uniform(0, 2 * np.pi, len(xs)); az = np.where(r.random(len(xs)) < .6, np.round(az / (np.pi / 18)) * np.pi / 18, az)
    for x, a in zip(xs, az):
        rr = 2.05 if -.2 < x <= 4.4 else (2.34 if x < -9 else (2.4 if x > 4.6 else .6)); d = np.array([r.lognormal(-2.0, .6), r.lognormal(-2.5, .5), r.lognormal(-2.9, .55)]); d = np.minimum(d, [.7, .3, .26]); J.add(b * d, bf, (x, (rr + d[2] * .3) * np.cos(a), (rr + d[2] * .3) * np.sin(a)), rot('x', a - np.pi / 2), m=int(r.random() < .5))
    for k in range(26): a = r.uniform(0, 6.28); x = r.choice([4.8, 3.4, 1.7, .2, -9.5]); h = r.uniform(.4, 1.3); J.add(b * [.022, .022, h], bf, (x, (2.55 + h / 2) * np.cos(a), (2.55 + h / 2) * np.sin(a)), rot('x', a - np.pi / 2), m=1)
    out['hull'] = J.build(name + 'body', [H, D], parent=root)
    s = np.linspace(0, 1, 22); c = np.linspace(-1, 1, 5); F = []            # 散热翼：萼片
    for i in range(6):
        a = i * np.pi / 3; w = .75 * np.sin(np.pi * np.clip(s, .02, 1) ** .7) ** .6; x = -8.4 + 3.2 * s - 6.4 * s ** 2.2 * .55; rr = 1.0 + 3.6 * s - .5 * s ** 3; q = np.stack([np.repeat(x[:, None], 5, 1), rr[:, None] * np.cos(a) - np.sin(a) * w[:, None] * c, rr[:, None] * np.sin(a) + np.cos(a) * w[:, None] * c], -1); q += .12 * (c[None, :, None] ** 2) * np.array([1, 0, 0]); F.append(q)
    o = mesh(name + 'fins', np.array(F).reshape(-1, 3), grid_faces(6, 22, 5), D, True, parent=root); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = .05; out['fins'] = o
    # 舷窗：按波次分组，逐波熄灭
    W = []
    for x, rr, m, hx, ha in ((4.8, 2.47, 150, .05, .030), (3.4, 2.765, 170, .055, .032), (3.22, 2.765, 170, .03, .032), (1.7, 2.765, 170, .055, .032), (1.52, 2.765, 170, .03, .032), (.2, 2.615, 160, .05, .030), (2.6, 2.07, 120, .04, .026), (2.42, 2.07, 120, .04, .026), (.95, 2.07, 120, .04, .026), (-10.2, 2.36, 60, .04, .024), (-10.5, 2.36, 60, .04, .024)):
        for i in range(m):
            if r.random() < .34: continue
            a = i * 2 * np.pi / m; q = np.array([[x - hx, a - ha / rr], [x + hx, a - ha / rr], [x + hx, a + ha / rr], [x - hx, a + ha / rr]]); W.append(np.stack([q[:, 0], (rr + .006) * np.cos(q[:, 1]), (rr + .006) * np.sin(q[:, 1])], -1))
    for lay in range(3):                                                    # 花瓣缝隙里的灯带
        for q in P[[5, 13, 24][lay]:[13, 24, 37][lay]]:
            for i in np.arange(3, 18, .34):
                if r.random() < .55: continue
                i = int(i)
                p = (q[i, 2 if r.random() < .5 else -3] + (q[i + 1, 2] - q[i, 2]) * r.random() * [1, 0, 0]) * [1, 1.012, 1.012]; t = np.array([.024, 0, 0]); nrm = p * [0, 1, 1]; nrm /= np.linalg.norm(nrm); u = np.cross(nrm, [1, 0, 0]) * .013; W.append(np.stack([p - t - u, p + t - u, p + t + u, p - t + u]) + nrm * .05)
    W = np.array(W); g = np.clip((W[:, 0, 0] + 11) / 24 * windows + r.normal(0, .55, len(W)), 0, windows - .01).astype(int)
    for k in range(windows):
        q = W[g == k]
        if len(q): o = mesh(f'{name}w{k}', q.reshape(-1, 3), np.arange(len(q) * 4).reshape(-1, 4), lit(f'{name}lit{k}', litk), False, parent=root); out['win'].append(o)
    return out
def place(root, loc, R=None, scale=1.):
    from mathutils import Matrix
    m = np.eye(4); m[:3, :3] = (np.eye(3) if R is None else np.asarray(R)) * scale; m[:3, 3] = loc; root.matrix_world = Matrix(m.tolist())
def ark_copies(a, n):
    """同一艘船的实例（共享网格）"""
    out = [a['root']]
    for i in range(1, n):
        rt = bpy.data.objects.new(f'ark{i}', None); bl.link(rt)
        for o in list(a['root'].children): c = o.copy(); bpy.context.scene.collection.objects.link(c); c.parent = rt
        out.append(rt)
    return out
def frames(args): return [int(x) for a in args for x in (range(*map(int, a.split(':'))) if ':' in a else [a])]
# ---------- 人物（剪影级）：由锥形胶囊拼成 ----------
def capsule(a, b, ra, rb, n=14, m=5):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d); d = d / L; u = np.cross(d, [0, 0, 1] if abs(d[2]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u); th = np.linspace(0, np.pi / 2, m)
    pr = [(-ra * math.cos(t), ra * math.sin(t)) for t in th] + [(L + rb * math.sin(t), rb * math.cos(t)) for t in th]; an = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.concatenate([a + d * x + r * (np.cos(an)[:, None] * u + np.sin(an)[:, None] * v) for x, r in pr]), grid_faces(1, len(pr), n, True)
def person(name, mats, h=1.75, child=False, lamp=None, look=0., hold=None, stride=.12, pack=True, gun=False, parent=None):
    """面朝 +Y 站立、穿连帽大衣的人；lamp='r'/'l' 手里提灯。返回 (对象, 灯的位置)"""
    k = h / 1.75 * (1.0 if not child else 1.0); J = Join(); hd = 1.18 if child else 1.0; c = lambda *q, m=0: J.add(*[(x * k if i == 0 else x) for i, x in enumerate(capsule(*q))], m=m)
    c((-.10, -stride, .06), (-.10, 0, .52), .085, .085, m=1); c((.10, stride, .06), (.10, 0, .52), .085, .085, m=1); c((-.10, -stride + .08, .05), (-.10, -stride - .05, .05), .062, .07, m=1); c((.10, stride + .10, .05), (.10, stride - .05, .05), .062, .07, m=1)
    c((0, 0, .56), (0, 0, 1.12), .262, .172); c((-.08, .01, .50), (-.05, 0, 1.0), .200, .15); c((.08, -.01, .50), (.05, 0, 1.0), .200, .15); c((-.115, 0, 1.285), (.115, 0, 1.285), .088, .088); c((0, .01, 1.05), (0, 0, 1.30), .155, .115)
    c((0, .015, 1.445), (0, -.005, 1.545), .118 * hd, .118 * hd); c((0, -.045, 1.42), (0, -.080, 1.575), .110 * hd, .070 * hd); c((-.075, -.01, 1.355), (.075, -.01, 1.355), .098, .098); c((0, -.09, 1.32), (0, -.06, 1.42), .090, .095)       # 兜帽与堆领
    arm = {'l': -1, 'r': 1}; lp = None
    for s, q in arm.items():
        sh = np.array([.185 * q, 0, 1.275])
        if lamp == s: el = np.array([.33 * q, .10, 1.05]); ha = np.array([.36 * q, .34, 1.02]); lp = ha + [0, .02, -.20]
        elif hold is not None and hold[0] == s: ha = np.array(hold[1], float) / k; el = (sh + ha) / 2 + [.03 * q, -.03, -.03]
        elif gun: el = np.array([.29 * q, .08, 1.04]); ha = np.array([.06 * q, .30, 1.12 if q > 0 else 1.02])
        else: el = np.array([.232 * q, -.02, 1.02]); ha = np.array([.238 * q, .06, .78])
        c(sh, el, .074, .060); c(el, ha, .058, .050); c(ha, ha + [0, .03, -.05], .05, .045, m=1)
    if pack: v, f = box(.34, .20, .48); J.add(v * k, f, np.array([0, -.25, 1.10]) * k, m=1); c((-.15, -.27, 1.40), (.15, -.27, 1.40), .08, .08, m=1)
    if gun: v, f = box(.05, .62, .09); J.add(v * k, f, np.array([.02, .36, 1.08]) * k, rot('x', .1), m=1); v, f = box(.035, .30, .035); J.add(v * k, f, np.array([.02, .78, 1.12]) * k, rot('x', .1), m=1)
    root = bpy.data.objects.new(name, None); bl.link(root, parent); hz = 1.0 * k
    for m in (0, 1):                                                        # 体素融合 + 布料褶皱
        Q = Join(); [Q.add(v, f - f.min()) for v, f, mi in zip(J.v, J.f, J.m) if mi[0] == m]
        if not Q.v: continue
        o = Q.build(f'{name}{m}', [mats[m]], True, parent=root); md = o.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = .013 * hz; md.use_smooth_shade = True; md = o.modifiers.new('s', 'SMOOTH'); md.iterations = 9 if m == 0 else 3; md.factor = .6
        for sc_, st in ((.16, .040), (.055, .016)) if m == 0 else ((.05, .008),): tx = bpy.data.textures.new('c', 'CLOUDS'); tx.noise_scale = sc_ * hz; tx.noise_depth = 2; md = o.modifiers.new('d', 'DISPLACE'); md.texture = tx; md.strength = st * hz; md.mid_level = .5; md.texture_coords = 'LOCAL'
    r = np.random.default_rng(len(name)); n = 1500; a = r.uniform(0, 6.28, n); c0 = np.array([0, .060, 1.505]); rd = .118 * hd; U = np.array([1., 0, 0]); V = np.array([0, -.28, .96]); D = np.cos(a)[:, None] * U + np.sin(a)[:, None] * V; P = (c0 + D * rd) * k; v, f = spikes(P, D + r.normal(0, .45, (n, 3)) + [0, .2, 0], r.uniform(.025, .060, n) * k, r.uniform(.0012, .0026, n) * k, r, 3)
    mesh(name + 'fur', v, f, bpy.data.materials.get('fur') or pbr('fur', (.16, .135, .11), .9), False, parent=root)
    if child:                                                                # 菊黄色围巾，尾端被风吹起
        t = np.linspace(0, 2 * np.pi, 40, endpoint=False); sm = bpy.data.materials.get('scarf') or pbr('scarf', (.62, .30, .030), .85); q = np.stack([.128 * np.cos(t), .118 * np.sin(t) - .02, 1.385 + .012 * np.sin(3 * t)], -1) * k; mesh(name + 'sc', *tube(q, .042 * k * (1 + .10 * np.sin(9 * t)), 10, True), sm, True, parent=root)
        u, w = np.linspace(0, 1, 26), np.linspace(-1, 1, 7); W, Uu = np.meshgrid(w, u); X = .035 - .07 * Uu + W * (.055 + .012 * Uu) + .02 * np.sin(Uu * 7); Y = -.150 - .035 * np.sin(Uu * 3.0) - .07 * Uu + .012 * np.sin(W * 4 + Uu * 5); Z = 1.385 - .34 * Uu + .02 * np.sin(Uu * 6.5) + .012 * W; mesh(name + 'st', (np.stack([X, Y, Z], -1) * k).reshape(-1, 3), grid_faces(1, 26, 7), sm, True, parent=root)
    return root, (lp * k if lp is not None else None)
def lantern(name, loc, k=1.0, power=1.0, group=None, col=AMB, strength=60.):
    """提灯：笼罩、灯芯与真正照亮四周的点光"""
    J = Join(); v, f = lathe([(-.09, 0), (-.09, .055), (-.075, .06), (-.07, .045)], 16); R = rot('y', -np.pi / 2); J.add(v, f, R=R); v, f = lathe([(.06, .045), (.075, .06), (.10, .035), (.12, .012)], 16); J.add(v, f, R=R); b, bf = box()
    for a in np.arange(4) * np.pi / 2: J.add(b * [.006, .006, .14], bf, (.05 * math.cos(a), .05 * math.sin(a), 0))
    for a in np.linspace(0, np.pi, 9): J.add(b * [.018, .006, .006], bf, (.05 * math.cos(a), 0, .12 + .06 * math.sin(a)), rot('y', a))
    o = J.build(name, [pbr(name + 'm', (.05, .05, .05), .4, .8)], smooth=True); o.location = loc; o.scale = (k,) * 3; v, f = lathe([(-.055, 0), (-.05, .022), (0, .032), (.05, .020), (.06, 0)], 16); g = mesh(name + 'g', v @ R.T, f, lit(name + 'e', strength, col)); g.location = loc; g.scale = (k,) * 3
    l = bl.light('POINT', loc, col, power, .03 * k, group=group); 
    if group: g.lightgroup = group
    o.visible_shadow = False; g.visible_shadow = False; return o, g, l
# ---------- 地形 ----------
def noise2(x, y, seed=0, oct=6, gain=.5, ridge=False, lac=2.03):
    """向量化二维梯度噪声分形"""
    r = np.random.default_rng(seed); G = r.uniform(0, 2 * np.pi, (256, 256)); s = 0.; a = 1.; tot = 0
    for o in range(oct):
        xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - xi, y - yi; u, v = (q * q * q * (q * (q * 6 - 15) + 10) for q in (fx, fy))
        d = lambda i, j: np.cos(G[(xi + i) & 255, (yi + j) & 255]) * (fx - i) + np.sin(G[(xi + i) & 255, (yi + j) & 255]) * (fy - j)
        n = (d(0, 0) * (1 - u) + d(1, 0) * u) * (1 - v) + (d(0, 1) * (1 - u) + d(1, 1) * u) * v; n = n * 1.5; s = s + a * ((1 - np.abs(n) * 1.6) if ridge else n); tot += a; a *= gain; x, y = (x * .8 + y * .6) * lac + 13.7, (-x * .6 + y * .8) * lac + 5.1
    return s / tot
def terrain(name, hf, x0, x1, y0, y1, nx, ny, mat, py=1.0):
    """hf(x,y)->z；py>1 时近处更密"""
    x = np.linspace(x0, x1, nx); y = y0 + (y1 - y0) * np.linspace(0, 1, ny) ** py; X, Y = np.meshgrid(x, y); Z = hf(X, Y); return mesh(name, np.stack([X, Y, Z], -1), grid_faces(1, ny, nx), mat, True)
def tube(path, r, n=8, closed=False):
    """沿折线扫出圆管；r 可为数组"""
    p = np.asarray(path, float); m = len(p); t = np.gradient(p, axis=0) if not closed else np.roll(p, -1, 0) - np.roll(p, 1, 0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; r = np.broadcast_to(r, (m,)); u = np.cross(t[0], [0, 0, 1] if abs(t[0][2]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); U = []
    for i in range(m): u = u - t[i] * (u @ t[i]); u = u / np.linalg.norm(u); U.append(u)
    U = np.array(U); V = np.cross(t, U); a = np.linspace(0, 2 * np.pi, n, endpoint=False); v = p[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * U[:, None] + np.sin(a)[None, :, None] * V[:, None]); f = grid_faces(1, m, n, True)
    if closed: i = np.arange(n); f = np.concatenate([f, np.stack([(m - 1) * n + i, i, (i + 1) % n, (m - 1) * n + (i + 1) % n], -1)])
    return v.reshape(-1, 3), f
def spikes(P, D, L, r, rng, n=4):
    """一批小冰晶：P 位置, D 方向, L 长度, r 粗细"""
    P, D = np.asarray(P, float), np.asarray(D, float); D = D / (np.linalg.norm(D, axis=1, keepdims=True) + 1e-9); u = np.cross(D, rng.normal(0, 1, D.shape)); u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9; v = np.cross(D, u); a = np.arange(n) * 2 * np.pi / n; L, r = L[:, None, None], r[:, None, None]
    ring = P[:, None] + r * (np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * v[:, None]) + D[:, None] * L * .35; V = np.concatenate([P[:, None], ring, P[:, None] + D[:, None] * L], 1); i = np.arange(n); j = (i + 1) % n; F = np.concatenate([np.stack([0 * i, 1 + j, 1 + i], -1), np.stack([1 + i, 1 + j, 0 * i + n + 1], -1)]); return V.reshape(-1, 3), (F[None] + (np.arange(len(P)) * (n + 2))[:, None, None]).reshape(-1, 3)
def cage_lamp(loc, group='lamp', power=20., strength=500., seed=1, ice=True):
    """带铁笼的舱壁灯（单位 dm）。返回根物体与灯芯位置"""
    r = np.random.default_rng(seed); root = bpy.data.objects.new('lamp', None); bl.link(root); R = rot('y', -np.pi / 2); J = Join(); b, bf = box()
    iron = props_iron = hull_mat('iron', (.13, .12, .11), snow=.30, scale=14., rough=.42, metal=.9, rust=.55, bump=.05)
    v, f = lathe([(0, 0), (0, .66), (.05, .70), (.12, .70), (.15, .62), (.17, .54), (.30, .52), (.32, .47), (.32, .3)], 64); J.add(v @ R.T, f)
    for a in np.arange(6) * np.pi / 3: v, f = lathe([(0, 0), (.0, .055), (.045, .055), (.05, .04), (.05, 0)], 6); J.add(v @ R.T, f, (.62 * math.cos(a), .62 * math.sin(a), .12))
    z = np.linspace(.30, 1.32, 20); q = np.clip((z - .80) / .52, 0, 1); rr = .54 * np.sqrt(np.clip(1 - q ** 2.6, .02, 1))
    for a in np.arange(8) * np.pi / 4: v, f = tube(np.stack([rr * math.cos(a), rr * math.sin(a), z], -1), .020, 8); J.add(v, f)
    for zz in (.42, .74, 1.02): k = np.interp(zz, z, rr); t = np.linspace(0, 2 * np.pi, 48, endpoint=False); v, f = tube(np.stack([k * np.cos(t), k * np.sin(t), 0 * t + zz], -1), .017, 8, True); J.add(v, f)
    v, f = lathe([(1.28, .20), (1.33, .20), (1.36, .16), (1.38, 0)], 24); J.add(v @ R.T, f); v, f = tube(np.array([[.5, .2, .1], [.9, .35, .06], [1.3, .3, .03], [1.9, .6, .02], [2.8, .7, 0], [4., 1.4, -.05]]), .045, 10); J.add(v, f)
    o = J.build('iron', [iron], smooth=True, parent=root); md = o.modifiers.new('e', 'EDGE_SPLIT'); md.split_angle = .6
    n = NT_('glass'); g = n('Coord').outputs['Object']; fr = n('Noise', {'Vector': g, 'Scale': 5., 'Detail': 9., 'Roughness': .7}); up = n('Sep', {0: g}).outputs[2]; k = n.math('MULTIPLY', n.rng(fr.outputs[0], .46, .66), n.math('ADD', n.rng(up, .5, .25), .30)); fz = n.math('ADD', n.math('MULTIPLY', n('Layer', {0: .25}).outputs['Facing'], .45), .05)
    gl = n('MixS', {0: fz, 1: n('Transparent', {0: (1., .96, .90)}), 2: n('Glossy', {0: (1, 1, 1), 1: .04})}); frost = n('MixS', {0: .55, 1: n('Translucent', {0: (.92, .95, 1.)}), 2: n('Principled', {'Base Color': (.9, .94, 1.), 'Roughness': .35})}); m = n.out(n('MixS', {0: k, 1: gl, 2: frost}))
    v, f = lathe([(.30, .44), (.55, .455), (.80, .44), (1.0, .37), (1.12, .26), (1.18, .13), (1.20, .0)], 64); go = mesh('glass', v @ R.T, f, m, True, parent=root); go.visible_shadow = False
    t = np.linspace(0, 1, 260); hx = np.stack([-.17 + .34 * t, .035 * np.cos(t * 44 * 2), .66 + .05 * np.sin(t * np.pi) + .035 * np.sin(t * 44 * 2)], -1); v, f = tube(hx, .0075, 6); fi = mesh('fil', v, f, emis('film', (1.0, .56, .20), strength), True, parent=root); fi.lightgroup = group; fi.visible_shadow = False
    J = Join(); 
    for s in (-1, 1): v, f = tube(np.array([[.05 * s, 0, .30], [.09 * s, 0, .45], [.17 * s, 0, .66]]), .008, 6); J.add(v, f)
    v, f = lathe([(.30, .0), (.30, .10), (.44, .085), (.46, 0)], 24); J.add(v @ R.T, f); J.build('post', [pbr('postm', (.5, .45, .4), .3, .9)], smooth=True, parent=root)
    l = bl.light('POINT', (0, 0, .70), (1.0, .50, .16), power, .06, group=group); l.parent = root
    if ice:                                                                  # 冰棱、雪帽、霜晶
        n = NT_('ice'); im = n.out(n('MixS', {0: .45, 1: n('Translucent', {0: (.86, .93, 1.)}), 2: n('Principled', {'Base Color': (.82, .90, 1.), 'Roughness': .12, 'Specular IOR Level': .8})})); J = Join()
        for zz, kk, c in ((1.02, .5, 16), (.74, .54, 22), (.42, .54, 16), (.12, .70, 26)):
            for i in range(c): a = r.uniform(0, 6.28); L = r.lognormal(-2.0, .6); p = np.array([kk * math.cos(a), kk * math.sin(a), zz]); h = np.linspace(0, 1, 6); J.add(*tube(np.stack([p[0] + .01 * np.sin(h * 5), p[1] + 0 * h, p[2] - .01 - L * h], -1), .017 * (1 - h) ** .8 + .001, 7))
        J.build('icicle', [im], smooth=True, parent=root)
        N = 5200; a = r.uniform(0, 6.28, N); zz = r.uniform(.3, 1.34, N); which = r.random(N) < .55; a = np.where(which, np.round(a / (np.pi / 4)) * np.pi / 4, a); zz = np.where(which, zz, r.choice([.42, .74, 1.02, 1.33], N)); k = np.interp(zz, z, rr); d = np.stack([np.cos(a), np.sin(a), r.normal(.2, .5, N)], -1) + r.normal(0, .5, (N, 3)); P = np.stack([k * np.cos(a), k * np.sin(a), zz], -1) + d / np.linalg.norm(d, axis=1, keepdims=True) * .018; v, f = spikes(P, d, r.lognormal(-3.6, .5, N), r.uniform(.002, .006, N), r); mesh('rime', v, f, im, False, parent=root)
    root.location = loc; return root, l, fi
# ---------- 士兵：花瓣式层叠肩甲 + 金色面罩 ----------
def shell(prof, a0, a1, n=24, axis='z'):
    """部分回转壳：prof=[(z,r)]，从 a0 转到 a1"""
    p = np.asarray(prof, float); a = np.linspace(a0, a1, n); v = np.stack([p[:, 1:2] * np.sin(a), p[:, 1:2] * np.cos(a), np.repeat(p[:, :1], n, 1)], -1).reshape(-1, 3); return v, grid_faces(1, len(p), n)
def soldier_mesh(seed=0, detail=True, cloak=True, rifle=True, head=True, paul=True):
    """材质槽：0 装甲 1 深色内衬 2 金面罩 3 披风 4 琥珀灯。返回 mesh（多人实例共享）。面朝 +Y"""
    r = np.random.default_rng(seed); J = Join(); b, bf = box(); c = lambda *q, m=0: J.add(*capsule(*q), m=m)
    for s in (-1, 1):
        c((.115 * s, .02, .10), (.11 * s, 0, .50), .072, .080, m=1); c((.11 * s, 0, .50), (.095 * s, 0, .92), .085, .105, m=1); J.add(b * [.115, .29, .10], bf, (.118 * s, .05, .05)); J.add(b * [.10, .10, .09], bf, (.118 * s, .17, .045))
        v, f = shell([(.16, .098), (.20, .108), (.44, .104), (.48, .086)], -1.7, 1.7, 14); J.add(v, f, (.112 * s, .01, 0)); v, f = shell([(.46, .092), (.50, .108), (.56, .106), (.60, .088)], -1.4, 1.4, 12); J.add(v, f, (.11 * s, .012, 0)); v, f = shell([(.60, .108), (.64, .122), (.84, .124), (.90, .110)], -1.6, 1.9 if s > 0 else 1.6, 14); J.add(v, f, (.10 * s, .0, 0))
        for k in range(4 if paul else 0): v, f = shell([(0, .118 + .012 * k), (.025, .128 + .014 * k), (.10, .120 + .012 * k), (.145, .078 + .012 * k), (.165, .03 + .012 * k)], -2.1, 2.1, 18); J.add(v @ rot('z', -s * math.pi / 2).T @ rot('y', s * (.30 + .20 * k)).T, f, (.235 * s + .012 * k * s, 0, 1.335 - .052 * k))       # 四片瓣形肩甲
        el = np.array([.305 * s, .02, 1.08]); ha = np.array([.12 * s, .27, 1.16 if s > 0 else 1.00]) if rifle else np.array([.30 * s, .08, .82]); c((.235 * s, 0, 1.36), el, .062, .055, m=1); c(el, ha, .055, .042, m=1); d = ha - el; L = np.linalg.norm(d); d /= L; c(el + d * .06, el + d * (L - .06), .068, .056); c(ha, ha + d * .05, .046, .042, m=1)
    c((0, 0, .95), (0, 0, 1.36), .150, .165, m=1); v, f = shell([(1.03, .165), (1.06, .188), (1.20, .206), (1.34, .196), (1.42, .150), (1.45, .11)], -np.pi, np.pi, 40); v[:, 0] *= 1.12; v[:, 1] *= .84; J.add(v, f); J.add(b * [.17, .05, .17], bf, (0, .155, 1.27)); J.add(b * [.05, .03, .05], bf, (0, .185, 1.29), rot('y', math.pi / 4), m=4)
    for k in range(3): v, f = shell([(.90 - .07 * k, .205 + .012 * k), (.965 - .07 * k, .185 + .006 * k)], -2.4, 2.4, 30); v[:, 0] *= 1.05; v[:, 1] *= .82; J.add(v, f)
    J.add(b * [.30, .15, .40], bf, (0, -.215, 1.24)); J.add(b * [.09, .13, .34], bf, (-.10, -.26, 1.24)); J.add(b * [.09, .13, .34], bf, (.10, -.26, 1.24))
    if head:
        c((0, 0, 1.42), (0, 0, 1.52), .068, .068, m=1); hp = [(1.475, .088), (1.50, .118), (1.56, .134), (1.64, .136), (1.72, .118), (1.775, .080), (1.80, .035), (1.805, 0.001)]; v, f = shell(hp, -np.pi, np.pi, 40); v[:, 1] *= 1.12; J.add(v, f)
        z = np.linspace(1.535, 1.685, 12); q = (z - 1.535) / .15; rr = .139 + .016 * np.clip(np.sin(np.pi * q), 0, 1) ** .7; v, f = shell(np.stack([z, rr], -1), -1.22, 1.22, 30); v[:, 1] *= 1.12; J.add(v, f, m=2); v, f = shell([(1.690, .142), (1.70, .158), (1.722, .150), (1.73, .125)], -1.4, 1.4, 26); v[:, 1] *= 1.12; J.add(v, f); v, f = shell([(1.49, .125), (1.505, .150), (1.528, .152), (1.535, .140)], -1.3, 1.3, 26); v[:, 1] *= 1.12; J.add(v, f)
        for s in (-1, 1): v, f = lathe([(0, 0), (0, .046), (.022, .042), (.03, .02), (.03, 0)], 16); v = v * [s, 1, 1]; J.add(v, f if s > 0 else f[:, ::-1], (.130 * s, 0, 1.60)); J.add(b * [.014, .012, .012], bf, (.163 * s, .02, 1.60), m=4)
        v, f = shell([(1.44, .185), (1.47, .172), (1.505, .150)], 1.2, 2 * np.pi - 1.2, 28); J.add(v, f)
    if rifle: R = rot('x', .28) @ rot('z', .55); J.add(b * [.055, .62, .10], bf, (.0, .30, 1.10), R, m=1); J.add(b * [.030, .40, .032], bf, (-.24, .68, 1.25), R, m=1); J.add(b * [.045, .16, .16], bf, (.02, .26, 1.02), R, m=1); J.add(b * [.03, .20, .045], bf, (-.02, .33, 1.18), R)
    if cloak:
        s_, c_ = np.linspace(0, 1, 26), np.linspace(-1, 1, 40); C_, S_ = np.meshgrid(c_, s_); x = C_ * (.20 + .13 * S_) ; y = -.31 - .10 * S_ + .055 * (1 - C_ ** 2) * (-1) + .030 * np.sin(C_ * 13 + S_ * 2.5 + seed) * (.25 + S_); J.add(np.stack([x, y, 1.42 - 1.14 * S_ + .02 * np.cos(C_ * 9)], -1).reshape(-1, 3), grid_faces(1, 26, 40), m=3)
    return J
def soldier_mats(col=(.23, .20, .15), visor=(1.0, .62, .14), k=2.0):
    n = NT_('cloak'); g = n('Coord').outputs['Object']; w = n('Noise', {'Vector': g, 'Scale': 26., 'Detail': 6.}); cl = n.out(n('Principled', {'Base Color': (.15, .012, .012), 'Roughness': .8, 'Sheen Weight': .4, 'Normal': n('Bump', {'Height': w, 'Strength': .3, 'Distance': .01})}))
    return [hull_mat('armor', col, scale=16., rough=.36, metal=.9, rust=.22, bump=.055), pbr('under', (.022, .023, .026), .62, .1), pbr('visor', visor, .07, 1.0), cl, lit('chest', k)]
