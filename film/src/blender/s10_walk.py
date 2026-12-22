"""镜头 10/12 关键帧：真实机位每 N 帧一张，带深度与两组灯。用法 vpy blender/s10_walk.py 输出目录 part 宽 spp 帧...；part=kid 只出孩子图层"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props; import s10_graves as G; sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); import s10_field as S; import exr
out, part, w, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); os.makedirs(out, exist_ok=True); sc, cam, kid, hf, LP = G.build(w, spp, True); K = [kid, *kid.children_recursive]
def shot(p):
    q = p[:-4] + '_.exr'; s = bl.render(q); d = exr.layers(q); al, no = d.get('Denoising Albedo'), d.get('Denoising Normal'); g = {n: bl.denoise(d['Combined_' + n][..., :3], al, no).astype(np.float16) for n in ('base', 'lamps')}; np.savez(p[:-4] + '_t.npz', z=np.minimum(np.nan_to_num(d['Depth'][..., 0], nan=6e4, posinf=6e4), 6e4).astype(np.float16), a=d['Combined'][..., 3].astype(np.float16), **g); os.replace(p[:-4] + '_t.npz', p); os.remove(q); return s
if part == 'kid':
    for o in bpy.data.objects:
        if o.type == 'MESH' and o not in K: o.visible_camera = False
    bl.match(cam, S.path(0, 0)); print('kid', round(shot(f'{out}/kid.npz'), 1), 's'); sys.exit()
part = int(part)
if part == 0: [setattr(o, 'visible_camera', False) for o in K]
else: kid.location = (*S.KID1, hf(np.array([S.KID1[0]]), np.array([S.KID1[1]]))[0] - .02)
np.save(f'{out}/lamps.npy', np.array(LP, np.float32))
for f in props.frames(sys.argv[5:]):
    p = f'{out}/{f:04d}.npz'
    if not os.path.exists(p): bl.match(cam, S.path(part, f / 24)); print(f, round(shot(p), 1), 's', flush=True)
