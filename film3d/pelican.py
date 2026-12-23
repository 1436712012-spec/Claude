"""小样一《我会飞》：每次新 AI 发布都要考它骑自行车，它忍不住了。"""
import math
import random

from kit import *

DUR = 9.0
CUTS = [0.9, 1.7, 2.4, 3.55, 4.6, 7.4]
PI = math.pi


def bicycle(name, mm, square=False, move=True):
    """车头朝 +X，原点在两轮之间的地面。"""
    g = empty(name)
    lean = empty(name + "lean", parent=g)
    fr, dark, tire, seat = mm
    wheels = []
    for i, x in enumerate((-0.85, 0.85)):
        w = empty(f"{name}w{i}", (x, 0, 0.55), lean)
        if square:
            for k in range(4):
                a = k * PI / 2
                box(f"{name}t{i}{k}", (0.47 * math.cos(a), 0, 0.47 * math.sin(a)), (0.16, 0.16, 1.1), tire, w,
                    rot=(0, -a, 0), bevel=0.03)
        else:
            ring(f"{name}t{i}", (0, 0, 0), 0.5, 0.062, tire, w, (PI / 2, 0, 0))
            ring(f"{name}r{i}", (0, 0, 0), 0.435, 0.02, dark, w, (PI / 2, 0, 0))
        for k in range(8):
            a = k * PI / 8
            cyl(f"{name}s{i}{k}", (0, 0, 0), 0.009, 0.88, dark, w, (0, a, 0), verts=8)
        cyl(f"{name}h{i}", (0, 0, 0), 0.05, 0.2, dark, w, (PI / 2, 0, 0))
        wheels.append(w)
    bb, st, hd, ax = (-0.12, 0, 0.5), (-0.38, 0, 1.22), (0.6, 0, 1.2), (0.68, 0, 1.0)
    for i, (a, b) in enumerate([(bb, st), (st, hd), (bb, ax), ((-0.85, 0, 0.55), bb), ((-0.85, 0, 0.55), st)]):
        tube(f"{name}f{i}", [a, mix(a, b, .5), b], 0.04 if i < 3 else 0.027, fr, lean)
    tube(name + "fork", [(0.56, 0, 1.42), (0.68, 0, 1.0), (0.85, 0, 0.55)], 0.036, fr, lean)
    tube(name + "bar", [(0.36, -0.42, 1.5), (0.5, -0.3, 1.52), (0.56, 0, 1.45), (0.5, 0.3, 1.52), (0.36, 0.42, 1.5)], 0.03, dark, lean)
    ball(name + "seat", (-0.42, 0, 1.3), (0.24, 0.13, 0.065), seat, lean)
    ball(name + "bell", (0.52, -0.2, 1.57), 0.055, seat, lean)
    ped = empty(name + "ped", (-0.12, 0, 0.5), lean)
    for s in (-1, 1):
        cyl(f"{name}cr{s}", (0, s * 0.13, -s * 0.12), 0.022, 0.26, dark, ped)
        box(f"{name}pd{s}", (0, s * 0.22, -s * 0.25), (0.17, 0.15, 0.035), dark, ped, bevel=0.01)
    ring(name + "chr", (0, -0.09, 0), 0.12, 0.018, dark, ped, (PI / 2, 0, 0))
    return dict(g=g, lean=lean, wheels=wheels, ped=ped)


def shell(name, r, m, parent, n=32, cap=PI / 2):
    """半球壳，开口朝 -Z，盖在眼球或脑袋上。"""
    prof = [(r * math.sin(a), r * math.cos(a)) for a in [cap * i / 14 for i in range(15)]]
    prof[0] = (0.0005, r)
    return lathe(name, prof, m, parent, n=n)


