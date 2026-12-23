"""人联战列舰：一枚收紧的花苞。层叠瓣甲、背腹炮塔、侧舷炮列、舰腹金菊、尾部七喷口。船长 30 单位，船首朝 +X。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props, math, mum; from props import *
YS, ZS = 1.22, .84                                                              # 横截面压扁
def rad(x): return np.interp(x, [-12, -11.6, -10.2, -9.0, -7.5, -4, 0, 4, 8, 11, 13, 14.4, 15.1], [1.75, 2.15, 2.35, 2.15, 1.75, 1.95, 2.20, 2.15, 1.80, 1.25, .72, .30, .05])
def turret(J, p, up, s=1.0, m=0):
    """三联装炮塔；up=+1 背部 / -1 腹部"""
    b, bf = box(); v, f = lathe([(0, 0), (0, .62), (.14, .66), (.34, .60), (.46, .42), (.50, 0)], 26); R = rot('y', -np.pi / 2 if up > 0 else np.pi / 2); J.add(v * s @ R.T, f, p, m=m); q = np.array(p, float); J.add(b * [.95, .62, .30] * s, bf, q + [.18 * s, 0, .30 * up * s], m=m)
    for k in (-1, 0, 1): v, f = lathe([(0, .075), (1.1, .062), (1.12, .085), (1.36, .085), (1.40, .055), (1.42, 0)], 12); J.add(v * s, f, q + [.55 * s, .17 * k * s, .32 * up * s], rot('y', -.05 * up), m=1)
def emblem(name, R, gold, dark, parent):
    """金菊圆章：深色圆盘上四层叠压的浮雕花瓣，花心朝 +Z"""
    J = Join(); Ry = rot('y', -np.pi / 2); v, f = lathe([(-.30, 0), (-.30, 1.0), (.0, 1.06), (.05, 1.06), (.08, 1.02), (.08, .97), (.02, .95), (.02, 0)], 72); J.add(v @ Ry.T * R * [1, 1, 1], f, m=1); u = np.linspace(0, 1, 16); c = np.linspace(-1, 1, 7)
    for (r0, r1, m, w, z) in ((.42, .93, 21, .115, .03), (.28, .72, 13, .135, .07), (.15, .50, 13, .100, .11), (.05, .30, 8, .085, .15)):
        for i in range(m):
            th = (i + .37 * m) * 2 * np.pi / m; hw = w * np.sin(np.pi * np.clip(u, .015, .995) ** .72) ** .55; x = (r0 + (r1 - r0) * u)[:, None] * np.ones((1, 7)); y = hw[:, None] * c; zz = z + .055 * (1 - c ** 2) * (hw / w)[:, None] + .035 * u[:, None] ** 2 - .02 * (c == 0); q = np.stack([x * np.cos(th) - y * np.sin(th), x * np.sin(th) + y * np.cos(th), zz * np.ones_like(x)], -1); J.add(q.reshape(-1, 3) * R, grid_faces(1, 16, 7))
    return J.build(name, [gold, dark], True, parent=parent)
def engine_mat(name='shipE'):
    """喷口：亮度由 object.color 的 R 控制，未点火时是暗铁色"""
    n = NT_(name); c = n('ShaderNodeObjectInfo').outputs['Color']; s = n('ShaderNodeSeparateColor', {0: c}); lw = n('Layer', {0: .45}).outputs['Facing']; e = n('Emission', {0: n.ramp(lw, [(0, (1.0, .84, .58)), (.5, (1.0, .58, .22)), (1, (1.0, .30, .06))]), 1: n.math('MULTIPLY', n.ramp(lw, [(0, 1.), (1, .35)]), n.math('MULTIPLY', s.outputs[0], 60.))}); return n.out(n('AddS', {0: e, 1: n('Principled', {'Base Color': (.03, .028, .026), 'Roughness': .5, 'Metallic': .8})}))
def warship(detail=1.0, name='ws', litk=10., wintex=1.0, seed=2, gold_emblem=True, split=False):
    r = np.random.default_rng(seed); root = bpy.data.objects.new(name, None); bl.link(root); H = hull_mat(name + 'H', (.20, .205, .215), scale=1.4, win=litk * .22 * wintex, rust=.07, metal=.65, rough=.42); PM = hull_mat(name + 'P', (.30, .295, .285), scale=.75, rough=.34, metal=.8, rust=.06, bump=.06); D = hull_mat(name + 'D', (.06, .064, .07), scale=2.4, rough=.5, metal=.6, win=litk * .22 * wintex); G = pbr(name + 'G', (.92, .58, .17), .22, 1.0); RD = hull_mat(name + 'R', (.105, .009, .008), scale=1.2, rough=.42, metal=.4, rust=.10)
    SQ = np.array([1, YS, ZS]); J = Join(); x = np.concatenate([np.linspace(-12, -7, 26), np.linspace(-6.8, 15.1, 60)]); v, f = lathe([(a, float(rad(a)) * .94) for a in x] , 84); J.add(v * SQ, f)
    # 瓣甲：六层，向船首收紧；每层一圈，隔层错位
    P = []; S, C = 24, 9; cols = []
    for L, (x0, x1, m, off) in enumerate([(5.2, 15.0, 5, .03), (3.6, 13.9, 8, .10), (1.4, 11.6, 10, .17), (-1.0, 9.0, 11, .23), (-3.2, 6.0, 12, .28), (-5.2, 3.0, 12, .32), (-6.9, -.2, 12, .33)]):
        s = 1 - (1 - np.linspace(0, 1, S)) ** 1.7; c = np.linspace(-1, 1, C)
        for i in range(m):
            a0 = (i + .5 * (L % 2) + .07 * L) * 2 * np.pi / m; xx = x0 + (x1 - x0) * s; w = np.pi / m * .96 * np.sqrt(np.clip(1 - np.clip((s - .50) / .50, 0, 1) ** 2.2, 0, 1)); a = a0 + w[:, None] * c[None]; rr = rad(np.minimum(xx, 14.6))[:, None] * np.ones((1, C)) + off + .05 * (1 - c[None] ** 2) + .10 * s[:, None] ** 6 - .05 * (np.abs(c)[None] > .9)
            P.append(np.stack([np.repeat(xx[:, None], C, 1), rr * np.cos(a) * YS, rr * np.sin(a) * ZS], -1)); cols.append(L)
    P = np.array(P); o = mesh(name + 'petals', P.reshape(-1, 3), grid_faces(len(P), S, C), PM, True, parent=root); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = .07; md.offset = -1; o.data.materials.append(RD); mi = np.repeat([(1 if (L == 3) else 0) for L in cols], (S - 1) * (C - 1)); o.data.polygons.foreach_set('material_index', mi.astype(np.int32)); parts = [o]
    ridge, ed = [], []
    for q in P:
        mid = q[:, C // 2]; nn = mid * [0, 1 / YS ** 2, 1 / ZS ** 2]; nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; t = np.cross(nn, [1, 0, 0]); w = .042 * (1 - np.linspace(0, 1, S) ** 4)[:, None]; ridge.append(np.stack([mid - t * w * 1.6 - nn * .02, mid - t * w + nn * .05, mid + t * w + nn * .05, mid + t * w * 1.6 - nn * .02], 1))
        for sd in (0, C - 1): e = q[:, sd]; i2 = q[:, 1 if sd == 0 else C - 2]; d = i2 - e; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; n2 = e * [0, 1 / YS ** 2, 1 / ZS ** 2]; n2 /= np.linalg.norm(n2, axis=1, keepdims=True) + 1e-9; ed.append(np.stack([e - d * .012 - n2 * .05, e - d * .012 + n2 * .03, e + d * .035 + n2 * .03, e + d * .04 - n2 * .02], 1))
    parts += [mesh(name + 'ridge', np.array(ridge + ed).reshape(-1, 3), grid_faces(len(ridge + ed), S, 4), G, False, parent=root)]
    v, f = lathe([(-12.0, 0), (-12.0, 1.62), (-11.9, 1.66)], 60); J.add(v * SQ, f, m=1); b, bf = box()
    for k in range(12): a = k * np.pi / 6 + np.pi / 12; J.add(b * [.24, .34, .20], bf, (-12.05, 1.55 * np.cos(a) * YS, 1.55 * np.sin(a) * ZS), rot('x', a))
    for a, rr, w in ((-7.4, 2.12, .30), (-8.6, 2.42, .26), (-9.6, 2.56, .24)): v, f = lathe([(a - w, 1.4), (a - w, rr - .10), (a - w * .8, rr), (a + w * .8, rr), (a + w, rr - .10), (a + w, 1.4)], 90); J.add(v * SQ, f)
    for i in range(7): a = i * np.pi / 3; y, z = (0, 0) if i == 6 else (1.32 * np.cos(a), 1.12 * np.sin(a)); v, f = lathe([(0, .30), (-.35, .34), (-1.0, .56), (-1.5, .66), (-1.52, .60), (-.4, .26)], 28); J.add(v, f, (-11.9, y, z), m=1)
    for up in (1, -1):                                                       # 背腹龙骨 + 炮塔
        J.add(b * [15.0, .62, .34], bf, (-1.4, 0, up * (2.22 * ZS)), m=0); J.add(b * [9.0, .34, .30], bf, (-2.4, 0, up * (2.44 * ZS)), m=1)
        for xx in (4.6, 1.0) if up > 0 else (6.2, 3.4): turret(J, (xx, 0, up * (float(rad(xx)) + .34) * ZS), up, .92)
        for xx in (-6.6,): turret(J, (xx, 0, up * (float(rad(xx)) + .48) * ZS), up, .80)
    J.add(b * [2.6, .95, .85], bf, (-3.9, 0, 2.55), m=0); J.add(b * [1.7, .62, .60], bf, (-3.9, 0, 3.15), m=0); J.add(b * [.5, 1.9, .16], bf, (-3.3, 0, 3.42), m=1); J.add(b * [.05, .05, 1.5], bf, (-4.4, .2, 4.0), m=1); J.add(b * [.05, .05, 1.1], bf, (-4.5, -.25, 3.9), m=1)          # 舰桥
    for sd in (-1, 1):                                                       # 侧舷炮列
        for k in range(14): xx = -6.2 + k * .82; y = sd * (float(rad(xx)) + .36) * YS * .985; J.add(b * [.34, .30, .24], bf, (xx, y, .0), m=1); v, f = lathe([(0, .06), (.75, .05), (.76, .07), (.92, .07), (.93, 0)], 9); J.add(v, f, (xx, y + sd * .05, 0), rot('z', sd * (np.pi / 2 - .35)), m=1)
    n = int(2600 * detail); xs = np.concatenate([r.uniform(-11.4, -7.2, n // 2), r.uniform(-7.2, 3, n // 2)]); az = r.uniform(0, 6.283, len(xs)); az = np.where(r.random(len(xs)) < .6, np.round(az / (np.pi / 20)) * np.pi / 20, az)
    for a, q in zip(xs, az):
        if a > -7.2: q = (0.5 * np.pi if r.random() < .5 else 1.5 * np.pi) + r.normal(0, .16)
        rr = float(rad(a)) + (.02 if a < -7.2 else .30); d = np.minimum([r.lognormal(-2.0, .6), r.lognormal(-2.5, .5), r.lognormal(-2.8, .55)], [.8, .32, .28]); J.add(b * d, bf, (a, (rr + d[2] * .3) * np.cos(q) * YS, (rr + d[2] * .3) * np.sin(q) * ZS), rot('x', q - np.pi / 2), m=int(r.random() < .5))
    o = J.build(name + 'body', [H, D], parent=root); parts.append(o)
    s = np.linspace(0, 1, 20); c = np.linspace(-1, 1, 5); F = []              # 尾部萼片
    for i in range(6): a = i * np.pi / 3 + np.pi / 6; w = .80 * np.sin(np.pi * np.clip(s, .02, 1) ** .7) ** .6; xx = -8.8 - 3.4 * s ** 1.1; rr = 1.9 + 2.0 * s - .5 * s ** 3; q = np.stack([np.repeat(xx[:, None], 5, 1), (rr[:, None] * np.cos(a) - np.sin(a) * w[:, None] * c) * YS, (rr[:, None] * np.sin(a) + np.cos(a) * w[:, None] * c) * ZS], -1); F.append(q)
    o = mesh(name + 'fins', np.array(F).reshape(-1, 3), grid_faces(6, 20, 5), PM, True, parent=root); md = o.modifiers.new('s', 'SOLIDIFY'); md.thickness = .07; parts.append(o)
    W = []
    for xx, m, hx, ha in ((-7.35, 120, .045, .028), (-8.55, 150, .05, .03), (-8.75, 150, .03, .03), (-9.6, 150, .05, .03), (-9.8, 150, .03, .03)):
        for i in range(m):
            if r.random() < .30: continue
            a = i * 2 * np.pi / m; rr = {-7.35: 2.125, -8.55: 2.425, -8.75: 2.425, -9.6: 2.565, -9.8: 2.565}[xx]; q = np.array([[xx - hx, a - ha / rr], [xx + hx, a - ha / rr], [xx + hx, a + ha / rr], [xx - hx, a + ha / rr]]); W.append(np.stack([q[:, 0], (rr + .008) * np.cos(q[:, 1]) * YS, (rr + .008) * np.sin(q[:, 1]) * ZS], -1))
    for q in P[13:]:                                                         # 瓣缝里的灯
        for i in range(3, 17):
            if r.random() < .62: continue
            p = q[i, 1 if r.random() < .5 else -2]; nn = p * [0, 1 / YS ** 2, 1 / ZS ** 2]; nn /= np.linalg.norm(nn); u = np.cross(nn, [1, 0, 0]) * .013; t = np.array([.026, 0, 0]); W.append(np.stack([p - t - u, p + t - u, p + t + u, p - t + u]) + nn * .012)
    for k in range(60): a = r.uniform(-.8, .8); W.append(np.array([[-3.9 + 1.31 * np.sign(a), 0, 0]] * 4) * 0 + np.array([[-5.15 + .042 * k, .478 * (1 if k % 2 else -1), 2.45 + .16 * (k % 4)]] * 4) + np.array([[-.012, 0, -.02], [.012, 0, -.02], [.012, 0, .02], [-.012, 0, .02]]))
    W = np.array(W); parts.append(mesh(name + 'win', W.reshape(-1, 3), np.arange(len(W) * 4).reshape(-1, 4), lit(name + 'lit', litk), False, parent=root)); J = Join()
    for i in range(7): a = i * np.pi / 3; y, z = (0, 0) if i == 6 else (1.32 * np.cos(a), 1.12 * np.sin(a)); v, f = lathe([(-.55, 0), (-.62, .20), (-.72, .36), (-.80, .43)], 24); J.add(v, f, (-11.9, y, z))
    em = bpy.data.materials.get('shipE') or engine_mat()
    if split: E = [mesh(f'{name}eng{i}', J.v[i], J.f[i] - J.f[i].min(), em, True, parent=root) for i in range(7)]; parts += E
    else: E = J.build(name + 'eng', [em], True, parent=root); parts.append(E)
    if gold_emblem:
        for sd in (-1, 1): e = emblem(f'{name}em{sd}', 1.05, G, D, root); e.location = (-5.55, sd * (float(rad(-5.5)) + .44) * YS * .95, .92); e.rotation_euler = (-sd * (math.pi / 2 - .42), 0, 0); parts.append(e)
        e = emblem(f'{name}emb', 1.70, G, D, root); e.location = (-1.6, 0, -(2.62 * ZS + .20)); e.rotation_euler = (math.pi, 0, 0); parts.append(e)
    return dict(root=root, parts=parts, eng=E)
def join_parts(W, name='fleetship'):
    """合成单一网格（舰队实例用）"""
    dg = bpy.context.evaluated_depsgraph_get(); J = Join(); mats = []
    import bmesh
    bm = bmesh.new(); 
    for o in W['parts']:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); off = len(mats); mats += list(me.materials); me.transform(o.matrix_world); idx = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', idx); me.polygons.foreach_set('material_index', idx + off); bm.from_mesh(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); [me.materials.append(m) for m in mats]; return me
if __name__ == '__main__':
    out = sys.argv[1]; sc = bl.reset(spp=20, w=960, h=402, bounces=3, thr=.03); W = warship(); W['eng'].color = (1, 0, 0, 1); bl.bg(.10, .16, .34, .10); bl.light('SUN', (0, 0, 0), (.80, .90, 1.0), 9., look=(-.5, .75, -.45), angle=.02); bl.light('SUN', (0, 0, 0), (1.0, .55, .25), 2.6, look=(.5, -.4, .9), angle=.6)
    for i, (p, t, fv) in enumerate((((-26, -7, -4), (-8, 0, 0), 34), ((-14, -1.5, -10.), (0.5, 0, 0), 62))): c = bl.camera(p, t, fov=fv); print(i, round(bl.render(f'{out}/ws{i}.exr'), 1), flush=True); bpy.data.objects.remove(c)
