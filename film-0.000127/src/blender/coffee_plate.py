"""Top-down plate: a winter afternoon desk in 1961, a white mug of black coffee, a fan-fold print-out, a pencil.
Scale: 1 unit = the unit used by s_storm.h (coffee radius 2.30). Camera looks straight down from h=4.64, focal 1.6 half-heights.
Output: linear half-float FIMG, 3072x1286. usage: python coffee_plate.py <out.fimg> [scale] [samples] [tall]"""
import bpy, sys, math, random, struct, numpy as np
TALL = 'tall' in sys.argv; sys.argv = [a for a in sys.argv if a != 'tall']; out = sys.argv[1]; scale = float(sys.argv[2]) if len(sys.argv) > 2 else 1; spp = int(sys.argv[3]) if len(sys.argv) > 3 else 256
random.seed(1961); C = bpy.context; bpy.ops.wm.read_factory_settings(use_empty=True); sc = C.scene
def mat(name): m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; return m, nt, nt.nodes['Principled BSDF']
def node(nt, t, **k):
    n = nt.nodes.new(t)
    for a, v in k.items():
        if a.startswith('i_'): n.inputs[a[2:].replace('_', ' ')].default_value = v
        else: setattr(n, a, v)
    return n
def obj(me, name, m, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if m: o.data.materials.append(m)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o
def lathe(name, prof, m, seg=256):
    v, f = [], []
    for r, z in prof:
        for i in range(seg): a = i / seg * math.tau; v.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(prof) - 1):
        for i in range(seg): a, b = j * seg + i, j * seg + (i + 1) % seg; f.append((a, b, b + seg, a + seg))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); return obj(me, name, m)
