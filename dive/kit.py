"""Hands for building rooms in Blender without opening it: a small language for materials, solids, light, and the way in.
Frames are 4x4, like Blender's cameras: x right, y up, z backwards. World z is up. Metres."""
import bpy, math, random, os
import numpy as np
from mathutils import Matrix, Vector, Euler
pi = math.pi; D = bpy.data; HERE = os.path.dirname(os.path.abspath(__file__)); BUILD = os.path.normpath(HERE + "/../build/dive")
rad = math.radians


# ---------------------------------------------------------------- materials
class M:
    """A material being written: M('tile'); every call makes a node and gives back its output, sockets go in where numbers can."""
    def __init__(s, name): s.m = D.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.t.nodes.new("ShaderNodeOutputMaterial"); s.co = None
    def n(s, kind, out=0, props=None, **inp):
        nd = s.t.nodes.new("ShaderNode" + kind)
        for k, v in (props or {}).items(): setattr(nd, k, v)
        for k, v in inp.items(): s.put(nd.inputs[int(k[1:])] if k[0] == "i" and k[1:].isdigit() else nd.inputs[k.replace("_", " ")], v)
        return nd.outputs[out]
    def put(s, sock, v):
        if v is None: return
        if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, sock)
        else:
            if isinstance(v, (tuple, list)) and sock.type == "RGBA" and len(v) == 3: v = (*v, 1)
            sock.default_value = v
    def pos(s, scale=1.0, rot=(0, 0, 0), kind="Object", loc=(0, 0, 0)):
        sc = scale if isinstance(scale, (tuple, list)) else (scale,) * 3; return s.n("Mapping", Vector=s.n("TexCoord", kind) if kind != "World" else s.n("NewGeometry", "Position"), Scale=sc, Rotation=rot, Location=loc)
    def noise(s, scale=5, detail=4, rough=.55, v=None, dist=0., out="Factor", dim=None):
        nd = s.t.nodes.new("ShaderNodeTexNoise"); s.put(nd.inputs["Scale"], scale); s.put(nd.inputs["Detail"], detail); s.put(nd.inputs["Roughness"], rough); s.put(nd.inputs["Distortion"], dist); s.put(nd.inputs["Vector"], v if v is not None else s.pos()); return nd.outputs[0 if out in ("Fac", "Factor") else 1]
    def voro(s, scale=5, v=None, feature="F1", out=0, rnd=1.0): nd = s.t.nodes.new("ShaderNodeTexVoronoi"); nd.feature = feature; s.put(nd.inputs["Scale"], scale); s.put(nd.inputs["Randomness"], rnd); s.put(nd.inputs["Vector"], v if v is not None else s.pos()); return nd.outputs[out]
    def math(s, op, a, b=None, c=None, clamp=False): return s.n("Math", 0, dict(operation=op, use_clamp=clamp), i0=a, i1=b, i2=c)
    def add(s, a, b): return s.math("ADD", a, b)
    def mul(s, a, b): return s.math("MULTIPLY", a, b)
    def mix(s, f, a, b, mode="MIX"): return s.n("Mix", 2, dict(data_type="RGBA", blend_type=mode), i0=f, i6=a, i7=b)
    def mixf(s, f, a, b): return s.n("Mix", 0, dict(data_type="FLOAT"), i0=f, i2=a, i3=b)
    def ss(s, x, a, b, lo=0., hi=1.): return s.n("MapRange", 0, dict(interpolation_type="SMOOTHSTEP", clamp=True), i0=x, i1=a, i2=b, i3=lo, i4=hi)
    def ramp(s, x, stops, interp="LINEAR"):
        nd = s.t.nodes.new("ShaderNodeValToRGB"); r = nd.color_ramp; r.interpolation = interp; s.put(nd.inputs[0], x)
        while len(r.elements) < len(stops): r.elements.new(.5)
        for e, (p, c) in zip(r.elements, stops): e.position = p; e.color = (*c, 1) if len(c) == 3 else c
        return nd.outputs[0]
    def sep(s, v): nd = s.t.nodes.new("ShaderNodeSeparateXYZ"); s.put(nd.inputs[0], v); return nd.outputs
    def xyz(s, x, y, z): return s.n("CombineXYZ", 0, None, i0=x, i1=y, i2=z)
    def bump(s, h, strength=.3, dist=.02, n=None): return s.n("Bump", 0, None, Strength=strength, Distance=dist, Height=h, Normal=n)
    def img(s, path, v=None, interp="Cubic", ext="CLIP", raw=False): i = D.images.load(path, check_existing=True); i.colorspace_settings.name = "Non-Color" if raw else "sRGB" if path.lower().endswith((".png", ".jpg")) else "Linear Rec.709"; return s.n("TexImage", 0, dict(image=i, interpolation=interp, extension=ext), Vector=v)
    def bsdf(s, col=(.8, .8, .8), rough=.5, metal=0., n=None, **k):
        k = {a.replace("_", " "): b for a, b in k.items()}; nd = s.t.nodes.new("ShaderNodeBsdfPrincipled"); s.put(nd.inputs["Base Color"], col); s.put(nd.inputs["Roughness"], rough); s.put(nd.inputs["Metallic"], metal); s.put(nd.inputs["Normal"], n)
        for a, b in k.items(): s.put(nd.inputs[a], b)
        return nd.outputs[0]
    def emit(s, col, k=1.0): return s.n("Emission", 0, None, Color=col, Strength=k)
    def done(s, surf=None, vol=None, disp=None):
        if surf is not None: s.put(s.out.inputs["Surface"], surf)
        if vol is not None: s.put(s.out.inputs["Volume"], vol)
        if disp is not None: s.put(s.out.inputs["Displacement"], s.n("Displacement", 0, None, Height=disp, Midlevel=0., Scale=1.)); s.m.displacement_method = "BUMP"
        return s.m
    # what time does to things
    def grime(s, scale=1.2, lo=.45, hi=.75, v=None): return s.ss(s.noise(scale, 8, .62, v, .4), lo, hi)
    def scratches(s, scale=60, v=None): a = s.n("Mapping", 0, None, Vector=v if v is not None else s.pos(), Scale=(1, 14, 1), Rotation=(0, 0, .5)); return s.ss(s.noise(scale * .12, 6, .7, a), .60, .72)


