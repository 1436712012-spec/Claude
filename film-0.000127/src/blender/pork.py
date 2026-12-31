"""Red-braised pork belly, path-traced.
usage: python pork.py <mode> <out.fimg> [scale] [samples] [tall]
modes: plate  - the round dish seen from straight above (its rim is the film's circle)
       back   - macro view: the dish out of focus, without the piece being lifted
       piece  - macro view: the lifted piece and the chopsticks only, RGBA premultiplied
       piece2 - the same with the lamps moved, so that the film can let the highlights travel
Output: linear half-float FIMG (3 or 4 channels)."""
import bpy, sys, math, random, struct, numpy as np, mathutils
TALL = 'tall' in sys.argv; sys.argv = [a for a in sys.argv if a != 'tall']  # tall: the upright film. A meal photographed from above, the way a phone does it: rice, dish, chopsticks
mode, out = sys.argv[1], sys.argv[2]; alt = mode == 'piece2'; mode = 'piece' if alt else mode; scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1; spp = int(sys.argv[4]) if len(sys.argv) > 4 else 200
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; R = random.Random(12)

def mat(name): m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; return m, nt, nt.nodes['Principled BSDF']
def node(nt, t, **k):
    n = nt.nodes.new(t)
    for a, v in k.items():
        if a.startswith('i_'): n.inputs[a[2:].replace('_', ' ')].default_value = v
        else: setattr(n, a, v)
    return n
def add(name, v, f, m, loc=(0, 0, 0), rot=(0, 0, 0), attrs=None):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f)
    if attrs:
        for k, a in attrs.items(): at = me.attributes.new(k, 'FLOAT', 'POINT'); at.data.foreach_set('value', np.asarray(a, np.float32))
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if m: me.materials.append(m)
    return o
def lathe(name, prof, m, seg=200, loc=(0, 0, 0), attrs=None):
    v = [(r * math.cos(i / seg * math.tau), r * math.sin(i / seg * math.tau), z) for r, z in prof for i in range(seg)]; f = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(len(prof) - 1) for i in range(seg)]; return add(name, v, f, m, loc)
# ---------------------------------------------------------------- value noise in numpy
def vn(p, seed=0):
    p = np.asarray(p); i = np.floor(p).astype(np.int64); f = p - i; u = f * f * f * (f * (f * 6 - 15) + 10)
    def h(a): n = (a[..., 0] * 73856093) ^ (a[..., 1] * 19349663) ^ (a[..., 2] * 83492791) ^ (seed * 2654435761); n = (n ^ (n >> 13)) * 1274126177 & 0xffffffff; n = (n ^ (n >> 16)) & 0xffffffff; return (n % 100003) / 100003.
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): r = r + h(i + np.array([dx, dy, dz])) * np.where(dx, u[..., 0], 1 - u[..., 0]) * np.where(dy, u[..., 1], 1 - u[..., 1]) * np.where(dz, u[..., 2], 1 - u[..., 2])
    return r
def fbm(p, o=4, seed=0):
    p = np.asarray(p, float); s, a, n = 0, .5, 0
    for k in range(o): s = s + a * vn(p, seed + k); n += a; a *= .5; p = p * 2.03 + 7.1
    return s / n
