"""Blender(bpy) 工具层：场景、网格、材质节点、灯光分组、EXR 读写。所有实拍质感镜头共用。"""
import bpy, numpy as np, os, sys, math, time
_h = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(_h, '..', 'engine'), os.path.join(_h, '..')]
W, H = 1920, 804
def reset(spp=32, w=W, h=H, bounces=4, denoise=True, thr=.02, exr=True, motion=False, seed=0):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles
    c.device = 'CPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = thr; c.use_denoising = denoise; c.denoiser = 'OPENIMAGEDENOISE'; c.seed = seed
    c.max_bounces = bounces; c.diffuse_bounces = min(bounces, 3); c.glossy_bounces = min(bounces, 3); c.transmission_bounces = bounces; c.transparent_max_bounces = 12; c.volume_bounces = 0
    c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6; c.blur_glossy = 1.0; c.use_light_tree = True
    r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; r.threads_mode = 'FIXED'; r.threads = int(os.environ.get('NT', '4')); r.use_persistent_data = True; r.film_transparent = False; r.use_motion_blur = motion
    r.image_settings.media_type = 'MULTI_LAYER_IMAGE' if hasattr(r.image_settings, 'media_type') else r.image_settings.file_format
    r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; r.image_settings.color_depth = '16'; r.image_settings.exr_codec = 'DWAA'
    sc.view_settings.view_transform = 'Raw' if 'Raw' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else sc.view_settings.view_transform
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg(0, 0, 0, 0); return sc
def bg(r, g, b, k, group=None):
    w = bpy.context.scene.world; n = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND') if any(x.type == 'BACKGROUND' for x in w.node_tree.nodes) else None
    if n is None: n = w.node_tree.nodes.new('ShaderNodeBackground'); o = w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(n.outputs[0], o.inputs[0])
    n.inputs[0].default_value = (r, g, b, 1); n.inputs[1].default_value = k
    if group: w.lightgroup = group
def groups(*names):
    vl = bpy.context.view_layer
    for n in names: vl.lightgroups.add(name=n)
def link(o, parent=None): bpy.context.scene.collection.objects.link(o); o.parent = parent; return o
# ---------- 网格 ----------
def grid_faces(n, a, b, close=False):
    """n 片 (a×b) 顶点网格的四边形索引；close 则 b 方向闭合"""
    i = np.arange(a - 1)[:, None]; j = np.arange(b if close else b - 1)[None]; j1 = (j + 1) % b
    q = np.stack([i * b + j, (i + 1) * b + j, (i + 1) * b + j1, i * b + j1], -1).reshape(-1, 4); return (q[None] + (np.arange(n) * a * b)[:, None, None]).reshape(-1, 4)
def mesh(name, co, faces, mat=None, smooth=True, attrs=None, parent=None, obj=True):
    co = np.asarray(co, np.float32).reshape(-1, 3); me = bpy.data.meshes.new(name); me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel())
    if isinstance(faces, np.ndarray): f = faces.astype(np.int32); nl = f.size; st = np.arange(0, nl, f.shape[1], dtype=np.int32); fl = f.ravel(); nf = len(f)
    else: ln = np.array([len(x) for x in faces]); st = np.concatenate([[0], np.cumsum(ln)[:-1]]).astype(np.int32); fl = np.concatenate([np.asarray(x) for x in faces]).astype(np.int32); nl = len(fl); nf = len(faces)
    me.loops.add(nl); me.loops.foreach_set('vertex_index', fl); me.polygons.add(nf); me.polygons.foreach_set('loop_start', st)
    me.update(calc_edges=True); me.validate()
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    else: me.polygons.foreach_set('use_smooth', np.zeros(len(me.polygons), bool))
    for k, v in (attrs or {}).items():
        v = np.asarray(v, np.float32); vec = v.ndim == 2; a = me.attributes.new(k, 'FLOAT_VECTOR' if vec else 'FLOAT', 'POINT'); a.data.foreach_set('vector' if vec else 'value', v.ravel())
    if mat: me.materials.append(mat)
    if not obj: return me
    return link(bpy.data.objects.new(name, me), parent)
def update(ob, co): ob.data.vertices.foreach_set('co', np.asarray(co, np.float32).ravel()); ob.data.update()
def inst(name, me, loc, rot=(0, 0, 0), scale=1., parent=None):
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot; o.scale = (scale,) * 3 if np.isscalar(scale) else scale; return link(o, parent)
def box(sx=1, sy=1, sz=1, bevel=0.):
    v = np.array([[x, y, z] for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)]) * [sx, sy, sz]; return v, np.array([[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]])