def plain(name, col, rough=.5, metal=0., var=.12, bump=.0, scale=3., **k):
    """A colour with the small unevenness everything real has."""
    m = M(name); g = m.noise(scale, 6, .6); c = m.mix(m.ss(g, .3, .7), tuple(x * (1 - var) for x in col), tuple(min(1, x * (1 + var * .6)) for x in col)); r = m.add(rough, m.mul(m.math("SUBTRACT", m.noise(scale * 2.7, 5, .65), .5), .35 * min(rough, .5) + .05)); n = m.bump(m.noise(scale * 14, 4, .6), bump, .01) if bump else None; return m.done(m.bsdf(c, r, metal, n, **k))
def glow(name, col, k): m = M(name); return m.done(m.emit(col, k))
def tile(name, col, grout=(.42, .42, .40), size=.15, rough=.08, gap=.012, stain=.5, axis="auto", vary=.10, tint2=None, bumpy=.35):
    """Glazed tiles: every one tilted a hair differently, limescale in the joints, dried water on the glaze."""
    m = M(name); w = m.n("NewGeometry", "Position"); nx, ny, nz = m.sep(m.n("NewGeometry", "Normal")); x, y, z = m.sep(w); ax = m.math("GREATER_THAN", m.math("ABSOLUTE", nx), .7); az = m.math("GREATER_THAN", m.math("ABSOLUTE", nz), .7); u = m.mixf(ax, x, y); v = m.mixf(az, z, y); p = m.xyz(m.math("DIVIDE", u, size), m.math("DIVIDE", v, size), 0); cell = m.n("VectorMath", 0, dict(operation="FLOOR"), i0=p); f = m.n("VectorMath", 0, dict(operation="FRACTION"), i0=p); fx, fy, _ = m.sep(f)
    edge = m.math("MINIMUM", m.math("MINIMUM", fx, m.math("SUBTRACT", 1., fx)), m.math("MINIMUM", fy, m.math("SUBTRACT", 1., fy))); g = m.ss(edge, gap * .6, gap * 1.7 + .012); r1 = m.n("TexWhiteNoise", 1, dict(noise_dimensions="3D"), Vector=cell); rr, rg, rb = m.sep(r1)
    c = m.mix(rr, tuple(a * (1 - vary) for a in col), tuple(min(1, a * (1 + vary * .5)) for a in col)); 
    if tint2: c = m.mix(m.math("GREATER_THAN", rg, .86), c, tint2)
    dirt = m.grime(.9, .46, .78, w); c = m.mix(m.mul(dirt, .35 * stain), c, tuple(a * b for a, b in zip(col, (.62, .55, .40)))); gc = m.mix(m.grime(2.0, .4, .7, w), grout, tuple(a * .35 for a in grout)); c = m.mix(g, gc, c); ro = m.mixf(g, .85, m.add(rough, m.mul(m.noise(7, 6, .6, w), .22 * stain + .04)))
    tilt = m.n("VectorMath", 0, dict(operation="ADD"), i0=m.n("NewGeometry", "Normal"), i1=m.n("VectorMath", 0, dict(operation="SCALE"), i0=m.n("VectorMath", 0, dict(operation="SUBTRACT"), i0=r1, i1=(.5, .5, .5)), Scale=.022)); tilt = m.n("VectorMath", 0, dict(operation="NORMALIZE"), i0=tilt); n = m.bump(m.add(g, m.mul(m.noise(9, 3, .5, w), .10)), bumpy, .006, tilt); return m.done(m.bsdf(c, ro, 0., n, Coat_Weight=m.mul(g, .3), Coat_Roughness=.05))
