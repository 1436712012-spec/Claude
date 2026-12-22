"""方舟尾视精灵：七个喷口点亮，前方被虫洞的蓝白光勾边。用法 vpy blender/ark_sprite.py 输出目录 像素 spp"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, props, math; from props import *
def engines(root, k=60., col=(1.0, .62, .26)):
    J = Join()
    for i in range(7):
        a = i * np.pi / 3; y, z = (0, 0) if i == 6 else (1.35 * np.cos(a), 1.35 * np.sin(a)); v, f = lathe([(-.55, 0), (-.62, .20), (-.72, .36), (-.80, .43)], 24); J.add(v, f, (-11.9, y, z))
    n = NT_('eng'); lw = n('Layer', {0: .45}).outputs['Facing']; m = n.out(n('Emission', {0: n.ramp(lw, [(0, (1.0, .86, .62)), (.5, col), (1, (1.0, .34, .08))]), 1: n.math('MULTIPLY', n.ramp(lw, [(0, 1.), (1, .35)]), k)})); return J.build('eng', [m], True, parent=root)
if __name__ == '__main__':
    out, w, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True); sc = bl.reset(spp=spp, w=w, h=w, bounces=3, thr=.02); sc.render.film_transparent = True
    A = props.ark(litk=11., wintex=1.0); engines(A['root']); bl.bg(.16, .28, .62, .10); bl.light('SUN', (0, 0, 0), (.55, .76, 1.0), 16., look=(-1.0, .25, -.30), angle=.35); bl.light('SUN', (0, 0, 0), (.45, .66, 1.0), 5., look=(-.8, -.7, .10), angle=.2); bl.light('SUN', (0, 0, 0), (1., .62, .34), .55, look=(1.0, .35, -.45), angle=.5); bl.light('POINT', (-14.5, 0, 0), (1., .60, .25), 900, .8)
    cam = None
    for i, (y, z, r) in enumerate(((-9, 7, 0.), (6, 10, 1.1), (-4, -8, 2.3))): p = np.array([-60., y, z]); A['root'].rotation_euler = (r, 0, 0); cam = bl.camera(p, (-2, 0, 0), fov=15.5); print(i, round(bl.render(f'{out}/ark_rear{i}.exr'), 1), 's', flush=True); bpy.data.objects.remove(cam)
