"""小样二《夹不住》：火锅里最滑的那颗鱼丸。"""
import math
import random

import numpy as np
from kit import *

DUR = 9.0
CUTS = [1.75, 3.7, 5.0, 8.35]
PI = math.pi
R = 0.62                      # 鱼丸半径


def wave(x, y, t):
    return (0.05 * np.sin(1.1 * x + 2.3 * t) + 0.045 * np.sin(1.7 * y - 1.9 * t + 0.6 * x)
            + 0.022 * np.sin(3.1 * x - 2.2 * y + 3.7 * t))


def soup_mat():
    m = mat("soup", "#d9280f", 0.07, coat=1.0)
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    co = n.new("ShaderNodeTexCoord")
    v = n.new("ShaderNodeTexVoronoi")
    v.inputs["Scale"].default_value = 1.9
    l.new(co.outputs["Object"], v.inputs["Vector"])
    cr = n.new("ShaderNodeValToRGB")
    e = cr.color_ramp.elements
    e[0].position, e[0].color = 0.0, (*hexc("#ff7a1c"), 1)
    e[1].position, e[1].color = 0.36, (*hexc("#e23a12"), 1)
    q = cr.color_ramp.elements.new(0.30)
    q.color = (*hexc("#ff8a26"), 1)
    q = cr.color_ramp.elements.new(1.0)
    q.color = (*hexc("#c01f0c"), 1)
    l.new(v.outputs["Distance"], cr.inputs[0])
    l.new(cr.outputs[0], b.inputs["Base Color"])
    return m


