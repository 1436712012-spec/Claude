"""金菊素材。sprites: 三个角度的绽放序列（尾声跃迁闪光）；title: 片名用的正面大菊，环形 10 组掠射灯分组输出。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, mum, math, s24_flower as SF, test_mum as TM
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
if __name__ == '__main__' and sys.argv[1] == 'sprites':
    out, w, spp, N = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), 26; os.makedirs(out, exist_ok=True); sc = bl.reset(spp=spp, w=w, h=w, bounces=3, thr=.05); sc.render.film_transparent = True
    for v, tilt in enumerate((0., 38., 62.)):
        [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; m = mum.Mum(n=300, seed=21 + v, width=.050, wild=.22, swirl=.30, length=(.16, 1.12), droop=.85, tip=.9); ob = bl.mesh('mum', m.verts(1), m.faces(), SF.material(), attrs=m.attrs); L = bl.light('POINT', (0, 0, .4), (1.0, .72, .36), 60, .06); K = bl.light('POINT', (.8, -1.0, 1.8), (1.0, .84, .60), 60, .5); a = math.radians(tilt); cam = bl.camera((0, -3.6 * math.sin(a), 3.6 * math.cos(a)), (0, 0, .12), fov=42)
        for i in range(N):
            p = f'{out}/v{v}_{i:02d}.exr'
            if os.path.exists(p): continue
            u = i / (N - 1); op = float(.04 + .96 * ss(0, 1, u ** .8)); ob.data.vertices.foreach_set('co', m.verts(op).ravel()); ob.data.update(); k = .30 + .70 * u ** .6; ob.scale = (k,) * 3; L.location = (0, 0, .42 * k); L.data.energy = 60 * k * k * (1 + 2.2 * (1 - u)); K.data.energy = 60 * k * k; s = bl.render(p[:-4] + '_.exr'); os.replace(p[:-4] + '_.exr', p)
        print('view', v, flush=True)
elif __name__ == '__main__':
    out, w, spp = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); NL = 10; h = round(w * float(os.environ.get('RH', 804)) / float(os.environ.get('RW', 1920))); sc = bl.reset(spp=spp, w=w, h=h, bounces=4, thr=.015, denoise=False); sc.render.film_transparent = True; bl.aux(); bpy.context.view_layer.use_pass_z = True; bl.groups('heart', *[f'r{i}' for i in range(NL)]); m = mum.Mum(n=620, seg=30, cross=9, seed=8, width=.040, wild=.24, swirl=.32, length=(.16, 1.22), droop=.80, tip=1.05); m.inner = .50; bl.mesh('mum', m.verts(1.), m.faces(), TM.petal_mat('tp'), attrs=m.attrs)
    for i in range(NL): a = 2 * np.pi * (i + .5) / NL; bl.light('AREA', (2.5 * np.cos(a), 2.5 * np.sin(a), .62), (1.0, .80, .52), 95, .34, look=(.25 * np.cos(a), .25 * np.sin(a), .05), group=f'r{i}')
    bl.light('POINT', (0, 0, .34), (1.0, .52, .16), 9, .05, group='heart'); bl.camera((0, 0, 3.05), (0, 0, 0), fov=46 if 'VERT' not in os.environ else 39.9, focus=(0, -.8, .10), fstop=1.6); print(round(bl.render(out), 1), 's', flush=True)
