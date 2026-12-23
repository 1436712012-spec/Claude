"""小样三《再睡五分钟》：叫醒一个人的方式越来越离谱。"""
import math
import os
import random
import sys

import numpy as np
from kit import *

DUR = 9.0
CUTS = [1.6, 3.75, 4.55, 5.5]
PI = math.pi
NC = 190                               # 闹钟数量
SIM = os.environ.get("SIM", "/tmp/clocks.npy")
HX, SX = 300.0, 700.0                  # 屋外、太空两个摄影棚的位置


def blanket_h(x, y, breath=0.0):
    """被子的起伏：中间鼓起一个人。"""
    body = 0.50 * np.exp(-(x / 0.55) ** 2) * (1 / (1 + np.exp(-(y + 1.35) * 5))) * (0.35 + 0.65 / (1 + np.exp((y - 0.25) * 6)))
    hip = 0.10 * np.exp(-((x - 0.1) / 0.5) ** 2 - ((y + 0.2) / 0.5) ** 2)
    feet = 0.18 * np.exp(-((x - 0.12) / 0.3) ** 2 - ((y + 1.25) / 0.2) ** 2)
    fold = 0.03 * np.sin(6 * x + 2.2 * y) * np.exp(-(np.abs(x) - 0.8) ** 2 / 0.2)
    chest = breath * 0.09 * np.exp(-(x / 0.5) ** 2 - ((y - 0.35) / 0.5) ** 2)
    return body + hip + feet + fold + chest


def clock_mesh(M):
    parts = []
    parts.append(cyl("c0", (0, 0, 0), 0.27, 0.17, M["body"], rot=(PI / 2, 0, 0), bevel=0.03, verts=28))
    parts.append(cyl("c1", (0, -0.088, 0), 0.215, 0.02, M["dial"], rot=(PI / 2, 0, 0), verts=28))
    parts.append(box("c2", (0, -0.105, 0.06), (0.028, 0.012, 0.15), M["ink"], bevel=0))
    parts.append(box("c3", (0.045, -0.105, -0.018), (0.12, 0.012, 0.028), M["ink"], bevel=0))
    for a in range(12):
        q = a * PI / 6
        parts.append(box(f"c4{a}", (0.18 * math.sin(q), -0.1, 0.18 * math.cos(q)), (0.018, 0.008, 0.018), M["ink"], bevel=0))
    for s in (-1, 1):
        parts.append(ball(f"c5{s}", (s * 0.15, 0, 0.28), (0.12, 0.12, 0.085), M["bell"], rot=(0, s * 0.5, 0), seg_=20))
        parts.append(ball(f"c6{s}", (s * 0.16, 0, -0.28), (0.035, 0.035, 0.06), M["bell"], rot=(0, -s * 0.5, 0), seg_=12))
    parts.append(ball("c7", (0, 0, 0.34), 0.045, M["bell"], seg_=12))
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    for o in parts:
        for md in list(o.modifiers):
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = o.data
    bpy.data.objects.remove(o)
    return me