def terrazzo(name, base=(.40, .33, .26), chips=((.75, .70, .62), (.22, .14, .10), (.55, .30, .20), (.12, .12, .13)), scale=34, rough=.12, line=1.2):
    m = M(name); w = m.n("NewGeometry", "Position"); c = base; warp = m.n("VectorMath", 0, dict(operation="ADD"), i0=w, i1=m.n("VectorMath", 0, dict(operation="SCALE"), i0=m.noise(18, 2, .5, w, out="Color"), Scale=.03))
    for i, col in enumerate(chips): d = m.voro(scale * (1 + .45 * i), m.n("Mapping", 0, None, Vector=warp, Location=(3.1 * i, 7.7 * i, 0))); id_ = m.sep(m.voro(scale * (1 + .45 * i), m.n("Mapping", 0, None, Vector=warp, Location=(3.1 * i, 7.7 * i, 0)), out=1))[0]; k = m.mul(m.ss(d, .34, .26), m.math("GREATER_THAN", id_, .62)); c = m.mix(k, c, col)
    x, y, _ = m.sep(w); wear = m.grime(.5, .42, .72, w); c = m.mix(m.mul(wear, .45), c, tuple(a * .45 for a in base)); ro = m.add(rough, m.add(m.mul(wear, .20), m.mul(m.noise(3, 8, .7, w), .12)))
    if line: d = lambda q: m.math("ABSOLUTE", m.math("SUBTRACT", m.math("FRACT", m.math("DIVIDE", q, line)), .5)); e = m.ss(m.math("MINIMUM", d(x), d(y)), .0022, .0050); c = m.mix(e, (.45, .33, .13), c); ro = m.mixf(e, .3, ro)
    return m.done(m.bsdf(c, ro, 0., m.bump(m.noise(40, 3, .5, w), .03, .003), Coat_Weight=.4, Coat_Roughness=m.add(.03, m.mul(wear, .15))))
def wood(name, dark=(.10, .045, .018), light=(.30, .15, .065), scale=1., rough=.35, along="y", plank=0., gloss=.3):
    m = M(name); st = dict(x=(.12, 1, 1), y=(1, .12, 1), z=(1, 1, .12))[along]; p = m.pos(tuple(a * scale for a in st), kind="Object"); off = 0
    if plank: x, y, z = m.sep(m.n("TexCoord", "Object")); k = m.math("FLOOR", m.math("DIVIDE", x, plank)); h = m.n("TexWhiteNoise", 0, dict(noise_dimensions="1D"), W=k); p = m.n("VectorMath", 0, dict(operation="ADD"), i0=p, i1=m.xyz(m.mul(h, 13.), m.mul(h, 31.), 0))
    g = m.noise(9, 8, .62, p, 1.4); f = m.noise(70, 4, .6, p); c = m.ramp(m.add(m.mul(g, .8), m.mul(f, .2)), [(.28, dark), (.52, tuple((a + b) / 2 for a, b in zip(dark, light))), (.74, light)]); b = m.add(m.mul(f, .6), g)
    if plank: fr = m.math("FRACT", m.math("DIVIDE", x, plank)); e = m.ss(m.math("MINIMUM", fr, m.math("SUBTRACT", 1., fr)), .006, .022); c = m.mix(e, (.006, .004, .003), m.mix(m.mul(h, .5), c, tuple(a * .6 for a in dark))); b = m.mul(b, e)
    w = m.grime(1.4, .45, .75); return m.done(m.bsdf(c, m.add(rough, m.add(m.mul(w, .22), m.mul(f, .08))), 0., m.bump(b, .22, .006), Coat_Weight=gloss, Coat_Roughness=m.add(.10, m.mul(w, .25))))
