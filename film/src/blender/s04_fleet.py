"""镜头 04 方舟层（带透明度）"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props, math; import s04_arks as S
out, w, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
sc = bl.reset(spp=spp, w=w, h=round(w * 804 / 1920), bounces=2, thr=.05); sc.render.film_transparent = True; sc.cycles.use_light_tree = False
A = props.ark_copies(props.ark(litk=9., wintex=.9), 6); bl.bg(.10, .16, .34, .035); az = math.radians(66)
sun = bl.light('SUN', (0, 0, 0), (1.0, .86, .68), 1, look=(0, 1, 0), angle=.012); earth = bl.light('SUN', (0, 0, 0), (.28, .46, 1.0), .10, look=(-.1, -.35, 1), angle=1.6); glow = bl.light('SUN', (0, 0, 0), (1.0, .42, .20), .10, look=(-.45, -1, .30), angle=.8); cam = None
for f in props.frames(sys.argv[4:]):
    p = f'{out}/{f:04d}.exr'
    if os.path.exists(p): continue
    t = f / 24; el = S.sun_el(t); k = float(S.ss(-.28, .30, el)); sun.location = np.array([math.sin(az), math.cos(az), math.sin(math.radians(el + 1.5))]) * 50; bl.aim(sun, (0, 0, 0)); sun.data.energy = 21 * k; sun.data.color = tuple(S.lerp((1.0, .45, .18), (1.0, .90, .78), float(S.ss(0, 1.2, el)))); earth.data.energy = .16 + .36 * k; glow.data.energy = .16 + .30 * k
    for i, r in enumerate(A): q, h, ro = S.ark_pose(i, t); props.place(r, q, bl.rot('z', h) @ bl.rot('x', ro))
    pos, tgt = S.cam_pose(t)
    if cam is None: cam = bl.camera(pos, tgt, fov=S.FOV)
    cam.location = pos; bl.aim(cam, tgt); s = bl.render(p[:-4] + '_.exr'); os.replace(p[:-4] + '_.exr', p); print(f, round(s, 1), 's', flush=True)