def simulate():
    """闹钟瀑布：先单独算一遍物理，把每帧的位置角度存下来。"""
    reset(64, 64)
    sc = bpy.context.scene
    bpy.ops.rigidbody.world_add()
    sc.rigidbody_world.substeps_per_frame = 12
    sc.rigidbody_world.solver_iterations = 20
    m = mat("x", "#ffffff")
    solids = [box("f", (0, 0, -0.25), (14, 14, 0.5), m, bevel=0), box("b", (0, 0, 0.35), (2.3, 3.4, 0.7), m, bevel=0),
              box("hb", (0, 1.75, 0.9), (2.4, 0.16, 1.8), m, bevel=0), box("w", (0, 2.75, 5), (9, 0.5, 20), m, bevel=0),
              box("l", (-3.1, 0, 5), (0.4, 9, 20), m, bevel=0), box("r", (3.1, 0, 5), (0.4, 9, 20), m, bevel=0),
              ball("hd", (0, 1.05, 1.05), 0.44, m), box("ns", (1.75, 1.35, 0.4), (0.75, 0.7, 0.8), m, bevel=0)]
    n = 24
    xs, ys = np.meshgrid(np.linspace(-1.15, 1.15, n), np.linspace(-1.7, 0.9, n))
    zs = 0.72 + blanket_h(xs, ys)
    solids.append(mesh("bl", [(float(a), float(b), float(c)) for a, b, c in zip(xs.ravel(), ys.ravel(), zs.ravel())],
                       [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(n - 1) for i in range(n - 1)], m))
    for o in solids:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.rigidbody.object_add(type="PASSIVE")
        o.rigid_body.collision_shape = "MESH" if o.name in ("bl",) else ("SPHERE" if o.name == "hd" else "BOX")
        o.rigid_body.friction, o.rigid_body.restitution = 0.6, 0.25
        o.select_set(False)
    rnd = random.Random(4)
    cl = []
    for i in range(NC):
        z = 5.2 + (i ** 1.0) * 0.105 + rnd.uniform(0, 0.4)
        o = cyl(f"k{i}", (rnd.uniform(-1.7, 1.7), rnd.uniform(-1.6, 1.6), z), 0.29, 0.22, m,
                rot=[rnd.uniform(0, 6.28) for _ in range(3)], verts=14)
        bpy.ops.rigidbody.object_add(type="ACTIVE")
        b = o.rigid_body
        b.collision_shape, b.mass, b.friction, b.restitution = "CYLINDER", 0.4, 0.5, 0.35
        b.collision_margin = 0.01
        cl.append(o)
    F = 60
    sc.frame_start, sc.frame_end = 1, F
    sc.rigidbody_world.point_cache.frame_end = F
    # 先给个向下的初速度：前两帧用运动学带一下
    for o in cl:
        z = o.location.z
        o.rigid_body.kinematic = True
        o.rigid_body.keyframe_insert("kinematic", frame=1)
        o.keyframe_insert("location", frame=1)
        o.location.z = z - 0.42 * 2
        o.keyframe_insert("location", frame=3)
        o.rigid_body.kinematic = False
        o.rigid_body.keyframe_insert("kinematic", frame=3)
    out = np.zeros((F, NC, 7))
    for f in range(1, F + 1):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        for i, o in enumerate(cl):
            mw = o.evaluated_get(dg).matrix_world
            # 模拟用的圆柱轴是 Z，闹钟模型的轴是 Y
            q = (mw.to_quaternion() @ Euler((-PI / 2, 0, 0)).to_quaternion())
            out[f - 1, i] = (*mw.translation, *q)
    np.save(SIM, out)
    print("模拟完成", out[-1, :, 2].min(), out[-1, :, 2].max(), np.abs(out[-1] - out[-2])[:, :3].max())


