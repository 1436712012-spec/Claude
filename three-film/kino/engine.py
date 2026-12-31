"""KINO - a small film renderer.

Deferred physically-based shading on software OpenGL, exposed the way a film camera
exposes a negative: every frame is the average of K sub-exposures, each with its own
moment inside the shutter, sub-pixel offset and position on the light source.
Motion blur, penumbrae, volumetric shafts, glossy reflections and anti-aliasing all
come out of that single accumulation loop.

World: Y up, metres. Output: scene-linear HDR (float), graded later in lab.py.
"""
import os
import numpy as np
import moderngl
from . import glsl

W, H = 1920, 804


# ------------------------------------------------------------------ maths
def nrm(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-12)


def look(eye, at, roll=0.):
    f = nrm(np.subtract(at, eye)); up = np.array([0, 1., 0]) if abs(f[1]) < .999 else np.array([0, 0, -1.])
    r = nrm(np.cross(f, up)); u = np.cross(r, f)
    if roll: r, u = r * np.cos(roll) + u * np.sin(roll), u * np.cos(roll) - r * np.sin(roll)
    M = np.eye(4); M[0, :3], M[1, :3], M[2, :3] = r, u, -f; M[:3, 3] = -M[:3, :3] @ np.asarray(eye, float); return M


def persp(tx, ty, n, f, jx=0, jy=0, sx=0, sy=0):
    P = np.zeros((4, 4)); P[0, 0], P[1, 1] = 1 / tx, 1 / ty; P[0, 2], P[1, 2] = jx + sx, jy + sy; P[2, 2], P[2, 3] = (f + n) / (n - f), 2 * f * n / (n - f); P[3, 2] = -1; return P


def ortho(r, t, n, f):
    P = np.eye(4); P[0, 0], P[1, 1], P[2, 2], P[2, 3] = 1 / r, 1 / t, 2 / (n - f), (f + n) / (n - f); return P