def wall(name, col, lower=None, split=1.1, rough=.6, peel=.5, under=(.55, .52, .46)):
    """Old painted plaster, in two colours if asked, flaking where the damp gets in, handled where hands reach."""
    m = M(name); w = m.n("NewGeometry", "Position"); x, y, z = m.sep(w); c = m.mix(m.ss(m.noise(.7, 6, .6, w), .3, .7), tuple(a * .84 for a in col), col); ro = rough
    if lower: k = m.ss(z, split - .003, split + .003); c = m.mix(k, m.mix(m.ss(m.noise(1.3, 6, .6, w), .3, .75), tuple(a * .72 for a in lower), lower), c); ro = m.mixf(k, .22, rough); ln = m.mul(m.ss(z, split - .022, split - .020), m.ss(z, split + .006, split + .004)); c = m.mix(ln, c, tuple(a * .25 for a in lower))
    damp = m.noise(.55, 4, .5, w); fl = m.noise(5.5, 9, .68, w, .6); lim = .70 - .10 * peel; ch = m.mul(m.ss(fl, lim, lim + .008), m.ss(damp, .50, .56)); c = m.mix(ch, c, m.mix(m.noise(30, 4, .6, w), tuple(a * .7 for a in under), under)); ro = m.mixf(ch, ro, .9); run = m.noise(3.2, 7, .65, m.n("Mapping", 0, None, Vector=w, Scale=(4, 4, .22))); c = m.mix(m.mul(m.ss(run, .55, .80), .35), c, tuple(a * .38 for a in col)); low = m.ss(z, .28, .0); c = m.mix(m.mul(low, .45), c, (.05, .04, .03))
    return m.done(m.bsdf(c, m.add(ro, m.mul(m.noise(16, 4, .6, w), .10)), 0., m.bump(m.add(m.mul(ch, -1.), m.mul(m.noise(60, 5, .6, w), .12)), .45, .004)))
def concrete(name, col=(.30, .29, .27), rough=.8, wet=0.):
    m = M(name); w = m.n("NewGeometry", "Position"); a = m.noise(.8, 9, .65, w, .3); c = m.mix(m.ss(a, .3, .72), tuple(x * .55 for x in col), col); pores = m.voro(55, w); c = m.mix(m.mul(m.ss(pores, .16, .10), .5), c, tuple(x * .3 for x in col)); ro = rough
    if wet: p = m.ss(m.noise(.45, 5, .5, w), .62 - .3 * wet, .50 - .3 * wet) if False else m.ss(m.noise(.45, 5, .5, w), .42, .56); c = m.mix(m.mul(p, wet), c, tuple(x * .32 for x in col)); ro = m.mixf(m.mul(p, wet), rough, .03)
    return m.done(m.bsdf(c, ro, 0., m.bump(m.add(m.noise(20, 8, .7, w), m.mul(m.ss(pores, .16, .10), -.5)), .25, .006)))
def metal(name, col=(.75, .74, .72), rough=.25, worn=.3, rust=0.):
    m = M(name); p = m.pos(); g = m.noise(3, 8, .65, p); ro = m.add(rough, m.add(m.mul(m.ss(g, .4, .7), .22 * worn), m.mul(m.scratches(60, p), .12))); c = m.mix(m.mul(m.ss(g, .45, .75), worn), col, tuple(a * .55 for a in col)); mt = 1.
    if rust: k = m.ss(m.noise(4, 10, .72, p, .5), .66 - .25 * rust, .74 - .25 * rust); c = m.mix(k, c, m.mix(m.noise(22, 5, .6, p), (.09, .03, .012), (.36, .13, .04))); ro = m.mixf(k, ro, .85); mt = m.math("SUBTRACT", 1., k)
    return m.done(m.bsdf(c, ro, mt, m.bump(g, .05, .004)))
def paint(name, col, rough=.3, chip=.3, rust=(.20, .08, .03)): m = M(name); p = m.pos(); k = m.ss(m.noise(6, 10, .72, p, .5), .74 - .15 * chip, .76 - .15 * chip); c = m.mix(m.ss(m.noise(2, 6, .6, p), .3, .7), tuple(a * .75 for a in col), col); c = m.mix(k, c, m.mix(m.noise(20, 5, .6, p), rust, tuple(a * .4 for a in rust))); return m.done(m.bsdf(c, m.mixf(k, m.add(rough, m.mul(m.noise(9, 5, .6, p), .15)), .85), 0., m.bump(m.mul(k, -1.), .4, .003), Coat_Weight=m.mul(m.math("SUBTRACT", 1., k), .4), Coat_Roughness=.15))
def cloth(name, col, weave=260, sheen=.6, rough=.9, fold=.3): m = M(name); p = m.pos(); x, y, z = m.sep(p); wv = m.math("MULTIPLY", m.math("SINE", m.mul(m.add(x, z), weave)), m.math("SINE", m.mul(m.add(y, m.mul(z, .7)), weave))); c = m.mix(m.ss(m.noise(2.3, 6, .6, p), .25, .75), tuple(a * .62 for a in col), col); return m.done(m.bsdf(c, rough, 0., m.bump(m.add(m.mul(wv, .15), m.mul(m.noise(6, 5, .55, p), fold)), .5, .01), Sheen_Weight=sheen, Sheen_Roughness=.35, Sheen_Tint=tuple(min(1, a * 1.6 + .1) for a in col)))
def glass(name="glass", col=(.95, .98, .97), rough=.0, ior=1.45, thin=False):
    m = M(name)
    if thin: fr = m.n("Fresnel", 0, None, IOR=ior); return m.done(m.n("MixShader", 0, None, i0=fr, i1=m.n("BsdfTransparent", 0, None, Color=(*col, 1)), i2=m.n("BsdfGlossy" if hasattr(bpy.types, "ShaderNodeBsdfGlossy") else "BsdfAnisotropic", 0, None, Roughness=max(rough, .01))))
    lp = m.n("LightPath", "Is Shadow Ray"); return m.done(m.n("MixShader", 0, None, i0=lp, i1=m.bsdf(col, rough, 0., None, Transmission_Weight=1., IOR=ior), i2=m.n("BsdfTransparent", 0, None, Color=(*col, 1))))