def build(k=1.0):
    reset(int(576 * k), int(1024 * k), samples=8)
    sky("#f4f6ff", "#fff6e8", 0.42, "#ff9f1c", "#ffd54a")
    lamp("key", (-5, -6, 9), (0, 0, 0), 1050, 2.6, "#fffaf2")
    lamp("rim", (5, 7, 6), (0, 0, 0.5), 800, 2.5, "#ffe2c0")
    # ---- 汤面 ----
    N, W = 150, 11.0
    gx, gy = np.meshgrid(np.linspace(-W, W, N), np.linspace(-6, 9, N))
    vs = [(float(a), float(b), 0.0) for a, b in zip(gx.ravel(), gy.ravel())]
    fs = [(j * N + i, j * N + i + 1, (j + 1) * N + i + 1, (j + 1) * N + i) for j in range(N - 1) for i in range(N - 1)]
    soup = mesh("soup", vs, fs, soup_mat())
    steel = mat("steel", "#d5dbe2", 0.22, metal=1.0)
    # 锅沿
    lathe("pot", [(9.6, -1), (9.7, 1.5), (9.9, 1.75), (10.3, 1.8), (10.5, 1.6)], steel, loc=(0, -1.2, 0), n=96)
    for i in range(16):       # 背景光斑
        r = random.Random(i)
        ball(f"bk{i}", (r.uniform(-16, 16), r.uniform(20, 26), r.uniform(3, 17)), r.uniform(0.5, 1.5),
             mat(f"bkm{i}", ["#ff6b5a", "#fff2b0", "#ffffff", "#ff9d3c"][i % 4], 1, emit=1.0), seg_=20)

    # ---- 锅里的东西 ----
    chili, stem = mat("chili", "#e8141c", 0.18, coat=1.0), mat("stem", "#3f9b3a", 0.5)
    onion, onion2 = mat("onion", "#5fd04a", 0.3, sss=0.2, coat=0.4), mat("onion2", "#d9f7a8", 0.35, sss=0.2)
    pep = mat("pep", "#5a2418", 0.7)
    tofu = mat("tofu", "#fff4d9", 0.5, sss=0.25, bump=(9, 0.25))
    corn, corn2 = mat("corn", "#ffd02e", 0.3, sss=0.15, coat=0.3), mat("corn2", "#fff0b8", 0.6)
    shiit, shiw = mat("shiit", "#8a5230", 0.45, noise=("#6b3b20", 4, 0.3)), mat("shiw", "#ffeccb", 0.6)
    crab, crabw = mat("crab", "#ff5b45", 0.35, sss=0.1), mat("crabw", "#fff6ee", 0.4, sss=0.2)
    leaf = mat("leafy", "#58c93f", 0.35, sss=0.15, coat=0.3)
    floats = []
    rnd = random.Random(11)

    def drift(o, x, y, tilt=0.15, z=0.0):
        floats.append((o, x, y, z, rnd.uniform(0, 6.28), tilt, rnd.uniform(-3, 3)))

    def clear(x, y, d=1.35):
        return abs(y) > d

    spots = []
    for i in range(400):
        x, y = rnd.uniform(-9, 9), rnd.uniform(-3.2, 7.5)
        if clear(x, y) and all((x - a) ** 2 + (y - b) ** 2 > 0.95 ** 2 for a, b in spots):
            spots.append((x, y))
    for i, (x, y) in enumerate(spots):
        g = empty(f"it{i}")
        kind = i % 7
        if kind in (0, 4):
            L = rnd.uniform(0.7, 1.0)
            tube(f"ch{i}", [(-L * .6, 0, 0), (-L * .2, 0.12, 0.06), (L * .3, 0.05, 0.08), (L * .7, -0.16, 0.02)], 0.13, chili, g, radii=[0.9, 1.1, 0.8, 0.12])
            tube(f"cs{i}", [(-L * .6, 0, 0), (-L * .75, -0.02, 0.04), (-L * .9, 0.03, 0.1)], 0.035, stem, g)
        elif kind == 1:
            ring(f"on{i}", (0, 0, 0.02), 0.2, 0.06, onion, g)
            ring(f"onb{i}", (0.42, 0.2, 0.0), 0.15, 0.05, onion2, g)
        elif kind == 2:
            box(f"tf{i}", (0, 0, 0.06), (0.75, 0.62, 0.45), tofu, g, bevel=0.07)
        elif kind == 3:
            cyl(f"cn{i}", (0, 0, 0.08), 0.34, 0.5, corn2, g, (PI / 2, 0, 0), bevel=0.03)
            for a in range(13):
                for b in range(4):
                    q = a * 2 * PI / 13
                    ball(f"ck{i}{a}{b}", (0.35 * math.cos(q), -0.19 + b * 0.127, 0.08 + 0.35 * math.sin(q)), (0.075, 0.066, 0.075), corn, g, seg_=8)
        elif kind == 5:
            ball(f"mu{i}", (0, 0, 0.08), (0.44, 0.44, 0.24), shiit, g, seg_=28)
            for a in range(3):
                box(f"mc{i}{a}", (0, 0, 0.3), (0.46, 0.05, 0.05), shiw, g, (0, 0, a * PI / 3), bevel=0.02)
        else:
            cyl(f"cb{i}", (0, 0, 0.06), 0.15, 0.9, crabw, g, (0, PI / 2, 0), bevel=0.04)
            box(f"cbr{i}", (0, 0, 0.14), (0.88, 0.2, 0.16), crab, g, bevel=0.07)
        drift(g, x, y)
    for i in range(46):
        o = ball(f"pp{i}", (0, 0, 0), rnd.uniform(0.045, 0.075), pep, move=True, seg_=10)
        drift(o, rnd.uniform(-8, 8), rnd.uniform(-3, 6))
    # 豆腐沙发
    sofa = empty("sofa")
    box("sofab", (0, 0, 0), (2.3, 1.5, 0.75), tofu, sofa, bevel=0.14)
    lett = empty("lett")
    vs, fs = [], []
    for a in range(25):
        for b in range(7):
            q, u = a * 2 * PI / 24, b / 6
            rr = u * (1.5 + 0.1 * math.sin(q * 5))
            vs.append((rr * math.cos(q) * 1.25, rr * math.sin(q), 0.04 + 0.24 * u ** 3 * (1 + 0.7 * math.sin(q * 6))))
    for a in range(24):
        for b in range(6):
            fs.append((a * 7 + b, a * 7 + b + 1, (a + 1) * 7 + b + 1, (a + 1) * 7 + b))
    soften(mesh("lettm", vs, fs, leaf, lett))

    # ---- 鱼丸 ----
    white = mat("fish", "#fffaf0", 0.26, sss=0.3, coat=0.4, bump=(4, 0.3), noise=("#fff0d6", 5, 0.3))
    black, eyew = mat("ink", "#1b1420", 0.15, coat=1.0), mat("eyew", "#ffffff", 0.1, coat=1.0)
    lidm = mat("lidm", "#ffe2bd", 0.4, sss=0.2)
    glint = mat("glint", "#ffffff", 0.2, emit=3)
    mouthin, tongue = mat("mouthin", "#7d1420", 0.4), mat("tongue", "#ff7d7d", 0.4)
    F = empty("F")                                     # 位置与压扁
    S_ = empty("FS", parent=F)                         # 朝向
    ball("fb", (0, 0, 0), R, white, S_, seg_=56)
    ringg = empty("swim", parent=S_)
    ring("swim1", (0, 0, 0), R * 0.93, 0.125, onion, ringg, seg_=64)
    ring("swim2", (0, 0, 0.045), R * 0.93, 0.105, onion2, ringg, seg_=64)
    # 头顶一根香菜
    cil = empty("cil", (0.02, 0, R * 0.95), S_)
    tube("cil0", [(0, 0, -0.05), (0.02, 0, 0.14), (0.07, 0, 0.28)], 0.02, onion, cil)
    for i, (dx, dz, r_) in enumerate([(0.0, 0.33, 0.085), (0.13, 0.33, 0.08), (0.07, 0.42, 0.085), (-0.05, 0.2, 0.05), (0.13, 0.2, 0.05)]):
        ball(f"cl{i}", (dx, 0, dz), (r_, 0.022, r_), leaf, cil, seg_=14)
    eyes, brows = [], []
    for s in (-1, 1):
        q = s * 0.33
        e = empty(f"fe{s}", (0.93 * R * math.sin(q), -0.80 * R * math.cos(q), 0.29), S_)
        e.rotation_euler = (0, 0, -PI / 2 + q * 0.55)
        ball(f"few{s}", (0, 0, 0), 0.178, eyew, e, seg_=32)
        p = empty(f"fp{s}", (0, 0, 0), e)
        ball(f"fpb{s}", (0.163, 0, 0), (0.026, 0.072, 0.072), black, p, seg_=24)
        ball(f"fgl{s}", (0.184, 0.022, 0.03), 0.017, glint, p, seg_=12)
        up, dn = empty(f"fu{s}", (0, 0, 0), e), empty(f"fd{s}", (0, 0, 0), e)
        for nm, o, r_ in (("u", up, 0.196), ("d", dn, 0.193)):
            lathe(f"fl{nm}{s}", [(0.0005, r_)] + [(r_ * math.sin(j * PI / 28), r_ * math.cos(j * PI / 28)) for j in range(1, 15)], lidm, o, n=32)
        b = empty(f"fbw{s}", (0.05, 0, 0.27), e)
        tube(f"fbr{s}", [(0, -0.11, -0.015), (0.01, 0, 0.02), (0, 0.11, -0.015)], 0.03, black, b, radii=[0.6, 1.1, 0.6])
        eyes.append((e, p, up, dn))
        brows.append(b)
    mo = empty("mo", (0, -0.99 * R, 0.01), S_)
    M_ = {}
    M_["smile"] = tube("m1", [(-0.13, 0.02, 0.03), (0, -0.01, -0.035), (0.13, 0.02, 0.03)], 0.021, black, mo, move=True)
    M_["flat"] = tube("m2", [(-0.08, 0.0, -0.02), (0, -0.01, -0.015), (0.08, 0.0, -0.02)], 0.021, black, mo, move=True)
    M_["open"] = ball("m3", (0, 0.015, -0.02), (0.11, 0.04, 0.1), mouthin, mo, move=True, seg_=24)
    ball("m3t", (0, -0.35, -0.45), (0.6, 0.7, 0.45), tongue, M_["open"], seg_=18)
    M_["smirk"] = tube("m4", [(-0.10, 0.01, -0.03), (0.03, -0.01, -0.03), (0.15, 0.03, 0.06)], 0.021, black, mo, move=True)
    msize = {n: tuple(o.scale) for n, o in M_.items()}
    arms = []
    for s in (-1, 1):
        a = empty(f"fa{s}", (s * R * 0.93, -0.1, 0.05), S_)
        ball(f"fab{s}", (s * 0.13, -0.02, 0), (0.18, 0.08, 0.08), white, a, seg_=20)
        arms.append(a)

    # ---- 筷子 ----
    wood = mat("wood", "#f0b765", 0.35, coat=0.5, noise=("#d99a48", 3, 0.3))
    lac = mat("lac", "#c7202a", 0.2, coat=1.0)
    CS = empty("CS")
    sticks = []
    for s in (-1, 1):
        p = empty(f"st{s}", (0, 0, 6.0), CS)
        cyl(f"stw{s}", (0, 0, -3.0), 0.105, 6.0, wood, p, r2=0.2, verts=24, bevel=0.03)
        cyl(f"stl{s}", (0, 0, 2.0), 0.2, 4.0, lac, p, r2=0.27, verts=24)
        sticks.append(p)
    # ---- 漏勺 ----
    LD = empty("LD")
    prof = [(0.05, -0.95)] + [(1.75 * math.sin(a), -1.0 * math.cos(a) + 0.02) for a in [PI / 2 * i / 9 for i in range(1, 10)]]
    bowl = lathe("bowl", prof, steel, LD, n=30)
    w = bowl.modifiers.new("w", "WIREFRAME")
    w.thickness = 0.075
    ring("rim", (0, 0, 0.02), 1.76, 0.09, steel, LD)
    tube("hand", [(0, 1.7, 0.05), (0, 2.6, 1.0), (0, 3.6, 4.2), (0, 4.4, 9.0)], 0.13, steel, LD)
    drips = [ball(f"dr{i}", (0, 0, 0), 0.07, mat(f"drm{i}", "#ff4a1c", 0.05, coat=1), move=True, seg_=12) for i in range(26)]
    spl = [ball(f"sp{i}", (0, 0, 0), 0.1, mat(f"spm{i}", "#ff5520", 0.05, coat=1), move=True, seg_=12) for i in range(30)]
    loose = empty("loose")
    ring("ls1", (0, 0, 0), R * 0.93, 0.125, onion, loose, seg_=64)
    ring("ls2", (0, 0, 0.045), R * 0.93, 0.105, onion2, loose, seg_=64)
    cam = camera(40, dof=None)

    def face(mouth="smile", lid=0.0, gaze=(0, 0), shut=False, brow=0.0, tilt=0.0, mk=1.0):
        for n, o in M_.items():
            o.scale = tuple(v * mk for v in msize[n]) if n == mouth else (0.0005,) * 3
        op = 0.0 if shut else 1.0 - lid * 0.85
        for i, (e, p, up, dn) in enumerate(eyes):
            p.rotation_euler = (0, -gaze[1] * 0.55, gaze[0] * 0.6)
            up.rotation_euler = (0, mix(1.35, -1.0, op), 0)
            dn.rotation_euler = (0, mix(PI + 1.1, PI - 0.1, clamp(lid * 1.1) if not shut else 0.75), 0)
            brows[i].location = (0.05, 0, 0.25 + 0.06 * brow)
            brows[i].rotation_euler = ((1, -1)[i] * -tilt, 0, 0)

    def chop(x, y, z, gap, lean=(0.0, 0.0), twist=0.0):
        """筷子尖在 (x,y,z)，两尖相距 gap。"""
        CS.location = (x, y, z)
        CS.rotation_euler = (lean[0], lean[1], twist)
        a = math.asin(clamp(gap / 2 / 6.0 + 0.017))
        for p, s in zip(sticks, (-1, 1)):
            p.rotation_euler = (0, s * -a, 0)
            p.location = (0, 0, 6.0)

    def splash(t, t0, x, y, n0, n, power=1.0):
        for i in range(n0, n0 + n):
            q = random.Random(i * 7 + int(t0 * 100))
            v = t - t0
            if 0 <= v < 0.8:
                a, sp = q.uniform(0, 2 * PI), q.uniform(0.8, 2.6) * power
                vz = q.uniform(2.5, 5.0) * power
                z = vz * v - 7.5 * v * v
                if z > -0.1:
                    spl[i].location = (x + math.cos(a) * sp * v, y + math.sin(a) * sp * v, z)
                    spl[i].scale = (q.uniform(0.05, 0.14),) * 3

    state = {"w": []}

    def pose(t):
        for d in drips + spl + [CS, LD, loose, sofa, lett]:
            d.location = HIDE
        for (g, x, y, z, ph, tl, sp) in floats:
            zz = float(wave(x, y, t)) + z
            g.location = (x, y, zz)
            g.rotation_euler = (tl * math.sin(1.7 * t + ph), tl * math.cos(1.4 * t + ph), sp + 0.15 * math.sin(0.5 * t + ph))
        ringg.scale = (1, 1, 1)
        ringg.location = (0, 0, -0.27)
        ringg.rotation_euler = (0, 0, 0)
        F.scale = (1, 1, 1)
        S_.rotation_euler = (0, 0, 0)
        for a, s in zip(arms, (-1, 1)):
            a.rotation_euler = (0, s * 0.35, 0)
        face()
        rip = []
        if t < 1.75:                       # 漂着晒太阳 → 第一夹
            z = 0.2 + float(wave(0, 0, t))
            clampt = 1.12
            if t < clampt:
                sq = math.sin(PI * seg(t, 1.02, 1.12)) * 0.05
                F.location = (0, 0, z + 0.1)
                S_.rotation_euler = (-0.25, 0.06 * math.sin(3 * t), 0.05 * math.sin(2.1 * t))
                F.scale = (1 - sq, 1, 1 + sq)
                hum = t < 0.62
                face("smile", 0.0, (0, 0.9 * seg(t, 0.62, 0.72)), shut=hum, brow=0 if hum else 2.2, mk=1.0 if hum else 0.7)
                for a, s in zip(arms, (-1, 1)):
                    a.rotation_euler = (0, s * -0.7, s * 0.4)
                rip = [(0, 0, 0.05)]
            elif t < 1.36:                 # 夹住，压扁
                u = seg(t, clampt, 1.36)
                k_ = 0.42 * back(seg(t, clampt, clampt + 0.08)) + 0.02 * math.sin(t * 90)
                F.location = (0, 0, z + 0.1 + 0.12 * u)
                F.scale = (1 - k_, 1 + 0.18 * k_, 1 + 0.75 * k_)
                S_.rotation_euler = (-0.35, 0, 0)
                face("open", 0, (0, 0), brow=3, mk=0.8)
                rip = [(0, 0, 0.12)]
            else:                          # 啵，滑出去
                u = t - 1.36
                F.location = (0.0 + 13 * u, -0.3 * u, z + 0.4 + 4.0 * u - 8 * u * u)
                st = math.exp(-9 * u)
                F.scale = (1 + 0.45 * st, 1 - 0.2 * st, 1 - 0.25 * st)
                S_.rotation_euler = (-0.2, 14 * u, 0)
                face("smirk", 0.35, (0.8, 0))
            gap = 2 * R + 1.15
            down = ease_out(seg(t, 0.35, 0.7), 3)
            grip = ease_in(seg(t, 1.0, 1.12), 3)
            g2 = mix(mix(gap, 2 * R * 0.62, grip), 0.02, ease_in(seg(t, 1.34, 1.42), 2))
            if t > 0.3:
                chop(0, 0.02, mix(4.6, 0.12 if t > 1.0 else 0.75, down if t <= 1.0 else 1) - (0 if t > 1.0 else 0.6 * seg(t, 0.9, 1.0)) + 0.1 * spring(t - 1.42, 8, 8),
                     g2, (0.0, 0.0))
            splash(t, 1.12, 0, 0, 0, 15, 0.8)
            z_ = seg(t, 0.0, 1.75)
            sh = 0.05 * spring(t - 1.12, 11, 7)
            shot(cam, (0.0 + sh, -5.4 + 0.5 * smooth(seg(t, 0, 1.0)), 2.1 + sh), (0.0, 0, 0.72 + 0.35 * smooth(seg(t, .3, .8))), 36, sh * 0.6)
        elif t < 3.7:                      # 追逐
            u = t - 1.75
            x = -4.6 + 5.0 * u
            hits = [2.05, 2.5, 2.92, 3.3]
            y, z, roll, tw = 0.0, 0.18, 0.0, 0.0
            y += 0.55 * math.sin(u * 4.2)
            for i, h in enumerate(hits):
                v = t - h
                if -0.14 < v < 0.34:
                    j = math.sin(PI * seg(v, -0.14, 0.34))
                    if i == 1:
                        z += 1.25 * j
                        tw += 2 * PI * smooth(seg(v, -0.14, 0.34))
                    elif i == 3:
                        z += 0.4 * j
                    else:
                        roll += (-0.7 if i % 2 else 0.7) * j
                        y += (0.5 if i % 2 else -0.45) * j
            z += float(wave(x, y, t))
            F.location = (x, y, z)
            S_.rotation_euler = (-0.12, 0.22 + roll * 0.5, 0.5 + tw)
            F.scale = (1.07, 0.97, 0.96)
            mth = ["open", "smirk", "smile", "smirk"][min(3, int(u / 0.49))]
            face(mth, 0.0 if u < 0.4 else 0.25, (0.7, 0.3 * math.sin(t * 9)), brow=1.5, tilt=0.0 if u < 0.4 else 0.35)
            for a, s in zip(arms, (-1, 1)):
                a.rotation_euler = (0, s * (-0.9 + 0.5 * math.sin(t * 22 + s)), 0)
            i = min(range(4), key=lambda q: abs(t - hits[q] - 0.08))
            h = hits[i]
            hx, hy = -4.6 + 5.0 * (h - 1.75) + (0.35, 0.0, 0.3, -0.25)[i], (0.75, -0.1, 0.85, 0.1)[i]
            d = ease_in(seg(t, h - 0.17, h), 2) - ease_out(seg(t, h + 0.13, h + 0.3), 2)
            chop(hx, hy, mix(5.5, -0.15, d), mix(1.3, 0.05, ease_in(seg(t, h - 0.03, h + 0.05), 2)), (-0.18, (0.32, -0.3, 0.25, -0.35)[i]), 0.35 * (-1) ** i)
            for i, h in enumerate(hits):
                splash(t, h, -4.6 + 5.0 * (h - 1.75) + 0.2, (0.75, 0, 0.8, 0.1)[i], (i % 2) * 15, 15, 1.1)
            sh = sum(0.09 * spring(t - h, 10, 8) for h in hits)
            shot(cam, (x + 1.2 + 0.3 * math.sin(u * 2), -5.7, 1.75 + sh), (x + 0.45, 0, 0.95 + sh * 0.5), 34, 0.05 * math.sin(u * 3.3) + sh * 0.35)
            rip = [(x - 0.25 * q, y - 0.1 * q * math.cos(u * 4), 0.10 * (1 - q / 7)) for q in range(7)] if z < 0.6 else []
        elif t < 5.0:                      # 空中夹住……又滑了
            u = t - 3.7
            grab = 3.98
            lett.location = (0, 0.3, 0.03 + float(wave(0, 0, t)))
            if t < grab:
                v = seg(t, 3.7, grab)
                F.location = (mix(-3.2, 0, v), 0, mix(1.2, 2.3, ease_out(v, 2)))
                S_.rotation_euler = (0, 4 * PI * v, 0.2)
                face("smirk", 0.2, (0.6, 0))
                g_ = 2.7
            elif t < 4.52:                 # 定住：挣扎
                q = t - grab
                k_ = 0.34 * back(seg(q, 0, 0.09)) + 0.015 * math.sin(t * 80)
                F.location = (0, 0, 2.3 + 0.02 * math.sin(t * 70) + 0.28 * smooth(seg(t, 4.2, 4.52)))
                F.scale = (1 - k_, 1 + 0.2 * k_, 1 + 0.6 * k_)
                S_.rotation_euler = (-0.05, 0.05 * math.sin(t * 60), 0)
                if t < 4.24:
                    face("open", 0, (0, 0), brow=3, mk=0.75)
                else:
                    face("smirk", 0.42, (0, 0), brow=1.5, tilt=0.3)
                g_ = 2 * R * 0.72
            else:                          # 往上一挤，飞出去
                v = t - 4.52
                F.location = (0.9 * v, -0.4 * v, 2.6 + 8.5 * v - 9.5 * v * v)
                st = math.exp(-8 * v)
                F.scale = (1 - 0.25 * st, 1 - 0.25 * st, 1 + 0.6 * st)
                S_.rotation_euler = (9 * v, 0, 5 * v)
                face("open", 0, (0, 0), brow=2, mk=1.1)
                g_ = mix(2 * R * 0.72, 0.02, seg(t, 4.5, 4.56))
            cg = mix(2.7, g_, ease_in(seg(t, 3.86, grab), 2)) if t < grab else g_
            chop(0, 0.02, 1.95 if t > 3.86 else mix(3.4, 1.95, seg(t, 3.7, 3.86)), cg, (0, 0.0))
            sh = 0.06 * spring(t - grab, 11, 7) + 0.04 * spring(t - 4.54, 9, 8)
            up = smooth(seg(t, 4.5, 4.85))
            shot(cam, (0.25 + sh, -6.0, 1.5), (0.05, 0, 2.35 + 0.9 * up + sh), 36, 0.08 * math.sin(t * 2) + sh)
            for i in range(14):            # 甩出的汤
                q = random.Random(i + 60)
                v = t - grab
                if 0 < v < 0.7:
                    spl[i].location = (q.uniform(-2, 2) * v, q.uniform(-2, 1) * v, 2.2 + q.uniform(-1, 3) * v - 6 * v * v)
                    spl[i].scale = (q.uniform(0.04, 0.09),) * 3
        elif t < 8.35:                     # 豆腐沙发上得瑟，漏勺升起
            zf = 0.05 + float(wave(0, 0, t)) * 0.6
            land = 5.18
            dip = 0.22 * spring(t - land, 2.0, 5) if t > land else 0
            sofa.location = (0, 0.15, 0.0 + zf - dip)
            sofa.rotation_euler = (0.02 * math.sin(t * 2), 0.03 * math.sin(t * 1.6), 0.12)
            top = 0.375 + zf - dip + R - 0.03
            if t < land:
                v = seg(t, 5.0, land)
                F.location = (0, -0.1, top + 2.6 * (1 - v ** 1.6))
                F.scale = (0.92, 0.92, 1.14)
                face("smirk", 0.2)
            else:
                w_ = spring(t - land, 2.6, 6) * 0.3
                boast = 1.0 if 5.35 < t < 6.4 else 0.0
                wig = 0.11 * math.sin((t - 5.35) * 2 * PI / 0.4) * boast
                F.location = (0, -0.1, top - 0.35 * w_)
                F.scale = (1 + w_, 1 + w_, 1 - w_)
                turn = 0.0
                say = max(math.sin(PI * seg(t, a, a + 0.24)) for a in (5.5, 5.74, 5.98))
                S_.rotation_euler = (-0.18, wig, 0)
                mth = "open" if say > 0.35 else "smirk"
                if t < 6.75:
                    face(mth, 0.42, (0, 0.1), brow=1.6 + boast * abs(wig) * 8, tilt=0.18, mk=0.6 + 0.5 * say if mth == "open" else 1.0)
                elif t < 7.55:             # 觉得不对，眼睛先往旁边溜
                    q = smooth(seg(t, 6.95, 7.1))
                    face("flat" if t > 6.95 else "smirk", 0.42 * (1 - q), (0.9 * q, 0.5 * q), brow=1.6 + q, mk=1.0)
                else:                      # 慢慢抬头
                    q = smooth(seg(t, 7.55, 7.8))
                    S_.rotation_euler = (-0.18 - 0.35 * q, 0, 0.0)
                    face("open", 0, (0, 1.2 * q), brow=3, mk=0.35 + 0.15 * q)
                    F.location = (0.012 * math.sin(t * 75), -0.1, top)
                for a, s in zip(arms, (-1, 1)):
                    if t < 6.75:           # 叉腰
                        a.rotation_euler = (0, s * 0.75, s * -0.5)
                    else:
                        a.rotation_euler = (0, s * 0.35, 0)
            # 垂头丧气退场的筷子
            if t < 6.5:
                q = smooth(seg(t, 5.7, 6.45))
                chop(1.55, 1.3, 1.5 + 4.6 * q, 0.3, (0, 0.22 + 0.12 * math.sin(t * 9) * (1 - q)), 0.3)
            rise = smooth(seg(t, 6.55, 8.0))
            if t > 6.5:
                LD.location = (0, 2.35, -1.6 + 5.4 * rise)
                LD.rotation_euler = (0.62, 0.03 * math.sin(t * 3), 0)
                for i, d in enumerate(drips):
                    q = random.Random(i)
                    v = (t * 1.7 + q.random()) % 1
                    if t > 6.7:
                        a, rr = q.uniform(0, 2 * PI), q.uniform(0.2, 1.7)
                        d.location = (rr * math.cos(a), 2.2 + rr * math.sin(a) * 0.7, -2.2 + 5.4 * rise - 0.2 - 3.0 * v * v)
                        d.scale = (0.05, 0.05, 0.11)
            z_ = smooth(seg(t, 5.3, 6.5))
            pull = smooth(seg(t, 6.6, 7.9))
            sh = 0.05 * spring(t - land, 7, 7)
            shot(cam, (0.0, -5.0 + 0.5 * z_ * (1 - pull) - 1.6 * pull, 2.0 - 0.45 * pull), (0, 0, 1.05 + sh + 0.95 * pull), 36)
            rip = [(0, 0.1, 0.1 * spring(t - land, 1.5, 3)), (0, 2.4, 0.22 * math.sin(PI * seg(t, 6.5, 7.6)))]
        else:                              # 只剩葱圈在转
            u = t - 8.35
            F.location = HIDE
            sofa.location = (0, 0.15, 0.05 + 0.16 * spring(u, 2.4, 3))
            sofa.rotation_euler = (0, 0.05 * math.sin(u * 9) * math.exp(-3 * u), 0.12)
            drop = seg(u, 0.0, 0.2)
            zz = mix(2.6, 0.52, ease_in(drop, 2)) + 0.3 * abs(math.sin((u - 0.2) * 12)) * math.exp(-8 * max(0, u - 0.2)) * (u > 0.2)
            loose.location = (0, -0.1, zz + 0.16 * spring(u, 2.4, 3))
            loose.rotation_euler = (0.35 * math.exp(-4 * u) * math.cos(26 * u), 0.35 * math.exp(-4 * u) * math.sin(26 * u), 0)
            shot(cam, (0.0, -6.1, 1.75), (0, 0, 1.45), 36)
            for i, d in enumerate(drips[:14]):
                q = random.Random(i + 9)
                v = u * 1.6 + q.random() * 0.5
                d.location = (q.uniform(-1.5, 1.5), q.uniform(-0.6, 1.4), 5.0 - 6 * v * v)
                d.scale = (0.05, 0.05, 0.12)
        state["w"] = rip

    zs = np.zeros(N * N * 3)
    X, Y = gx.ravel(), gy.ravel()

    def live(t):
        z = wave(X, Y, t)
        for (a, b, h) in state_at(t):
            d2 = (X - a) ** 2 + (Y - b) ** 2
            d = np.sqrt(d2)
            z = z - h * 1.6 * np.exp(-d2 / 0.55) + h * np.cos(d * 5.5 - t * 9) * np.exp(-d / 1.6)
        zs[0::3], zs[1::3], zs[2::3] = X, Y, z
        soup.data.vertices.foreach_set("co", zs)
        soup.data.update()

    def state_at(t):
        keep = [(o, o.location.copy(), o.rotation_euler.copy(), o.scale.copy()) for o in MOVERS]
        q, L = cam.rotation_quaternion.copy(), cam.data.lens
        pose(t)
        for o, a, b, c in keep:
            o.location, o.rotation_euler, o.scale = a, b, c
        cam.rotation_quaternion, cam.data.lens = q, L
        return state["w"]

    LIVE.append(live)
    return pose, CUTS


if __name__ == "__main__":
    cli(build, DUR)
