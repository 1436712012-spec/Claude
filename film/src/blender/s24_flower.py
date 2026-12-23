"""镜头 24 花瓣层：覆盖银河的金菊。瓣面嵌满星尘，光来自花心的天津四。输出带透明度的 EXR 序列。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, mum; from bl import NT_; import s24_path as S
TEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'cache', 'petal.png')
def material():
    n = NT_('stardust'); s, c, u, r = (n.attr(k) for k in ('s', 'c', 'u', 'rnd')); ac = n.math('ABSOLUTE', c); t, q = mum.tex_node(n, mum.petal_tex(TEX))
    base = n.ramp(s, [(0, (.42, .075, .002)), (.22, (.82, .27, .008)), (.55, (1.0, .52, .035)), (1, (1.0, .76, .22))]); base = n.mix(n.rng(ac, .60, 1.0, 0, .6), base, (1.0, .84, .40)); base = n.mix(1.0, base, n.ramp(q.outputs[0], [(.2, (.62, .52, .42)), (.8, (1.25, 1.25, 1.3))]), 'MULTIPLY')
    edge = n.math('MULTIPLY', n.math('POWER', ac, 9.), n.rng(s, .1, .8, .03, .42)); vein = n.math('MULTIPLY', q.outputs[1], n.rng(s, .0, .9, .0, .10))
    sh = n('MixS', {0: .46, 1: n('MixS', {0: .10, 1: n('Diffuse', {0: base}), 2: n('Glossy', {0: (1.0, .85, .6), 1: .38})}), 2: n('Translucent', {'Color': base})})
    return n.out(n('AddS', {0: sh, 1: n('Emission', {'Color': n.mix(.35, base, (1.0, .90, .68)), 'Strength': n.math('ADD', edge, vein)})}))
KINDS = [((5,), .40, .22), ((6,), .30, -.30), ((8, 5), .30, .16), ((13, 8), .26, .32), ((5, 5), .44, .10), ((21,), .17, .45)]
def empire_mat():
    """物体颜色给花色；Alpha 给生命：1 盛开，>1 闪白，→0 焚成余烬"""
    n = NT_('emp'); s, c = n.attr('s'), n.attr('c'); o = n('ObjInfo'); col, life = o.outputs['Color'], o.outputs['Alpha']; ac = n.math('ABSOLUTE', c); live = n.math('MINIMUM', life, 1.0); flash = n.math('MAXIMUM', n.math('SUBTRACT', life, 1.0), 0.)
    tint = n.mix(n.rng(s, .0, .45, .75, 0), col, (1.0, .92, .80)); base = n.mix(live, (.012, .010, .010), tint); sh = n('MixS', {0: .5, 1: n('Diffuse', {0: base}), 2: n('Translucent', {0: base})})
    glow = n.math('ADD', n.math('MULTIPLY', n.rng(s, .32, .0), 2.4), n.math('ADD', n.math('MULTIPLY', n.math('POWER', ac, 6.), .85), .22)); em1 = n('Emission', {0: tint, 1: n.math('MULTIPLY', glow, n.math('MULTIPLY', live, 1.15))})
    ember = n('Emission', {0: (1.0, .13, .015), 1: n.math('MULTIPLY', n.math('MULTIPLY', n.math('SUBTRACT', 1.0, live), n.math('POWER', live, .35)), n.math('MULTIPLY', n.rng(ac, .3, 1.0), 5.))}); fl = n('Emission', {0: (1.0, .84, .60), 1: n.math('MULTIPLY', flash, 7.)})
    return n.out(n('AddS', {0: sh, 1: n('AddS', {0: em1, 1: n('AddS', {0: ember, 1: fl})})}))
def garden():
    m = empire_mat(); me = []
    for i, (wh, wd, cu) in enumerate(KINDS): b = mum.Blossom(wh, seed=40 + i, width=wd, curl=cu); me.append(bl.mesh(f'e{i}', b.verts(.93), b.faces(), m, attrs=b.attrs, obj=False))
    return [bl.inst(f'emp{i}', me[o['kind']], (*o['q'], .004), (o['tilt'][0], o['tilt'][1], o['ph']), o['rad'] * .92) for i, o in enumerate(S.EMP)]
def tend(E, t):
    for i, (e, o) in enumerate(zip(E, S.EMP)):
        dt = t - S.KILL[i]; g = float(S.ss(-.45, .75, t + .4 - (i % 17) * .025)); br = .92 + .08 * np.sin(t * 2.1 + i * 1.7); life = br if dt < 0 else (1 + 1.4 * np.exp(-(dt / .10) ** 2) if dt < .16 else float(np.exp(-(dt - .16) / .30))); k = o['rad'] * .92 * g * (1 + .16 * np.exp(-((dt - .08) / .09) ** 2)) * (1 if dt < .16 else .55 + .45 * np.exp(-(dt - .16) / .5))
        e.scale = (k, k, k * (1 if dt < .1 else 1 + 1.2 * (1 - np.exp(-(dt - .1) / .4)))); e.color = (*o['col'], life); e.hide_render = bool(dt > 1.6 or g <= .001); e.rotation_euler[2] = o['ph'] + .10 * t
def setup(w, h, spp):
    sc = bl.reset(spp=spp, w=w, h=h, bounces=3, thr=.04); sc.render.film_transparent = True; sc.cycles.use_light_tree = False; m = mum.Mum(n=520, seed=11, width=.044, wild=.20, swirl=.34, length=(.16, 1.14), droop=.80, tip=.85); ob = bl.mesh('mum', m.verts(1), m.faces(), material(), attrs=m.attrs)
    L = [bl.light('POINT', (0, 0, 1), (1.0, .70, .34), 1, .05), bl.light('POINT', (0, 0, 1), (1.0, .82, .58), 1, .5), bl.light('POINT', (0, 0, 1), (.62, .70, 1.0), 1, .3)]; m.garden = garden(); return sc, m, ob, L, bl.match(None, S.camera(0))
def pose(t, m, ob, L, cam, w):
    k = float(S.size(t)); c = np.array([*S.HOME, 0.]); ob.data.vertices.foreach_set('co', m.verts(S.bloom(t)).ravel()); ob.data.update(); ob.location = c; ob.scale = (k,) * 3; ob.rotation_euler = (0, 0, .5 + .16 * t / S.DUR)
    for l, p, e in zip(L, ([0, 0, .42 * k], [.7 * k, .9 * k, 1.5 * k], [-1.6 * k, .6 * k, .7 * k]), (52 + 20 * np.exp(-((t - 1.0) / .5) ** 2), 62, 30)): l.location = c + np.array(p); l.data.energy = e * k * k
    tend(m.garden, t); q = S.camera(t); bl.match(cam, q)
if __name__ == '__main__':
    out, w, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); fr = [int(x) for a in sys.argv[4:] for x in (range(*map(int, a.split(':'))) if ':' in a else [a])]; os.makedirs(out, exist_ok=True); sc, m, ob, L, cam = setup(w, round(w * 804 / 1920), spp)
    for f in fr:
        p = f'{out}/{f:04d}.exr'
        if os.path.exists(p): continue
        pose(f / 24, m, ob, L, cam, w); t = bl.render(p[:-4] + '_.exr'); os.replace(p[:-4] + '_.exr', p); print(f, round(t, 1), 's', flush=True)