def water(name="water", col=(.02, .22, .24), deep=1.2, wave=(1.4, .10), fine=(9., .012), rough=.01, seed=0.):
    """A surface that lets light through and colours what is under it by thickness."""
    m = M(name); w = m.n("NewGeometry", "Position"); p = m.n("Mapping", 0, None, Vector=w, Location=(seed, seed * .7, 0)); h = m.add(m.mul(m.noise(wave[0], 3, .5, p, .6), wave[1]), m.mul(m.noise(fine[0], 3, .5, p, .8), fine[1])); n = m.bump(h, 1., 1.); lp = m.n("LightPath", "Is Shadow Ray"); g = m.n("MixShader", 0, None, i0=lp, i1=m.bsdf((1, 1, 1), rough, 0., n, Transmission_Weight=1., IOR=1.33), i2=m.n("BsdfTransparent", 0, None, Color=(.75, .95, .95, 1))); return m.done(g) if not deep else m.done(g, m.n("VolumeAbsorption", 0, None, Color=(*[min(.999, c ** .22) for c in col], 1), Density=deep))


# ---------------------------------------------------------------- solids
def link(ob, mat=None, id=0, coll=None):
    (coll or bpy.context.scene.collection).objects.link(ob); ob.pass_index = id
    if mat is not None and ob.type in ("MESH", "CURVE", "CURVES"): ob.data.materials.clear(); [ob.data.materials.append(x) for x in (mat if isinstance(mat, (list, tuple)) else [mat])]
    return ob
def mesh(name, v, f, mat=None, smooth=False, id=0, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), uv=None, mi=None):
    me = D.meshes.new(name); me.from_pydata([tuple(map(float, x)) for x in v], [], [tuple(map(int, x)) for x in f]); me.validate()
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if uv is not None: l = me.uv_layers.new(name="UVMap"); idx = np.empty(len(me.loops), "i4"); me.loops.foreach_get("vertex_index", idx); l.data.foreach_set("uv", np.asarray(uv, "f4")[idx].ravel())
    if mi is not None: me.polygons.foreach_set("material_index", list(map(int, mi)))
    me.update(); o = D.objects.new(name, me); link(o, mat, id); o.location = loc; o.rotation_euler = rot; o.scale = scale; return o
def again(o, loc, rot=(0, 0, 0), scale=(1, 1, 1), id=None, mat=None):
    """The same thing somewhere else, sharing its mesh."""
    q = D.objects.new(o.name, o.data); bpy.context.scene.collection.objects.link(q); q.location = loc; q.rotation_euler = rot; q.scale = [a * b for a, b in zip(o.scale, scale if isinstance(scale, (tuple, list)) else (scale,) * 3)]; q.pass_index = o.pass_index if id is None else id
    for md in o.modifiers: n = q.modifiers.new(md.name, md.type); [setattr(n, a, getattr(md, a)) for a in ("width", "segments", "limit_method", "levels", "render_levels", "harden_normals") if hasattr(md, a)]
    if mat is not None: q.material_slots[0].link = "OBJECT"; q.material_slots[0].material = mat
    return q
def box(c, s, mat, bevel=.008, rot=(0, 0, 0), id=0, seg=2, name="box"):
    x, y, z = (a / 2 for a in s); v = [(i * x, j * y, k * z) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]; o = mesh(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, loc=c, rot=rot, id=id)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = min(bevel, .45 * min(s)); b.segments = seg; b.limit_method = "NONE"; b.harden_normals = False; o.data.polygons.foreach_set("use_smooth", [seg > 1] * 6)
    return o
def quad(c, w, h, mat, frame=None, rot=(0, 0, 0), id=0, name="quad"):
    v = [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)]; o = mesh(name, v, [(0, 1, 2, 3)], mat, uv=[(0, 0), (1, 0), (1, 1), (0, 1)], id=id)
    if frame is not None: o.matrix_world = Matrix(frame)
    else: o.location = c; o.rotation_euler = rot
    return o
