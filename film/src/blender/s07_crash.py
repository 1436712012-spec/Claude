"""镜头 07/08：秋菊号坠落地。分灯输出：sky 天光, star 恒星斜光, w0..w5 舷窗六波, lan 提灯, tip 船首唯一的灯。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props, math; from props import *
def build(view, w=1920, spp=64):
    h = round(w * 804 / 1920); sc = bl.reset(spp=spp, w=w, h=h, bounces=3, thr=.015, denoise=False); sc.render.film_transparent = True; bl.aux(); bpy.context.view_layer.use_pass_z = True; G = ['sky', 'star', 'lan', 'tip'] + [f'w{i}' for i in range(6)]; bl.groups(*G)
    U = 1 / 27.                                                             # 1 单位 = 27 米（船长 800 米）
    R = bl.rot('z', math.radians(162)) @ bl.rot('y', -math.radians(31)) @ bl.rot('x', .4); C0 = np.array([9.0, 62., 3.2])
    axis = R @ np.array([1, 0, 0]); stern = C0 - axis * 9
    def hf(x, y):
        d = np.hypot((x - stern[0]) / 1.5, (y - stern[1])); f = 1.1 * noise2(x * .035, y * .05, 3, 4) + .30 * noise2(x * .16, y * .30, 5, 5) + .035 * noise2(x * 1.1, y * 2.4, 7, 5); f = f * np.clip(y / 14, .10, 1); m = 5.2 * np.exp(-(d / 7.5) ** 2) * (1 + .35 * noise2(x * .5, y * .5, 9, 5)); far = np.clip((y - 95) / 90, 0, 1) ** 1.6 * 34 * np.clip(noise2(x * .022 + 4, y * .022, 21, 7, .52, True) - .30, 0, 1); rd = .40 * np.exp(-((y - 3.1 - .25 * np.sin(x * .9)) / .75) ** 2) * (1 + .10 * noise2(x * 1.3, y * .8, 31, 4)) * (1 - .35 * np.exp(-((x - 1.0) / 1.1) ** 2)); return f + m + far - .35 + rd
    sn = snow_mat('snow', scale=1.0); g = terrain('ground', hf, -150, 150, 1.0, 230, 1100, 1100, sn, 1.9)
    a = props.ark(snow=.62, windows=6, litk=26., wintex=0., detail=1.2); props.place(a['root'], C0, R)
    for i, o in enumerate(a['win']): o.lightgroup = f'w{i}'
    r = np.random.default_rng(3); J = Join(); b, bf = box()                 # 残骸
    for i in range(420): q = stern + np.array([r.normal(4, 13), -abs(r.normal(0, 14)) - 2, 0]); s = min(r.lognormal(-1.7, .7), .75); s = min(s, .22 + max(0, q[1] - 25) * .02); z = hf(q[0:1], q[1:2])[0]; J.add(b * [s * r.uniform(.6, 2.4), s * r.uniform(.3, 1), s * r.uniform(.05, .4)], bf, (q[0], q[1], z + s * .10), bl.rot('z', r.uniform(0, 6.3)) @ bl.rot('x', r.normal(0, .8)) @ bl.rot('y', r.normal(0, .5)), m=int(r.random() < .5))
    J.build('debris', [props.hull_mat('db', (.12, .12, .13), snow=.7, scale=6.), props.hull_mat('db2', (.05, .05, .055), snow=.6, scale=9.)])
    # 船首唯一的灯
    tip = C0 + R @ np.array([15.75, 0, .15]); v, f = lathe([(-.12, 0), (-.1, .07), (0, .10), (.1, .07), (.12, 0)], 16); t = mesh('tip', v, f, lit('tipm', 260.)); t.location = tip; t.lightgroup = 'tip'; bl.light('POINT', tip, AMB, 260., .12, group='tip')
    # 一大一小两个人，孩子提灯
    nc = NT_('coat'); gc = nc('Coord').outputs['Object']; dark = nc.out(nc('Principled', {'Base Color': (.045, .05, .06), 'Roughness': .85, 'Normal': nc('Bump', {'Height': nc('Noise', {'Vector': nc('Map', {0: gc, 3: (1., 1., .45)}), 'Scale': 7., 'Detail': 6., 'Roughness': .62}), 'Strength': .9, 'Distance': .05})})); dk2 = pbr('boot', (.02, .02, .022), .7); P0 = np.array([-.78, 3.0]); z0 = hf(P0[None, 0], P0[None, 1])[0]; root = bpy.data.objects.new('ppl', None); bl.link(root); root.location = (*P0, z0 - .004); root.scale = (U * 1.25,) * 3; root.rotation_euler = (0, 0, -.12)
    hand = (.47, .06, .78); ad, _ = person('adult', [dark, dk2], 1.78, hold=('r', hand), parent=root); ch, lp = person('child', [dark, dk2], 1.16, child=True, lamp='r', hold=('l', (-.21, .06, .78)), pack=False, parent=root); ch.location = (.70, .02, 0)
    bpy.context.view_layer.update(); L = np.array(root.matrix_world) @ np.array([*(lp + [.70, .02, 0]), 1]); props.lantern('lan', L[:3], U * 1.25 * .95, .0085, 'lan', strength=230.)
    if os.environ.get('NOPPL'):                                             # 干净底版：人不进镜头，但灯光与影子照旧
        for o in bpy.data.objects:
            if o in root.children_recursive or o.name.startswith('lan') and o.type == 'MESH': o.visible_camera = False
    # 天光与恒星
    bl.bg(.30, .46, .85, .055, 'sky'); bl.light('SUN', (0, 0, 0), (.62, .76, 1.0), .16, look=(.62, .45, -.62), angle=.40, group='sky'); bl.light('SUN', (0, 0, 0), (.80, .88, 1.0), .75, look=(.93, -.12, -.17), angle=.02, group='star')
    if view == 'wide': bl.camera((0, 0, z0 + .115), (1.2, 30, z0 + 3.45), fov=44)
    else: bl.camera((-1.05, 2.16, z0 + .062), (4.1, 32.2, z0 + 1.58), fov=41)
    return sc
if __name__ == '__main__':
    out, view, w, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); build(view, w, spp); print(view, round(bl.render(out), 1), 's', flush=True)
