"""3D 小片工具箱：建模、打光、逐帧摆姿势、渲染。

动画写法：每部片子给一个 pose(t)，在里面直接设物体的位置、旋转、缩放。
bake() 按帧调用 pose 并打关键帧，这样 Cycles 能算出真实的动态模糊；
镜头切换处多打一个紧贴切点的关键帧，防止前后两个镜头糊在一起。
"""
import math
import os
import time
import warnings

warnings.filterwarnings("ignore", category=DeprecationWarning)
import bpy
from mathutils import Euler, Matrix, Vector

FPS = 24
MOVERS = []          # 需要打关键帧的物体
LIVE = []            # 每帧渲染前调用的函数（改网格顶点之类）


# ---------- 时间函数 ----------
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def seg(t, a, b):
    """t 在 a..b 之间走了多少，0..1。"""
    return clamp((t - a) / (b - a)) if b > a else float(t >= a)


def smooth(x):
    return x * x * (3 - 2 * x)


def ease_out(x, p=3):
    return 1 - (1 - x) ** p


def ease_in(x, p=3):
    return x ** p


def back(x, s=1.9):
    """冲过头再回来。"""
    x -= 1
    return 1 + x * x * ((s + 1) * x + s)


def spring(t, freq=4.0, damp=6.0):
    """t<0 为 0，之后从 1 开始衰减振荡，用于撞击后的抖动。"""
    return 0.0 if t < 0 else math.exp(-damp * t) * math.cos(2 * math.pi * freq * t)


def mix(a, b, x):
    if isinstance(a, (tuple, list, Vector)):
        return tuple(p + (q - p) * x for p, q in zip(a, b))
    return a + (b - a) * x


# ---------- 场景 ----------
def reset(w=576, h=1024, samples=12, bounces=4):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MOVERS.clear()
    LIVE.clear()
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    sc = bpy.context.scene
    r = sc.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.fps = FPS
    r.use_persistent_data = True
    r.use_motion_blur = True
    r.motion_blur_shutter = 0.45
    r.motion_blur_position = "START"
    r.image_settings.file_format = "PNG"
    c = sc.cycles
    c.device = "CPU"
    c.samples = samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.03
    c.use_denoising = True
    c.denoiser = "OPENIMAGEDENOISE"
    c.max_bounces = bounces
    c.diffuse_bounces = 2
    c.glossy_bounces = 2
    c.transmission_bounces = 4
    c.transparent_max_bounces = 6
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    return sc


def sky(top, bottom, strength=1.0, seen_top=None, seen_bottom=None):
    """上下渐变的天空。seen_* 只影响镜头里看到的颜色，不影响照明。"""
    w = bpy.data.worlds.new("sky")
    bpy.context.scene.world = w
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    n.clear()
    out = n.new("ShaderNodeOutputWorld")
    co = n.new("ShaderNodeTexCoord")
    sep = n.new("ShaderNodeSeparateXYZ")
    l.new(co.outputs["Generated"], sep.inputs[0])
    mr = n.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.12
    mr.inputs["From Max"].default_value = 0.55
    l.new(sep.outputs["Z"], mr.inputs["Value"])

    def ramp(a, b, s):
        a, b = (hexc(v) if isinstance(v, str) else v for v in (a, b))
        cr = n.new("ShaderNodeValToRGB")
        cr.color_ramp.elements[0].color = (*a, 1)
        cr.color_ramp.elements[1].color = (*b, 1)
        l.new(mr.outputs[0], cr.inputs[0])
        bg = n.new("ShaderNodeBackground")
        bg.inputs[1].default_value = s
        l.new(cr.outputs[0], bg.inputs[0])
        return bg

    a = ramp(bottom, top, strength)
    b = ramp(seen_bottom or bottom, seen_top or top, 1.0)
    lp = n.new("ShaderNodeLightPath")
    m = n.new("ShaderNodeMixShader")
    l.new(lp.outputs["Is Camera Ray"], m.inputs[0])
    l.new(a.outputs[0], m.inputs[1])
    l.new(b.outputs[0], m.inputs[2])
    l.new(m.outputs[0], out.inputs[0])


def hexc(s):
    """#rrggbb → 线性颜色。"""
    s = s.lstrip("#")
    v = [int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v)