# ---- table: dark walnut veneer, worn varnish
m, nt, b = mat('wood'); L = nt.links; tc = node(nt, 'ShaderNodeTexCoord'); mp = node(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.11, 1.5, 1.5); mp.inputs['Rotation'].default_value = (0, 0, .05); L.new(tc.outputs['Object'], mp.inputs['Vector'])
nz = node(nt, 'ShaderNodeTexNoise', i_Scale=1.6, i_Detail=8.0, i_Roughness=.62, i_Distortion=1.1); L.new(mp.outputs[0], nz.inputs['Vector']); fine = node(nt, 'ShaderNodeTexNoise', i_Scale=22.0, i_Detail=4.0, i_Roughness=.7); L.new(mp.outputs[0], fine.inputs['Vector'])
cr = node(nt, 'ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = .30; e[0].color = (.020, .0085, .0045, 1); e[1].position = .72; e[1].color = (.135, .060, .026, 1); x = e.new(.5); x.color = (.062, .026, .012, 1); L.new(nz.outputs['Fac'], cr.inputs[0])
mx = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mx.inputs[0].default_value = .55; L.new(cr.outputs[0], mx.inputs[6]); fr = node(nt, 'ShaderNodeValToRGB'); fr.color_ramp.elements[0].position = .35; fr.color_ramp.elements[0].color = (.25, .25, .25, 1); fr.color_ramp.elements[1].position = .6; L.new(fine.outputs['Fac'], fr.inputs[0]); L.new(fr.outputs[0], mx.inputs[7]); L.new(mx.outputs[2], b.inputs['Base Color'])
wr = node(nt, 'ShaderNodeTexNoise', i_Scale=2.2, i_Detail=5.0); L.new(tc.outputs['Object'], wr.inputs['Vector']); mr = node(nt, 'ShaderNodeMapRange'); mr.inputs[1].default_value = .3; mr.inputs[2].default_value = .7; mr.inputs[3].default_value = .22; mr.inputs[4].default_value = .42; L.new(wr.outputs['Fac'], mr.inputs[0]); L.new(mr.outputs[0], b.inputs['Roughness']); bp = node(nt, 'ShaderNodeBump', i_Strength=.10, i_Distance=.02); L.new(fine.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
Z0 = -3.4; me = bpy.data.meshes.new('t'); me.from_pydata([(-14, -9, Z0), (14, -9, Z0), (14, 9, Z0), (-14, 9, Z0)], [], [(0, 1, 2, 3)]); obj(me, 'table', m, smooth=False)
# ---- mug: heavy diner china, cream-white, slightly crazed glaze
m, nt, b = mat('china'); L = nt.links; b.inputs['Base Color'].default_value = (.74, .69, .60, 1); b.inputs['Roughness'].default_value = .10; b.inputs['Coat Weight'].default_value = .6; b.inputs['Coat Roughness'].default_value = .04; b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (.12, .08, .05)
nz = node(nt, 'ShaderNodeTexNoise', i_Scale=1.3, i_Detail=2.0); bp = node(nt, 'ShaderNodeBump', i_Strength=.05, i_Distance=.05); L.new(nz.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal']); china = m
rim = [(2.02, -3.2), (2.18, -2.6), (2.27, -1.4), (2.30, -.35), (2.315, 0), (2.33, .16), (2.36, .26), (2.42, .33), (2.50, .355), (2.58, .33), (2.645, .25), (2.67, .12), (2.66, -.3), (2.62, -1.6), (2.50, -2.8), (2.30, -3.32), (1.9, -3.4)]
lathe('mug', rim, china)
# a thin blue-green ring under the lip, as on every canteen mug of the time
m, nt, b = mat('ring'); b.inputs['Base Color'].default_value = (.02, .075, .060, 1); b.inputs['Roughness'].default_value = .12; lathe('band', [(2.675, .05), (2.682, .02), (2.680, -.10), (2.673, -.13)], m)
# handle
cu = bpy.data.curves.new('h', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .235; cu.bevel_resolution = 12; cu.resolution_u = 32; s = cu.splines.new('BEZIER'); pts = [((2.5, 0, -.45), (2.2, 0, -.42), (3.1, 0, -.42)), ((3.78, 0, -1.35), (3.80, 0, -.75), (3.76, 0, -2.0)), ((2.45, 0, -2.45), (3.0, 0, -2.5), (2.2, 0, -2.42))]; s.bezier_points.add(2)
for q, (c, l, r) in zip(s.bezier_points, pts): q.co, q.handle_left, q.handle_right = c, l, r
o = bpy.data.objects.new('handle', cu); sc.collection.objects.link(o); o.data.materials.append(china); o.rotation_euler = (0, 0, math.radians(41)); o.scale = (1, .82, 1)
# ---- coffee: near-black body; the moving surface is added later, so keep it dark and mirror-smooth with a meniscus
m, nt, b = mat('coffee'); b.inputs['Base Color'].default_value = (.0075, .0027, .0010, 1); b.inputs['Roughness'].default_value = .035; b.inputs['IOR'].default_value = 1.34
lathe('coffee', [(0.001, 0), (1.2, 0), (2.0, 0), (2.20, .004), (2.27, .018), (2.305, .050), (2.318, .085)], m)
# ---- fan-fold print-out, creased, with columns of weather
def paper(name, w, h, loc, rot, seed, curl):
    n, k = 60, 60; rnd = random.Random(seed); v, f, uv = [], [], []
    for j in range(k + 1):
        for i in range(n + 1):
            x, y = (i / n - .5) * w, (j / k - .5) * h; z = curl * ((i / n) ** 6) * .8 + curl * ((1 - j / k) ** 8) * .5 + .012 * math.sin(x * 2.1 + seed) * math.sin(y * 1.3); v.append((x, y, z))
    for j in range(k):
        for i in range(n): a = j * (n + 1) + i; f.append((a, a + 1, a + n + 2, a + n + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); ul = me.uv_layers.new(name='uv')
    for p in me.polygons:
        for li in p.loop_indices: vi = me.loops[li].vertex_index; ul.data[li].uv = ((vi % (n + 1)) / n, (vi // (n + 1)) / k)
    return obj(me, name, None, loc, rot)
from PIL import Image, ImageDraw, ImageFont
import os
S = os.environ.get('FILM_SCRATCH', '/tmp/claude-0/s/515785261087/scratchpad')
def sheet(seed, W=2400, H=1700):
    """twelve variables, printed to three decimals: a real integration of Lorenz's equations, not filler"""
    im = Image.new('L', (W, H), 255); d = ImageDraw.Draw(im); ft = None
    ft = ImageFont.truetype(S + '/fonts/CourierPrime-Regular.ttf', 37)
    st = [np.array([1.0 + .1 * k + seed, 1.0, 20 + k * .3]) for k in range(5)]; y = 90
    while y < H - 60:
        row = ''
        for k in range(5):
            s = st[k]
            for _ in range(12): dx = np.array([10 * (s[1] - s[0]), s[0] * (28 - s[2]) - s[1], s[0] * s[1] - 8 / 3 * s[2]]); s = s + dx * .005
            st[k] = s; row += f'{s[0] / 40 + .5:8.3f}{s[2] / 50:8.3f}'
        d.text((120, y), row.replace('0.', ' .') if False else row, font=ft, fill=int(26 * random.random())); y += 47
    for yy in range(60, H, 113):
        for xx in (44, W - 44): d.ellipse((xx - 15, yy - 15, xx + 15, yy + 15), fill=128)
    return np.asarray(im, np.float32) / 255
def pmat(name, seed):
    a = sheet(seed); h, w = a.shape; im = bpy.data.images.new(name, w, h, float_buffer=True, is_data=True); px = np.ones((h, w, 4), np.float32); px[..., :3] = a[::-1, :, None]; im.pixels.foreach_set(px.ravel()); im.update()
    m, nt, b = mat(name); L = nt.links; t = node(nt, 'ShaderNodeTexImage', interpolation='Cubic'); t.image = im; band = node(nt, 'ShaderNodeTexCoord'); sep = node(nt, 'ShaderNodeSeparateXYZ'); L.new(band.outputs['UV'], sep.inputs[0]); wv = node(nt, 'ShaderNodeMath', operation='MULTIPLY'); wv.inputs[1].default_value = 9.0; L.new(sep.outputs[1], wv.inputs[0]); f1 = node(nt, 'ShaderNodeMath', operation='FRACT'); L.new(wv.outputs[0], f1.inputs[0]); gt = node(nt, 'ShaderNodeMath', operation='GREATER_THAN'); gt.inputs[1].default_value = .5; L.new(f1.outputs[0], gt.inputs[0])
    c = node(nt, 'ShaderNodeMix', data_type='RGBA'); c.inputs[6].default_value = (.70, .62, .47, 1); c.inputs[7].default_value = (.53, .60, .44, 1); L.new(gt.outputs[0], c.inputs[0]); mu = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mu.inputs[0].default_value = .97; L.new(c.outputs[2], mu.inputs[6]); L.new(t.outputs[0], mu.inputs[7]); L.new(mu.outputs[2], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .82; b.inputs['Subsurface Weight'].default_value = .1; b.inputs['Subsurface Radius'].default_value = (.05, .04, .03); return m
p1 = paper('p1', 8.4, 7.2, (-6.1, 1.2, Z0 + .05), (0, 0, math.radians(8.5)), 1, .55); p1.data.materials.append(pmat('print1', 1)); p2 = paper('p2', 8.4, 7.2, (6.2, -4.3, Z0 + .03), (0, 0, math.radians(-15)), 2, .9); p2.data.materials.append(pmat('print2', 2))
# ---- pencil
m, nt, b = mat('paint'); b.inputs['Base Color'].default_value = (.62, .235, .015, 1); b.inputs['Roughness'].default_value = .25; b.inputs['Coat Weight'].default_value = .5; bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.155, depth=5.4, location=(-5.6, -1.35, Z0 + .26), rotation=(math.pi / 2, 0, math.radians(62))); C.object.data.materials.append(m)
m2, nt, b = mat('woodtip'); b.inputs['Base Color'].default_value = (.56, .36, .20, 1); b.inputs['Roughness'].default_value = .6; ax = np.array([-math.sin(math.radians(62)), math.cos(math.radians(62))]) * -1
def along(k): return (-5.6 + ax[0] * k, -1.35 + ax[1] * k, Z0 + .26)
bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=.155, radius2=.03, depth=.62, location=along(3.01), rotation=(math.pi / 2, 0, math.radians(62))); C.object.data.materials.append(m2)
m3, nt, b = mat('lead'); b.inputs['Base Color'].default_value = (.02, .02, .022, 1); b.inputs['Roughness'].default_value = .3; bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=.032, radius2=.004, depth=.13, location=along(3.38), rotation=(math.pi / 2, 0, math.radians(62))); C.object.data.materials.append(m3)
# ---- coffee stain ring from the previous cup: the first 0
m, nt, b = mat('stain'); L = nt.links; tr = node(nt, 'ShaderNodeBsdfTransparent'); mixs = node(nt, 'ShaderNodeMixShader'); b.inputs['Base Color'].default_value = (.030, .012, .004, 1); b.inputs['Roughness'].default_value = .5; out_ = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]; tcx = node(nt, 'ShaderNodeTexCoord'); ln = node(nt, 'ShaderNodeVectorMath', operation='LENGTH'); L.new(tcx.outputs['Object'], ln.inputs[0]); rp = node(nt, 'ShaderNodeValToRGB'); E_ = rp.color_ramp; E_.elements[0].position = .855; E_.elements[0].color = (0, 0, 0, 1); E_.elements[1].position = .985; E_.elements[1].color = (0, 0, 0, 1)
for ps, v in ((.875, .75), (.90, .30), (.945, .42), (.962, 1.0), (.975, .5)): q = E_.elements.new(ps); q.color = (v, v, v, 1)
L.new(ln.outputs['Value'], rp.inputs[0]); nn = node(nt, 'ShaderNodeTexNoise', i_Scale=1.7, i_Detail=5.0); L.new(tcx.outputs['Object'], nn.inputs['Vector']); r2 = node(nt, 'ShaderNodeMapRange'); r2.inputs[1].default_value = .38; r2.inputs[2].default_value = .66; L.new(nn.outputs['Fac'], r2.inputs[0]); mu = node(nt, 'ShaderNodeMath', operation='MULTIPLY'); L.new(rp.outputs[0], mu.inputs[0]); L.new(r2.outputs[0], mu.inputs[1]); L.new(mu.outputs[0], mixs.inputs[0]); L.new(tr.outputs[0], mixs.inputs[1]); L.new(b.outputs[0], mixs.inputs[2]); L.new(mixs.outputs[0], out_.inputs['Surface']); me = bpy.data.meshes.new('stain'); n = 96; me.from_pydata([(0, 0, 0)] + [(math.cos(i / n * math.tau), math.sin(i / n * math.tau), 0) for i in range(n)], [], [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]); so = obj(me, 'stain', m, (-6.4, 2.25, Z0 + .16), smooth=False); so.scale = (2.1, 2.1, 1)
# ---- light: low winter sun through a window with muntins, cool sky fill
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 5.2; sun.angle = math.radians(1.1); sun.color = (1, .74, .47); o = bpy.data.objects.new('sun', sun); sc.collection.objects.link(o); d = np.array([.86, -.42, -.52]); import mathutils; o.rotation_euler = mathutils.Vector(d).to_track_quat('-Z', 'Y').to_euler()
m, nt, b = mat('frame'); b.inputs['Base Color'].default_value = (.4, .4, .4, 1)
def bar(p, s): bpy.ops.mesh.primitive_cube_add(size=1, location=p, scale=s); ob = C.object; ob.data.materials.append(m); ob.visible_camera = False; ob.visible_glossy = False
D = d / np.linalg.norm(d); base = np.array([-.4, .1, 0.]) - D * 16; rx = np.array([-D[1], D[0], 0]); rx /= np.linalg.norm(rx)
ang = math.atan2(rx[1], rx[0])
def barr(u, w, sx, sz): p = base + rx * u + np.array([0, 0, w]); bar(tuple(p), (sx, .1, sz)); C.object.rotation_euler = (0, 0, ang)
barr(-3.1, 0, .34, 30); barr(4.3, 0, .34, 30); barr(0, 3.2, 40, .30); barr(0, -4.1, 40, .30); barr(-15, 0, 16, 40); barr(16.5, 0, 16, 40)
ar = bpy.data.lights.new('sky', 'AREA'); ar.shape = 'RECTANGLE'; ar.size = 9; ar.size_y = 7; ar.energy = 520; ar.color = (.50, .69, 1); o = bpy.data.objects.new('sky', ar); sc.collection.objects.link(o); o.location = (-13, 6, 7.5); o.rotation_euler = mathutils.Vector((13, -6, -9.5)).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .47, .72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .06
# ---- camera: straight down, focal length 1.6 half-heights
cam = bpy.data.cameras.new('c'); cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; cam.lens = 1.6 * 12; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, 0, 4.64); sc.camera = co; cam.dof.use_dof = True; cam.dof.focus_distance = 4.5; cam.dof.aperture_fstop = .55
W, H = 3072, 1286
if TALL: co.location = (0, 0, 9.6); co.rotation_euler = (0, 0, math.pi / 2); cam.dof.focus_distance = 9.46; W, H = 1620, 2880  # the upright film: the desk turned a quarter, the window at the top, the whole mug across the width
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = int(100 * scale); sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .012; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 8; cy.caustics_reflective = False; cy.caustics_refractive = False; cy.sample_clamp_indirect = 6
sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'; sc.render.image_settings.exr_codec = 'ZIP'; exr = out + '.exr'; sc.render.filepath = exr; bpy.ops.render.render(write_still=True)
im = bpy.data.images.load(exr); w_, h_ = im.size; a = np.empty(w_ * h_ * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h_, w_, 4)[::-1, :, :3]
open(out, 'wb').write(b'FIMG' + struct.pack('<4i', w_, h_, 3, 3) + np.clip(a, 0, 60000).astype('<f2').tobytes()); print('saved', out, w_, h_, a.mean(), a.max())
