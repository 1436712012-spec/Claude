"""混剪八镜底版（105–120 秒）。用法 vpy blender/montage.py 镜头 输出.exr 宽 spp [帧...]。每镜按灯分组，后期让光自己动。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, math, mum, props, armor; from props import *; from bl import *
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
GA = 2.399963
def scene(w, spp, groups, bounces=3, denoise=False, thr=.015):
    sc = bl.reset(spp=spp, w=w, h=round(w * float(os.environ.get('RH', 804)) / float(os.environ.get('RW', 1920))), bounces=bounces, thr=thr, denoise=denoise); sc.render.film_transparent = True
    if not denoise: bl.aux(); bpy.context.view_layer.use_pass_z = True; bl.groups(*groups)
    return sc
def ydir(v): return np.asarray(v) @ rot('z', math.pi / 2).T                       # X 轴旋转体 -> Y 轴
def glow(name, pts, r, k, group, col=AMB):
    J = Join(); v, f = lathe([(-r, 0), (-r * .7, r * .7), (0, r), (r * .7, r * .7), (r, 0)], 8); [J.add(v, f, p) for p in pts]; o = J.build(name, [lit(name + 'm', k, col)], True); o.lightgroup = group; o.visible_shadow = False; return o
# ---------------------------------------------------------------- S14 船坞
CAM14, LK14, F14 = np.array([-2.6, -1.0, -5.3]), np.array([1.3, 40, 1.4]), 54
def at14(u, v, d):
    f = (LK14 - CAM14) / np.linalg.norm(LK14 - CAM14); r = np.cross(f, [0, 0, 1]); r /= np.linalg.norm(r); k = math.tan(math.radians(F14 / 2)) * d; return CAM14 + f * d + r * u * k + np.cross(r, f) * v * k
WELD = [at14(*q) for q in ((-.60, .02, 13.), (.62, .20, 22.), (-.20, .33, 33.), (.30, -.05, 47.))]
def S14(w, spp):
    sc = scene(w, spp, ['amb', 'work', 'w0', 'w1', 'w2', 'w3']); r = np.random.default_rng(14); st = hull_mat('rib', (.115, .12, .13), scale=5., rough=.42, metal=.85, rust=.30, bump=.05); dk = hull_mat('dk', (.045, .046, .05), scale=8., rough=.5, metal=.8, rust=.3); J = Join(); K = Join(); b, bf = box()
    for i in range(19):
        y = 5 + i * 5.; R = 13.0 * (1 - .012 * i); v, f = lathe([(-.42, R), (.42, R), (.42, R + .30), (.12, R + .34), (.12, R + 1.15), (.46, R + 1.2), (.46, R + 1.5), (-.46, R + 1.5), (-.46, R + 1.2), (-.12, R + 1.15), (-.12, R + .34), (-.42, R + .30), (-.42, R)], 96); J.add(ydir(v), f, (0, y, 0))
        for k in range(24):                                                       # 肋板与螺栓座
            a = k * math.pi / 12 + .06; p = np.array([math.cos(a) * (R + .75), y, math.sin(a) * (R + .75)]); J.add(b * [.95, .30, .20], bf, p, rot('y', -a)); J.add(b * [.22, 1.0, .5], bf, (math.cos(a) * (R - .10), y, math.sin(a) * (R - .10)), rot('y', -a))
        cov = ss(1, 9, i) * .92                                                   # 越往里，瓣甲装得越全
        for k in range(16):
            if r.random() > cov: continue
            a0 = k * math.pi / 8; u, vv = np.linspace(0, 1, 9), np.linspace(-1, 1, 7); A = a0 + vv[None] * .215 * np.sin(np.pi * np.clip(u[:, None] * .86 + .10, 0, 1)) ** .5; RR = R + 1.75 + .55 * u[:, None] - .25 * vv[None] ** 2; Y = y - 2.0 + 6.8 * u[:, None] * np.ones_like(vv[None]); K.add(np.stack([np.cos(A) * RR, Y, np.sin(A) * RR], -1).reshape(-1, 3), grid_faces(1, 9, 7))
    for k in range(18):
        a = k * math.pi / 9 + .17; v, f = lathe([(4, .16), (98, .16)], 6); J.add(ydir(v) , f, (math.cos(a) * 14.3, 0, math.sin(a) * 14.3))
    J.build('ribs', [st], False); K.build('plates', [hull_mat('pl', (.20, .205, .21), scale=3.2, rough=.4, metal=.8, rust=.18, bump=.05)], True)
    D = Join()                                                                    # 走道、栏杆、吊索、脚手架
    for sx in (-1, 1):
        D.add(b * [2.6, 92, .16], bf, (sx * 6.4, 50, -7.6)); 
        for q in (.55, 1.05): D.add(b * [.05, 92, .05], bf, (sx * 5.15, 50, -7.6 + q))
        for j in range(46): D.add(b * [.05, .05, 1.1], bf, (sx * 5.15, 5 + j * 2., -7.05))
        for j in range(24): D.add(b * [.10, .10, 5.5], bf, (sx * 6.4, 5 + j * 4., -10.3), rot('x', .5 * (-1) ** j))
    for j in range(16): x = r.uniform(-8, 8); y = r.uniform(12, 80); v, f = tube(np.stack([np.full(12, x) + np.linspace(0, r.normal(0, 1.5), 12), np.full(12, y), np.linspace(12, r.uniform(-4, 5), 12)], -1), .045, 5); D.add(v, f)
    for i, p in enumerate(WELD): D.add(b * [1.9, 2.4, .10], bf, p + [.9 * np.sign(-p[0]), -.6, -1.05]); [D.add(b * [.06, .06, 14], bf, p + [.9 * np.sign(-p[0]) + sx, -.6 + sy, 6]) for sx in (-.9, .9) for sy in (-1.1, 1.1)]
    D.build('deck', [dk], False); me = armor.soldier(3, 1., cloak=False, pole=False).build('wk', armor.mats(6., (.26, .19, .11)), True, obj=False)
    for i, p in enumerate(WELD): d = np.array([p[0] * .35, 0.]) - p[:1].repeat(2); bl.inst(f'wk{i}', me, p + [1.0 * np.sign(-p[0]), -.55, -1.0], (.10, 0, math.atan2(-1.0 * np.sign(-p[0]), -.55) + math.pi + math.pi * 0), 1.0);  bl.light('POINT', p + [.25 * np.sign(-p[0]), -.25, .05], (.60, .78, 1.0), (9e3, 2.4e4, 4.5e4, 7e4)[i], .06, group=f'w{i}')
    [bl.inst(f'pw{j}', me, (sx * r.uniform(5.8, 7.0), y, -7.52), (0, 0, r.uniform(0, 6)), 1.0) for j, (sx, y) in enumerate(((-1, 11.), (-1, 12.2), (1, 17.), (-1, 29.), (1, 38.), (-1, 44.), (1, 52.)))]
    P = [(math.cos(a) * 12.9, 5 + i * 5. + .5, math.sin(a) * 12.9) for i in range(19) for a in np.linspace(.3, 2 * np.pi + .3, 10, endpoint=False)]; glow('bulbs', P, .075, 120., 'work'); [bl.light('POINT', (sx * 6.4, 8 + j * 9., -4.6), AMB, 420, .25, group='work') for j in range(9) for sx in (-1, 1)]
    bl.bg(.25, .42, .80, .020, 'amb'); bl.light('SUN', (0, 0, 0), (.70, .84, 1.0), 2.4, look=(.62, .42, -.66), angle=.05, group='amb'); bl.camera(tuple(CAM14), tuple(LK14), fov=F14); return sc
# ---------------------------------------------------------------- S15 金甲成列：灯一盏盏亮到眼前
def ice_floor():
    n = NT_('ice'); v = n('Coord').outputs['Object']; q = n('Noise', {'Vector': v, 'Scale': .7, 'Detail': 8.}); g = n.rng(q.outputs[0], .46, .60); m = n.out(n('Principled', {'Base Color': n.mix(g, (.022, .025, .030), (.42, .48, .58)), 'Roughness': n.rng(g, 0, 1, .12, .8), 'Metallic': 0., 'Normal': n('Bump', {'Height': n('Noise', {'Vector': v, 'Scale': 9., 'Detail': 6.}), 'Strength': .25, 'Distance': .02})})); return mesh('gnd', np.array([[-90, -20, 0], [90, -20, 0], [90, 190, 0], [-90, 190, 0]], float), np.array([[0, 1, 2, 3]]), m, False)
def S15(w, spp):
    sc = scene(w, spp, ['amb'] + [f's{i}' for i in range(7)], 4); r = np.random.default_rng(15); M = armor.mats(26.); me = [armor.soldier(s, 1.6, legs=False).build(f'so{s}', M, True, obj=False) for s in range(3)]; C = np.array([-3.2, -1.5]); D = np.array([.894, .447]); n = 0
    for j in range(15):
        for i in range(-3, 26):
            p = np.array([i * .95 + r.normal(0, .012), j * 1.30 + r.normal(0, .012)]); q = p - C; al = q @ D
            if al < 1.6 or abs(q @ [-D[1], D[0]]) > al * .30 + .8: continue
            a = math.pi + r.normal(0, .03); k = r.uniform(.985, 1.02); o = bl.inst(f's{j}_{i}', me[r.integers(3)], (*p, 0), (0, 0, a), k); g = f's{min(int((al - 1.6) / 1.35), 6)}'; o.lightgroup = g; n += 1; L = np.array([math.cos(a) * armor.LAMP[0] - math.sin(a) * armor.LAMP[1], math.sin(a) * armor.LAMP[0] + math.cos(a) * armor.LAMP[1]]) * k + p
            if al < 15: bl.light('POINT', (*L, armor.LAMP[2] * k - .11), AMB, 34 if al < 9 else 60, .05, group=g)
    ice_floor(); print('soldiers', n); bl.bg(.25, .42, .80, .022, 'amb'); bl.light('SUN', (0, 0, 0), (.55, .74, 1.0), 1.5, look=(-.45, -.80, -.30), angle=.03, group='amb'); bl.light('SUN', (0, 0, 0), (.55, .74, 1.0), .25, look=(.75, .62, -.25), angle=.6, group='amb'); bl.camera((-3.2, -1.5, 1.90), (3.0, 1.6, 1.845), fov=27, focus=(-.35, .0, 1.84), fstop=1.0); return sc
def SD(w, spp):
    """造型检查：单兵三面"""
    sc = scene(w, spp, ['amb', 'key'], 4); me = armor.soldier(0, 1.6).build('so', armor.mats(20.), True, obj=False)
    for i, a in enumerate((math.pi, math.pi + .9, -.6)): bl.inst(f'x{i}', me, (i * 1.25 - 1.25, 0, 0), (0, 0, a))
    ice_floor(); bl.bg(.3, .45, .8, .12, 'amb'); bl.light('AREA', (-3, -4, 4), (1., .8, .55), 420, 1.5, look=(0, 0, 1.4), group='key', size_y=1.5); bl.light('AREA', (3, 3, 3), (.6, .8, 1.), 300, 1.5, look=(0, 0, 1.4), group='amb', size_y=1.5); bl.camera((0, -7.5, 1.55), (0, 0, 1.42), fov=26); return sc
# ---------------------------------------------------------------- S16 花瓣城
def tower(seed, h=1.0):
    r = np.random.default_rng(seed); u = np.linspace(0, 1, 26); c = np.linspace(-1, 1, 15); wd = .150 * np.sin(np.pi * np.clip(u * .92 + .085, 0, 1) ** .80) ** .62 * r.uniform(.85, 1.15); th = .052 * (1 - .55 * u); V = []
    for sd in (1, -1): V.append(np.stack([wd[:, None] * c, -.16 * u[:, None] ** 2.2 + sd * th[:, None] * np.sqrt(np.clip(1 - c[None] ** 2, 0, 1)) + .05 * c[None] ** 2, u[:, None] * np.ones_like(c[None])], -1).reshape(-1, 3))
    f = grid_faces(1, 26, 15); return np.concatenate(V), np.concatenate([f, f[:, ::-1] + 26 * 15])
def win_mat(name, dens=.5, k=9., group=None):
    """楼体：深色钢 + 成片暖窗"""
    n = NT_(name); v = n('Coord').outputs['Object']; oi = n('ObjInfo'); s = n('Sep', {0: v}); u = n.math('ADD', n.math('MULTIPLY', s.outputs[0], 210.), n.math('MULTIPLY', oi.outputs['Random'], 91.)); z = n.math('MULTIPLY', s.outputs[2], 92.); cell = n('Comb', {0: n.math('FLOOR', u), 1: n.math('FLOOR', z), 2: n.math('MULTIPLY', oi.outputs['Random'], 50.)}); wn = n('ShaderNodeTexWhiteNoise', {0: cell}); fu, fz = n.math('FRACT', u), n.math('FRACT', z); q = n.math('MULTIPLY', n.math('MULTIPLY', n.math('GREATER_THAN', fu, .22), n.math('LESS_THAN', fu, .80)), n.math('MULTIPLY', n.math('GREATER_THAN', fz, .30), n.math('LESS_THAN', fz, .74))); big = n('Noise', {'Vector': v, 'Scale': 7., 'Detail': 3.}); on = n.math('MULTIPLY', q, n.math('LESS_THAN', wn.outputs[0], n.rng(big.outputs[0], .35, .65, dens * .25, dens * 1.35)))
    return n.out(n('AddS', {0: n('Principled', {'Base Color': n.mix(on, (.052, .056, .064), (.01, .01, .01)), 'Roughness': .42, 'Metallic': .7, 'Normal': n('Bump', {'Height': q, 'Strength': .4, 'Distance': .002})}), 1: n('Emission', {'Color': n.mix(n.math('MULTIPLY', wn.outputs[1], .6), (1.0, .56, .20), (1.0, .82, .56)), 'Strength': n.math('MULTIPLY', on, k)})}))
def S16(w, spp, high=False):
    sc = scene(w, spp, ['sky', 'star', 'win', 'lan', 'one']); r = np.random.default_rng(16); C0 = np.array([4., 150., 0.]); T = [mesh(f'tw{i}', *tower(i), win_mat(f'wm{i}', (.50, .34, .56, .28)[i % 4], 3.4), True, obj=False) for i in range(6)]; J = Join()
    for i in range(3, 560):
        rr = 13.5 * math.sqrt(i) + 6; a = i * GA; p = C0 + [rr * math.cos(a), rr * math.sin(a), 0]
        if p[1] < 34 or abs(p[0] - (p[1] - 0) * .02) < 7 + .03 * (150 - p[1]) and p[1] < 118: continue
        h = 44 * math.exp(-rr / 260) * r.uniform(.55, 1.25) * (1 + .7 * (r.random() < .10)); o = bl.inst(f'b{i}', T[r.integers(6)], p - [0, 0, .5], (r.normal(0, .03), 0, a - math.pi / 2 + r.normal(0, .10)), (h * r.uniform(.8, 1.2), h * r.uniform(.8, 1.2), h)); o.lightgroup = 'win'
    # 城心：秋菊号的船首立成一座塔，塔顶还是那一盏灯
    A = props.ark(snow=.25, windows=1, litk=9., wintex=.8, detail=.7); [setattr(o, 'lightgroup', 'win') for o in A['win']]; RR = rot('y', -math.pi / 2); props.place(A['root'], C0 + [0, 0, -4.], RR, 3.7); tip = C0 + RR @ np.array([15.8, 0, 0]) * 3.7 + [0, 0, -4.]; v, f = lathe([(-1.0, 0), (-.8, .7), (0, 1.0), (.8, .7), (1.0, 0)], 16); t = mesh('tip', v, f, lit('tipm', 900.)); t.location = tip; t.lightgroup = 'one'; bl.light('POINT', tip + [0, -2, 0], AMB, 60000., 1., group='one')
    def hf(x, y): return .22 * noise2(x * .05, y * .05, 3, 4) * np.clip((np.abs(x - y * .02) - 5) / 8, 0, 1) + .02 * noise2(x * 1.2, y * 1.2, 5, 4)
    terrain('g', hf, -160, 170, -6, 330, 700, 700, snow_mat('sn', scale=1.2), 1.6); [bl.light('POINT', (sx * (6.4 + .02 * y) + y * .02, y, 3.4), AMB, 420, .22, group='lan') for y in np.arange(10, 120, 11.) for sx in (-1, 1)]; glow('lamps', [(sx * (6.4 + .02 * y) + y * .02, y, 3.4) for y in np.arange(10, 120, 11.) for sx in (-1, 1)], .16, 120., 'lan').visible_camera = high; L = Join(); b, bf = box(); [L.add(b * [.09, .09, 3.4], bf, (sx * (6.4 + .02 * y) + y * .02, y, 1.7)) for y in np.arange(10, 120, 11.) for sx in (-1, 1)]; L.build('posts', [pbr('ps', (.03, .03, .035), .5, .7)], False)
    M = [pbr('coat', (.040, .045, .055), .9), pbr('boot', (.02, .02, .022), .7)]; PP = [person(f'pp{i}', M, h, child=ch, pack=False)[0] for i, (h, ch) in enumerate(((1.78, False), (1.66, False), (1.22, True)))]; [setattr(o, 'hide_render', True) for o in PP]; [setattr(c, 'hide_render', True) for o in PP for c in o.children_recursive]; k = 0
    for i in range(95):
        y = 8.5 + 88 * r.random() ** 1.5; x = r.normal(0, 2.3) + .02 * y; o0 = PP[r.choice(3, p=(.4, .35, .25))]; a = r.normal(0, .25)
        for s in [o0, *o0.children_recursive]:
            if s.type == 'MESH': q = bl.inst(f'c{i}_{k}', s.data, (x, y, hf(np.array([x]), np.array([y]))[0] - .02), (0, 0, a), 1.0); k += 1
    bl.bg(.30, .46, .85, .050, 'sky'); bl.light('SUN', (0, 0, 0), (.62, .76, 1.0), .16, look=(.62, .45, -.62), angle=.40, group='sky'); bl.light('SUN', (0, 0, 0), (.78, .87, 1.0), .8, look=(.90, .25, -.25), angle=.02, group='star'); bl.camera(*(((-20., -26., 58.), (7., 150, 53.)) if high else ((-1.2, -3.5, 1.9), (4.6, 150, 23.))), fov=52 if high else 62); return sc
def S18(w, spp): return S16(w, spp, True)
# ---------------------------------------------------------------- S17 墓坡花田
def patch(kind, n, size, seed, mats):
    """一小片花：近景细模，远景少瓣"""
    r = np.random.default_rng(seed); J = Join(); P, SG, CR, rad = {'near': (150, 9, 3, .165), 'mid': (56, 6, 3, .17), 'far': (26, 4, 3, .20)}[kind]; at = {k: [] for k in 'scu'}; at['rnd'] = []; nv = 0; V = []; F = []; ST = Join()
    for i in range(n):
        m = mum.Mum(n=P, seg=SG, cross=CR, seed=seed * 50 + i, width=.055 * (150 / P) ** .42, wild=.2, swirl=.2, length=(.20, 1.05), droop=.85, tip=.8); v = m.verts(float(r.uniform(.72, 1.0))) * rad * r.uniform(.75, 1.15); R = rot('z', r.uniform(0, 6.3)) @ rot('x', r.normal(.52, .24)); p = np.array([r.uniform(-.5, .5) * size, r.uniform(-.5, .5) * size, r.uniform(.40, .66)]); V.append(v @ R.T + p); F.append(m.faces() + nv); nv += len(v); [at[k].append(m.attrs[k]) for k in at]
        if kind != 'far':
            v2, f2 = tube(np.stack([p[0] + np.linspace(r.normal(0, .06), 0, 5), p[1] + np.linspace(r.normal(0, .06), 0, 5), np.linspace(-.05, p[2], 5)], -1), .007, 4); ST.add(v2, f2)
            for k in range(7 if kind == 'near' else 4): a = r.uniform(0, 6.3); h = r.uniform(.05, .8) * p[2]; L = r.uniform(.10, .17); u = np.linspace(0, 1, 5)[:, None]; c = np.linspace(-1, 1, 3)[None]; q = np.stack([u * L * np.ones_like(c), c * .035 * np.sin(np.pi * np.clip(u * .9 + .08, 0, 1)), .10 * u - .16 * u ** 2 + .012 * np.abs(c)], -1).reshape(-1, 3) @ rot('z', a).T; ST.add(q + [p[0], p[1], h], grid_faces(1, 5, 3))
    o = mesh(f'fl_{kind}{seed}', np.concatenate(V), np.concatenate(F), mats[0], True, attrs={k: np.concatenate(v) for k, v in at.items()}, obj=False); return o, (ST.build(f'st_{kind}{seed}', [mats[1]], True, obj=False) if ST.v else None)
def S17(w, spp):
    import s10_graves as G, test_mum as TM
    sc, cam, kid, hf, LP = G.build(w, spp, True); r = np.random.default_rng(17)
    for o in list(bpy.data.objects):
        if o.name.startswith('glow') or o.type == 'LIGHT' and o.lightgroup == 'lamps' or o.name[0] == 'l' and o.name[1:].isdigit(): bpy.data.objects.remove(o)
    for l in list(bpy.context.view_layer.lightgroups): bpy.context.view_layer.lightgroups.remove(l)
    bl.groups('sky', 'sun', 'one'); sc.world.lightgroup = 'sky'
    for o in list(bpy.data.objects):
        if o.type == 'LIGHT' and o.data.type == 'SUN': bpy.data.objects.remove(o)
        elif o.type in ('MESH', 'LIGHT') and o.lightgroup == 'base': o.lightgroup = 'one'
    n = NT_('soil'); v = n('Coord').outputs['Object']; q = n('Noise', {'Vector': v, 'Scale': 1.6, 'Detail': 8.}); soil = n.out(n('Principled', {'Base Color': n.mix(q.outputs[0], (.016, .020, .007), (.050, .046, .018)), 'Roughness': .95})); h = bpy.data.objects['hill']; h.data.materials.clear(); h.data.materials.append(soil)
    leaf = NT_('leaf'); lm = leaf.out(leaf('MixS', {0: .4, 1: leaf('Principled', {'Base Color': (.030, .085, .014), 'Roughness': .5}), 2: leaf('Translucent', {0: (.10, .24, .02)})})); pm = TM.petal_mat('field'); K = {k: [patch(k, c, s, i + 1, (pm, lm)) for i in range(4)] for k, c, s in (('near', 9, .95), ('mid', 9, 1.05), ('far', 14, 2.1))}; S0 = np.array([(o.location[0], o.location[1]) for o in bpy.data.objects if o.name[0] == 's' and o.name[1:].isdigit()]); c = 0
    def put(kind, y0, y1, st):
        nonlocal c
        for y in np.arange(y0, y1, st):
            half = 3.0 + .56 * y
            for x in np.arange(-half, half, st):
                X, Y = x + r.uniform(-.3, .3) * st, y + r.uniform(-.3, .3) * st; path = .05 * Y * math.sin(Y * .06)
                if abs(X - path) < .62 + .5 * st * (kind == 'far') * .4: continue
                d = np.hypot(*(S0 - [X, Y + .12]).T).min() if kind != 'far' else 9
                if d < .30: continue
                f, s = K[kind][r.integers(4)]; a = r.uniform(0, 6.3); z = hf(np.array([X]), np.array([Y]))[0]; k = r.uniform(.85, 1.15); e = 1e-1; tl = math.atan2(hf(np.array([X]), np.array([Y + e]))[0] - z, e) if kind == 'far' else 0
                bl.inst(f'F{c}', f, (X, Y, z - .02), (tl, 0, a if kind != 'far' else 0), k); c += 1
                if s: bl.inst(f'G{c}', s, (X, Y, z - .02), (tl, 0, a), k)
    put('near', 3.2, 13, .88); put('mid', 13, 44, 1.0); put('far', 44, 104, 2.0); print('patches', c)
    kid.location = (.42, 11.0, hf(np.array([.42]), np.array([11.0]))[0] - .02); M = [pbr('coat2', (.05, .055, .07), .9), pbr('boot2', (.02, .02, .022), .7)]; a, _ = person('grown', M, 1.74, pack=False); a.location = (-.22, 11.05, hf(np.array([-.22]), np.array([11.05]))[0] - .02); a.rotation_euler = (0, 0, .08)
    bl.bg(.50, .52, .70, .30, 'sky'); bl.light('SUN', (0, 0, 0), (1.0, .74, .44), 9.0, look=(-.80, -.46, -.345), angle=.012, group='sun'); bl.light('SUN', (0, 0, 0), (1.0, .72, .50), .7, look=(-.3, -.3, -.9), angle=1.6, group='sky'); bl.camera((-.55, 3.2, 1.86), (1.6, 43.2, 4.7), fov=43); return sc
# ---------------------------------------------------------------- S19 七喷口点火特写
def S19(w, spp):
    import warship as WS
    sc = scene(w, spp, ['amb', 'win'] + [f'e{i}' for i in range(7)], 4); A = WS.warship(name='hero', split=True, litk=12.); [setattr(o, 'lightgroup', 'win') for o in A['parts'] if hasattr(o, 'lightgroup')]; P = []
    bpy.context.view_layer.update()
    for i, e in enumerate(A['eng']):
        c = np.array([tuple(e.matrix_world @ v.co) for v in e.data.vertices]); m = c.mean(0); m[0] = c[:, 0].min(); P.append([*m, np.hypot(*(c[:, 1:] - m[1:]).T).max()]); e.color = (1, 0, 0, 1); e.lightgroup = f'e{i}'; bl.light('POINT', m + [-1.1, 0, 0], (1.0, .56, .22), 90, .30, group=f'e{i}')
    n = NT_('noz'); q = n('Sep', {0: n('Coord').outputs['Object']}); a = n.math('ARCTAN2', q.outputs[1], q.outputs[2]); rib = n.math('ABSOLUTE', n.math('SINE', n.math('MULTIPLY', a, 44.))); ring = n.math('GREATER_THAN', n.math('SINE', n.math('MULTIPLY', q.outputs[0], 21.)), .93); w1 = n('Noise', {'Vector': n('Coord').outputs['Object'], 'Scale': 5., 'Detail': 6.}); u = n.math('ADD', n.math('MULTIPLY', q.outputs[0], -.62), n.math('MULTIPLY', w1.outputs[0], .18)); nm = n.out(n('Principled', {'Base Color': n.ramp(u, [(.25, (.030, .026, .024)), (.55, (.10, .058, .032)), (.80, (.085, .060, .085)), (.95, (.035, .055, .095)), (1.0, (.05, .05, .055))]), 'Metallic': .95, 'Roughness': n.rng(w1.outputs[0], .3, .7, .26, .46), 'Normal': n('Bump', {'Height': n.math('ADD', rib, n.math('MULTIPLY', ring, 1.6)), 'Strength': .9, 'Distance': .012})}))
    for i in range(7): a = i * np.pi / 3; y, z = (0, 0) if i == 6 else (1.32 * np.cos(a), 1.12 * np.sin(a)); v, f = lathe([(-.02, .318), (-.35, .360), (-.70, .465), (-1.0, .582), (-1.02, .60), (-1.06, .60), (-1.08, .607), (-1.5, .682), (-1.535, .684), (-1.55, .660), (-1.54, .600), (-1.25, .535), (-1.0, .468), (-.7, .36), (-.42, .245)], 132); o = mesh(f'nz{i}', v, f, nm, True); o.location = (-11.9, y, z)
    P = np.array(P); print('eng', P.round(2).tolist()); bl.bg(.10, .16, .34, .05, 'amb'); bl.light('SUN', (0, 0, 0), (.80, .90, 1.0), 4.5, look=(.42, .62, -.66), angle=.010, group='amb'); bl.light('SUN', (0, 0, 0), (.42, .60, 1.0), .35, look=(.6, -.5, .6), angle=1.4, group='amb')
    cam = bl.camera((-21.5, -5.6, -2.3), (-10.2, .5, .35), fov=41); bpy.context.view_layer.update(); q = np.concatenate([P[:, :3], P[:, :3] - [6., 0, 0], P[:, :3] + np.c_[np.zeros((7, 2)), P[:, 3]]]); uv, z = bl.project(cam, q); np.save(OUT[:-4] + '_eng.npy', np.c_[uv, z]); return sc
# ---------------------------------------------------------------- S20 满城尽带黄金甲
def S20(w, spp):
    sc = scene(w, spp, ['sun', 'sky', 'lamp', 'win', 'one'], 3); r = np.random.default_rng(20); M = armor.mats(16.); me = [armor.soldier(s, .75).build(f'so{s}', M, True, obj=False) for s in range(3)]; n = 0; LP = []
    for j in range(92):
        y = 1.2 + j * 1.75; hw = 2.2 + .40 * (y + 9)
        for i in range(int(hw / 1.25) + 1):
            for sd in (-1, 1):
                x = sd * (2.3 + i * 1.25) + r.normal(0, .03); a = r.normal(0, .03); o = bl.inst(f's{n}', me[r.integers(3)], (x, y + r.normal(0, .03), 0), (0, 0, a), r.uniform(.98, 1.03)); o.lightgroup = 'lamp'; n += 1
                if y < 26 and abs(x) < 3 + .36 * (y + 9): LP.append((x - .36, y + .10))
    [bl.light('POINT', (x, y, 2.5), AMB, 26, .05, group='lamp') for x, y in LP]; ice_floor(); print('soldiers', n, 'lights', len(LP))
    T = [mesh(f'tw{i}', *tower(i), win_mat(f'wm{i}', (.40, .28, .46, .22)[i % 4], 3.), True, obj=False) for i in range(6)]
    for i in range(150):
        rr = 26 * math.sqrt(i + 5); a = i * GA; p = np.array([rr * math.cos(a) * 1.5, 330 + rr * math.sin(a) * .8, 0])
        if p[1] < 205 or abs(p[0]) < 26 and p[1] < 330: continue
        h = 50 * r.uniform(.5, 1.15) * math.exp(-abs(p[0]) / 420); o = bl.inst(f'b{i}', T[r.integers(6)], p - [0, 0, 1], (r.normal(0, .03), 0, math.atan2(p[1] - 330, p[0]) - math.pi / 2), (h * 1.05, h * 1.05, h)); o.lightgroup = 'win'
    A = props.ark(snow=0., windows=1, litk=7., wintex=.6, detail=.7); [setattr(o, 'lightgroup', 'win') for o in A['win']]; RR = rot('y', -math.pi / 2); props.place(A['root'], (0, 300, -4.), RR, 3.6); v, f = lathe([(-1.0, 0), (-.8, .7), (0, 1.0), (.8, .7), (1.0, 0)], 16); t = mesh('tip', v, f, lit('tipm', 500.)); t.location = (0, 300, 15.8 * 3.6 - 4); t.lightgroup = 'one'
    bl.bg(.42, .40, .60, .10, 'sky'); bl.light('SUN', (0, 0, 0), (1.0, .66, .32), 11., look=(-.035, -.985, -.125), angle=.012, group='sun'); bl.light('SUN', (0, 0, 0), (.50, .60, 1.0), .22, look=(.3, .6, -.7), angle=1.2, group='sky'); bl.camera((.35, -8.8, 3.55), (.25, 60, 6.9), fov=42); return sc
# ---------------------------------------------------------------- S21 面罩里的那朵菊
def flower_tex(d, N=1400):
    """舰队阵形从正下方看的样子，按四圈花瓣分四张图"""
    import s22_fleet as S, cv2
    q = S.FP[:, 1:] - S.FP[:, 1:].mean(0); rr = np.hypot(*q.T); R = rr.max() * 1.10; ed = np.quantile(rr, [0, .16, .40, .68, 1.0]); out = []
    for k in range(4):
        im = np.zeros((N, N, 3), np.float32); s = (rr >= ed[k]) & ((rr < ed[k + 1]) | (k == 3)); a = np.zeros((N, N), np.float32)
        for y, z in q[s]: cv2.circle(a, (int((y / R * .5 + .5) * N), int((.5 - z / R * .5) * N)), 5, 1., -1, cv2.LINE_AA)
        b = a * 26 + cv2.GaussianBlur(a, (0, 0), 7) * 14 + cv2.GaussianBlur(a, (0, 0), 26) * 9; im[:] = b[..., None] * np.array([1.0, .60, .24], np.float32); f = f'{d}/refl{k}.hdr'; cv2.imwrite(f, im[..., ::-1]); out.append(f)
    return out
def S21(w, spp):
    sc = scene(w, spp, ['amb', 'key', 'rim', 'bokeh', 'r0', 'r1', 'r2', 'r3'], 5); r = np.random.default_rng(21); M = armor.mats(18.); hero = armor.soldier(1, 3.0, up=.25).build('hero', M, True, obj=False); me = armor.soldier(2, .8).build('bk', M, True, obj=False); o = bl.inst('h', hero, (0, 0, 0), (0, 0, math.pi - .16)); o.lightgroup = 'key'
    for j in range(1, 12):
        for i in range(-14, 15):
            if abs(i * 1.05) > 1.0 + j * .62: continue
            o = bl.inst(f'b{j}_{i}', me, (i * 1.05 + r.normal(0, .03), j * 1.7, 0), (0, 0, math.pi + r.normal(0, .04))); o.lightgroup = 'bokeh'
            if j < 5: bl.light('POINT', (i * 1.05 + .36, j * 1.7 - .10, 2.5), AMB, 30, .05, group='bokeh')
    ice_floor(); T = flower_tex(os.path.dirname(OUT) or '.'); c = np.array([0.5, -9.0, 7.4]); f = np.array([0, 0, 1.8]) - c; f /= np.linalg.norm(f); u = np.cross(f, [0, 0, 1]); u /= np.linalg.norm(u); v = np.cross(u, f); H = 9.5
    for k, tx in enumerate(T):
        n = NT_(f'rf{k}'); im = bpy.data.images.load(tx); im.colorspace_settings.name = 'Non-Color'; uv = n('Coord').outputs['UV']; t = n('Img', {0: uv}, extension='CLIP'); t.image = im; mt = n.out(n('AddS', {0: n('Emission', {0: t.outputs[0], 1: 1.6}), 1: n('ShaderNodeBsdfTransparent')})); p = c + f * .02 * k; q = mesh(f'ref{k}', np.array([p - u * H - v * H, p + u * H - v * H, p + u * H + v * H, p - u * H + v * H]), np.array([[0, 1, 2, 3]]), mt, False); l = q.data.uv_layers.new(name='UV'); l.data.foreach_set('uv', np.array([0, 0, 1, 0, 1, 1, 0, 1], np.float32)); q.visible_camera = False; q.lightgroup = f'r{k}'
    bl.bg(.25, .42, .80, .05, 'amb'); bl.light('AREA', (-1.5, -2.1, 3.3), (1.0, .70, .40), 62, .55, look=(0, 0, 1.78), group='key', size_y=.9); bl.light('AREA', (1.7, 1.2, 2.7), (.55, .74, 1.0), 95, .5, look=(0, 0, 1.8), group='rim', size_y=1.1); bl.light('AREA', (-1.5, 1.3, 2.3), (1.0, .55, .20), 46, .5, look=(0, 0, 1.8), group='rim', size_y=1.1)
    bl.camera((-.16, -1.62, 1.725), (.035, 0, 1.812 if 'VERT' not in os.environ else 1.885), fov=27 if 'VERT' not in os.environ else 24.6, focus=(0, -.15, 1.80), fstop=2.2); return sc          # VERT：竖版，视角按高度算
if __name__ == '__main__':
    name, out, w, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); OUT = out; r = globals()[name](w, spp)
    if name in ('SD', 'S14', 'S15', 'S16', 'S17', 'S18', 'S19', 'S20', 'S21'): print(name, round(bl.render(out), 1), 's', flush=True)