def pelican(name, M, seg_=44, legs=2, helmet=True, bib=True):
    """身体原点在车座上方。返回各个可动部位。"""
    g = empty(name)
    body = empty(name + "b", (0, 0, 0), g)
    b = ball(name + "body", (0, 0, 0.62), (0.74, 0.54, 0.6), M["white"], body, (0, -0.32, 0), seg_=seg_)
    ball(name + "chest", (0.3, 0, 0.66), (0.44, 0.44, 0.46), M["white"], body, seg_=seg_)
    for k, (dy, dz) in enumerate([(0, 0), (-0.13, -0.05), (0.13, -0.05)]):
        ball(f"{name}tail{k}", (-0.82, dy, 0.52 + dz), (0.3, 0.09, 0.05), M["white"], body, (0, 0.35, -dy * 2), seg_=20)
    neck = tube(name + "neck", [(0.42, 0, 0.85), (0.62, 0, 1.15), (0.5, 0, 1.5), (0.55, 0, 1.75)], 0.17, M["white"], body,
                radii=[1.6, 1.1, 0.92, 1.0])
    head = empty(name + "h", (0.55, 0, 1.8), body)
    ball(name + "skull", (0, 0, 0.04), (0.29, 0.25, 0.27), M["white"], head, seg_=seg_)
    for k in range(4):
        ball(f"{name}tuft{k}", (-0.24 - 0.03 * k, 0, 0.12 - 0.07 * k), (0.17 - 0.02 * k, 0.035, 0.035), M["cream"], head,
             (0, 0.5 - 0.28 * k, 0), seg_=14)
    # 嘴：上喙扁长带钩，下面一个大喉囊
    bill = empty(name + "bill", (0.2, 0, -0.02), head)
    ball(name + "up", (0.6, 0, 0.0), (0.66, 0.115, 0.05), M["bill"], bill, (0, 0.06, 0), seg_=seg_)
    ball(name + "ridge", (0.56, 0, 0.03), (0.6, 0.035, 0.045), M["bill2"], bill, (0, 0.06, 0), seg_=24)
    ball(name + "hook", (1.24, 0, -0.07), (0.05, 0.045, 0.08), M["hook"], bill, seg_=20)
    jaw = empty(name + "jaw", (0.0, 0, -0.05), bill)
    ball(name + "low", (0.58, 0, -0.01), (0.6, 0.1, 0.03), M["bill2"], jaw, (0, 0.05, 0), seg_=24)
    pouch = ball(name + "pouch", (0.4, 0, -0.1), (0.42, 0.115, 0.17), M["pouch"], jaw, (0, 0.12, 0), move=True, seg_=seg_)
    eyes = []
    for s in (-1, 1):
        e = empty(f"{name}e{s}", (0.12, s * 0.165, 0.13), head)
        e.rotation_euler = (0, 0, s * 0.55)
        ball(f"{name}skin{s}", (-0.05, 0, 0), (0.13, 0.15, 0.15), M["skin"], e, seg_=24)
        ball(f"{name}ew{s}", (0, 0, 0), 0.142, M["eye"], e, seg_=32)
        p = empty(f"{name}p{s}", (0, 0, 0), e)
        ball(f"{name}iris{s}", (0.118, 0, 0), (0.028, 0.068, 0.068), M["iris"], p, seg_=24)
        ball(f"{name}pp{s}", (0.128, 0, 0), (0.021, 0.045, 0.045), M["black"], p, seg_=20)
        ball(f"{name}gl{s}", (0.141, 0.02, 0.028), 0.0115, M["glint"], p, seg_=12)
        up = empty(f"{name}lu{s}", (0, 0, 0), e)
        shell(f"{name}lid{s}", 0.158, M["lid"], up)
        dn = empty(f"{name}ld{s}", (0, 0, 0), e)
        shell(f"{name}lidd{s}", 0.156, M["lid"], dn)
        eyes.append((p, up, dn))
    if helmet:
        hm = empty(name + "helm", (-0.03, 0, 0.1), head)
        sh = shell(name + "hs", 0.315, M["red"], hm, cap=PI / 2 * 0.98)
        sh.scale = (1.06, 0.92, 0.88)
        ring(name + "hr", (0, 0, 0.0), 0.305, 0.024, M["black"], hm).scale = (1.06, 0.92, 1)
        for dy in (-0.11, 0, 0.11):
            ball(f"{name}hv{dy}", (-0.02, dy, 0.2 - abs(dy) * 0.25), (0.2, 0.03, 0.1), M["whiteg"], hm, seg_=20)
    if bib:
        bb = empty(name + "bib", (-0.14, -0.505, 0.62), body)
        bb.rotation_euler = (-0.02, 0, 0)
        box(name + "bp", (0, 0, 0), (0.66, 0.05, 0.5), M["paper"], bb, bevel=0.012)
        word(name + "bt1", "考生", (0, -0.03, 0.12), 0.34, M["black"], bb)
        word(name + "bt2", "0056", (0, -0.03, -0.12), 0.32, M["red"], bb)
    # 翅膀当胳膊
    arms = [tube(f"{name}arm{s}", [(0.12, s * 0.42, 0.85), (0.42, s * 0.6, 0.5), (0.72, s * 0.42, 0.24)], 0.115, M["white"], body,
                 radii=[1.5, 1.25, 0.75]) for s in (-1, 1)]
    tips = [ball(f"{name}tip{s}", (0.72, s * 0.42, 0.24), (0.13, 0.1, 0.075), M["tipc"], body, move=True, seg_=20) for s in (-1, 1)]
    # 展开的大翅膀：一排羽毛
    wings = []
    for s in (-1, 1):
        w = empty(f"{name}wing{s}", (0.08, s * 0.38, 0.9), body)
        ball(f"{name}wa{s}", (0, s * 0.55, 0), (0.22, 0.68, 0.085), M["white"], w, seg_=32)
        w2 = empty(f"{name}wing2{s}", (0, s * 1.1, 0), w)
        ball(f"{name}wb{s}", (0, s * 0.45, 0), (0.17, 0.58, 0.07), M["white"], w2, seg_=32)
        for k in range(6):
            ball(f"{name}f1{s}{k}", (-0.32, s * (0.1 + 0.19 * k), -0.02), (0.42, 0.12, 0.028), M["white"], w, (0, 0, -s * 0.04 * k), seg_=18)
        for k in range(8):
            a = 0.12 + 0.17 * k
            L = 0.52 + 0.02 * k
            ball(f"{name}f2{s}{k}", (-L * 0.85 * math.cos(a), s * (0.12 + 0.12 * k + L * 0.7 * math.sin(a)), -0.02),
                 (L, 0.095, 0.026), M["tipc"], w2, (0, 0, -s * a), seg_=18)
        wings.append((w, w2))
    lg, feet = [], []
    for k in range(legs):
        s = -1 if k % 2 == 0 else 1
        lg.append(tube(f"{name}leg{k}", [(0, s * 0.2, 0.2), (0.2, s * 0.24, -0.2), (0, s * 0.22, -0.6)], 0.05, M["bill"], g,
                       radii=[1.3, 1.0, 0.9]))
        f = empty(f"{name}ft{k}", (0, s * 0.22, -0.6), g)
        for j in (-1, 0, 1):
            ball(f"{name}toe{k}{j}", (0.12, j * 0.055, 0.0), (0.15, 0.04, 0.03), M["bill"], f, (0, 0, j * 0.38), seg_=16)
        ball(f"{name}web{k}", (0.12, 0, -0.005), (0.13, 0.1, 0.016), M["bill2"], f, seg_=16)
        feet.append(f)
    return dict(g=g, body=body, neck=neck, head=head, bill=bill, jaw=jaw, pouch=pouch, eyes=eyes, arms=arms, tips=tips,
                wings=wings, legs=lg, feet=feet)


