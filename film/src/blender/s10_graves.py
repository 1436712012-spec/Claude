"""镜头 10/12：墓地。墓碑是从船壳上切下来的花瓣形装甲，每块前面一盏还没点亮的小灯。灯按远近分 14 组输出，后期让光像潮水一样漫过山坡。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props, math; from props import *
NG = 14
def stone(seed):
    """一块碑：花瓣形厚钢板，边缘有切割痕，正面一道刻痕"""
    r = np.random.default_rng(seed); h = r.uniform(1.05, 1.55); w = r.uniform(.21, .27); s = np.linspace(0, 1, 22); prof = w * (.72 + .28 * np.sin(np.pi * np.minimum(s * .9, 1))) * np.sqrt(np.clip(1 - np.clip((s - .62) / .38, 0, 1) ** 2.2, 0, 1)); prof[-1] = .004; c = np.linspace(-1, 1, 9); t = .026; V = []
    for sd in (-1, 1): X = prof[:, None] * c; V.append(np.stack([X + .010 * r.normal(0, 1, X.shape) * (np.abs(c) > .99), sd * t + .035 * c ** 2 * np.ones_like(X), np.repeat((s * h)[:, None], 9, 1)], -1))
    v = np.concatenate([q.reshape(-1, 3) for q in V]); n = 22 * 9; f = grid_faces(2, 22, 9); i = np.arange(21); L = np.stack([i * 9, (i + 1) * 9, n + (i + 1) * 9, n + i * 9], -1); R = L + 8; b = np.arange(8); T = np.stack([21 * 9 + b, 21 * 9 + b + 1, n + 21 * 9 + b + 1, n + 21 * 9 + b], -1); return v, np.concatenate([f, L, R, T])
def build(w, spp, two=False):
    h = round(w * 804 / 1920); sc = bl.reset(spp=spp, w=w, h=h, bounces=3, thr=.015, denoise=False); sc.render.film_transparent = True; bl.aux(); bpy.context.view_layer.use_pass_z = True; bl.groups('sky', 'star', 'one', *[f'g{i}' for i in range(NG)])
    def hf(x, y): hill = 15.5 * np.clip((y - 6) / 78, 0, 1.6) ** 1.25 - 9 * np.clip((y - 84) / 60, 0, 1) ** 1.5; return hill * (1 + .10 * noise2(x * .03, y * .03, 2, 3)) + .9 * noise2(x * .05, y * .06, 3, 4) * np.clip(y / 25, .15, 1) + .10 * noise2(x * .5, y * .8, 5, 5) + .015 * noise2(x * 3, y * 5, 6, 4)
    terrain('hill', hf, -75, 75, -2, 150, 1000, 1100, snow_mat('snow', scale=1.6), 1.7); r = np.random.default_rng(10); mt = hull_mat('steel', (.16, .165, .17), snow=.50, scale=5., rough=.5, metal=.7, rust=.45, bump=.03); ST = [mesh(f'st{i}', *stone(i), mt, False, obj=False) for i in range(9)]; GV = [];  [bpy.data.meshes[m.name].polygons.foreach_set('use_smooth', np.zeros(len(m.polygons), bool)) for m in ST]
    J = Join(); R = rot('y', -np.pi / 2); v, f = lathe([(0, 0), (0, .060), (.025, .060), (.03, .045), (.13, .045), (.14, .055), (.165, .03), (.18, 0)], 14); J.add(v @ R.T, f); lm = J.build('lampbody', [pbr('lb', (.05, .05, .05), .45, .8)], True, obj=False); v, f = lathe([(.035, .046), (.125, .046)], 14); glass = []
    P = []
    for row in range(46):
        y = 4.4 + row * 1.72 * (1 + row * .004); n = int(np.clip(6 + row * .95, 6, 38)); sp = 1.95 + .012 * row
        for i in range(n):
            x = (i - (n - 1) / 2) * sp + .55 * (row % 2) * sp + r.normal(0, .07); 
            if abs(x) < .95 + .010 * row or r.random() < .05: continue                                    # 中间留一条路
            P.append((x + .05 * y * math.sin(y * .06), y + r.normal(0, .06)))
    P = np.array(P); z = hf(P[:, 0], P[:, 1]); d = np.hypot(P[:, 0] * .8, P[:, 1]); q = (np.argsort(np.argsort(d ** .55 + r.normal(0, .10, len(d)))) / len(d) * NG).astype(int); print('graves', len(P))
    for i, (x, y) in enumerate(P): bl.inst(f's{i}', ST[r.integers(9)], (x, y, z[i] - .10), (r.normal(-.05, .05), r.normal(0, .045), r.normal(0, .08)), r.uniform(.9, 1.1)); bl.inst(f'l{i}', lm, (x + r.uniform(-.16, .16), y - .42, hf(np.array([x]), np.array([y - .42]))[0] - .01), (0, 0, 0), 1.15)
    LP = [(o.location[0], o.location[1], o.location[2]) for o in bpy.data.objects if o.name.startswith('l') and o.name[1:].isdigit()]
    for g in range(NG):
        J = Join(); idx = np.where(q == g)[0]
        for k in idx: J.add(v @ R.T, f, LP[k], scale=1.15)
        o = J.build(f'glow{g}', [lit(f'gm{g}', 75.)], True); o.lightgroup = f'g{g}'
        near = [k for k in idx if d[k] < 34]                                                              # 近处用真正的点光，远处靠发光面自身
        for k in near: a, b, c = LP[k]; bl.light('POINT', (a, b - .05, c + .10), AMB, 2.1, .05, group=f'g{g}')
        far = [k for k in idx if d[k] >= 34]
        for k in far[::3]: a, b, c = LP[k]; bl.light('POINT', (a, b - .1, c + .16), AMB, 5.5, .12, group=f'g{g}')
    # 山脊上：坠毁方舟的花苞船首，以及顶端唯一的灯
    A = props.ark(snow=.6, windows=1, litk=0., wintex=0., detail=.5); [setattr(o, 'hide_render', True) for o in A['win']]; RR = rot('z', math.radians(150)) @ rot('y', -math.radians(38)); C = np.array([26., 128., 14.0]); props.place(A['root'], C, RR, 1.7); tip = C + RR @ np.array([15.8, 0, .1]) * 1.7; v2, f2 = lathe([(-.3, 0), (-.25, .2), (0, .3), (.25, .2), (.3, 0)], 16); t = mesh('tip', v2, f2, lit('tipm', 420.)); t.location = tip; t.lightgroup = 'one'; bl.light('POINT', tip, AMB, 5200., .3, group='one')
    dark = pbr('coat', (.035, .04, .05), .9); dk2 = pbr('boot', (.02, .02, .022), .7); py = 9.2; o, _ = person('kid', [dark, dk2], 1.30, child=True, pack=False); o.location = (.05 + .05 * py * math.sin(py * .06), py, hf(np.array([0.]), np.array([py]))[0] - .02); o.rotation_euler = (0, 0, .15)
    bl.bg(.30, .46, .85, .050, 'sky'); bl.light('SUN', (0, 0, 0), (.62, .76, 1.0), .15, look=(.62, .45, -.62), angle=.40, group='sky'); bl.light('SUN', (0, 0, 0), (.78, .87, 1.0), .75, look=(.90, .25, -.20), angle=.02, group='star'); cam = bl.camera((-.55, 0., 1.72), (1.6, 40, 5.1), fov=46)
    if not two: return sc
    # 两组灯：base=天光+恒星+远处唯一的灯；lamps=全部墓灯
    for l in [q for q in bpy.context.view_layer.lightgroups]: bpy.context.view_layer.lightgroups.remove(l)
    bl.groups('base', 'lamps'); sc.world.lightgroup = 'base'
    for q in bpy.data.objects:
        if q.type in ('MESH', 'LIGHT') and q.lightgroup: q.lightgroup = 'lamps' if q.lightgroup[0] == 'g' else 'base'
    return sc, cam, o, hf, LP
if __name__ == '__main__': build(int(sys.argv[2]), int(sys.argv[3])); print(round(bl.render(sys.argv[1]), 1), 's', flush=True)