def lathe(prof, n=64, cap=True):
    """绕 X 轴旋转体；prof=[(x,r)...]"""
    p = np.asarray(prof, float); a = np.linspace(0, 2 * np.pi, n, endpoint=False); v = np.stack([np.repeat(p[:, :1], n, 1), p[:, 1:2] * np.cos(a), p[:, 1:2] * np.sin(a)], -1).reshape(-1, 3); return v, grid_faces(1, len(p), n, True)
class Join:
    """累积多块几何，合成一个网格（几千个零件也只有一次绘制）"""
    def __init__(s): s.v, s.f, s.n, s.m = [], [], 0, []
    def add(s, v, f, loc=(0, 0, 0), R=None, scale=1., m=0):
        v = np.asarray(v, float) * scale; v = v @ np.asarray(R).T if R is not None else v; s.v.append(v + np.asarray(loc, float)); s.f.append(np.asarray(f) + s.n); s.m.append(np.full(len(f), m)); s.n += len(v); return s
    def build(s, name, mats, smooth=False, parent=None, obj=True):
        co = np.concatenate(s.v); q = [f for f in s.f]; quad = all(f.shape[1] == 4 for f in q); fs = np.concatenate(q) if quad else [list(x) for f in q for x in f]
        o = mesh(name, co, fs, None, smooth, parent=parent, obj=obj); me = o.data if obj else o
        for m in mats: me.materials.append(m)
        mi = np.concatenate(s.m).astype(np.int32)
        if len(mi) == len(me.polygons): me.polygons.foreach_set('material_index', mi)
        return o
def rot(ax, a): c, s = math.cos(a), math.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
def bevel(o, w=.01, seg=2, angle=40):
    m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.harden_normals = False; return o