def grid(x0, x1, y0, y1, nx, ny, fn, mat, smooth=True, id=0, name="grid"):
    X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny)); Z = fn(X, Y); v = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange(nx * ny).reshape(ny, nx); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); return bigmesh(name, v, f, mat, smooth, id)
def bigmesh(name, v, f, mat, smooth=True, id=0, uv=None):
    me = D.meshes.new(name); v = np.asarray(v, "f4"); f = np.asarray(f, "i4"); k = f.shape[1]; me.vertices.add(len(v)); me.vertices.foreach_set("co", v.ravel()); me.loops.add(f.size); me.loops.foreach_set("vertex_index", f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(0, f.size, k, dtype="i4"))
    try: me.polygons.foreach_set("loop_total", np.full(len(f), k, "i4"))
    except Exception: pass
    if uv is not None: l = me.uv_layers.new(name="UVMap"); l.data.foreach_set("uv", np.asarray(uv, "f4")[f.ravel()].ravel())
    me.update(calc_edges=True); me.polygons.foreach_set("use_smooth", np.full(len(f), smooth)); o = D.objects.new(name, me); return link(o, mat, id)
def lathe(profile, mat, n=64, loc=(0, 0, 0), rot=(0, 0, 0), id=0, name="lathe", smooth=True, scale=(1, 1, 1)):
    p = np.asarray(profile, "f8"); a = np.linspace(0, 2 * pi, n, endpoint=False); v = np.stack([np.outer(np.cos(a), p[:, 0]), np.outer(np.sin(a), p[:, 0]), np.tile(p[:, 1], (n, 1))], -1).reshape(-1, 3); m = len(p); i = np.arange(n * m).reshape(n, m); j = np.roll(i, -1, 0); f = np.stack([i[:, :-1], j[:, :-1], j[:, 1:], i[:, 1:]], -1).reshape(-1, 4); o = bigmesh(name, v, f, mat, smooth, id); o.location = loc; o.rotation_euler = rot; o.scale = scale; return o
def ball(c, r, mat, seg=48, id=0, name="ball", rot=(0, 0, 0)): a = np.linspace(-pi / 2, pi / 2, seg // 2); rr = r if isinstance(r, (tuple, list)) else (r,) * 3; return lathe(np.stack([np.cos(a), np.sin(a)], 1), mat, seg, c, rot, id, name, True, rr)
def tube(pts, r, mat, n=12, id=0, closed=False, name="tube"):
    p = np.asarray(pts, "f8"); r = np.broadcast_to(np.asarray(r, "f8"), (len(p),)); t = np.gradient(p, axis=0) if not closed else np.roll(p, -1, 0) - np.roll(p, 1, 0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9; u = np.cross(t[0], (0, 0, 1.)); u = u if np.linalg.norm(u) > 1e-3 else np.cross(t[0], (0, 1., 0)); U = []
    for k in t: u = u - k * (u @ k); u /= np.linalg.norm(u) + 1e-9; U.append(u)
    U = np.array(U); V = np.cross(t, U); a = np.linspace(0, 2 * pi, n, endpoint=False); v = (p[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * U[:, None] + np.sin(a)[None, :, None] * V[:, None])).reshape(-1, 3); m = len(p); i = np.arange(m * n).reshape(m, n); j = np.roll(i, -1, 1); q = np.roll(i, -1, 0) if closed else None; f = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)
    if closed: f = np.concatenate([f, np.stack([i[-1], j[-1], j[0], i[0]], -1)])
    return bigmesh(name, v, f, mat, True, id)
def sweep_box(outline, y0, y1, mat, name="extrude", id=0):
    """A flat outline in x and z pushed along y."""
    n = len(outline); v = [(x, y, z) for y in (y0, y1) for x, z in outline]; f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]; return mesh(name, v, f, mat, id=id)
def scatter(proto, places, rng, id=None): return [again(proto, (x, y, z), (0, 0, rng.uniform(0, 2 * pi)), s, id) for x, y, z, s in places]
def displace(o, strength, scale, kind="CLOUDS", mid=.5, depth=3): t = D.textures.new("d", kind); t.noise_scale = scale; t.noise_depth = depth; m = o.modifiers.new("d", "DISPLACE"); m.texture = t; m.strength = strength; m.mid_level = mid; m.texture_coords = "GLOBAL"; return o
def soft(o, lv=2): m = o.modifiers.new("s", "SUBSURF"); m.levels = lv; m.render_levels = lv; o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons)); return o
def join(obs):
    bpy.ops.object.select_all(action="DESELECT"); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.convert(target="MESH"); bpy.ops.object.join(); return bpy.context.object