def build(k=1.0):
    sim = np.load(SIM)
    reset(int(576 * k), int(1024 * k), samples=8)
    sky("#ffd9e8", "#fff0dc", 0.75, "#7f7bff", "#ffc3d8")
    M = dict(dial=mat("dial", "#fffdf4", 0.3), ink=mat("cink", "#2a2140", 0.4), bell=mat("bell", "#ffcf3a", 0.18, metal=0.85))
    cols = ["#ff4f5e", "#19c2b0", "#ffb01f", "#5b7bff", "#ff7fc0"]
    clocks_me = []
    for i, c in enumerate(cols):
        clocks_me.append(clock_mesh(dict(M, body=mat(f"cb{i}", c, 0.2, coat=1.0))))
    wood, wood2 = mat("wood", "#e39a55", 0.45, coat=0.3, noise=("#cf8443", 3, 0.3)), mat("wood2", "#b86b38", 0.5)
    wall, floor = mat("wall", "#8f86ff", 0.8), mat("floor", "#ffbe8a", 0.55, noise=("#f7a871", 2.2, 0.3))
    whitem = mat("whitem", "#fffaf2", 0.7, sss=0.1)
    # ---- 房间 ----
    box("fl", (0, 0, -0.25), (7, 9, 0.5), floor, bevel=0)
    for i in range(8):
        box(f"fg{i}", (-2.9 + i * 0.83, 0, 0.002), (0.02, 9, 0.006), wood2, bevel=0)
    box("wb", (0, 2.75, 3), (7, 0.5, 7), wall, bevel=0)
    box("wl", (-3.1, 0, 3), (0.4, 6, 7), wall, bevel=0)
    box("wr", (3.1, 0, 3), (0.4, 6, 7), wall, bevel=0)
    for i in range(7):
        box(f"ws{i}", (-2.7 + i * 0.9, 2.49, 3), (0.34, 0.02, 7), mat(f"wsm{i}", "#a69eff", 0.8) if i == 0 else bpy.data.materials["wsm0"], bevel=0)
    box("skirt", (0, 2.46, 0.12), (6, 0.08, 0.26), whitem, bevel=0.02)
    # 窗和初升的太阳
    box("win", (-1.55, 2.47, 3.2), (1.5, 0.1, 1.7), whitem, bevel=0.05)
    box("wing", (-1.55, 2.42, 3.2), (1.26, 0.06, 1.46), mat("glass", "#ffd0a0", 0.4, emit=0.9), bevel=0)
    ball("sunny", (-1.4, 2.4, 2.75), (0.34, 0.03, 0.34), mat("sunm", "#fff2a8", 0.5, emit=3), seg_=24)
    box("wv", (-1.55, 2.38, 3.2), (0.07, 0.05, 1.46), whitem, bevel=0.01)
    box("wh", (-1.55, 2.38, 3.2), (1.26, 0.05, 0.07), whitem, bevel=0.01)
    cyl("rug", (0, -2.6, 0.01), 1.5, 0.05, mat("rug", "#ff8fb1", 0.95), bevel=0.02, verts=48)
    cyl("rug2", (0, -2.6, 0.02), 1.1, 0.05, mat("rug2", "#fff0f5", 0.95), bevel=0.02, verts=48)
    # 床头柜
    box("ns", (1.75, 1.45, 0.4), (0.78, 0.7, 0.8), wood, bevel=0.05)
    box("nsd", (1.75, 1.09, 0.45), (0.6, 0.04, 0.34), wood2, bevel=0.03)
    ball("nsk", (1.75, 1.05, 0.45), 0.045, M["bell"], seg_=14)

    # ---- 床和人，整组可以飞走 ----
    BED = empty("BED")
    box("bf", (0, 0, 0.42), (2.35, 3.45, 0.26), wood, BED, bevel=0.06)
    for x in (-1, 1):
        for y in (-1, 1):
            cyl(f"leg{x}{y}", (x * 1.02, y * 1.55, 0.16), 0.08, 0.34, wood2, BED, bevel=0.02)
    box("mt", (0, 0, 0.62), (2.2, 3.3, 0.26), whitem, BED, bevel=0.1)
    box("hb", (0, 1.76, 0.95), (2.45, 0.16, 1.3), wood, BED, bevel=0.07)
    ball("hbt", (0, 1.76, 1.55), (0.85, 0.075, 0.32), wood, BED, seg_=36)
    pil = soften(box("pil", (0, 1.2, 0.86), (1.35, 0.75, 0.3), mat("pilm", "#ffffff", 0.7, sss=0.15), BED, rot=(0.16, 0, 0), bevel=0), 3)
    pil.scale = (1.12, 1.15, 1.3)
    n = 60
    xs, ys = np.meshgrid(np.linspace(-1.22, 1.22, n), np.linspace(-1.78, 0.92, n))
    edge = np.clip((np.abs(xs) - 1.0) / 0.22, 0, 1)
    fed = np.clip((-ys - 1.6) / 0.18, 0, 1)
    base = 0.80 - 0.42 * edge ** 2 - 0.35 * fed ** 2
    vs = [(float(a), float(b), float(c)) for a, b, c in zip(xs.ravel(), ys.ravel(), (base + blanket_h(xs, ys)).ravel())]
    fs = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(n - 1) for i in range(n - 1)]
    bm = mat("bm", "#25c9b4", 0.75, sss=0.05)
    nd, lk = bm.node_tree.nodes, bm.node_tree.links
    co = nd.new("ShaderNodeTexCoord")
    wv = nd.new("ShaderNodeTexVoronoi")
    wv.inputs["Scale"].default_value, wv.inputs["Randomness"].default_value = 3.4, 0.0
    flat = nd.new("ShaderNodeVectorMath")
    flat.operation = "MULTIPLY"
    flat.inputs[1].default_value = (1, 1, 0)
    lk.new(co.outputs["Object"], flat.inputs[0])
    lk.new(flat.outputs[0], wv.inputs["Vector"])
    cr = nd.new("ShaderNodeValToRGB")
    cr.color_ramp.interpolation = "CONSTANT"
    cr.color_ramp.elements[0].color = (*hexc("#fff3d6"), 1)
    cr.color_ramp.elements[1].position, cr.color_ramp.elements[1].color = 0.24, (*hexc("#25c9b4"), 1)
    lk.new(wv.outputs["Distance"], cr.inputs[0])
    lk.new(cr.outputs[0], nd["Principled BSDF"].inputs["Base Color"])
    blk = mesh("blk", vs, fs, bm, BED)
    sol = blk.modifiers.new("t", "SOLIDIFY")
    sol.thickness = 0.06
    tube("hem", [(-1.2, 0.92, 0.42), (-0.95, 0.93, 0.84), (-0.55, 0.95, 0.94), (0, 0.97, 1.02), (0.55, 0.95, 0.94), (0.95, 0.93, 0.84), (1.2, 0.92, 0.42)], 0.075,
         mat("hemm", "#fff3d6", 0.7), BED)
    # 头
    HD = empty("HD", (0, 1.12, 1.18), BED)
    skin = mat("skin", "#ffcfa3", 0.42, sss=0.25)
    hair = mat("hair", "#4a2f4f", 0.45, coat=0.2)
    ink = mat("ink", "#2a1a2c", 0.4)
    ball("hd", (0, 0, 0), (0.44, 0.40, 0.40), skin, HD, seg_=44)
    ball("hr", (0, 0.1, 0.08), (0.462, 0.40, 0.40), hair, HD, seg_=40)
    # 睡帽：长长地耷拉到一边，尾巴上一颗毛球
    capm, capw = mat("capm", "#ff5d7a", 0.75, sss=0.05), mat("capw", "#fff6ea", 0.85)
    ring("capr", (0, 0.03, 0.17), 0.40, 0.085, capw, HD, (0.32, 0, 0), seg_=48)
    CAP = [(0, 0.05, 0.2), (0.02, 0.1, 0.55), (0.32, 0.02, 0.82), (0.68, -0.08, 0.62), (0.80, -0.14, 0.25)]
    tube("cap", CAP, 0.40, capm, HD, radii=[1.0, 0.78, 0.5, 0.3, 0.14])
    pom = empty("pom", (0.82, -0.15, 0.14), HD)
    ball("pomb", (0, 0, 0), 0.15, capw, pom, seg_=24)
    for i, x in enumerate((-0.2, -0.05, 0.12, 0.26)):
        tube(f"fr{i}", [(x * 0.8, -0.2, 0.33), (x, -0.36, 0.24), (x * 1.2 + 0.03, -0.41, 0.13)], 0.07, hair, HD, radii=[1.1, 0.9, 0.08])
    for s in (-1, 1):
        ball(f"er{s}", (s * 0.44, 0.02, -0.02), (0.07, 0.05, 0.1), skin, HD, seg_=18)
        tube(f"ey{s}", [(s * 0.17 - 0.085, -0.375, 0.035), (s * 0.17, -0.405, -0.01), (s * 0.17 + 0.085, -0.37, 0.035)], 0.018, ink, HD)
        ball(f"bg{s}", (s * 0.17, -0.365, -0.055), (0.085, 0.03, 0.03), mat(f"bgm{s}", "#d99a94", 0.5), HD, seg_=16)
    ball("no", (0, -0.42, -0.06), (0.06, 0.05, 0.045), skin, HD, seg_=18)
    mth = ball("mth", (0.02, -0.375, -0.19), (0.085, 0.04, 0.06), mat("mthm", "#8a2433", 0.4), HD, move=True, seg_=22)
    tube("drool", [(0.09, -0.40, -0.2), (0.12, -0.40, -0.27), (0.125, -0.37, -0.36)], 0.024, mat("dro", "#bfeaff", 0.05, coat=1), HD, radii=[0.7, 1, 1.4])
    bub = empty("bub", (0.05, -0.46, -0.075), HD)
    ball("bubm", (0.11, -0.11, -0.03), 0.15, mat("bubmat", "#bdf0ff", 0.03, coat=1.0, trans=0.75, alpha=0.6), bub, seg_=32)
    # 手
    ARM = empty("ARM", parent=BED)
    armt = tube("armt", [(0.6, 0.85, 0.95), (1.0, 0.95, 1.4), (1.4, 1.1, 1.3)], 0.1, mat("slv", "#ff8fb1", 0.7), ARM, radii=[1.3, 1.15, 0.9])
    hand = empty("hand", (1.4, 1.1, 1.3), ARM)
    ball("palm", (0, 0, 0), (0.15, 0.15, 0.075), skin, hand, seg_=24)
    for i in range(4):
        ball(f"fi{i}", (0.13, -0.09 + 0.06 * i, 0), (0.1, 0.034, 0.036), skin, hand, (0, 0, (i - 1.5) * 0.15), seg_=14)
    ball("thb", (0.02, -0.16, 0.0), (0.04, 0.085, 0.036), skin, hand, seg_=14)
    # 火箭
    jets, flames = [], []
    jm, jr = mat("jm", "#f4f6fb", 0.25, metal=0.4), mat("jr", "#ff4f5e", 0.25, coat=1)
    f1, f2 = mat("f1", "#ff6a10", 1, emit=1.5), mat("f2", "#ffe04a", 1, emit=2.2)
    for x in (-1, 1):
        for y in (-1, 1):
            j = empty(f"j{x}{y}", (x * 1.0, y * 1.35, 0.3), BED)
            cyl(f"jb{x}{y}", (0, 0, 0.0), 0.2, 0.42, jm, j, bevel=0.03)
            cyl(f"jc{x}{y}", (0, 0, 0.0), 0.212, 0.09, jr, j)
            lathe(f"jn{x}{y}", [(0.1, -0.2), (0.15, -0.28), (0.24, -0.42), (0.22, -0.42), (0.1, -0.22)], jm, j)
            fl = empty(f"fl{x}{y}", (0, 0, -0.4), j)
            lathe(f"fa{x}{y}", [(0.2, 0), (0.25, -0.25), (0.17, -0.8), (0.001, -1.7)], f1, fl)
            lathe(f"fb{x}{y}", [(0.12, 0.01), (0.262, -0.2), (0.1, -0.5), (0.001, -1.0)], f2, fl).scale = (0.8, 0.8, 1)
            jets.append(j)
            flames.append(fl)
    puffm = mat("puff", "#fff4ea", 1.0, emit=0.15)
    puffs = [ball(f"pf{i}", (0, 0, 0), 0.3, puffm, move=True, seg_=18) for i in range(60)]
    # ---- 闹钟 ----
    hero = bpy.data.objects.new("hero", clocks_me[0])
    bpy.context.scene.collection.objects.link(hero)
    MOVERS.append(hero)
    cl = []
    for i in range(NC):
        o = bpy.data.objects.new(f"ck{i}", clocks_me[i % 5])
        o.rotation_mode = "QUATERNION"
        bpy.context.scene.collection.objects.link(o)
        MOVERS.append(o)
        cl.append(o)
    # ---- 屋外 ----
    grass = mat("grass", "#6fd35c", 0.85, noise=("#4fbf50", 0.5, 0.3))
    ball("hill", (HX, 6, -40), (60, 60, 40), grass, seg_=96)
    ball("hill2", (HX - 28, 48, -14), (30, 20, 20), mat("gr2", "#58c98a", 0.9), seg_=48)
    ball("hill3", (HX + 30, 56, -15), (34, 20, 24), mat("gr3", "#4fbfa0", 0.9), seg_=48)
    cream, roofm = mat("cream", "#fff0d4", 0.7), mat("roof", "#ff5a5f", 0.5, coat=0.2)
    for nm, lo, sz in (("hf", (0, -2.9, 1.6), (6.2, 0.2, 3.6)), ("hk", (0, 2.9, 1.6), (6.2, 0.2, 3.6)), ("hl", (-3, 0, 1.6), (0.2, 5.8, 3.6)), ("hr_", (3, 0, 1.6), (0.2, 5.8, 3.6))):
        box(nm, (HX + lo[0], lo[1], lo[2]), sz, cream, bevel=0.03)
    box("door", (HX + 1.4, -3.03, 0.95), (1.1, 0.1, 2.0), mat("door", "#5b7bff", 0.4, coat=.4), bevel=0.05)
    ball("knob", (HX + 1.05, -3.12, 0.95), 0.07, M["bell"], seg_=14)
    box("hw", (HX - 1.35, -3.03, 1.8), (1.6, 0.1, 1.3), whitem, bevel=0.05)
    box("hwg", (HX - 1.35, -3.08, 1.8), (1.36, 0.06, 1.06), mat("hwg", "#ffe08a", 0.4, emit=1.2), bevel=0)
    box("hwv", (HX - 1.35, -3.12, 1.8), (0.07, 0.05, 1.06), whitem, bevel=0)
    roofs = []
    for s in (-1, 1):
        r = empty(f"rf{s}", (HX + s * 3.35, 0, 3.35))
        sl = box(f"rfb{s}", (-s * 1.85, 0, 1.0), (4.25, 6.7, 0.24), roofm, r, rot=(0, s * 0.5, 0), bevel=0.05)
        roofs.append(r)
    for i, (x, y, h) in enumerate(((-5.6, 1, 2.4), (5.4, 2.5, 3.0), (7.4, -0.5, 2.0), (-8, 5, 3.2))):
        cyl(f"tt{i}", (HX + x, y, h * 0.3), 0.16, h * 0.7, wood2)
        ball(f"tb{i}", (HX + x, y, h * 0.9), (h * 0.36, h * 0.36, h * 0.44), mat(f"tm{i}", ["#2fae5f", "#52c46a"][i % 2], 0.8), seg_=24)
    for i in range(7):
        q = random.Random(i + 40)
        for kk in range(5):
            ball(f"oc{i}{kk}", (HX - 24 + i * 8 + kk * 1.6, 40, 13 + (i * 37 % 17) + q.uniform(-.4, .8)), (q.uniform(1.4, 2.6), 1.5, q.uniform(1, 1.7)), puffm, seg_=18)
    lamp("k0", (-1.5, -5.5, 6.5), (0, 0.5, 0.6), 520, 2.5, "#fff2dc")
    lamp("k1", (HX - 9, -14, 14), (HX, 0, 2), 1700, 6, "#fff0d8")
    # ---- 太空 ----
    dk = mat("dk", "#2a1a66", 1.0, emit=0.6)
    ball("void", (SX, 0, 0), 150, dk, seg_=48)
    sm = mat("starm", "#ffffff", 1, emit=6)
    for i in range(150):
        q = random.Random(i)
        a, z = q.uniform(-0.75, 0.75), q.uniform(-0.6, 0.95)
        ball(f"st{i}", (SX + 120 * math.sin(a), 120 * math.cos(a) * 0.9, 90 * z), q.uniform(0.12, 0.42), sm, seg_=8)
    earth = empty("earth", (SX, 26, -21))
    ball("sea", (0, 0, 0), 15, mat("seam", "#2f9bff", 0.45, coat=0.3, noise=("#58d66a", 0.27, 0.97)), earth, seg_=72)
    for i in range(30):
        q = random.Random(i + 70)
        a, b = q.uniform(0, 2 * PI), q.uniform(-1, 1)
        r_ = math.sqrt(1 - b * b)
        if r_ * math.sin(a) < 0.1 and abs(r_ * math.cos(a)) < 0.45:
            continue                           # 正对镜头的云会挡在床下面
        ball(f"ec{i}", (15.4 * r_ * math.cos(a), 15.4 * r_ * math.sin(a), 15.4 * b), (q.uniform(1, 2.2), q.uniform(1, 2.2), 0.6), whitem, earth, seg_=14)
    moon = ball("moon", (SX + 9.5, 38, 19), 4.2, mat("moon", "#ffe9a8", 0.8, emit=0.7, bump=(0.5, 1)), seg_=40)
    lamp("k2", (SX - 6, -8, 8), (SX, 0, 1), 1500, 3, "#fff1e0")
    lamp("k3", (SX + 7, 6, -3), (SX, 0, 1), 1100, 4, "#6fa8ff")
    lamp("k4", (SX - 30, -5, 20), (SX, 26, -20), 26000, 9, "#ffffff")
    cam = camera(38)

    XS, YS = xs.ravel(), ys.ravel()
    BASE = base.ravel()
    buf = np.zeros(n * n * 3)

    def breath(t):
        return 0.5 - 0.5 * math.cos(2 * PI * t / 1.5)

    def arm(p, rot=(0, 0, 0)):
        hand.location = p
        hand.rotation_euler = rot

    def simpose(f, shake=0.0, t=0.0):
        f0 = int(clamp(f, 0, len(sim) - 1))
        for i, o in enumerate(cl):
            v = sim[f0, i]
            if v[2] < 0:
                continue
            o.location = (v[0] + shake * math.sin(t * 90 + i), v[1], v[2] + shake * math.sin(t * 77 + i * 2) + shake)
            o.rotation_quaternion = v[3:]

    def pose(t):
        for o in cl + puffs + [hero]:
            o.location = HIDE
        BED.location, BED.rotation_euler = (0, 0, 0), (0, 0, 0)
        hero.scale = (1, 1, 1)
        hero.rotation_euler = (0, 0, 0)
        br = breath(t)
        HD.rotation_euler = (-0.42 - 0.05 * br, 0.10, 0.06)
        HD.location = (0, 1.16, 1.30 + 0.025 * br)
        pom.location = (0.82 + 0.02 * math.sin(t * 9), -0.15, 0.14 + 0.05 * math.sin(t * 7))
        bub.scale = (0.25 + 1.0 * br,) * 3
        mth.scale = (0.085, 0.04, 0.045 + 0.035 * br)
        ARM.scale = (0.001,) * 3
        for j in jets:
            j.scale = (0.001,) * 3
        for fl in flames:
            fl.scale = (0.001,) * 3
        for r, s in zip(roofs, (-1, 1)):
            r.rotation_euler = (0, 0, 0)
            r.location = (HX + s * 3.35, 0, 3.35)
        if t < 1.6:                            # 一个闹钟，拍扁
            hit = 1.05
            ringing = t < hit
            j = 0.05 * abs(math.sin(t * 38)) if ringing else 0
            k_ = back(seg(t, hit, hit + 0.1)) if t > hit else 0
            hero.location = (1.72, 1.4, 1.14 + j - 0.27 * k_)
            hero.rotation_euler = (0, 0.16 * math.sin(t * 60) * ringing, 0.15)
            hero.scale = (1.0 + 0.55 * k_, 1 + 0.55 * k_, 1 - 0.80 * k_)
            up = smooth(seg(t, 0.62, 0.92))
            dn = ease_in(seg(t, 0.95, hit), 3)
            if t > 0.58:
                ARM.scale = (1, 1, 1)
                p = mix(mix((0.7, 0.9, 1.0), (1.45, 1.15, 2.35), up), (1.62, 1.3, 1.02), dn)
                slip = smooth(seg(t, 1.34, 1.6))
                p = (p[0] - 0.25 * slip, p[1] - 0.12 * slip, p[2] - 0.0 * slip)
                arm(p, (0, mix(-0.7, 0.05, dn), 0.4))
            sh = 0.06 * spring(t - hit, 11, 9)
            z_ = smooth(seg(t, 0, 0.9))
            shot(cam, (0.85, -4.2 + 0.25 * z_, 3.35 + sh), (0.72, 1.15, 1.42 + sh), 38)
        elif t < 3.75:                         # 闹钟瀑布
            f = 1 + (t - 1.6) * FPS * 1.12
            simpose(f)
            if t > 3.05:                       # 从闹钟堆里伸出一只手，摆了摆
                ARM.scale = (1, 1, 1)
                v = back(seg(t, 3.05, 3.25))
                arm((0.62 + 0.0, -0.35, 1.0 + 1.55 * v), (0.4 * math.sin((t - 3.25) * 17) * (t > 3.25), -1.35, PI / 2))
            sh = 0.05 * math.sin(t * 60) * (seg(t, 1.8, 2.1) - seg(t, 2.9, 3.2))
            shot(cam, (0.15, -7.4 + 0.5 * smooth(seg(t, 2.7, 3.7)), 4.7), (0.0 + sh, 0.35, 1.45 + sh), 36)
        elif t < 4.55:                         # 床底弹出火箭
            u = t - 3.75
            for i, j in enumerate(jets):
                q = seg(u, 0.06 + 0.09 * i, 0.16 + 0.09 * i)
                j.scale = (max(0.001, back(q)),) * 3
            ig = seg(u, 0.5, 0.6)
            lift = ease_in(seg(u, 0.55, 0.8), 2) * 0.7
            BED.location = (0.02 * math.sin(t * 90) * ig, 0, 0.42 * back(seg(u, 0.0, 0.14)) + lift)
            for i, fl in enumerate(flames):
                fl.scale = (max(0.001, ig),) * 2 + (max(0.001, ig * (0.42 + 0.12 * math.sin(t * 120 + i * 2))),)
            for i, p in enumerate(puffs[:32]):
                q = random.Random(i)
                v = u - 0.5 - q.uniform(0, 0.12)
                if v > 0:
                    a = q.uniform(0, 2 * PI)
                    d_ = 7.5 * v * q.uniform(0.6, 1.2)
                    p.location = (math.cos(a) * d_, math.sin(a) * d_ - 0.3, 0.15 + q.uniform(0, 1.2) * v * 2)
                    p.scale = (0.12 + 1.5 * v * q.uniform(0.7, 1.2),) * 3
            sh = 0.05 * ig
            shot(cam, (0.9, -5.6, 0.62), (0.0 + sh * math.sin(t * 70), 0, 1.15 + sh * math.sin(t * 83) + lift * 0.6), 33, -0.07)
        elif t < 5.5:                          # 掀翻屋顶
            u = t - 4.55
            pop = 0.17
            z = -0.3 + 46 * max(0, u - 0.08) ** 1.75
            BED.location = (HX, 0, z)
            BED.rotation_euler = (0.03 * math.sin(t * 30), 0.04 * math.sin(t * 23), 0)
            for j in jets:
                j.scale = (1, 1, 1)
            for i, fl in enumerate(flames):
                fl.scale = (1.3, 1.3, 1.7 + 0.4 * math.sin(t * 120 + i * 2))
            v = max(0, u - pop)
            for r, s in zip(roofs, (-1, 1)):
                r.rotation_euler = (0, s * (1.75 * ease_out(clamp(v / 0.35)) + 0.12 * spring(v - 0.35, 5, 5)), 0)
            for i, p in enumerate(puffs):
                q = random.Random(i)
                h_ = i / 60
                born = 0.10 + h_ * 0.55
                w = u - born
                if w > 0:
                    a = q.uniform(0, 2 * PI)
                    zz = -0.3 + 46 * max(0, born - 0.08) ** 1.75 - 1.6
                    p.location = (HX + math.cos(a) * (0.6 + 1.9 * w), math.sin(a) * (0.6 + 1.9 * w), max(zz, 3.6) - 0.4 * w)
                    p.scale = (0.35 + 1.5 * w ** 0.6 * q.uniform(0.6, 1.1),) * 3
            sh = 0.12 * math.sin(t * 75) * (1 - seg(u, 0.3, 0.9))
            look = 3.2 + 9.5 * smooth(seg(u, 0.22, 0.75))
            shot(cam, (HX + 1.5, -16.5, 2.4), (HX + sh * 0.5, 0, look + sh), 33)
        else:                                  # 太空，一片安静
            u = t - 5.5
            BED.location = (SX, 0, 0.0 + 0.10 * math.sin(t * 1.1))
            BED.rotation_euler = (0.16 + 0.05 * math.sin(t * 0.9), 0.10 * math.sin(t * 0.7) - 0.12, 0.25 - 0.10 * u)
            for j in jets:
                j.scale = (1, 1, 1)
            hero.location = (SX + 2.6 - 0.62 * u, -1.0, 2.75 + 0.12 * math.sin(t * 1.4))
            hero.rotation_euler = (0.3 * math.sin(t * 0.8), 0.25 + 0.5 * u + 0.05 * math.sin(t * 60), 0.2)
            for i in range(9):
                q = random.Random(i + 5)
                cl[i].location = (SX + q.uniform(-3.4, 3.4), q.uniform(1.5, 6), q.uniform(-1.6, 5.2) + 0.15 * u)
                cl[i].rotation_quaternion = Euler((q.uniform(0, 6) + 0.5 * u, q.uniform(0, 6) + 0.3 * u, 0)).to_quaternion()
            say = max(math.sin(PI * seg(t, a, b)) for a, b in ((6.35, 6.6), (6.62, 6.95), (7.35, 7.55), (7.55, 7.75), (7.75, 8.1)))
            mth.scale = (0.085 + 0.02 * say, 0.04, 0.04 + 0.07 * say)
            roll = smooth(seg(t, 8.2, 8.7))
            HD.rotation_euler = (-0.42, 0.10 - 0.5 * roll, 0.06 - 0.75 * roll)
            z_ = smooth(seg(t, 5.5, 8.6))
            shot(cam, (SX + 0.5, -8.6 + 3.2 * z_, 5.4 - 0.8 * z_), (SX + 0.05, 0.35 + 0.3 * z_, 0.55 + 0.35 * z_), 36)

    def live(t):
        z = BASE + blanket_h(XS, YS, breath(t))
        buf[0::3], buf[1::3], buf[2::3] = XS, YS, z
        blk.data.vertices.foreach_set("co", buf)
        blk.data.update()
        h = hand.location
        root = (0.6, 0.82, 0.92) if t < 1.6 else (0.6, -0.35, 0.8)
        mid = ((root[0] + h[0]) / 2 + 0.05, (root[1] + h[1]) / 2, max(root[2], h[2]) + (0.12 if t < 1.6 else -0.7))
        retube(armt, [root, mid, tuple(h)])

    LIVE.append(live)
    return pose, CUTS


if __name__ == "__main__":
    if sys.argv[1] == "sim":
        simulate()
    else:
        cli(build, DUR)
