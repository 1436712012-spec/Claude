"""镜头 09 / 11：船首唯一的灯，与灯下长出的秋菊。单位 dm。view: lamp 灯特写 | bloom 花微距"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props, mum, math; from props import *; from test_mum import petal_mat
FP = np.array([-1.18, -.62, 0.])                                             # 花根位置
def leaf_mesh(L=1., seed=0):
    s = np.linspace(0, 1, 30); c = np.linspace(-1, 1, 9); lob = .34 * np.sin(np.pi * s ** .8) ** .7 * (1 + .42 * np.abs(np.sin(s * np.pi * 3.2)) - .25); C, S = np.meshgrid(c, s); w = lob[:, None]; x = S * L; y = C * w * L; z = L * (.16 * np.sin(S * 2.2) - .22 * S ** 2 + .16 * (np.abs(C) ** 1.4) * w * 2.4); return np.stack([x, y, z], -1).reshape(-1, 3), grid_faces(1, 30, 9)
class Plant:
    """茎、叶、花与霜；每帧由 op(开放度) 与 sway(风) 重算顶点"""
    def __init__(s, k=.62, h=1.05, frost=11000, leaf=1.):
        s.k, s.h = k, h; s.m = mum.Mum(n=440, seed=8, width=.056, wild=.24, length=(.20, 1.06)); s.m.inner = .50; s.ob = bl.mesh('mum', s.m.verts(1.), s.m.faces(), petal_mat('petalA', em=1.), attrs=s.m.attrs)
        n = NT_('green'); g = n('Noise', {'Scale': 7., 'Detail': 6.}); b = n.mix(g.outputs[0], (.028, .055, .016), (.10, .15, .045)); bpn = n('Bump', {'Height': n('Noise', {'Vector': n('Map', {0: n('Coord').outputs['Object'], 3: (1., 1., .22)}), 'Scale': 60., 'Detail': 5.}), 'Strength': .55, 'Distance': .01}); gm = n.out(n('MixS', {0: .35, 1: n('Principled', {'Base Color': b, 'Roughness': .55, 'Normal': bpn, 'Sheen Weight': .5}), 2: n('Translucent', {0: (.16, .24, .05)})})); s.gm = gm
        s.stem = None; r = np.random.default_rng(5); s.leaves = []
        for i, (z, a, L) in enumerate([(.22, 2.6, .62), (.40, -.6, .56), (.55, 4.2, .50), (.70, 1.2, .40), (.82, 3.1, .30), (.10, 5.2, .58)]): v, f = leaf_mesh(L * leaf); o = mesh(f'leaf{i}', v, f, gm); s.leaves.append((o, z, a))
        n = NT_('frost'); s.im = n.out(n('MixS', {0: .5, 1: n('Translucent', {0: (.90, .95, 1.)}), 2: n('Principled', {'Base Color': (.88, .94, 1.), 'Roughness': .10, 'Specular IOR Level': 1.})}))
        M, C = s.m.seg + 1, s.m.cross; N = frost; ip = r.integers(0, s.m.n, N); isg = np.minimum((r.random(N) ** .55 * M).astype(int), M - 1); edge = r.random(N) < .72; ic = np.where(edge, r.choice([0, C - 1], N), r.integers(0, C, N)); s.fi = ip * M * C + isg * C + ic; s.fd = r.normal(0, 1, (N, 3)); s.fj = r.normal(0, .004, (N, 3)); s.fl = r.lognormal(-4.45, .55, N); s.fr = s.fl * r.uniform(.10, .26, N); s.fo = r.random(N); s.rng = r; s.ice = None; s.melt = r.random(N)
        s.cal = None
    def pose(s, op, sway=0., melt=0.):
        lean = np.array([.10 + sway, .05 + .5 * sway, 0]); t = np.linspace(0, 1, 18); path = FP + np.stack([lean[0] * t ** 2 * s.h, lean[1] * t ** 2 * s.h + .03 * np.sin(t * 6), s.h * t], -1); v, f = tube(path, .030 * (1 - .25 * t), 10)
        if s.stem is None: s.stem = mesh('stem', v, f, s.gm)
        else: bl.update(s.stem, v)
        top = path[-1]; R = rot('y', .30 + .8 * sway) @ rot('x', .30); q = s.m.verts(op) * s.k; w = q @ R.T + top + R @ np.array([0, 0, .02]); s.ob.location = (0, 0, 0); bl.update(s.ob, w)
        for o, z, a in s.leaves: p = path[int(z * 17)]; props.place(o, p, rot('z', a) @ rot('y', -.35 - sway))
        nr = w.reshape(s.m.n, -1, 3); keep = s.melt > melt; P = w[s.fi] + s.fj * s.k; ctr = nr.mean(1)[s.fi // ((s.m.seg + 1) * s.m.cross)]; D = s.fd + .8 * (P - top) / s.k; L = s.fl * np.where(keep, 1, 1e-4) * s.k * 1.7; v, f = spikes(P, D, L, s.fr * s.k * 1.7 * np.where(keep, 1, 1e-4), np.random.default_rng(3))
        if s.ice is None: s.ice = mesh('frost', v, f, s.im, False)
        else: bl.update(s.ice, v)
        # 花萼
        a = np.linspace(0, np.pi, 8); v, f = lathe([(-.10, 0), (-.10, .035), (-.04, .085), (.02, .112), (.08, .098), (.10, .07)], 20); v = (v * s.k * 1.05) @ rot('y', -np.pi / 2).T @ R.T + top
        if s.cal is None: s.cal = mesh('calyx', v, f, s.gm)
        else: bl.update(s.cal, v)
        s.top = top + R @ np.array([0, 0, .30 * s.k]); s.heart = top + R @ np.array([0, 0, .62 * s.k]); return s.top
def ground():
    def hf(x, y):
        d = np.hypot(x, y); d2 = np.hypot(x - FP[0], y - FP[1]); melt = np.clip((d - .95 - .22 * noise2(x * 1.1, y * 1.1, 4, 4)) / .75, 0, 1); melt = np.minimum(melt, .25 + .75 * np.clip((d2 - .28) / .5, 0, 1)); s = .30 * melt ** 1.4 * (1 + .5 * noise2(x * .55, y * .55, 8, 5)) + .035 * noise2(x * 3.1, y * 3.1, 12, 5) * melt; return s - .055 * (x + 1) ** 2 * .25 - .05 * np.abs(y) ** 1.8 * .20 - .02
    x = np.linspace(-9, 9, 720); g = terrain('snowcap', hf, -9, 9, -5.5, 9, 760, 620, snow_mat('snowN', scale=3.5))
    n = NT_('wet'); v = n('Coord').outputs['Object']; a = n('Noise', {'Vector': v, 'Scale': 2.2, 'Detail': 8.}); b = n('Bump', {'Height': n('Noise', {'Vector': v, 'Scale': 14., 'Detail': 6.}), 'Strength': .25, 'Distance': .03}); wet = n.out(n('Principled', {'Base Color': n.mix(n.rng(a.outputs[0], .4, .62), (.030, .030, .032), (.075, .040, .022)), 'Roughness': n.rng(a.outputs[0], .35, .65, .10, .45), 'Metallic': .6, 'Normal': b}))
    X, Y = np.meshgrid(np.linspace(-9, 9, 80), np.linspace(-5.5, 9, 60)); Z = -.055 * (X + 1) ** 2 * .25 - .05 * np.abs(Y) ** 1.8 * .20; mesh('hullplate', np.stack([X, Y, Z], -1), grid_faces(1, 60, 80), wet)
    r = np.random.default_rng(6); N = 9000; a = r.uniform(0, 6.28, N); d = r.normal(1.25, .30, N); P = np.stack([d * np.cos(a), d * np.sin(a), 0 * a], -1); P[:, 2] = hf(P[:, 0], P[:, 1]) + .005; ok = P[:, 2] > -.02; v, f = spikes(P[ok], r.normal(0, .8, (ok.sum(), 3)) + [0, 0, 1], r.lognormal(-3.3, .5, ok.sum()), r.uniform(.003, .010, ok.sum()), r); n = NT_('gfrost'); mesh('gfrost', v, f, n.out(n('MixS', {0: .4, 1: n('Translucent', {0: (.9, .95, 1.)}), 2: n('Principled', {'Base Color': (.9, .95, 1.), 'Roughness': .15})})), False)
def build(view, w, spp, op=.0, denoise=False):
    h = round(w * 804 / 1920); sc = bl.reset(spp=spp, w=w, h=h, bounces=4, thr=.02, denoise=denoise); sc.render.film_transparent = True; ground(); lamp, l, fi = cage_lamp((0, 0, 0), power=26., strength=420.)
    bl.bg(.32, .50, .95, .028, None); L1 = bl.light('SUN', (0, 0, 0), (.58, .74, 1.0), .30, look=(.75, .55, -.45), angle=.35); L2 = bl.light('AREA', (-5.5, 4.2, 3.4), (.62, .78, 1.0), 95, 2.2, look=(-.6, 0, .8)); p = Plant() if view != 'lamp' else Plant(k=.13, h=.27, frost=1500, leaf=.36)
    if not denoise:
        bl.aux(); bpy.context.view_layer.use_pass_z = True; bl.groups('lamp', 'sky'); bpy.context.scene.world.lightgroup = 'sky'; L1.lightgroup = L2.lightgroup = 'sky'
    if view == 'lamp': p.pose(op); cam = bl.camera((-3.6, -5.6, 1.02), (-.42, 0, .92), fov=31, focus=(0, 0, .7), fstop=.75, ratio=1.0)
    else: top = p.pose(op); cam = bl.camera((-2.9, -2.65, 1.62), (-.86, -.42, 1.13), fov=30, focus=tuple(top + [-.05, -.12, 0]), fstop=.42)
    return sc, p, cam, l, fi, L1, L2
def path11(t):
    """镜头 11 (12 秒)：0-6.5 秒缓推向花苞，6.5-12 秒绽放，机位抬高看进花心"""
    a = ss_(0, 7.5, t); b = ss_(5.6, 11.8, t); pos = np.array([-2.98, -2.90, 1.50]) * (1 - a) + np.array([-2.72, -2.52, 1.60]) * a; pos = pos * (1 - b) + np.array([-1.98, -2.52, 2.86]) * b
    tgt = np.array([-.84, -.42, 1.10]) * (1 - b) + np.array([-1.00, -.62, 1.16]) * b; return pos, tgt, 30 + 7 * b, float(np.clip(.03 + .02 * np.sin(t * 1.3) * (1 - b) + .97 * ss_(6.4, 12.3, t) ** 1.12, 0, 1)), float(ss_(6.8, 10.5, t))
def ss_(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
if __name__ == '__main__' and sys.argv[2] == 'seq':
    out, w, spp = sys.argv[1], int(sys.argv[3]), int(sys.argv[4]); os.makedirs(out, exist_ok=True); sc, p, cam, l, fi, L1, L2 = build('bloom', w, spp, .03, True); sc.cycles.adaptive_threshold = .05; sc.cycles.max_bounces = 3; ht = bl.light('POINT', (0, 0, 2), (1.0, .66, .26), 0, .10); ky = bl.light('AREA', (-3.4, -3.6, 4.6), (1.0, .80, .50), 0, 1.6, look=(-1.0, -.6, 1.2)); gv = bpy.data.materials['petalA'].node_tree.nodes['glow'].outputs[0]; h2 = bl.light('POINT', (0, 0, 2), (1.0, .60, .22), 0, .25); cl = bpy.data.collections.new('flower'); [cl.objects.link(o) for o in (p.ob, p.stem, p.cal, p.ice, *[q[0] for q in p.leaves])]; ht.light_linking.receiver_collection = cl; ky.light_linking.receiver_collection = cl
    for f in frames(sys.argv[5:]):
        q = f'{out}/{f:04d}.exr'
        if os.path.exists(q): continue
        t = f / 24; pos, tgt, fov, op, melt = path11(t); top = p.pose(op, sway=.012 * np.sin(t * 1.9) + .008 * np.sin(t * 4.3 + 1), melt=melt); cam.location = pos; bl.aim(cam, tgt); cam.data.angle = math.radians(fov); foc = top + np.array([-.05, -.12, -.06]) * (1 - op) + np.array([-.10, -.16, .02]) * op
        cam.data.dof.focus_distance = float(np.dot(foc - pos, (tgt - pos) / np.linalg.norm(tgt - pos))); cam.data.dof.aperture_fstop = .42 + .55 * op; g = float(ss_(7.6, 11.9, t)); l.data.energy = 26 * (1 + .03 * np.sin(t * 31) + .02 * np.sin(t * 17.3)) * (1 - .94 * g); bpy.data.materials['film'].node_tree.nodes['Emission'].inputs[1].default_value = 420 * (1 - .93 * g); L2.data.energy = 95 * (1 - .30 * g); ht.location = h2.location = p.heart; h2.data.energy = 3.2 * g ** 1.3; ht.data.energy = 17 * g ** 1.3; ky.data.energy = 30 * g ** 1.2; gv.default_value = .22 * g ** 1.5; s = bl.render(q[:-4] + '_.exr'); os.replace(q[:-4] + '_.exr', q); print(f, round(s, 1), 's', flush=True)
elif __name__ == '__main__':
    out, view, w, spp, op = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), float(sys.argv[5]); build(view.split('_')[0], w, spp, op, 'final' not in view); print(view, round(bl.render(out), 1), 's', flush=True)