# ---------------------------------------------------------------- pork belly: skin, fat, lean, fat, lean
LAY = [(1.00, .86), (.86, .60), (.60, .36), (.36, .24), (.24, 0)]  # fractions of height from the top: skin, fat, lean, fat, lean
def belly(name, size, seed, loc, rot, m, res=150):
    """rounded block built from six grids; layers bulge differently because collagen, fat and muscle shrink differently"""
    V, F = [], []; ax = [(0, 1, 2, 1), (0, 1, 2, -1), (1, 2, 0, 1), (1, 2, 0, -1), (2, 0, 1, 1), (2, 0, 1, -1)]; g = np.linspace(-1, 1, res + 1); base = 0
    for a, b, c, s in ax:
        A, B = np.meshgrid(g, g, indexing='ij'); P = np.zeros((res + 1, res + 1, 3)); P[..., a] = A; P[..., b] = B * s; P[..., c] = s; V.append(P.reshape(-1, 3)); i = np.arange(res)[:, None] * (res + 1) + np.arange(res)[None, :] + base; F.append(np.stack([i, i + res + 1, i + res + 2, i + 1], -1).reshape(-1, 4)); base += (res + 1) ** 2
    P = np.concatenate(V); n8 = (np.abs(P) ** 11).sum(-1) ** (-1 / 11); P = P * n8[:, None]  # superellipsoid: soft corners
    hs = np.array(size) / 2; t = (P[:, 2] + 1) / 2; Q = P * hs; warp = (fbm(Q * 1.25 + seed * 3.1, 4, seed) - .5) * .34 + .055 * np.sin(Q[:, 0] * 1.9 + seed) * np.cos(Q[:, 1] * 1.5) + .045 * Q[:, 0] / hs[0]; tl = np.clip(t + warp * (1 - t ** 6), 0, 1)
    def band(c, w): return np.exp(-((tl - c) / w) ** 2)
    lat = 1 + .040 * band(.93, .06) + .038 * band(.73, .11) - .026 * band(.48, .10) + .024 * band(.30, .05) - .020 * band(.12, .10) - .055 * band(.855, .016) - .022 * band(.60, .02) - .030 * band(.36, .018) - .026 * band(.24, .018)
    lean = np.clip(1 - np.abs((tl - .48) / .12) ** 6, 0, 1) + np.clip(1 - np.abs((tl - .10) / .14) ** 6, 0, 1); lean = np.clip(lean, 0, 1)
    fib = fbm(np.stack([Q[:, 0] * 3.0, Q[:, 1] * 3.0, Q[:, 2] * 26 + 2.2 * np.sin(Q[:, 0] * 2 + seed)], -1), 3, seed + 9); lump = fbm(Q * 2.6 + 5, 3, seed + 3) - .5
    side = 1 - np.clip(np.abs(P[:, 2]) - .86, 0, 1) * 6; k = lat * (1 + .075 * lump) + lean * (fib - .5) * .070; Q = Q * np.stack([k, k, np.ones_like(k)], -1); Q[:, 2] += .05 * hs[2] * np.sin(Q[:, 0] * 1.9 / hs[0] + seed) * (t > .5) + .03 * lump
    # skin puckers and the cut edges curl
    Q[:, 2] += (t > .9) * (.030 * (fbm(Q * np.array([6, 6, 1]) + 3, 3, seed + 5) - .5) + .05 * hs[2] * (np.abs(P[:, 0]) ** 6 + np.abs(P[:, 1]) ** 6) * .5)
    Fq = np.concatenate(F); o = add(name, Q.tolist(), Fq.tolist(), m, loc, rot, dict(tl=tl, lean=lean, fib=fib)); return o