# ---------------------------------------------------------------- light
def lamp(kind, loc, energy, col=(1, 1, 1), size=.1, rot=(0, 0, 0), sy=None, spot=None, blend=.4, look=None, angle=None, hide=True):
    l = D.lights.new(kind, kind); l.energy = energy; l.color = col; o = D.objects.new(kind, l); bpy.context.scene.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if look is not None: o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if kind == "AREA": l.size = size; (setattr(l, "shape", "RECTANGLE"), setattr(l, "size_y", sy)) if sy else None
    elif kind == "SUN": l.angle = angle or rad(.6)
    else: l.shadow_soft_size = size
    if kind == "SPOT": l.spot_size = spot or rad(45); l.spot_blend = blend
    o.visible_camera = not hide; return o
def ripples(loc, energy, col=(.72, 1., .94), scale=5., look=None, spot=150, sharp=5., seed=0., floor=.10):
    """Light that has touched moving water: a net of bright threads thrown on whatever is above it."""
    o = lamp("SPOT", loc, energy, col, .03, spot=rad(spot), blend=.7, look=look or (loc[0], loc[1] + .001, loc[2] + 5)); l = o.data; l.use_nodes = True; t = l.node_tree; t.nodes.clear(); N = t.nodes.new; K = t.links.new
    co = N("ShaderNodeTexCoord"); sp = N("ShaderNodeSeparateXYZ"); K(co.outputs["Normal"], sp.inputs[0]); z = N("ShaderNodeMath"); z.operation = "ABSOLUTE"; K(sp.outputs[2], z.inputs[0]); z2 = N("ShaderNodeMath"); z2.operation = "MAXIMUM"; K(z.outputs[0], z2.inputs[0]); z2.inputs[1].default_value = .15; cb = N("ShaderNodeCombineXYZ"); cb.inputs[2].default_value = seed
    for i in (0, 1): d = N("ShaderNodeMath"); d.operation = "DIVIDE"; K(sp.outputs[i], d.inputs[0]); K(z2.outputs[0], d.inputs[1]); K(d.outputs[0], cb.inputs[i])
    nz = N("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = scale * .45; nz.inputs["Detail"].default_value = 1.; K(cb.outputs[0], nz.inputs["Vector"]); mx = N("ShaderNodeVectorMath"); mx.operation = "MULTIPLY_ADD"; K(nz.outputs["Color"], mx.inputs[0]); mx.inputs[1].default_value = (.55, .55, 0.); K(cb.outputs[0], mx.inputs[2]); tot = None
    for sc, a in ((scale, 1.), (scale * 1.9, .45)):
        v = N("ShaderNodeTexVoronoi"); v.feature = "DISTANCE_TO_EDGE"; v.inputs["Scale"].default_value = sc; K(mx.outputs[0], v.inputs["Vector"]); e = N("ShaderNodeMath"); e.operation = "MULTIPLY_ADD"; K(v.outputs["Distance"], e.inputs[0]); e.inputs[1].default_value = -2.2; e.inputs[2].default_value = 1.; e.use_clamp = True; p = N("ShaderNodeMath"); p.operation = "POWER"; K(e.outputs[0], p.inputs[0]); p.inputs[1].default_value = sharp; g = N("ShaderNodeMath"); g.operation = "MULTIPLY_ADD"; K(p.outputs[0], g.inputs[0]); g.inputs[1].default_value = a
        if tot is None: g.inputs[2].default_value = floor
        else: K(tot.outputs[0], g.inputs[2])
        tot = g
    em = N("ShaderNodeEmission"); K(tot.outputs[0], em.inputs["Strength"]); ou = N("ShaderNodeOutputLight"); K(em.outputs[0], ou.inputs[0]); return o


def world(col=(.05, .06, .08), k=1.0, sky=None, seen=None):
    w = D.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); bg = t.nodes.new("ShaderNodeBackground"); o = t.nodes.new("ShaderNodeOutputWorld"); t.links.new(bg.outputs[0], o.inputs[0]); bg.inputs[1].default_value = k
    if sky: s = t.nodes.new("ShaderNodeTexSky"); s.sky_type = "MULTIPLE_SCATTERING"; [setattr(s, a, b) for a, b in sky.items()]; t.links.new(s.outputs[0], bg.inputs[0])
    else: bg.inputs[0].default_value = (*col, 1)
    return w