FONT = None


def word(name, s, loc, size, m, parent=None, rot=(PI / 2, 0, 0)):
    global FONT
    if FONT is None or FONT.name not in bpy.data.fonts:
        FONT = bpy.data.fonts.load("/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc")
    c = bpy.data.curves.new(name, "FONT")
    c.body, c.font, c.size, c.align_x, c.align_y = s, FONT, size, "CENTER", "CENTER"
    c.extrude = 0.004
    o = bpy.data.objects.new(name, c)
    bpy.context.scene.collection.objects.link(o)
    c.materials.append(m)
    o.location, o.rotation_euler, o.parent = loc, rot, parent
    return o


def lids(P, op, gaze=(0, 0), low=0.0):
    """op：1 全睁，0 全闭。gaze：(左右, 上下) 弧度。"""
    for (p, up, dn), s in zip(P["eyes"], (-1, 1)):
        p.rotation_euler = (0, -gaze[1], gaze[0])
        # 上眼皮从头顶往前翻下来
        up.rotation_euler = (0, mix(1.25, -0.95, op), 0)
        dn.rotation_euler = (0, mix(PI + 1.0, PI - 0.3, low), 0)


def limb(P, k, hip, foot, bend=0.42):
    """两段腿的膝盖位置。"""
    hx, hy, hz = hip
    fx, fy, fz = foot
    dx, dz = fx - hx, fz - hz
    d = math.hypot(dx, dz)
    h = math.sqrt(max(0.0, bend ** 2 * 1.0 - (d / 2) ** 2)) if d / 2 < bend else 0.0
    nx, nz = -dz / d, dx / d
    kx, kz = (hx + fx) / 2 + abs(nx) * h, (hz + fz) / 2 + (nz if nx > 0 else -nz) * h
    retube(P["legs"][k], [hip, (kx, (hy + fy) / 2 + 0.03 * (1 if fy > 0 else -1), kz), foot])