def mat(name, color, rough=0.45, sss=0.0, metal=0.0, emit=0.0, coat=0.0, trans=0.0,
        noise=None, bump=None, alpha=1.0):
    """noise=(颜色2, 尺度, 强度)；bump=(尺度, 强度)。"""
    if isinstance(color, str):
        color = hexc(color)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Radius"].default_value = (0.25, 0.12, 0.08)
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.08
    b.inputs["Transmission Weight"].default_value = trans
    b.inputs["Alpha"].default_value = alpha
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    if noise or bump:
        co = n.new("ShaderNodeTexCoord")
    if noise:
        c2, sc, k = noise
        c2 = hexc(c2) if isinstance(c2, str) else c2
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = sc
        l.new(co.outputs["Object"], t.inputs["Vector"])
        cr = n.new("ShaderNodeValToRGB")
        cr.color_ramp.elements[0].position = 0.5 - 0.5 * (1 - k)
        cr.color_ramp.elements[1].position = 0.5 + 0.5 * (1 - k)
        cr.color_ramp.elements[0].color = (*color, 1)
        cr.color_ramp.elements[1].color = (*c2, 1)
        l.new(t.outputs[0], cr.inputs[0])
        l.new(cr.outputs[0], b.inputs["Base Color"])
    if bump:
        t = n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = bump[0]
        l.new(co.outputs["Object"], t.inputs["Vector"])
        bp = n.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = bump[1]
        bp.inputs["Distance"].default_value = 0.03
        l.new(t.outputs[0], bp.inputs["Height"])
        l.new(bp.outputs[0], b.inputs["Normal"])
    return m


def _reg(o, name, m, parent, move):
    o.name = name
    if m is not None:
        o.data.materials.append(m)
    if parent is not None:
        o.parent = parent
    if move:
        MOVERS.append(o)
    return o


def empty(name, loc=(0, 0, 0), parent=None, move=True):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    return _reg(o, name, None, parent, move)


def ball(name, loc, size, m, parent=None, rot=(0, 0, 0), move=False, seg_=40):
    s = (size,) * 3 if isinstance(size, (int, float)) else size
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg_, ring_count=seg_ // 2, radius=1)
    bpy.ops.object.shade_smooth()
    o = bpy.context.object
    o.location, o.scale, o.rotation_euler = loc, s, rot
    return _reg(o, name, m, parent, move)


def cyl(name, loc, r, h, m, parent=None, rot=(0, 0, 0), r2=None, bevel=0.0, move=False, verts=32):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r if r2 is None else r2, depth=h)
    o = bpy.context.object
    o.location, o.rotation_euler = loc, rot
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method = bevel, 3, "ANGLE"
    bpy.ops.object.shade_smooth()
    return _reg(o, name, m, parent, move)


def box(name, loc, size, m, parent=None, rot=(0, 0, 0), bevel=0.04, move=False):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.data.transform(Matrix.Diagonal((*size, 1)))
    o.location, o.rotation_euler = loc, rot
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = bevel, 3
        bpy.ops.object.shade_smooth()
    return _reg(o, name, m, parent, move)


def ring(name, loc, R, r, m, parent=None, rot=(0, 0, 0), move=False, seg_=56):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg_, minor_segments=14)
    bpy.ops.object.shade_smooth()
    o = bpy.context.object
    o.location, o.rotation_euler = loc, rot
    return _reg(o, name, m, parent, move)


def tube(name, pts, r, m, parent=None, radii=None, move=False, res=12):
    """过这些点的圆滑管子。radii 给每个点一个粗细倍数。"""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 5
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        b = sp.bezier_points[i]
        b.co = p
        b.handle_left_type = b.handle_right_type = "AUTO"
        b.radius = radii[i] if radii else 1.0
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    return _reg(o, name, m, parent, move)


def retube(o, pts, radii=None):
    sp = o.data.splines[0]
    for i, p in enumerate(pts):
        sp.bezier_points[i].co = p
        if radii:
            sp.bezier_points[i].radius = radii[i]