def smooth(a, b, x): x = np.clip((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def lerp(a, b, k): return np.asarray(a, float) * (1 - k) + np.asarray(b, float) * k
def ease(x, p=2.): x = np.clip(x, 0, 1); return x ** p / (x ** p + (1 - x) ** p + 1e-12)
def kelvin(k):
    """Blackbody tint, normalised to luminance 1."""
    t = k / 100.; r = 255 if t <= 66 else 329.7 * (t - 60) ** -.1332; g = 99.47 * np.log(t) - 161.1 if t <= 66 else 288.1 * (t - 60) ** -.0755
    b = 255 if t >= 66 else (0 if t <= 19 else 138.5 * np.log(t - 10) - 305); c = (np.clip([r, g, b], 0, 255) / 255.) ** 2.2; return c / (c @ [.2126, .7152, .0722])


def wobble(t, seed=0, f=.35):
    """Organic low-frequency drift for hand-held operators, 3 channels in ~[-1, 1]."""
    r = np.random.default_rng(seed); o = np.zeros(3)
    for k in range(4):
        o += np.sin(2 * np.pi * (f * (1.7 ** k) * r.uniform(.8, 1.2, 3) * t + r.uniform(0, 1, 3))) * .55 ** k
    return o / 1.8


# ------------------------------------------------------------------ scene description
class Cam:
    def __init__(s, eye, at, mm=35., focus=None, f=0., roll=0., shift=(0, 0), near=.08, far=900.):
        """mm: focal length on a 36 mm wide gate. f: lens radius in mm (0 = everything sharp). shift: view-camera rise."""
        s.eye, s.at, s.mm, s.roll, s.shift, s.near, s.far = np.asarray(eye, float), np.asarray(at, float), mm, roll, shift, near, far
        s.focus = focus if focus is not None else np.linalg.norm(s.at - s.eye); s.f = f


def orbit(cam, c, yaw=0., push=0., lift=0., aim=0.):
    """Swing the camera round the vertical axis through c, move in by `push` metres, and let it look at c by `aim`."""
    c = np.asarray(c, float); a = np.radians(yaw); R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); e = c + R @ (cam.eye - c); at = c + R @ (cam.at - c); at = at * (1 - aim) + c * aim
    d = nrm(at - e); e = e + d * push + [0, lift, 0]; return Cam(e, at, cam.mm, cam.focus - push, cam.f, cam.roll, cam.shift, cam.near, cam.far)


class Light:
    """Shadow-casting key light. kind 'spot' or 'dir'. size = physical radius of the source (soft shadows)."""

    def __init__(s, pos, at, color, power=1., angle=45., soft=.25, size=.05, near=.05, far=60., kind='spot', extent=20., vol=1., res=2048, shadow=True, group=None, bias=.0015, falloff=2.0, clip=-1e9):
        s.pos, s.at, s.color = np.asarray(pos, float), np.asarray(at, float), np.asarray(color, float) * power
        s.angle, s.soft, s.size, s.near, s.far, s.kind, s.extent, s.vol, s.res, s.shadow, s.group, s.bias, s.falloff, s.clip = np.radians(angle), soft, size, near, far, kind, extent, vol, res, shadow, group, bias, falloff, clip      # clip: without shadows, the light ends at this z


class Fog:
    def __init__(s, density=.0, color=(0, 0, 0), g=.55, height=1e9, base=0., noise=0., scale=.12, wind=(.0, 0, 0), maxd=60., sky=0.):
        s.density, s.color, s.g, s.height, s.base, s.noise, s.scale, s.wind, s.maxd, s.sky = density, np.asarray(color, float), g, height, base, noise, scale, np.asarray(wind, float), maxd, sky


class Shot:
    """Everything the camera sees at one instant."""

    def __init__(s, cam, lights=(), points=(), fog=None, amb=((0, 0, 0), (0, 0, 0)), sky=None, chars=(), props=(), sprites=None, rings=(), P=None, ssr=1., ao=1., dyn_static=True):
        s.cam, s.lights, s.points, s.fog, s.amb, s.sky, s.chars, s.props, s.sprites, s.rings, s.P, s.ssr, s.ao = cam, list(lights), list(points), fog or Fog(), amb, sky, list(chars), list(props), sprites, list(rings), P or [], ssr, ao
        s.clock = None          # story time, when it differs from film time (see film.tau)


R2 = np.array([[(.5 + .7548776662466927 * i) % 1, (.5 + .5698402909980532 * i) % 1] for i in range(256)])


def disc(i, K, rot=0.):
    r = np.sqrt((i + .5) / K); a = i * 2.399963 + rot; return r * np.cos(a), r * np.sin(a)


# ------------------------------------------------------------------ renderer
class Kino:
    def __init__(s, w=W, h=H):
        os.environ.setdefault('LP_NUM_THREADS', '1')
        s.ctx = c = moderngl.create_standalone_context(backend='egl'); s.w, s.h = w, h
        s.q = c.buffer(np.array([-1, -1, 3, -1, -1, 3], 'f4').tobytes()); s.pr, s.va = {}, {}
        T = lambda k, d='f2', ww=w, hh=h, flt=moderngl.LINEAR: s._tex(ww, hh, k, d, flt)
        s.g0, s.g1, s.g2, s.gd = T(4), T(4), T(4), T(1, 'f4', flt=moderngl.NEAREST); s.zb = c.depth_renderbuffer((w, h))
        s.gb = c.framebuffer([s.g0, s.g1, s.g2, s.gd], s.zb)
        s.lit = T(4); s.flit = c.framebuffer([s.lit]); s.vol = T(4, ww=w // 2, hh=h // 2); s.fvol = c.framebuffer([s.vol])
        s.cmp_ = T(4); s.fcmp = c.framebuffer([s.cmp_], s.zb); s.refl = T(4); s.frefl = c.framebuffer([s.refl])
        s.acc = T(4, 'f4'); s.facc = c.framebuffer([s.acc]); s.sm, s.smf = {}, {}
        s.noise = c.texture((512, 512), 4, glsl.noise2d().tobytes()); s.noise.build_mipmaps(); s.noise.filter = (moderngl.LINEAR_MIPMAP_LINEAR, moderngl.LINEAR); s.noise.repeat_x = s.noise.repeat_y = True; s.noise.anisotropy = 1.
        s.noise3 = c.texture3d((64, 64, 64), 1, glsl.noise3d().tobytes()); s.noise3.filter = (moderngl.LINEAR, moderngl.LINEAR); s.noise3.repeat_x = s.noise3.repeat_y = s.noise3.repeat_z = True
        from .props import atlas
        im = atlas(); s.decal = c.texture(im.size, 4, im.transpose(1).tobytes()); s.decal.build_mipmaps(); s.decal.filter = (moderngl.LINEAR_MIPMAP_LINEAR, moderngl.LINEAR); s.decal.anisotropy = 8.
        s.bones = c.buffer(reserve=31 * 48 * 1200); s.tints = c.buffer(reserve=16 * 1200); s.sets, s.bodies = {}, {}; s.spr = c.buffer(reserve=48 * 60000)
        s.p_static = s._prog(glsl.STATIC_VS, glsl.STATIC_FS); s.p_static_z = s._prog(glsl.STATIC_VS_Z, glsl.EMPTY_FS)
        s.p_char = s._prog(glsl.CHAR_VS, glsl.CHAR_FS); s.p_char_z = s._prog(glsl.CHAR_VS_Z, glsl.CHAR_FS_Z)
        for n, f in dict(light=glsl.LIGHT_FS, vol=glsl.VOL_FS, comp=glsl.COMP_FS, ssr=glsl.SSR_FS, dof=glsl.DOF_FS).items():
            s.pr[n] = s._prog(glsl.QUAD_VS, f); s.va[n] = c.vertex_array(s.pr[n], [(s.q, '2f', 'p')])
        s.p_spr = s._prog(glsl.SPR_VS, glsl.SPR_FS); s.va_spr = c.vertex_array(s.p_spr, [(s.spr, '3f 1f 3f 1f 3f 1f/i', 'c', 'size', 'ax', 'soft', 'col', 'kind')])

    def _tex(s, w, h, k, d, flt):
        t = s.ctx.texture((w, h), k, dtype=d); t.filter = (flt, flt); t.repeat_x = t.repeat_y = False; return t

    def _prog(s, v, f): return s.ctx.program(vertex_shader='#version 430\n' + glsl.COMMON + v, fragment_shader='#version 430\n' + glsl.COMMON + f)

    @staticmethod
    def set(p, **kw):
        for k, v in kw.items():
            if k in p:
                u = p[k]
                if k in ('VP', 'iV', 'M'): u.write(v.T.astype('f4').tobytes())
                elif isinstance(v, np.ndarray): u.write(v.astype('f4').tobytes())
                else: u.value = v

    # -- geometry upload
    def add_set(s, name, mesh):
        """mesh: (N,15) float32 [pos nrm uv col mat4], (M,3) int32."""
        v, t = mesh; vb = s.ctx.buffer(v.astype('f4').tobytes()); ib = s.ctx.buffer(t.astype('i4').tobytes()); f = '3f 3f 2f 3f 4f'; n = ('p', 'n', 'uv', 'col', 'mat')
        s.sets[name] = (s.ctx.vertex_array(s.p_static, [(vb, f, *n)], ib), s.ctx.vertex_array(s.p_static_z, [(vb, '3f 48x', 'p')], ib), v[:, :3].min(0), v[:, :3].max(0))

    def add_body(s, name, body):
        for L in '0123':
            f, b, t = body[f'f{L}'], body[f'b{L}'], body[f't{L}']; vb = s.ctx.buffer(f.astype('f4').tobytes()); bb = s.ctx.buffer(b.astype('f4').tobytes()); ib = s.ctx.buffer(t.astype('i4').tobytes())
            full = [(vb, '3f 3f 3f 3f 4f', 'p', 'n', 'col', 'mat', 'bw'), (bb, '4f', 'bi')]; z = [(vb, '3f 24x 8x 1f 4f', 'p', 'hem', 'bw'), (bb, '4f', 'bi')]
            s.bodies[name, L] = (s.ctx.vertex_array(s.p_char, full, ib), s.ctx.vertex_array(s.p_char_z, z, ib))

    # -- shadow maps
    def _smap(s, i, res):
        if (i, res) not in s.sm:
            t = s.ctx.depth_texture((res, res)); t.compare_func = '<='; t.filter = (moderngl.LINEAR, moderngl.LINEAR); t.repeat_x = t.repeat_y = False; s.sm[i, res] = t; s.smf[i, res] = s.ctx.framebuffer([], t)
        return s.sm[i, res], s.smf[i, res]

    def _draw(s, shot, VP, z):
        ctx = s.ctx; ps, pc = (s.p_static_z, s.p_char_z) if z else (s.p_static, s.p_char)
        s.set(ps, VP=VP); s.set(pc, VP=VP); k = 1 if z else 0
        fr = VP
        for pr in shot.props:
            name, M, tint = pr if len(pr) == 3 else (*pr, (1, 1, 1, 1)); va = s.sets[name]
            if M is None: M = np.eye(4)
            if not s._visible(fr @ M, va[2], va[3]): continue
            s.set(ps, M=M)
            if not z: s.set(ps, tint=tuple(tint) if len(tint) == 4 else (*tint, 1))
            va[k].render()
        s.bones.bind_to_storage_buffer(0); s.tints.bind_to_storage_buffer(1)
        for (name, L), (base, n) in s._batches.items():
            s.set(pc, base=base); s.bodies[name, L][k].render(instances=n)

    @staticmethod
    def _visible(M, lo, hi):
        c = np.array([[x, y, z, 1] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]) @ M.T; w = c[:, 3]
        return not (np.all(c[:, 0] > w) or np.all(c[:, 0] < -w) or np.all(c[:, 1] > w) or np.all(c[:, 1] < -w) or np.all(c[:, 2] < -w) or np.all(c[:, 2] > w))

    def _upload_chars(s, chars):
        """chars: (name, lod, matrices 31x3x4, tint rgb, glow)"""
        s._batches = {}; order = sorted(range(len(chars)), key=lambda i: (chars[i][0], str(chars[i][1]))); M, T = [], []
        for n, i in enumerate(order):
            c = chars[i]; key = (c[0], str(c[1])); b = s._batches.get(key); s._batches[key] = (n, 1) if b is None else (b[0], b[1] + 1)
            M.append(c[2]); T.append((*(c[3] if len(c) > 3 else (1, 1, 1)), c[4] if len(c) > 4 else 0.))
        if M: s.bones.write(np.asarray(M, 'f4').tobytes()); s.tints.write(np.asarray(T, 'f4').tobytes())

    # -- one exposure
    def expose(s, scene, t, K=8, shutter=.5, fps=24., seed=0):
        ctx = s.ctx; s.facc.clear(0, 0, 0, 0); rs = np.random.default_rng(int(t * 1000) * 7 + seed); jr = rs.uniform(0, 1, 2); rot0 = rs.uniform(0, 6.28)
        order = rs.permutation(K)
        for k in range(K):
            ts = t + ((k + .5) / K - .5) * shutter / fps; shot = scene(ts); cam = shot.cam; tc = ts if shot.clock is None else shot.clock; j = (R2[k] + jr) % 1; ki = int(order[k])
            s._upload_chars(shot.chars); asp = s.w / s.h; tx = 18. / cam.mm; ty = tx / asp
            V = look(cam.eye, cam.at, cam.roll); P = persp(tx, ty, cam.near, cam.far, (2 * j[0] - 1) / s.w, (2 * j[1] - 1) / s.h, *cam.shift); VP = P @ V; iV = np.linalg.inv(V)
            # lights -----------------------------------------------------
            ls, seen = [], {}
            for L in shot.lights:
                if L.group is not None: seen.setdefault(L.group, []).append(L)
                else: ls.append((L, 1.))
            for g, arr in seen.items(): ls.append((arr[ki * len(arr) // K if len(arr) <= K else (ki * 7 + int(t * 24)) % len(arr)], float(len(arr))))
            ls = ls[:4]; U = {}
            ctx.enable(moderngl.DEPTH_TEST); ctx.disable(moderngl.CULL_FACE | moderngl.BLEND)
            pos, dirs, cols, par, mats = [np.zeros((4, 4)) for _ in range(4)] + [np.zeros((4, 4, 4))]
            for i, (L, mul) in enumerate(ls):
                d = nrm(L.at - L.pos); a = nrm(np.cross(d, [0, 1, 0.] if abs(d[1]) < .95 else [1., 0, 0])); b = np.cross(d, a); u, v = disc(ki, K, rot0 + i); p = L.pos + (a * u + b * v) * L.size
                if L.kind == 'spot': LV = look(p, L.at); LP = persp(np.tan(L.angle), np.tan(L.angle), L.near, L.far)
                else: LV = look(p, L.at); LP = ortho(L.extent, L.extent, L.near, L.far)
                M = LP @ LV
                if L.shadow:
                    tex, fb = s._smap(i, L.res); fb.use(); fb.clear(depth=1.); s._draw(shot, M, True); tex.use(8 + i)
                else: s._smap(i, L.res)[0].use(8 + i)
                pos[i] = [*p, 0 if L.kind == 'spot' else 1]; dirs[i] = [*d, L.vol]; cols[i] = [*(L.color * mul), L.falloff]; ca = np.cos(L.angle); par[i] = [ca, ca + (1 - ca) * L.soft + 1e-4, L.bias if L.shadow else L.clip, 1. if L.shadow else 0.]; mats[i] = M.T
            for i in range(len(ls), 4):
                s._smap(i, 2048 if (i, 2048) in s.sm else 64)[0].use(8 + i)
            pts = np.zeros((16, 4)); pcs = np.zeros((16, 4))
            for i, (pp, cc, rr) in enumerate(shot.points[:16]): pts[i] = [*pp, rr]; pcs[i] = [*cc, 1]
            rg = np.zeros((4, 4))
            for i, r in enumerate(shot.rings[:4]): rg[i] = r
            fog = shot.fog; Pm = np.zeros((16, 4))
            for i, r in enumerate(shot.P[:16]): Pm[i, :len(r)] = r
            sk = shot.sky if shot.sky is not None else np.zeros((6, 4))
            com = dict(VP=VP, iV=iV, eye=tuple(cam.eye), tn=(tx, ty), shf=(cam.shift[0] + (2 * j[0] - 1) / s.w, cam.shift[1] + (2 * j[1] - 1) / s.h), time=float(tc), sub=ki, subs=K, seed=float(rs.uniform(0, 1)), res=(float(s.w), float(s.h)), far=float(cam.far),
                       nL=len(ls), lpos=pos, ldir=dirs, lcol=cols, lpar=par, LM=mats, nP=min(16, len(shot.points)), ppos=pts, pcol=pcs, ring=rg, nR=min(4, len(shot.rings)), PM=Pm, amb0=tuple(shot.amb[0]), amb1=tuple(shot.amb[1]), sky=np.asarray(sk, float), aoK=float(shot.ao), ssrK=float(shot.ssr),
                       fogd=(fog.density, fog.g, fog.height, fog.base), fogc=(*fog.color, fog.sky), fogn=(fog.noise, fog.scale, fog.maxd, 0.), wind=tuple(fog.wind * tc), focus=(float(cam.focus), float(cam.f), float(cam.mm), 0.),
                       nz=0, nz3=1, decal=12, t0=2, t1=3, t2=4, td=5, tl=6, tv=7, s0=8, s1=9, s2=10, s3=11)
            for p in (s.p_static, s.p_char, *s.pr.values(), s.p_spr): s.set(p, **com)
            s.noise.use(0); s.noise3.use(1); s.decal.use(12)
            # geometry
            s.gb.use(); s.gb.clear(0, 0, 0, 0, depth=1.); s._draw(shot, VP, False)
            ctx.disable(moderngl.DEPTH_TEST); s.g0.use(2); s.g1.use(3); s.g2.use(4); s.gd.use(5)
            s.flit.use(); s.va['light'].render()
            s.lit.use(6); src = s.lit
            if fog.density > 0: s.fvol.use(); s.va['vol'].render(); s.vol.use(7)
            s.fcmp.use(); s.va['comp'].render(); src = s.cmp_
            if shot.sprites is not None and len(shot.sprites):
                a = np.asarray(shot.sprites, 'f4'); s.spr.write(a.tobytes()); ctx.enable(moderngl.BLEND); ctx.blend_func = moderngl.ONE, moderngl.ONE; s.va_spr.render(vertices=6, instances=len(a)); ctx.disable(moderngl.BLEND)
            if shot.ssr > 0: src.use(6); s.frefl.use(); s.va['ssr'].render(); src = s.refl
            src.use(6); s.facc.use(); ctx.enable(moderngl.BLEND); ctx.blend_func = moderngl.ONE, moderngl.ONE; s.va['dof'].render(); ctx.disable(moderngl.BLEND)
        a = np.frombuffer(s.facc.read(components=3, dtype='f4'), 'f4').reshape(s.h, s.w, 3)[::-1] / K
        return np.nan_to_num(a, nan=0., posinf=64., neginf=0.)


# ------------------------------------------------------------------ negative (12-bit log, FFV1)
LOGK, LOGM = 256., 64.
def to_log(x): return np.log2(1 + LOGK * np.clip(x, 0, LOGM)) / np.log2(1 + LOGK * LOGM)
def from_log(y): return (np.exp2(np.asarray(y, 'f4') * np.log2(1 + LOGK * LOGM)) - 1) / LOGK


def preview(x, ev=0.):
    """Quick contact-sheet look: simple filmic curve, sRGB."""
    x = np.maximum(x * 2. ** ev, 0); y = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); return (np.clip(y, 0, 1) ** (1 / 2.2) * 255 + .5).astype('u1')