# ---------------------------------------------------------------- frames, and the way in
def night(stops, stars=1., cloud=((.10, .09, .16), (.5, .3, .35)), k=1., seed=0.):
    """A sky after dark: colour by height, stars of two sizes, thin cloud with a lit edge."""
    wd = world((0, 0, 0), 1.); t = wd.node_tree; g = M.__new__(M); g.t = t; bg = next(n for n in t.nodes if n.type == "BACKGROUND"); d = g.n("TexCoord", "Generated"); x, y, z = g.sep(d); up = g.math("MAXIMUM", z, 0.); c = g.ramp(up, stops)
    for sc, hi, lo_, q in ((150, .050, .012, 1.6), (62, .034, .010, 3.2)): v = g.voro(sc, d); c = g.mix(1., c, g.mix(g.mul(g.ss(v, hi, lo_), g.ss(g.noise(3.1, 2, .5, d), .36, .62)), (0, 0, 0), (.85 * q * stars, .90 * q * stars, 1.05 * q * stars)), "ADD")
    pv = g.xyz(g.math("DIVIDE", x, g.add(up, .20)), g.math("DIVIDE", y, g.add(up, .20)), seed); cl = g.ss(g.noise(1.3, 9, .60, pv, .5), .48, .72); cl2 = g.ss(g.noise(1.3, 9, .60, g.n("VectorMath", 0, dict(operation="ADD"), i0=pv, i1=(-.08, -.10, 0)), .5), .48, .72); c = g.mix(g.mul(cl, .8), c, cloud[0]); c = g.mix(g.mul(g.math("SUBTRACT", cl, cl2, clamp=True), 1.5), c, cloud[1]); t.links.new(c, bg.inputs[0]); bg.inputs[1].default_value = k; return wd


def frame(o, fwd, up=(0, 0, 1)): f = Vector(fwd).normalized(); r = f.cross(Vector(up)).normalized(); u = r.cross(f); m = Matrix.Identity(4); [m.__setitem__(i, (r[i], u[i], -f[i], o[i])) for i in range(3)]; return m
def way_in(fr, a, b, k, shape="rect", strength=1.0, back=.0, name="way", mesh_=None):
    """The surface the next world is seen through. It shines with that world's own picture, so its light falls into this room; the AOV marks it so that the living picture can be put there."""
    m = M("way"); img = f"{BUILD}/spill/{k + 1:02d}.exr"; uv = m.n("TexCoord", "UV"); c = m.img(img, uv, "Linear", "EXTEND") if os.path.exists(img) else m.n("RGB"); 
    if not os.path.exists(img): c.default_value = (*AVG.get(k + 1, (.4, .5, .6)), 1)
    s = m.emit(c, strength); ao = m.t.nodes.new("ShaderNodeOutputAOV"); ao.aov_name = "hole"; ao.inputs["Value"].default_value = 1.; m.done(s)
    if mesh_ is not None: o = mesh_(m.m)
    elif shape == "disc": n = 96; an = np.linspace(0, 2 * pi, n, endpoint=False); o = mesh(name, [(a * math.cos(t), b * math.sin(t), 0) for t in an], [tuple(range(n))], m.m, uv=[(.5 + .5 * math.cos(t), .5 + .5 * math.sin(t)) for t in an])
    else: o = quad((0, 0, 0), 2 * a, 2 * b, m.m)
    f = Matrix(fr); o.matrix_world = f @ Matrix.Translation((0, 0, -back)); o.name = "way_in"; return dict(frame=np.array(f), a=a, b=b, shape=shape)
AVG = {}


STIR = []
class Stir:
    """Things that will not keep still. They are photographed with a number on them, and the flight moves them: v drift in metres a second, amp how far they swing, k how the swing travels through the body (radians a metre), f swings a second. clean: a second photograph is taken without them, so that what they hide is known."""
    def __init__(s, v=(0, 0, 0), amp=(0, 0, 0), k=(0, 0, 0), f=.3, n=1, clean=True): s.lo = STIR[-1]["hi"] + 1 if STIR else 30; s.n = n; s.i = 0; STIR.append(dict(lo=s.lo, hi=s.lo + n - 1, v=list(map(float, v)), amp=list(map(float, amp)), k=list(map(float, k)), f=float(f), clean=clean)); assert s.lo + n < 256 and len(STIR) <= 8
    def next(s): s.i += 1; return s.lo + (s.i - 1) % s.n
    def each(s, obs): [setattr(o, "pass_index", s.next()) for o in obs]
    def whole(s, obs): j = s.next(); [setattr(o, "pass_index", j) for o in obs]
    def __enter__(s): s.b4 = set(o.name for o in D.objects); return s
    def __exit__(s, *a): s.whole([o for o in D.objects if o.name not in s.b4 and o.type != "LIGHT"])


def reset():
    STIR.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = "CYCLES"; c = s.cycles; c.device = "CPU"; c.max_bounces = 7; c.diffuse_bounces = 4; c.glossy_bounces = 4; c.transmission_bounces = 6; c.transparent_max_bounces = 12; c.volume_bounces = 0; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 6.; c.blur_glossy = .5; c.use_light_tree = True; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_input_passes = "RGB_ALBEDO_NORMAL"; c.denoising_prefilter = "ACCURATE"; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.pixel_filter_type = "BLACKMAN_HARRIS"; c.filter_width = 1.3; s.render.use_persistent_data = True; s.view_settings.view_transform = "Raw" if "Raw" in [i.identifier for i in s.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"; return s
