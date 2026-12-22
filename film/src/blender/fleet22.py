"""镜头 22 舰队层（透明背景）。用法 vpy blender/fleet22.py 输出目录 宽 spp 帧..."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props, math, warship as WS; import s22_fleet as S
out, w, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
sc = bl.reset(spp=spp, w=w, h=round(w * 804 / 1920), bounces=3, thr=.04); sc.render.film_transparent = True; sc.cycles.use_light_tree = False
Lo = WS.warship(detail=.06, name='lod', gold_emblem=False, wintex=.8, litk=12.); me = WS.join_parts(Lo); [bpy.data.objects.remove(o) for o in Lo['parts']]; SH = []
for i, (p, r) in enumerate(zip(S.FP, S.FR)): o = bl.inst(f'f{i}', me, tuple(p), (r, 0, 0), 1.0); o.color = (0, 0, 0, 1); SH.append(o)
A = WS.warship(name='hero', split=True, litk=12.); [setattr(e, 'color', (0, 0, 0, 1)) for e in A['eng']]
bl.bg(.10, .16, .34, .045); sun = bl.light('SUN', (0, 0, 0), (.80, .90, 1.0), 7.5, look=(-.60, -.76, -.36), angle=.010); below = bl.light('SUN', (0, 0, 0), (.42, .60, 1.0), .55, look=(.25, -.2, 1.0), angle=1.4); gold = bl.light('SUN', (0, 0, 0), (1.0, .58, .22), .75, look=(-.55, .15, .80), angle=.7); el = bl.light('POINT', (0, 0, 0), (1.0, .60, .26), 0, 1.2); cam = bl.camera((0, 0, 0), (1, 0, 0), fov=50)
for f in props.frames(sys.argv[4:]):
    p = f'{out}/{f:04d}.exr'
    if os.path.exists(p): continue
    t = f / 24; h, ro = S.hero(t); props.place(A['root'], h, bl.rot('x', ro)); k = S.ign(t, S.HT) * S.surge(t)
    for e, v in zip(A['eng'], k): e.color = (float(v), 0, 0, 1)
    fk = S.ign(t, S.FT) * S.surge(t)
    for o, v in zip(SH, fk): o.color = (float(v), 0, 0, 1)
    el.location = h + [-15.2, 0, 0]; el.data.energy = 700 * float(k.mean()); bl.match(cam, S.camera(t)); s = bl.render(p[:-4] + '_.exr'); os.replace(p[:-4] + '_.exr', p); print(f, round(s, 1), 's', flush=True)