def belly_mat():
    m, nt, b = mat('belly'); L = nt.links; A = lambda n: node(nt, 'ShaderNodeAttribute', attribute_name=n).outputs['Fac']; tl = A('tl'); fib = A('fib'); lean = A('lean')
    cr = node(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = 0; e[0].color = (.115, .026, .010, 1); e[1].position = 1; e[1].color = (.135, .024, .0065, 1)
    for p, c in ((.205, (.15, .036, .013)), (.245, (.40, .175, .062)), (.30, (.55, .30, .125)), (.352, (.44, .19, .068)), (.385, (.165, .040, .014)), (.50, (.135, .030, .011)), (.585, (.19, .050, .017)), (.625, (.46, .21, .075)), (.73, (.64, .385, .180)), (.83, (.50, .22, .070)), (.868, (.22, .046, .011)), (.93, (.165, .028, .0070))): x = e.new(p); x.color = (*c, 1)
    L.new(tl, cr.inputs[0]); tc = node(nt, 'ShaderNodeTexCoord'); nz = node(nt, 'ShaderNodeTexNoise', i_Scale=5.0, i_Detail=5.0, i_Roughness=.6); L.new(tc.outputs['Object'], nz.inputs['Vector']); mr = node(nt, 'ShaderNodeMapRange'); mr.inputs[1].default_value = .32; mr.inputs[2].default_value = .72; mr.inputs[3].default_value = .60; mr.inputs[4].default_value = 1.30; L.new(nz.outputs['Fac'], mr.inputs[0])
    fr = node(nt, 'ShaderNodeMapRange'); fr.inputs[1].default_value = .3; fr.inputs[2].default_value = .7; fr.inputs[3].default_value = .55; fr.inputs[4].default_value = 1.35; L.new(fib, fr.inputs[0]); fm = node(nt, 'ShaderNodeMix'); L.new(lean, fm.inputs[0]); fm.inputs[2].default_value = 1; L.new(fr.outputs[0], fm.inputs[3]); mu = node(nt, 'ShaderNodeMath', operation='MULTIPLY'); L.new(mr.outputs[0], mu.inputs[0]); L.new(fm.outputs[0], mu.inputs[1]); sc_ = node(nt, 'ShaderNodeVectorMath', operation='SCALE'); L.new(cr.outputs[0], sc_.inputs[0]); L.new(mu.outputs[0], sc_.inputs['Scale']); L.new(sc_.outputs[0], b.inputs['Base Color'])
    b.inputs['Subsurface Weight'].default_value = .75; b.inputs['Subsurface Radius'].default_value = (1.0, .36, .14); b.inputs['Subsurface Scale'].default_value = .20; b.subsurface_method = 'RANDOM_WALK'
    rr = node(nt, 'ShaderNodeMapRange'); rr.inputs[1].default_value = 0; rr.inputs[2].default_value = 1; rr.inputs[3].default_value = .26; rr.inputs[4].default_value = .44; L.new(lean, rr.inputs[0]); L.new(rr.outputs[0], b.inputs['Roughness']); b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .055; b.inputs['Coat IOR'].default_value = 1.46; b.inputs['Coat Tint'].default_value = (1, .68, .38, 1)
    fn = node(nt, 'ShaderNodeTexNoise', i_Scale=26.0, i_Detail=3.0); L.new(tc.outputs['Object'], fn.inputs['Vector']); bp = node(nt, 'ShaderNodeBump', i_Strength=.22, i_Distance=.03); L.new(fn.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal']); gl = node(nt, 'ShaderNodeTexNoise', i_Scale=3.1, i_Detail=2.0); L.new(tc.outputs['Object'], gl.inputs['Vector']); b2 = node(nt, 'ShaderNodeBump', i_Strength=.12, i_Distance=.10); L.new(gl.outputs['Fac'], b2.inputs['Height']); L.new(b2.outputs[0], b.inputs['Coat Normal']); return m
B = belly_mat()
# ---------------------------------------------------------------- sauce, scallion, porcelain, chopsticks
m, nt, b = mat('sauce'); b.inputs['Base Color'].default_value = (.055, .0085, .0018, 1); b.inputs['Roughness'].default_value = .055; b.inputs['Subsurface Weight'].default_value = .35; b.inputs['Subsurface Radius'].default_value = (1, .25, .06); b.inputs['Subsurface Scale'].default_value = .10; b.inputs['Coat Weight'].default_value = .5; b.inputs['Coat Roughness'].default_value = .02; SAUCE = m
m, nt, b = mat('drop'); b.inputs['Base Color'].default_value = (.80, .24, .045, 1); b.inputs['Roughness'].default_value = .03; b.inputs['Transmission Weight'].default_value = .85; b.inputs['IOR'].default_value = 1.42; DROP = m
m, nt, b = mat('scallion'); L = nt.links; at = node(nt, 'ShaderNodeAttribute', attribute_name='r'); cr = node(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = 0; e[0].color = (.46, .62, .22, 1); e[1].position = 1; e[1].color = (.045, .20, .016, 1); L.new(at.outputs['Fac'], cr.inputs[0]); L.new(cr.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .22; b.inputs['Subsurface Weight'].default_value = .5; b.inputs['Subsurface Radius'].default_value = (.4, .8, .15); b.inputs['Subsurface Scale'].default_value = .06; b.inputs['Coat Weight'].default_value = .6; SCAL = m
def ring(loc, rot, r=.17, h=.075, seed=0):
    q = random.Random(seed); n = 56; prof = [(.62, -.5), (.66, .42), (.74, .5), (.90, .5), (1, .40), (1, -.42), (.92, -.5), (.70, -.5), (.62, -.5)]; V, F, rr = [], [], []; e1, e2 = q.uniform(.82, 1), q.uniform(0, 3)
    for k, (a, z) in enumerate(prof):
        for i in range(n): t = i / n * math.tau; w = 1 + .05 * math.sin(3 * t + e2); V.append((a * r * w * math.cos(t), a * r * w * e1 * math.sin(t), z * h)); rr.append((a - .62) / .38)
    for k in range(len(prof) - 1):
        for i in range(n): F.append((k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i))
    return add('ring', V, F, SCAL, loc, rot, dict(r=rr))
m, nt, b = mat('porcelain'); L = nt.links; tc = node(nt, 'ShaderNodeTexCoord'); ln = node(nt, 'ShaderNodeVectorMath', operation='LENGTH'); sx = node(nt, 'ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sx.inputs[0]); cb = node(nt, 'ShaderNodeCombineXYZ'); L.new(sx.outputs[0], cb.inputs[0]); L.new(sx.outputs[1], cb.inputs[1]); L.new(cb.outputs[0], ln.inputs[0]); cr = node(nt, 'ShaderNodeValToRGB'); cr.color_ramp.interpolation = 'EASE'; e = cr.color_ramp.elements; e[0].position = 0; e[0].color = (.74, .755, .74, 1); e[1].position = 1; e[1].color = (.74, .755, .74, 1); blue = (.018, .050, .205, 1); wh = (.74, .755, .74, 1)
for p, c in ((.838, wh), (.843, blue), (.853, blue), (.858, wh), (.958, wh), (.963, blue), (.985, blue), (.990, wh)): x = e.new(p); x.color = c
dv = node(nt, 'ShaderNodeMath', operation='DIVIDE'); L.new(ln.outputs['Value'], dv.inputs[0]); dv.inputs[1].default_value = 5.0; L.new(dv.outputs[0], cr.inputs[0]); L.new(cr.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .09; b.inputs['Coat Weight'].default_value = .7; b.inputs['Coat Roughness'].default_value = .03; b.inputs['Subsurface Weight'].default_value = .08; b.inputs['Subsurface Radius'].default_value = (.1, .1, .1); PORC = m
m, nt, b = mat('stick'); L = nt.links; tc = node(nt, 'ShaderNodeTexCoord'); mp = node(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (9, 9, .7); L.new(tc.outputs['Object'], mp.inputs[0]); nz = node(nt, 'ShaderNodeTexNoise', i_Scale=2.4, i_Detail=6.0, i_Roughness=.65); L.new(mp.outputs[0], nz.inputs['Vector']); cr = node(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = .35; e[0].color = (.030, .012, .006, 1); e[1].position = .66; e[1].color = (.17, .078, .036, 1); L.new(nz.outputs['Fac'], cr.inputs[0]); L.new(cr.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .28; b.inputs['Coat Weight'].default_value = .5; b.inputs['Coat Roughness'].default_value = .12; STICK = m
def dish():
    lathe('plate', [(.001, -.30), (2.4, -.30), (3.3, -.24), (3.9, -.06), (4.25, .20), (4.5, .42), (4.72, .52), (4.90, .55), (4.98, .52), (5.0, .46), (4.96, .38), (4.6, .22), (4.0, -.20), (3.2, -.46), (2.4, -.52), (.001, -.52)], PORC, 256)
    n, k = 160, 60; V, F = [], []  # sauce pool with an irregular shoreline
    for j in range(k + 1):
        for i in range(n):
            t = i / n * math.tau; rad = 3.35 * (1 + .055 * math.sin(3 * t + 1) + .035 * math.sin(5 * t + 2) + .025 * math.sin(9 * t)); q = j / k; V.append((rad * q * math.cos(t), rad * q * math.sin(t), -.215 + .045 * (1 - q ** 9)))
    for j in range(k):
        for i in range(n): F.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    add('pool', V, F, SAUCE)
def pile(skip=False):
    S_ = (1.45, 1.40, 1.45); P = [((-1.05, -.98, .50), (.03, -.04, .22)), ((.70, -1.18, .50), (1.57, .03, -.30)), ((1.55, .35, .50), (.02, .05, .55)), ((.42, 1.52, .50), (1.55, -.02, 1.42)), ((-1.22, .92, .50), (-.03, .02, .40)), ((-2.42, -.10, .46), (-1.56, .0, .95)), ((.05, .12, 1.45), (.10, -.12, .48)), ((2.25, -1.15, .44), (1.60, .08, 2.2))]
    for i, (l, r) in enumerate(P):
        if skip and i == 6: continue
        belly(f'b{i}', tuple(a * R.uniform(.93, 1.07) for a in S_), i * 7 + 3, l, r, B, 110 if mode != 'plate' else 120)
    q = random.Random(5)
    for i in range(46):
        while True:
            x, y = q.uniform(-3, 3), q.uniform(-3, 3)
            if x * x + y * y < 8.6: break
        z = -.12; tilt = (q.uniform(-.2, .2), q.uniform(-.2, .2), q.uniform(0, 6))
        for j, (l, r) in enumerate(P):
            if skip and j == 6: continue
            c, s_ = math.cos(-r[2]), math.sin(-r[2]); dx, dy = x - l[0], y - l[1]; a, b_ = c * dx - s_ * dy, s_ * dx + c * dy
            if abs(a) < .62 and abs(b_) < .60: z = max(z, l[2] + .755 + .02)
            elif abs(a) < .84 and abs(b_) < .82: z = None if z is not None and z < l[2] + .7 else z
            if z is None: break
        if z is None: continue
        ring((x, y, z), tilt, q.uniform(.13, .20), q.uniform(.055, .10), i)
if TALL and mode == 'plate':
    m, nt, b = mat('clay'); b.inputs['Base Color'].default_value = (.36, .43, .44, 1); b.inputs['Roughness'].default_value = .14; b.inputs['Coat Weight'].default_value = .6; b.inputs['Coat Roughness'].default_value = .05; CLAY = m  # celadon grey
    m, nt, b = mat('rice'); b.inputs['Base Color'].default_value = (.86, .83, .75, 1); b.inputs['Roughness'].default_value = .30; b.inputs['Subsurface Weight'].default_value = .6; b.inputs['Subsurface Radius'].default_value = (.5, .42, .30); b.inputs['Subsurface Scale'].default_value = .10; b.inputs['Coat Weight'].default_value = .35; b.inputs['Coat Roughness'].default_value = .12; RICE = m
# ---------------------------------------------------------------- table
m, nt, b = mat('table'); L = nt.links; tc = node(nt, 'ShaderNodeTexCoord'); mp = node(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.10, 1.3, 1); L.new(tc.outputs['Object'], mp.inputs[0]); nz = node(nt, 'ShaderNodeTexNoise', i_Scale=1.5, i_Detail=8.0, i_Roughness=.62, i_Distortion=.9); L.new(mp.outputs[0], nz.inputs['Vector']); cr = node(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = .30; e[0].color = (.016, .0075, .0045, 1); e[1].position = .72; e[1].color = (.080, .038, .020, 1); L.new(nz.outputs['Fac'], cr.inputs[0]); L.new(cr.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .34
if mode != 'piece': add('table', [(-40, -40, -.54), (40, -40, -.54), (40, 40, -.54), (-40, 40, -.54)], [(0, 1, 2, 3)], m)
def stick(a, b_, r0=.085, r1=.20):
    a, b_ = mathutils.Vector(a), mathutils.Vector(b_); d = b_ - a; ln_ = d.length; n, k = 40, 40; V, F = [], []
    for j in range(k + 1):
        q = j / k; rad = r0 + (r1 - r0) * q ** .9; sq = min(1, q * 1.5)
        for i in range(n): t = i / n * math.tau; c, s_ = math.cos(t), math.sin(t); w = (abs(c) ** (2 + 6 * sq) + abs(s_) ** (2 + 6 * sq)) ** (-1 / (2 + 6 * sq)); V.append((rad * w * c, rad * w * s_, q * ln_))
    for j in range(k):
        for i in range(n): F.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    V.append((0, 0, -.02)); F += [(len(V) - 1, (i + 1) % n, i) for i in range(n)]; o = add('stick', V, F, STICK); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.location = a; return o
def bowl(c, r):
    """a bowl of rice, for the upright film: 5 200 grains lying on a dome"""
    lathe('bowl', [(r * a, z) for a, z in ((.001, 1.05), (.90, 1.10), (.935, 1.55), (.965, 1.72), (.99, 1.76), (1.0, 1.70), (.985, 1.50), (.93, .95), (.80, .35), (.60, -.05), (.44, -.30), (.42, -.54))], CLAY, 200, c)
    q = random.Random(9); V, F = [], []; n, k = 10, 6
    for _ in range(5200):
        a = q.uniform(0, math.tau); rr = r * .925 * math.sqrt(q.random()); x, y = rr * math.cos(a), rr * math.sin(a); z = 1.12 + .98 * (1 - (rr / r) ** 2) ** .8 + .16 * (float(vn(np.array([x * 1.6 + 9, y * 1.6 + 9, 1.]))) - .5) + q.uniform(-.10, .05); ln_, w_ = q.uniform(.150, .190), q.uniform(.052, .064); e = mathutils.Euler((q.gauss(0, .55), q.gauss(0, .55), q.uniform(0, math.tau))).to_matrix(); b0 = len(V)
        for j in range(k + 1):
            t = math.pi * j / k
            for i in range(n): p = e @ mathutils.Vector((ln_ * math.cos(t), w_ * math.sin(t) * math.cos(i / n * math.tau), w_ * .82 * math.sin(t) * math.sin(i / n * math.tau))); V.append((x + p.x, y + p.y, z + p.z))
        F += [(b0 + j * n + i, b0 + j * n + (i + 1) % n, b0 + (j + 1) * n + (i + 1) % n, b0 + (j + 1) * n + i) for j in range(k) for i in range(n)]
    add('rice', V, F, RICE, c)
def rest(c):
    """a small porcelain pillow for the chopsticks"""
    V, F = [], []; n, k = 24, 24
    for j in range(k + 1):
        for i in range(n + 1): u, v = i / n * 2 - 1, j / k * 2 - 1; V.append((u * .42, v * 1.05, .42 * (1 - abs(u) ** 4) ** .5 * (1 - abs(v) ** 6) ** .5 * (.80 + .20 * v * v)))
    for j in range(k):
        for i in range(n): a = j * (n + 1) + i; F.append((a, a + 1, a + n + 2, a + n + 1))
    return add('rest', V, F, CLAY, c, (0, 0, math.radians(-6)))
def area(name, loc, tgt, size, power, col, sy=None):
    l = bpy.data.lights.new(name, 'AREA'); l.size = size; l.energy = power; l.color = col
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (mathutils.Vector(tgt) - mathutils.Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
cam = bpy.data.cameras.new('c'); cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.dof.use_dof = True
W_, H_ = (1296, 2304) if TALL else (2560, 1072)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
if mode == 'plate':
    dish(); pile()
    if TALL:
        bowl((2.75, 8.75, 0), 3.0); stick((-3.9, -7.05, .10), (8.2, -7.95, .30)); stick((-4.1, -7.75, .10), (8.0, -8.95, .30)); rest((3.75, -8.0, -.40))
    else: stick((3.6, -4.2, .62), (12.5, 2.4, .1)); stick((3.9, -4.75, .62), (12.8, 1.7, .1))
    co.location = (0, 0, 24); cam.lens = 12 * 24 / (10.1 if TALL else 6.4); cam.dof.focus_distance = 23; cam.dof.aperture_fstop = 1.2; bg.inputs[0].default_value = (.5, .62, .9, 1); bg.inputs[1].default_value = .10
    area('key', (-9, 9, 9), (0, 0, .5), 3.2, 1500, (1, .80, .56), 5); area('rim', (8, 10, 5), (0, 0, .5), 2.5, 420, (1, .62, .32)); area('fill', (4, -12, 12), (0, 0, 0), 9, 200, (.55, .72, 1))
else:
    PC = (0.0, -.35, 3.35)
    if mode == 'back': dish(); pile(True)
    else:
        belly('hero', (1.55, 1.42, 1.50), 41, PC, (math.radians(-4), math.radians(7), math.radians(33)), B, 330)
        stick((-.98, -.62, 3.30), (6.6, 3.9, 9.2), .095, .23); stick((.62, -1.22, 3.42), (7.7, 2.5, 8.4), .095, .23)
        for i, (x, y, z, r) in enumerate(((-.33, -.40, 4.155, .19), (.18, -.10, 4.18, .165), (.10, -.72, 4.14, .15))): ring((x, y, z), (R.uniform(-.25, .25), R.uniform(-.25, .25), i), r, .085, 80 + i)
        # a drop of glaze gathering at the lowest corner
        pr = [(.001, -.330), (.045, -.322), (.080, -.292), (.098, -.245), (.100, -.200), (.086, -.140), (.062, -.080), (.048, -.020), (.056, .040), (.110, .110), (.18, .15)]; o = lathe('drop', pr, DROP, 48, (-.02, -1.18, 2.60))
    co.location = (-1.6, -11.2, 5.3); tgt = mathutils.Vector((.15, -.35, 3.12)); co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = 12 * (4.75 if TALL else 7.6); cam.dof.focus_distance = (mathutils.Vector((-.2, -1.0, 3.4)) - co.location).length; cam.dof.aperture_fstop = .11; bg.inputs[0].default_value = (.35, .45, .75, 1); bg.inputs[1].default_value = .05
    area('key', (-4.2, 6.8, 9.8) if alt else (-7, 4.5, 9.5), (0, -.3, 3), 2.2, 1150, (1, .78, .52), 4); area('back', (6.6, 6.6, 7.4) if alt else (4.5, 8.5, 6.5), (0, 0, 3), 2.0, 900, (1, .58, .27)); area('soft', (-3, -12, 9), (0, 0, 2.6), 5, 230, (1, .88, .74)); area('cool', (9, -4, 5), (0, 0, 3), 3, 130, (.50, .68, 1))
sc.render.film_transparent = mode == 'piece'; sc.render.resolution_x = W_; sc.render.resolution_y = H_; sc.render.resolution_percentage = int(100 * scale); sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .012; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 10; cy.transmission_bounces = 8; cy.caustics_reflective = False; cy.caustics_refractive = False; cy.sample_clamp_indirect = 5
sc.view_settings.view_transform = 'Raw'; im = sc.render.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '32'; im.color_mode = 'RGBA' if mode == 'piece' else 'RGB'; exr = out + '.exr'; sc.render.filepath = exr; bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(exr); im.alpha_mode = 'PREMUL'; w_, h_ = im.size; a = np.empty(w_ * h_ * 4, np.float32); im.pixels.foreach_get(a); c = 4 if mode == 'piece' else 3; a = a.reshape(h_, w_, 4)[::-1, :, :c]
open(out, 'wb').write(b'FIMG' + struct.pack('<4i', w_, h_, c, 3) + np.clip(a, 0, 60000).astype('<f2').tobytes()); print('saved', out, w_, h_, a[..., :3].mean(), a.max())
