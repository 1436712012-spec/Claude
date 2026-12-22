import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl, bpy, numpy as np, math, mum, look
from bl import NT_
O = '/tmp/claude-0/s/397428368590/scratchpad/look/'
def petal_mat(name='petal', gold=1.0, em=0.0):
    n = NT_(name); s, c, u, r = (n.attr(k) for k in ('s', 'c', 'u', 'rnd')); ac = n.math('ABSOLUTE', c)
    base = n.ramp(s, [(0, (.34, .050, .001)), (.22, (.78, .24, .004)), (.55, (.98, .50, .016)), (1, (1.0, .72, .13))]); base = n.mix(n.rng(ac, .55, 1.0, 0, .55), base, (1.0, .80, .26)); base = n.mix(n.math('MULTIPLY', r, .26), base, (.98, .36, .008))
    w = n('Comb', {0: n.math('MULTIPLY', c, 6.5), 1: n.math('MULTIPLY', s, 1.4), 2: n.math('MULTIPLY', r, 91.)}); nz = n('Noise', {'Vector': w, 'Scale': 1.6, 'Detail': 4.}); bump = n('Bump', {'Height': nz, 'Strength': .35, 'Distance': .006})
    bs = n('Principled', {'Base Color': base, 'Roughness': .42, 'Specular IOR Level': .35, 'Sheen Weight': .25, 'Normal': bump}); tr = n('Translucent', {'Color': n.mix(.30, base, (1.0, .42, .02)), 'Normal': bump}); sh = n('MixS', {0: .42, 1: bs, 2: tr})
    if em > 0: v = n('ShaderNodeValue'); v.name = 'glow'; v.outputs[0].default_value = 0; sh = n('AddS', {0: sh, 1: n('Emission', {'Color': n.mix(.25, base, (1.0, .62, .16)), 'Strength': n.math('MULTIPLY', v, n.math('ADD', n.math('MULTIPLY', n.math('POWER', ac, 5.), .9), n.rng(s, 1.0, .0, .12, 1.0)))})})
    return n.out(sh)
if __name__ == '__main__':
    import time
    spp = int(sys.argv[1]); which = sys.argv[2:]
    for wh in which:
        sc = bl.reset(spp=spp, bounces=3, w=1280, h=536); op = float(wh.split('_')[1]) if '_' in wh else 1.0; m = mum.Mum(); t = time.time(); ob = bl.mesh('mum', m.verts(op), m.faces(), petal_mat(), attrs=m.attrs); print('mesh', time.time() - t)
        bl.bg(.10, .14, .22, .04); bl.light('AREA', (1.6, 2.2, 2.4), (1.0, .80, .56), 260, .5, look=(0, 0, .1)); bl.light('AREA', (-2.6, -.6, .5), (.45, .65, 1.0), 40, 1.0, look=(0, 0, .1)); bl.light('POINT', (0, 0, .16), (1.0, .50, .14), 7, .05)
        if wh.startswith('top'): bl.camera((0, -.02, 3.4), (0, 0, 0), fov=40)
        elif wh.startswith('side'): bl.camera((0, -2.7, 1.15), (0, 0, .16), fov=42, focus=(0, -.45, .2), fstop=1.2)
        else: bl.camera((.25, -1.45, .95), (.05, -.05, .20), fov=40, focus=(0, -.25, .3), fstop=2.0)
        print(wh, bl.render(O + 'm.exr')); d = bl.read(O + 'm.exr'); look.save(O + f'mum_{wh}.png', look.finish(d['Combined'][..., :3], 0, exp=1.0, bloom=.10))