def palettes():
    M = dict(
        white=mat("white", "#fffaf0", 0.55, sss=0.12, noise=("#ffeede", 3.0, 0.3)),
        cream=mat("cream", "#ffe9b0", 0.6), whiteg=mat("whiteg", "#ffffff", 0.2, coat=0.6),
        bill=mat("bill", "#ff9a2e", 0.32, sss=0.15, coat=0.3), bill2=mat("bill2", "#ff7a3c", 0.35, coat=0.3),
        pouch=mat("pouch", "#ffb84a", 0.35, sss=0.3, coat=0.25), hook=mat("hook", "#e2453a", 0.3, coat=0.4),
        skin=mat("skin", "#ffd2a8", 0.5, sss=0.2), eye=mat("eye", "#ffffff", 0.12, coat=1.0),
        iris=mat("iris", "#4b2a17", 0.15, coat=1.0), black=mat("black", "#15131a", 0.25, coat=0.5),
        glint=mat("glint", "#ffffff", 0.2, emit=4), lid=mat("lid", "#ffe3c4", 0.5, sss=0.15),
        red=mat("red", "#f0323c", 0.2, coat=1.0), paper=mat("paper", "#ffffff", 0.7),
        tipc=mat("tipc", "#3c4058", 0.5))
    bikem = (mat("frame", "#12b5a6", 0.18, coat=1.0), mat("chrome", "#dfe6ee", 0.18, metal=1.0),
             mat("tire", "#24242c", 0.6), mat("saddle", "#ffcf33", 0.35, coat=0.4))
    return M, bikem


def seaside():
    road = mat("road", "#6d7391", 0.85, noise=("#7d84a4", 9.0, 0.2))
    line = mat("line", "#fff6dd", 0.7)
    red, white = mat("kr", "#ff5a4e", 0.5), mat("kw", "#fffdf5", 0.5)
    sand = mat("sand", "#ffe0a3", 0.9, noise=("#ffd083", 1.4, 0.3))
    sea = mat("sea", "#0fb4c6", 0.12, noise=("#3fdcd3", 0.12, 0.2), bump=(2.2, 0.35))
    foam = mat("foam", "#ffffff", 0.8)
    box("road", (30, 0.4, -0.1), (160, 4.6, 0.2), road, bevel=0)
    box("sand1", (30, 6.4, -0.16), (160, 7.4, 0.2), sand, bevel=0)
    box("sand2", (30, -9, -0.16), (160, 14.2, 0.2), sand, bevel=0)
    box("sea", (30, 90, -0.2), (400, 160, 0.2), sea, bevel=0)
    for k in range(3):
        tube(f"foam{k}", [(-40 + 8 * i, 9.9 + k * 1.3 + 0.35 * math.sin(i * 1.9 + k * 2), -0.07) for i in range(20)], 0.09 - 0.02 * k, foam)
    for i in range(80):
        m = red if i % 2 else white
        box(f"k{i}", (-20 + i * 1.2, 2.75, 0.06), (1.18, 0.26, 0.16), m, bevel=0.03)
    for i in range(30):
        box(f"d{i}", (-20 + i * 3.0, 1.4, 0.004), (1.4, 0.11, 0.012), line, bevel=0)
    trunk = mat("trunk", "#c98a55", 0.8, noise=("#a96f42", 5, 0.3))
    leaf = mat("leaf", "#2fbf5b", 0.5, sss=0.1)
    leaf2 = mat("leaf2", "#7ddc4e", 0.5, sss=0.1)
    coco = mat("coco", "#7b4a2a", 0.5)
    rnd = random.Random(5)
    for i in range(13):
        x, y, h = -11.6 + i * 5.2 + rnd.uniform(-0.4, 0.4), 4.4 + rnd.uniform(0, 1.2), rnd.uniform(4.6, 6.0)
        lean_ = rnd.uniform(-0.7, 0.7)
        tube(f"tr{i}", [(x, y, -0.1), (x + lean_ * 0.3, y, h * 0.5), (x + lean_, y, h)], 0.17, trunk, radii=[1.4, 0.95, 0.8])
        for k in range(9):
            a = k * 2 * PI / 9 + i
            L = rnd.uniform(1.7, 2.1)
            c, s = math.cos(a), math.sin(a)
            vs, fs = [], []
            for j in range(9):
                u = j / 8
                r, z = L * u, 0.45 * math.sin(u * 2.2) - 1.15 * u * u
                wd = 0.3 * math.sin(PI * min(1, u * 0.93 + 0.05)) ** 0.7
                for q in (-1, 0, 1):
                    vs.append((x + lean_ + c * r - s * wd * q, y + s * r + c * wd * q, h + z - 0.12 * abs(q)))
            for j in range(8):
                for q in (0, 1):
                    fs.append((j * 3 + q, j * 3 + q + 1, j * 3 + q + 4, j * 3 + q + 3))
            mesh(f"lf{i}{k}", vs, fs, leaf if k % 2 else leaf2)
        for k in range(3):
            ball(f"co{i}{k}", (x + lean_ + 0.17 * math.cos(k * 2.1), y + 0.17 * math.sin(k * 2.1), h - 0.15), 0.14, coco, seg_=16)
    cl = mat("cloud", "#ffffff", 1.0, sss=0.0, emit=0.35)
    for i in range(11):
        cx, cy, cz = -60 + i * 17 + rnd.uniform(-4, 4), rnd.uniform(75, 100), rnd.uniform(9, 34)
        for k in range(7):
            r = rnd.uniform(2.2, 4.6)
            ball(f"cl{i}{k}", (cx + (k - 3) * 2.7, cy, cz + rnd.uniform(-0.3, 1.8)), (r * 1.15, r, r * 0.8), cl, seg_=20)
    # 小帆船和小岛
    for i, x in enumerate((8, 34, 55)):
        ball(f"bt{i}", (x, 42, 0.1), (1.7, 0.6, 0.6), red, seg_=20)
        mesh(f"sl{i}", [(x - 0.1, 42, 0.7), (x - 0.1, 42, 5.2), (x + 2.0, 42, 1.0), (x - 0.35, 42, 0.9), (x - 0.35, 42, 4.4), (x - 1.6, 42, 1.0)],
             [(0, 1, 2), (3, 4, 5)], white, flat=True)
    # 路边护栏上的小看板
    for i in range(6):
        x = -4.4 + i * 10.4
        cyl(f"post{i}", (x, 3.3, 0.6), 0.05, 1.2, white)
        ball(f"pl{i}", (x, 3.3, 1.25), 0.13, mat(f"plm{i}", ["#ffcf33", "#ff6b9a", "#12b5a6"][i % 3], 0.3), seg_=20)