def lathe(name, prof, m, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), n=56, move=False):
    """把 (半径, 高度) 轮廓绕 Z 轴转一圈。"""
    vs, fs = [], []
    for r, z in prof:
        for k in range(n):
            a = 2 * math.pi * k / n
            vs.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(len(prof) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            fs.append((a, b, b + n, a + n))
    return mesh(name, vs, fs, m, parent, loc, rot, move)


def mesh(name, vs, fs, m, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), move=False, flat=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.update()
    if not flat:
        me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    return _reg(o, name, m, parent, move)


def soften(o, level=2):
    s = o.modifiers.new("s", "SUBSURF")
    s.levels = s.render_levels = level
    return o


def lamp(name, loc, target, energy, size, color=(1, 1, 1), kind="AREA", move=False):
    d = bpy.data.lights.new(name, kind)
    d.energy = energy
    d.color = hexc(color) if isinstance(color, str) else color
    if kind == "AREA":
        d.size = size
    elif kind == "SUN":
        d.angle = size
    o = bpy.data.objects.new(name, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    aim(o, target)
    if move:
        MOVERS.append(o)
    return o


def aim(o, target, roll=0.0):
    d = Vector(target) - Vector(o.location)
    q = d.to_track_quat("-Z", "Y")
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = q @ Euler((0, 0, roll)).to_quaternion()


def camera(lens=40, dof=None):
    c = bpy.data.cameras.new("cam")
    c.lens = lens
    c.sensor_fit = "VERTICAL"
    c.sensor_height = 36
    c.clip_end = 500
    o = bpy.data.objects.new("cam", c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    if dof:
        c.dof.use_dof = True
        c.dof.aperture_fstop = dof
    MOVERS.append(o)
    return o


def shot(cam, loc, target, lens=40, roll=0.0, focus=None):
    cam.location = loc
    aim(cam, target, roll)
    cam.data.lens = lens
    cam.data.dof.focus_distance = focus or (Vector(target) - Vector(loc)).length


HIDE = Vector((0, 0, -400))


def away(o, on):
    """不在这个镜头里的东西挪到地底下。只用于顶层物体。"""
    if not on:
        o.location = HIDE


# ---------- 烘焙与渲染 ----------
def _key(f):
    for o in MOVERS:
        o.keyframe_insert("location", frame=f)
        o.keyframe_insert("rotation_quaternion" if o.rotation_mode == "QUATERNION" else "rotation_euler", frame=f)
        o.keyframe_insert("scale", frame=f)
        if o.type == "CAMERA":
            o.data.keyframe_insert("lens", frame=f)
            o.data.dof.keyframe_insert("focus_distance", frame=f)


def bake(pose, frames, cuts=()):
    """frames：要渲染的帧号。只给它们和后一帧打关键帧，抽帧预览也很快。"""
    cutf = {math.ceil(c * FPS - 1e-6): c for c in cuts}   # 新镜头的第一帧 → 切点时刻
    done = set()
    for f in sorted(frames):
        for g in (f, f + 1):
            if g in done:
                continue
            if g in cutf and g == f + 1:
                pose(cutf[g] - 1e-4)
                _key(g - 0.03)
            pose(g / FPS + 1e-6)
            _key(g)
            done.add(g)


def render(frames, outdir, threads=0):
    sc = bpy.context.scene
    if threads:
        sc.render.threads_mode = "FIXED"
        sc.render.threads = threads
    os.makedirs(outdir, exist_ok=True)
    for f in frames:
        p = f"{outdir}/{f:04d}.png"
        if os.path.exists(p):
            continue
        t0 = time.time()
        sc.frame_set(f)
        for fn in LIVE:
            fn(f / FPS + 1e-6)
        part = f"{p}.{os.getpid()}.part.png"
        sc.render.filepath = part
        bpy.ops.render.render(write_still=True)
        os.replace(part, p)
        print("帧", f, round(time.time() - t0, 1), "秒", flush=True)


def cli(build, dur, start=0.0):
    """python 片子.py 输出目录 帧列表 [缩放] [线程]；帧列表：all、2/3（三份里的第二份）、2/3r（同上，倒着渲）、或秒数 0.5,1.2"""
    import sys
    out, which = sys.argv[1], sys.argv[2]
    k = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
    th = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    n, n0 = round(dur * FPS), round(start * FPS)
    if which == "all":
        fr = list(range(n0, n))
    elif "/" in which:
        a, b = map(int, which.rstrip("r").split("/"))
        fr = list(range(n0, n))[a - 1::b]
        if which.endswith("r"):          # 从后往前，和另一个进程对着渲
            fr.reverse()
    else:
        fr = [round(float(x) * FPS) for x in which.split(",")]
    pose, cuts = build(k)
    bake(pose, fr, cuts)
    render(fr, out, th)