# ---------- 材质节点 ----------
class NT_:
    """极简节点构造：n('Principled', {'Base Color': x}) 返回节点；n.o(节点,'输出名') 取插口"""
    AL = dict(Principled='ShaderNodeBsdfPrincipled', Emission='ShaderNodeEmission', Mix='ShaderNodeMix', Math='ShaderNodeMath', VMath='ShaderNodeVectorMath', Noise='ShaderNodeTexNoise', Voronoi='ShaderNodeTexVoronoi', Wave='ShaderNodeTexWave', Ramp='ShaderNodeValToRGB', Coord='ShaderNodeTexCoord', Attr='ShaderNodeAttribute',
              Bump='ShaderNodeBump', AddS='ShaderNodeAddShader', MixS='ShaderNodeMixShader', Translucent='ShaderNodeBsdfTranslucent', Diffuse='ShaderNodeBsdfDiffuse', Glossy='ShaderNodeBsdfAnisotropic', Glass='ShaderNodeBsdfGlass', Transparent='ShaderNodeBsdfTransparent', Geo='ShaderNodeNewGeometry', Map='ShaderNodeMapping', Range='ShaderNodeMapRange', Fresnel='ShaderNodeFresnel', Layer='ShaderNodeLayerWeight',
              Brick='ShaderNodeTexBrick', Sep='ShaderNodeSeparateXYZ', Comb='ShaderNodeCombineXYZ', Img='ShaderNodeTexImage', ObjInfo='ShaderNodeObjectInfo', Path='ShaderNodeLightPath', RGB='ShaderNodeRGB', AO='ShaderNodeAmbientOcclusion', Vol='ShaderNodeVolumePrincipled', Scatter='ShaderNodeVolumeScatter', Bevel='ShaderNodeBevel')
    def __init__(s, name, tree=None):
        if tree is None: s.m = bpy.data.materials.new(name); s.m.use_nodes = True; tree = s.m.node_tree
        s.t = tree; s.t.nodes.clear()
    def __call__(s, kind, inp=None, **props):
        n = s.t.nodes.new(s.AL.get(kind, kind))
        for k, v in props.items(): setattr(n, k, v)
        for k, v in (inp or {}).items():
            q = n.inputs[k]
            if isinstance(v, bpy.types.Node): v = v.outputs[0]
            if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, q)
            elif isinstance(v, (tuple, list)) and len(v) == 3 and q.type == 'RGBA': q.default_value = (*v, 1)
            else: q.default_value = v
        return n
    def math(s, op, a, b=None, c=None, clamp=False): return s('Math', {k: v for k, v in enumerate((a, b, c)) if v is not None}, operation=op, use_clamp=clamp)
    def mix(s, f, a, b, mode='MIX'):
        n = s('Mix', data_type='RGBA', blend_type=mode); s._set(n.inputs[0], f); s._set(n.inputs[6], a); s._set(n.inputs[7], b); return n.outputs[2]
    def _set(s, q, v):
        if isinstance(v, bpy.types.Node): v = v.outputs[0]
        if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, q)
        elif isinstance(v, (tuple, list)) and len(v) == 3 and q.type == 'RGBA': q.default_value = (*v, 1)
        else: q.default_value = v
    def ramp(s, f, stops, interp='LINEAR'):
        n = s('Ramp', {0: f}); r = n.color_ramp; r.interpolation = interp
        while len(r.elements) < len(stops): r.elements.new(.5)
        for e, (p, c) in zip(r.elements, stops): e.position = p; e.color = (*c, 1) if not np.isscalar(c) else (c, c, c, 1)
        return n.outputs[0]
    def attr(s, name, out='Fac'): return s('Attr', attribute_name=name).outputs[out]
    def rng(s, v, a, b, c=0., d=1., smooth=True): return s('Range', {0: v, 1: a, 2: b, 3: c, 4: d}, interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR')
    def out(s, surf=None, vol=None, disp=None):
        o = s('ShaderNodeOutputMaterial')
        for q, v in (('Surface', surf), ('Volume', vol), ('Displacement', disp)):
            if v is not None: s._set(o.inputs[q], v)
        return s.m
def emis(name, col, k): n = NT_(name); return n.out(n('Emission', {'Color': col, 'Strength': k}))
def pbr(name, col, rough=.5, metal=0., **kw): n = NT_(name); return n.out(n('Principled', {'Base Color': col, 'Roughness': rough, 'Metallic': metal, **kw}))
# ---------- 灯光与相机 ----------
def light(kind, loc, col, power, size=.1, look=None, group=None, size_y=None, spot=None, angle=None, blend=.5, vis=False):
    l = bpy.data.lights.new('l', kind); l.color = col; l.energy = power
    if kind == 'AREA': l.size = size; l.shape = 'RECTANGLE' if size_y else 'DISK'; l.size_y = size_y or size
    elif kind == 'SUN': l.angle = angle or .01
    else: l.shadow_soft_size = size
    if kind == 'SPOT': l.spot_size = math.radians(spot or 45); l.spot_blend = blend
    o = bpy.data.objects.new('l', l); o.location = loc; link(o)
    if look is not None: aim(o, look)
    if group: o.lightgroup = group
    o.visible_camera = vis; return o
def aim(o, tgt, roll=0.):
    from mathutils import Vector, Matrix
    d = (Vector(tgt) - Vector(o.location)).normalized(); up = Vector((0, 0, 1)) if abs(d.z) < .999 else Vector((0, 1, 0)); r = d.cross(up).normalized(); u = r.cross(d); m = Matrix((r, u, -d)).transposed()
    if roll: m = m @ Matrix.Rotation(roll, 3, 'Z')
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = m.to_quaternion()
def camera(loc, look, fov=40, roll=0., focus=None, fstop=2.8, shift=(0, 0), clip=(.01, 20000), blades=0, ratio=1.0, scale=1.0):
    """fov 水平视角；focus 对焦点；ratio>1 为变形镜头的椭圆焦外"""
    c = bpy.data.cameras.new('c'); c.sensor_width = 36; c.lens_unit = 'FOV'; c.angle = math.radians(fov); c.shift_x, c.shift_y = shift; c.clip_start, c.clip_end = clip
    o = bpy.data.objects.new('c', c); o.location = loc; link(o); aim(o, look, roll); bpy.context.scene.camera = o
    if focus is not None: d = c.dof; d.use_dof = True; d.focus_distance = float(np.linalg.norm(np.array(focus) - np.array(loc))) if not np.isscalar(focus) else focus; d.aperture_fstop = fstop; d.aperture_blades = blades; d.aperture_ratio = ratio
    return o
def match(o, C):
    """让 Blender 相机与引擎相机 core.Cam 完全重合，两套画面才能逐像素合成"""
    from mathutils import Matrix
    if o is None: o = camera((0, 0, 1), (0, 0, 0)); 
    o.rotation_mode = 'QUATERNION'; m = np.eye(4); m[:3, 0] = C.r; m[:3, 1] = -np.asarray(C.d); m[:3, 2] = -np.asarray(C.f); m[:3, 3] = C.pos; o.matrix_world = Matrix(m.tolist())
    o.data.angle = 2 * math.atan(.5 * C.w / C.foc); o.data.shift_x = .5 - C.cx / C.w; o.data.shift_y = (C.cy - .5 * C.h) / C.w; return o
def project(cam, pts, w=W, h=H):
    """世界点 -> 像素坐标与深度"""
    m = np.array(cam.matrix_world.inverted()) if False else None
    from mathutils import Vector
    bpy.context.view_layer.update(); M = np.array(cam.matrix_world.inverted()); p = np.c_[np.asarray(pts, float), np.ones(len(pts))] @ M.T; f = .5 * w / math.tan(cam.data.angle / 2); z = -p[:, 2]
    return np.stack([w * (.5 - cam.data.shift_x) + p[:, 0] / z * f, h * .5 + w * cam.data.shift_y - p[:, 1] / z * f], -1), z
# ---------- 渲染与读取 ----------
def render(path, quiet=True):
    sc = bpy.context.scene; sc.render.filepath = path; t = time.time()
    if quiet:
        sys.stdout.flush(); fd = os.dup(1); nul = os.open(os.devnull, os.O_WRONLY); os.dup2(nul, 1)
        try: bpy.ops.render.render(write_still=True)
        finally: sys.stdout.flush(); os.dup2(fd, 1); os.close(fd); os.close(nul)
    else: bpy.ops.render.render(write_still=True)
    return time.time() - t
def read(path):
    """多层 EXR -> {层名: HxWxC float32}"""
    import OpenEXR
    out = {}
    with OpenEXR.File(path, separate_channels=True) as f:
        for part in f.parts:
            ch = part.channels; g = {}
            for k in ch: a, b = k.rsplit('.', 1) if '.' in k else ('', k); g.setdefault(a, {})[b] = ch[k].pixels
            for a, d in g.items():
                ks = [k for k in 'RGBA' if k in d] or [k for k in 'XYZ' if k in d] or sorted(d); out[a.split('.', 1)[-1] if a.startswith('ViewLayer') else a] = np.stack([d[k] for k in ks], -1).astype(np.float32)
    return out
# ---------- OIDN（直接调用 bpy 自带的动态库，给每个灯光分组单独降噪） ----------
_oidn = None
def denoise(img, albedo=None, normal=None, quality=6):
    """quality: 4 快 / 5 平衡 / 6 高"""
    global _oidn; import ctypes as C
    if _oidn is None:
        L = C.CDLL(os.path.join(__import__('importlib.util').util.find_spec('bpy').submodule_search_locations[0], 'lib', 'libOpenImageDenoise.so.2')); vp = C.c_void_p
        for f, r, a in (('oidnNewDevice', vp, [C.c_int]), ('oidnCommitDevice', None, [vp]), ('oidnNewFilter', vp, [vp, C.c_char_p]), ('oidnSetSharedFilterImage', None, [vp, C.c_char_p, vp, C.c_int] + [C.c_size_t] * 5), ('oidnSetFilterBool', None, [vp, C.c_char_p, C.c_bool]), ('oidnSetFilterInt', None, [vp, C.c_char_p, C.c_int]), ('oidnCommitFilter', None, [vp]), ('oidnExecuteFilter', None, [vp]), ('oidnReleaseFilter', None, [vp]), ('oidnGetDeviceError', C.c_int, [vp, C.POINTER(C.c_char_p)])):
            q = getattr(L, f); q.restype = r; q.argtypes = a
        d = L.oidnNewDevice(0); L.oidnCommitDevice(d); _oidn = (L, d)
    L, d = _oidn; h, w = img.shape[:2]; src = np.ascontiguousarray(img[..., :3], np.float32); out = np.empty_like(src); f = L.oidnNewFilter(d, b'RT'); keep = [src, out]
    def st(n, a): L.oidnSetSharedFilterImage(f, n, a.ctypes.data, 3, w, h, 0, 0, 0)
    st(b'color', src); st(b'output', out)
    if albedo is not None: a = np.ascontiguousarray(np.clip(albedo[..., :3], 0, 1), np.float32); keep.append(a); st(b'albedo', a)
    if normal is not None and albedo is not None: b = np.ascontiguousarray(normal[..., :3], np.float32); keep.append(b); st(b'normal', b)
    L.oidnSetFilterBool(f, b'hdr', True); L.oidnSetFilterInt(f, b'quality', quality); L.oidnCommitFilter(f); L.oidnExecuteFilter(f); L.oidnReleaseFilter(f); return out
def aux():
    """写出降噪引导层（反照率、法线）"""
    bpy.context.view_layer.cycles.denoising_store_passes = True