ROAD0 = 0.0


def bikex(t):
    """正片里车的位置：匀速，4.6 秒急刹。"""
    v = 5.2
    if t < 4.6:
        return v * (t - 2.4)
    u = seg(t, 4.6, 4.95)
    return v * 2.2 + v * 0.35 * (u - u * u / 2)


def build(k=1.0):
    reset(int(576 * k), int(1024 * k), samples=8)
    M, bikem = palettes()
    sky("#4fb8f5", "#dff4ff", 0.85, "#2f9df0", "#c8efff")
    sun = lamp("sun", (0, 0, 0), (0.45, 0.8, -1.0), 4.2, 0.03, "#fff0d2", "SUN")
    # ---- 主角 ----
    P, B = pelican("P", M), bicycle("B", bikem)
    seaside()
    feather = ball("feather", (0, 0, 0), (0.2, 0.05, 0.012), M["white"], move=True, seg_=16)
    sweat = [ball(f"sw{i}", (0, 0, 0), 0.04, mat(f"swm{i}", "#8fe3ff", 0.05, coat=1, trans=0.6), move=True, seg_=12) for i in range(3)]
    # ---- 两个翻车版本，在另外的摄影棚里 ----
    grey = mat("grey", "#b9bcc4", 0.9)
    G = {n: mat("g_" + n, c, 0.95) for n, c in dict(white="#e8e8ea", cream="#e8e8ea", whiteg="#fff", bill="#ff8c00", bill2="#ff8c00",
         pouch="#ffaa00", hook="#ff8c00", skin="#e8e8ea", eye="#ffffff", iris="#000000", black="#000000", glint="#000000", lid="#e8e8ea",
         red="#ff0000", paper="#ffffff", tipc="#e8e8ea").items() if len(c) == 7}
    G["whiteg"] = G["white"]
    gb = tuple(mat(f"gb{i}", c, 0.95) for i, c in enumerate(["#2b50ff", "#555555", "#222222", "#222222"]))
    X1, X2 = 300.0, 400.0
    for i in range(-7, 8):
        for j in range(-3, 9):
            box(f"fl{i}{j}", (X1 + i * 1.5, j * 1.5, -0.1), (1.5, 1.5, 0.2), grey if (i + j) % 2 else mat(f"fd{i}{j}", "#8b8f9a", 0.9), bevel=0)
    P1, B1 = pelican("Q", G, seg_=8, helmet=False, bib=False), bicycle("C", gb)
    for o in bpy.data.objects:
        if o.name.startswith("Q") and o.type == "MESH":
            o.data.shade_flat()
    clay = mat("clay", "#ff8fb1", 0.7, bump=(6, 0.6))
    clayw = mat("clayw", "#fff1e6", 0.75, sss=0.1, bump=(7, 0.7))
    clayo = mat("clayo", "#ffa53d", 0.7, bump=(7, 0.6))
    clayd = mat("clayd", "#5a4a78", 0.7, bump=(7, 0.6))
    C = dict(M, white=clayw, cream=clayo, bill=clayo, bill2=clayo, pouch=clayo, tipc=clayw, lid=clayw, skin=clayw, hook=clayo)
    P2, B2 = pelican("R", C, legs=6, helmet=False, bib=False), bicycle("D", (clay, clayd, clayd, clay), square=True)
    box("fl2", (X2, 6, -0.1), (60, 40, 0.2), mat("mint", "#8fe0c4", 0.95), bevel=0)
    cam = camera(40)

    neck0 = [(0.42, 0, 0.85), (0.62, 0, 1.15), (0.5, 0, 1.5), (0.55, 0, 1.75)]

    def folded(PP, on):
        for (w, w2) in PP["wings"]:
            w.scale = (0.001,) * 3 if on else (1, 1, 1)

    def ride(PP, BB, x, ph, wob=0.0, bob=0.0, y=0.0):
        BB["g"].location = (x, y, 0)
        BB["lean"].rotation_euler = (wob, 0, 0)
        BB["ped"].rotation_euler = (0, ph, 0)
        for w in BB["wheels"]:
            w.rotation_euler = (0, ph * 2.2, 0)
        PP["g"].location = (x - 0.42, y, 1.32 + bob)
        PP["g"].rotation_euler = (wob, 0, 0)

    def foot_at(PP, ph, n=2):
        for k in range(n):
            s = -1 if k % 2 == 0 else 1
            a = ph + (0 if n == 2 else k * 1.05)
            fx, fz = 0.30 - s * 0.25 * math.sin(a), -0.82 - s * 0.25 * math.cos(a)
            limb(PP, k, (0.08, s * 0.24, 0.3), (fx, s * 0.24, fz + 0.06), 0.62)
            PP["feet"][k].location = (fx - 0.04, s * 0.24, fz + 0.05)
            PP["feet"][k].rotation_euler = (0, 0.15 * math.sin(a), 0)

    def pose(t):
        # 默认：正片以外的两只先摆好
        for d in sweat + [feather]:
            d.location = HIDE
        for PP in (P, P1, P2):
            folded(PP, True)
            PP["body"].rotation_euler = PP["body"].location = (0, 0, 0)
            PP["body"].scale = (1, 1, 1)
            PP["head"].rotation_euler = (0, 0, 0)
            PP["head"].location = (0.55, 0, 1.8)
            PP["jaw"].rotation_euler = (0, 0, 0)
            PP["pouch"].scale = (0.42, 0.115, 0.17)
            lids(PP, 1.0)
        if t < 0.9:                                   # 第 1 次由二维画面顶上，这里只占位
            shot(cam, (X1, -12, 3), (X1, 0, 1.5))
        elif t < 1.7:                                 # 第 37 次：自行车骑着鹈鹕
            u = t - 0.9
            x = X1 - 1.0 + u * 2.2
            ph = u * 15
            hop = abs(math.sin(u * PI / 0.2)) * 0.16
            P1["g"].location = (x, 0, 0.72 + hop)
            P1["g"].rotation_euler = (0, 0.05 * math.sin(ph), 0)
            for k in range(2):
                s = -1 if k == 0 else 1
                fx, fz = 0.05 + 0.3 * math.sin(ph + s * PI / 2), -0.7 + 0.16 * max(0, math.cos(ph + s * PI / 2)) - hop
                limb(P1, k, (0.0, s * 0.24, 0.2), (fx, s * 0.24, fz + 0.04), 0.5)
                P1["feet"][k].location = (fx, s * 0.24, fz)
            B1["g"].location = (x - 0.35, 0, 1.72 + hop * 1.7)
            B1["g"].rotation_euler = (0, 0.12 * math.sin(ph * 0.9), 0)
            B1["ped"].rotation_euler = (0, ph, 0)
            for w in B1["wheels"]:
                w.rotation_euler = (0, ph * 2, 0)
            lids(P1, 1.0)
            shot(cam, (x + 0.7 - u * 0.6, -8.4, 1.9), (x + 0.12, 0, 1.75), 36, 0.03 * math.sin(u * 9))
        elif t < 2.4:                                 # 第 512 次：方轮子、六条腿
            u = t - 1.7
            a = u * 2 * PI / 0.8
            r, half = 0.55, PI / 4
            hop = 0.55 * (1 / math.cos(((a + half) % (PI / 2)) - half) - 1)
            x = X2 - 1.4 + u * 3.6
            B2["g"].location = (x, 0, hop)
            for i, w in enumerate(B2["wheels"]):
                w.rotation_euler = (0, a, 0)
            B2["ped"].rotation_euler = (0, a, 0)
            P2["g"].location = (x - 0.42, 0, 1.3 + hop * 2.0)
            P2["g"].rotation_euler = (0, 0.12 * math.sin(a * 4), 0)
            foot_at(P2, a * 2, 6)
            P2["head"].rotation_euler = (0.1 * math.sin(a * 5), -0.15 + 0.22 * math.sin(a * 4 + 1), 0)
            P2["pouch"].scale = (0.42, 0.115, 0.17 + 0.05 * math.sin(a * 4 + 2))
            shot(cam, (x + 0.5, -8.4, 2.0), (x + 0.1, 0, 1.75), 36)
        else:
            x = bikex(t)
            ph = (x / 0.55) / 2.2
            if t < 4.6:                               # 今天：海边公路
                bob = 0.035 * math.sin(ph * 2)
                ride(P, B, x, ph, 0.05 * math.sin(ph), bob)
                P["body"].rotation_euler = (0.05 * math.sin(ph), 0.1 + 0.03 * math.sin(ph * 2), 0)
                P["head"].rotation_euler = (0, 0.02 + 0.09 * math.sin(ph * 2 + 0.8), 0)
                P["pouch"].scale = (0.42, 0.115 + 0.012 * math.sin(ph * 2 + 2), 0.18 + 0.035 * math.sin(ph * 2 + 2))
                foot_at(P, ph)
                lids(P, 0.8, (0, 0))
                P["jaw"].rotation_euler = (0, 0.1 + 0.08 * math.sin(ph * 2), 0)
                if t < 3.55:
                    u = seg(t, 2.4, 3.55)
                    shot(cam, (x + 1.5 - 1.0 * u, -8.8 + 1.0 * u, 1.05 + 0.4 * u), (x + 0.25, 0, 2.05), 34)
                else:
                    u = seg(t, 3.55, 4.6)
                    shot(cam, (x + 4.6 - 0.5 * u, -2.9, 1.25), (x + 0.2, 0, 2.15), 34, -0.05)
                    for i, s in enumerate(sweat):
                        v = (t * 1.9 + i * 0.37) % 1
                        s.location = (x + 0.0 - 0.9 * v, -0.28 - 0.25 * v, 3.35 + 0.5 * v - 0.9 * v * v + 0.1 * i)
                        s.scale = (0.05 * (1 - v),) * 3
            elif t < 7.4:                             # 急刹，慢慢转头看镜头
                u = t - 4.6
                stop = seg(t, 4.6, 4.95)
                jerk = 0.42 * math.sin(PI * clamp(stop)) * (1 - 0.3 * stop) + 0.14 * spring(u - 0.35, 2.2, 5) * (u > 0.35)
                ride(P, B, x, ph)
                B["lean"].rotation_euler = (0, jerk * 0.28, 0)
                P["body"].rotation_euler = (0, jerk, 0)
                foot_at(P, ph)
                turn = smooth(seg(t, 5.3, 5.95))
                nod = 0.10 * spring(t - 5.95, 1.6, 7)
                say = 0.0
                for a, b in ((6.02, 6.18), (6.20, 6.38), (6.62, 6.76), (6.78, 6.94), (6.95, 7.2)):
                    say = max(say, math.sin(PI * seg(t, a, b)))
                P["head"].rotation_euler = (0.10 * math.sin(turn * PI), 0.16 * jerk + 0.10 * turn + nod - 0.05 * say, -1.38 * turn)
                P["head"].location = (0.55 - 0.05 * turn, -0.06 * turn, 1.8)
                P["jaw"].rotation_euler = (0, 0.02 + 0.3 * say, 0)
                P["pouch"].scale = (0.42, 0.115 + 0.03 * abs(jerk), 0.17 + 0.05 * say + 0.12 * abs(jerk))
                op = 0.66 if t > 5.15 else mix(0.95, 0.66, seg(t, 5.0, 5.15))
                for b in (5.62, 6.45, 7.28):
                    op *= 1 - math.sin(PI * seg(t, b, b + 0.17)) ** 0.6
                lids(P, op, (0, 0.1), 0.35)
                z = smooth(seg(t, 5.9, 7.3))
                shot(cam, (x + 0.75 + 0.1 * z, -5.3 + 1.1 * z, 2.95), (x + 0.12 + 0.06 * z, 0, 2.55 + 0.35 * z), 38)
            else:                                     # 展翅飞走，自行车倒下
                u = t - 7.4
                fall = ease_in(seg(t, 8.0, 8.42), 2.4)
                bounce = 0.09 * abs(math.sin((t - 8.42) * 13)) * math.exp(-7 * (t - 8.42)) if t > 8.42 else 0
                B["g"].location = (x, 0, 0)
                B["lean"].rotation_euler = (1.42 * fall - bounce + 0.05 * math.sin(u * 14) * (1 - fall) * (u > .25), 0, 0)
                B["ped"].rotation_euler = (0, ph, 0)
                for w in B["wheels"]:
                    w.rotation_euler = (0, ph * 2.2 + 0.5 * max(0, t - 8.4), 0)
                op = back(seg(u, 0.0, 0.2))
                crouch = math.sin(PI * seg(u, 0.0, 0.26)) * 0.14
                up = ease_in(seg(u, 0.24, 1.0), 1.7)
                z = 1.32 - crouch + up * 7.5
                P["g"].location = (x - 0.42 + up * 1.2, up * 0.5, z)
                P["g"].rotation_euler = (0, -0.5 * seg(u, 0.24, 0.6), 0)
                if t > 8.28:                          # 已经飞出画面，别再从上边缘露头
                    P["g"].location = HIDE
                flap = math.sin((u - 0.24) * 2 * PI / 0.42 + 0.6)
                for (w, w2), s in zip(P["wings"], (-1, 1)):
                    w.scale = (max(op, 0.001),) * 3
                    a = mix(1.15, 0.75 * flap, seg(u, 0.2, 0.32))
                    w.rotation_euler = (s * a, 0, 0)
                    w2.rotation_euler = (s * (0.1 + 0.35 * math.sin((u - 0.32) * 2 * PI / 0.42 + 0.6)), 0, 0)
                P["head"].rotation_euler = (0, -0.1, mix(-1.38, 0, seg(u, 0.1, 0.4)))
                lids(P, 1.0, (0, 0.1))
                P["jaw"].rotation_euler = (0, 0.22 * seg(u, 0.1, 0.3), 0)
                for k_, s in enumerate((-1, 1)):
                    fx, fz = mix(0.3, -0.35, seg(u, 0.24, 0.5)), mix(-0.8, -0.45, seg(u, 0.24, 0.5))
                    limb(P, k_, (0.08, s * 0.24, 0.3), (fx, s * 0.24, fz), 0.62)
                    P["feet"][k_].location = (fx - 0.04, s * 0.24, fz)
                    P["feet"][k_].rotation_euler = (0, mix(0, 1.1, seg(u, 0.24, 0.5)), 0)
                if u > 0.35:
                    v = u - 0.35
                    feather.location = (x + 0.5 + 0.35 * math.sin(v * 4.5), -0.8, 4.3 - 1.9 * v)
                    feather.rotation_euler = (0.6 * math.cos(v * 4.5), 0.7 * math.cos(v * 4.5), 0.4)
                sh = 0.05 * spring(t - 8.42, 9, 9)
                shot(cam, (x + 0.6, -8.8, 1.7 + sh), (x + 0.15, 0, 2.4 + sh + 0.4 * smooth(seg(u, .2, .6)) - 0.9 * smooth(seg(u, 0.7, 1.1))), 32)

        # 胳膊、脖子随姿势走
    def live(t):
        for PP in (P, P1, P2):
            h = PP["head"].location
            pts = list(neck0)
            pts[3] = (h[0], h[1], h[2] - 0.05)
            retube(PP["neck"], pts)
            on = PP["wings"][0][0].scale[0] < 0.05
            for a, tip, s in zip(PP["arms"], PP["tips"], (-1, 1)):
                a.hide_render = tip.hide_render = not on or PP is P1
        if t < 2.4:
            for k in range(2):
                pose_only_legs(t)
        else:
            pose_only_legs(t)

    def pose_only_legs(t):
        """腿是曲线，不能打关键帧，渲染前按当前时刻重算一次。"""
        keep = [(o, o.location.copy(), o.rotation_euler.copy(), o.scale.copy()) for o in MOVERS]
        q = cam.rotation_quaternion.copy()
        L = cam.data.lens
        pose(t)
        for o, a, b, c in keep:
            o.location, o.rotation_euler, o.scale = a, b, c
        cam.rotation_quaternion = q
        cam.data.lens = L

    LIVE.append(live)
    return pose, CUTS


if __name__ == "__main__":
    cli(build, DUR, 0.9)
