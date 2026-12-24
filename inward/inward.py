"""INWARD: an endless zoom through rooms that sit inside one another.

Every layer is its own ray-marched world, in its own metres. Somewhere in it is a small way in (a screen, an eye, a bowl), and behind that lies the next world, scaled down to fit.
The camera falls towards the one point all of them share, its distance shrinking by the same factor every second, so the fall never ends and never repeats a room until the ring closes.

  inward.py still 1.0,3.5 --size 540x960 [--spp 2]         frames of the film
  inward.py look L1 --d 14,6 [--t 2.0]                     one layer by itself, from given distances to its way in
  inward.py film DIR --size 720x1280 --full 1080x1920 --spp 4 [--frames a:b]   the film, in reels; several may work on one DIR"""
import argparse, json, math, os, subprocess, sys, time
os.environ.setdefault("EGL_PLATFORM", "surfaceless"); os.environ.setdefault("LIBGL_ALWAYS_SOFTWARE", "1")
import moderngl, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); SH = HERE + "/shaders/"; HEAD = "#version 330 core\n"; F = .80; FPS = 30


class Ring:
    """Where the camera is in every layer at any moment."""
    def __init__(s, layers):
        s.L = layers; K = s.K = len(layers); s.C = [np.array(l["C"], float) for l in layers]; s.E = [np.array([*l["E"], 0], float) for l in layers]; s.scale = [l["a"][0] / layers[(k + 1) % K]["span"] if layers[(k + 1) % K]["span"] else .1 for k, l in enumerate(layers)]
        c, m = np.zeros(3), 1.0                              # a point p of layer k sits in layer k + 1 at (p - C) / scale + E
        for k in range(K): c += m * (s.C[k] - s.scale[k] * s.E[(k + 1) % K]); m *= s.scale[k]
        P = [None] * K; P[0] = c / (1 - m)
        for k in range(K - 1, 0, -1): P[k] = s.C[k] + s.scale[k] * (P[(k + 1) % K] - s.E[(k + 1) % K])
        s.P = P; s.n = [(s.E[k] - P[k])[:2] / P[k][2] for k in range(K)]; s.t0 = np.cumsum([0] + [l["dur"] for l in layers]); s.total = float(s.t0[-1])      # thread the needle: where the camera must stand, relative to the common point, to enter each layer through the middle

        s.lg = [(math.log(P[k][2]), math.log(P[k][2] - s.C[k][2])) for k in range(K)]; g = [a - b for a, b in s.lg]; s.v = [1.12 * math.sqrt(g[k - 1] * g[k]) for k in range(K)]      # how fast the fall is at every threshold: between the paces of the two rooms, so it never stops and never jolts

    def at(s, t):
        """-> base layer, distance to the common point in that layer's metres"""
        t %= s.total; k = int(np.searchsorted(s.t0, t, "right") - 1); l = s.L[k]; u = (t - s.t0[k]) / l["dur"]; a, b = s.lg[k]; m0, m1 = s.v[k] / (a - b), s.v[(k + 1) % s.K] / (a - b)
        h = m0 * u + (3 - 2 * m0 - m1) * u * u + (m0 + m1 - 2) * u ** 3; return k, math.exp(a + (b - a) * h), u

    def local(s, k, t): return (t - s.t0[k] + s.total / 2) % s.total - s.total / 2      # every layer keeps its own clock: zero when the camera arrives, so nothing jumps where the ring closes

    def camera(s, t):
        k, d, u = s.at(t); w = 2 * math.pi / s.total; e = ss(.12, 1., u); n = s.n[k] + (s.n[(k + 1) % s.K] - s.n[k]) * e; hush = 1 - .75 * abs(2 * u - 1) ** 6
        ox = hush * (.022 * math.sin(w * 7 * t) + .010 * math.sin(w * 13 * t + 1)); oy = hush * (.016 * math.sin(w * 5 * t + .6) + .007 * math.sin(w * 17 * t)); q = np.array([(n[0] + ox) * d, (n[1] + oy) * d, -d]); roll = .035 * math.sin(w * 4 * t + .3)
        j = (k + 1) % s.K; ro = s.P[k] + q; r2 = s.P[j] + q / s.scale[k]; g = lambda C, r: (C - r)[:2] / max(1e-6, (C - r)[2]); h = ss(.45, 1., u); near = g(s.C[k], ro) if u < .999 else np.zeros(2); aim = near * (1 - h) + g(s.C[j], r2) * h; aim = aim + s.L[k].get("tilt", 0) * 0
        return k, q, basis(aim[0], aim[1], roll)

    def views(s, t, H, n=3):
        """Outermost first: (layer, camera in its metres, distance to its way in, rectangle of the frame it can fill)"""
        k, q, B = s.camera(t); out = []; m = 1.0; rect = None
        for i in range(n):
            j = (k + i) % s.K; ro = s.P[j] + q / m; out.append((j, ro, s.C[j][2] - ro[2], rect, B)); m *= s.scale[j]; rect = aperture(s.C[j], s.L[j]["a"], ro, B)
        return out


def ss(a, b, x): x = min(1., max(0., (x - a) / (b - a))); return x * x * (3 - 2 * x)


def basis(dx, dy, roll):
    f = np.array([dx, dy, 1.0]); f /= np.linalg.norm(f); r = np.cross([0, 1, 0], f); r /= np.linalg.norm(r); u = np.cross(f, r); c, z = math.cos(roll), math.sin(roll); return np.stack([r * c + u * z, u * c - r * z, f], 1)      # columns: right, up, forward


def aperture(C, a, ro, B):
    """Bounding box of the way in, in units of the frame's width from its centre; None when it reaches behind the lens."""
    p = np.array([[C[0] + x * a[0], C[1] + y * a[1], C[2]] for x in (-1, 1) for y in (-1, 1)]) - ro; v = p @ B
    if v[:, 2].min() < .02 * a[0]: return None
    q = v[:, :2] / v[:, 2:] * F; return q.min(0), q.max(0)


class GL:
    def __init__(s, layers, W, H, grain=.045, out=None):
        s.c = moderngl.create_standalone_context(backend="egl", require=330); s.W, s.H, s.grain = W, H, grain; s.OW, s.OH = out or (W, H); s.quad = s.c.buffer(np.array([-1, -1, 3, -1, -1, 3], "f4")); s.L = layers; rd = lambda n: open(SH + n + ".glsl").read(); s.va = {}
        s.rd = rd
        s.down, s.up, s.post, s.add = s.prog(rd("post_down")), s.prog(rd("post_up")), s.prog(rd("post")), s.prog("uniform sampler2D uA0; out vec4 o; void main(){ o = texelFetch(uA0, ivec2(gl_FragCoord.xy), 0); }")
        tx = lambda w, h: s.c.texture((w, h), 4, dtype="f2"); s.rt = [s.fb(tx(W, H)) for _ in range(4)]; s.acc = s.fb(s.c.texture((W, H), 4, dtype="f4")); s.big = s.fb(tx(s.OW, s.OH)); s.mip = []; s.mup = []; w, h = s.OW, s.OH
        for i in range(7): w, h = max(2, w // 2), max(2, h // 2); s.mip.append(s.fb(tx(w, h))); s.mup.append(s.fb(tx(w, h)))
        s.out = s.fb(tx(s.OW, s.OH)); f = HERE + "/atlas.png"; im = Image.open(f).convert("RGB") if os.path.exists(f) else Image.new("RGB", (4, 4), (128, 128, 128)); s.atlas = s.c.texture(im.size, 3, im.transpose(Image.FLIP_TOP_BOTTOM).tobytes()); s.atlas.build_mipmaps(); s.atlas.filter = (moderngl.LINEAR_MIPMAP_LINEAR, moderngl.LINEAR)

    def fb(s, t): t.repeat_x = t.repeat_y = False; f = s.c.framebuffer([t]); f.tex = t; return f
    def prog(s, fs): p = s.c.program(vertex_shader=HEAD + "in vec2 v; void main() { gl_Position = vec4(v, 0, 1); }", fragment_shader=HEAD + fs); return p, s.c.vertex_array(p, [(s.quad, "2f", "v")])
    def run(s, pv, fb, **u):
        p, v = pv; fb.use()
        for k, x in u.items():
            if k in p: p[k].value = x
        v.render()

    def layer(s, fb, l, ro, B, d, t, jit, nxt, rect, poke=0.0):
        if l["id"] not in s.va: s.va[l["id"]] = s.prog(s.rd("common") + s.rd(l["id"]) + s.rd("main"))
        W, H = s.W, s.H; fb.use(); fb.scissor = None
        if rect is not None:
            m = 3 / W; x0, y0, x1, y1 = [int(v) for v in (max(0, (rect[0][0] - m) * W + W / 2), max(0, (rect[0][1] - m) * W + H / 2), min(W, (rect[1][0] + m) * W + W / 2 + 1), min(H, (rect[1][1] + m) * W + H / 2 + 1))]
            if x1 <= x0 or y1 <= y0: return
            fb.scissor = (x0, y0, x1 - x0, y1 - y0)
        nxt.use(0); s.atlas.use(1); s.run(s.va[l["id"]], fb, R=(W, H), uJit=jit, T=t, uF=F, uD=d, uPoke=poke, uRo=tuple(ro), uC=tuple(l["C"]), uA=(l["a"][0], l["a"][1], 0), uCam=tuple(B.T.reshape(-1)), uNext=0, uTex=1); fb.scissor = None

    def begin(s): s.acc.use(); s.acc.clear(0, 0, 0, 0); s.n = 0
    def gather(s, fb): fb.tex.use(0); s.c.enable(moderngl.BLEND); s.c.blend_func = moderngl.ONE, moderngl.ONE; s.run(s.add, s.acc, uA0=0); s.c.disable(moderngl.BLEND); s.n += 1
    def develop(s, t):
        src = s.big; s.acc.tex.use(0); s.run(s.scale, src, uA0=0, uK=1 / s.n, uS=(s.W / s.OW, s.H / s.OH)); prev = src
        for m in s.mip: prev.tex.use(0); s.run(s.down, m, uA0=0, R=m.size, uP=(1 / prev.width, 1 / prev.height)); prev = m
        for i in range(len(s.mip) - 2, -1, -1): prev.tex.use(0); s.mip[i].tex.use(1); s.run(s.up, s.mup[i], uA0=0, uB0=1, R=s.mup[i].size, uP=(1 / prev.width, 1 / prev.height), uK=.85); prev = s.mup[i]
        src.tex.use(0); prev.tex.use(1); s.run(s.norm, s.out, uA0=0, uB0=1, R=(s.OW, s.OH), T=t % 64, uGrain=s.grain); return np.frombuffer(s.out.read(components=3, dtype="f2"), np.float16).reshape(s.OH, s.OW, 3)[::-1]


CUBIC = """uniform sampler2D uA0; uniform float uK; uniform vec2 uS; out vec4 o;
vec3 g(vec3 c) { return c / (1. + c); }                    // weighed after compression, or a lamp would ring
vec4 w(float t) { return vec4(((-.5 * t + 1.) * t - .5) * t, (1.5 * t - 2.5) * t * t + 1., ((-1.5 * t + 2.) * t + .5) * t, (.5 * t - .5) * t * t); }
void main() { if (uS.x > .999) { o = texelFetch(uA0, ivec2(gl_FragCoord.xy), 0) * uK; return; } vec2 p = gl_FragCoord.xy * uS - .5, f = fract(p); ivec2 i = ivec2(floor(p)), m = textureSize(uA0, 0) - 1; vec4 x = w(f.x), y = w(f.y); vec3 s = vec3(0); for (int b = 0; b < 4; b++) for (int a = 0; a < 4; a++) s += g(texelFetch(uA0, clamp(i + ivec2(a - 1, b - 1), ivec2(0), m), 0).rgb * uK) * x[a] * y[b]; s = clamp(s, 0., .985); o = vec4(s / (1. - s), 1.); }"""


def patch(gl):
    gl.scale = gl.prog(CUBIC); n = sum(.85 ** i for i in range(len(gl.mip) - 1)); src = open(SH + "post.glsl").read().replace("texture(uB0, u).rgb", f"texture(uB0, u).rgb * {1 / n:.5f}"); gl.norm = gl.prog(src)


def flat(gl, c): t = gl.c.texture((1, 1), 4, np.array([*c, 1], "f2").tobytes(), dtype="f2"); return t


def frame(gl, ring, t, spp, shutter=.45, n=3):
    gl.begin()
    for i in range(spp):
        jit = ((i + .5) / spp - .5, ((i * .618034 + .5) % 1) - .5); ts = t + (((i * .7548777 + .5) % 1) - .5) * shutter / FPS; vs = ring.views(ts, gl.H, n); vs = [v for j, v in enumerate(vs) if j == 0 or v[3] is None or min(v[3][1] - v[3][0]) * gl.W > 2.5]
        nxt = flat(gl, ring.L[(vs[-1][0] + 1) % ring.K]["avg"])
        for j in range(len(vs) - 1, -1, -1): k, ro, d, rect, B = vs[j]; gl.layer(gl.rt[j], ring.L[k], ro, B, d, ring.local(k, ts), jit, nxt, rect); nxt = gl.rt[j].tex
        gl.gather(gl.rt[0])
    return gl.develop(t)


def png(a, f): Image.fromarray((np.clip(a.astype(np.float32), 0, 1) * 255 + .5).astype(np.uint8)).save(f)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("mode"); ap.add_argument("what"); ap.add_argument("--size", default="540x960"); ap.add_argument("--spp", type=int, default=1); ap.add_argument("--d", default="10"); ap.add_argument("--t", type=float, default=2.0); ap.add_argument("--frames"); ap.add_argument("--full"); ap.add_argument("--fps", type=int, default=FPS); ap.add_argument("--reel", type=int, default=30); ap.add_argument("--grain", type=float, default=.045); ap.add_argument("--out", default="/tmp"); ap.add_argument("--poke", type=float, default=0)
    a = ap.parse_args(); W, H = map(int, a.size.split("x")); layers = json.load(open(HERE + "/layers.json")); ring = Ring(layers)
    if a.mode == "look":
        ids = [l["id"] for l in layers]; k = ids.index(a.what); gl = GL([layers[k]], W, H); patch(gl); ims = []
        for d in map(float, a.d.split(",")):
            t0 = time.time(); f = d / layers[k]["C"][2]; e = np.array([*layers[k]["E"], 0.]) - np.array(layers[k]["C"]) ; q = np.array([.02 * d + e[0] * f * f, .01 * d + e[1] * f * f, -d]); B = basis(-q[0] / d, -q[1] / d, .01); gl.begin()
            for i in range(a.spp): gl.layer(gl.rt[0], layers[k], np.array(layers[k]["C"]) + q, B, d, a.t, ((i + .5) / a.spp - .5, ((i * .618 + .5) % 1) - .5), flat(gl, layers[(k + 1) % len(layers)]["avg"]), None, a.poke); gl.gather(gl.rt[0])
            ims.append(gl.develop(a.t)); print(f"{a.what} d={d} {time.time() - t0:.2f}s", file=sys.stderr)
        png(np.hstack(ims), a.out)
    elif a.mode == "still":
        gl = GL(layers, W, H); patch(gl); ims = []
        for t in map(float, a.what.split(",")): t0 = time.time(); ims.append(frame(gl, ring, t, a.spp)); print(f"t={t} layer {ring.at(t)[0]} {time.time() - t0:.2f}s", file=sys.stderr)
        png(np.hstack(ims), a.out)
    elif a.mode == "film":                                  # in reels, so that a stopped render goes on where it was
        OW, OH = map(int, (a.full or a.size).split("x")); n = int(round(ring.total * a.fps)); f0, f1 = map(int, a.frames.split(":")) if a.frames else (0, n); os.makedirs(a.what, exist_ok=True); gl = None; t0 = time.time(); done = 0
        for r in range(f0 // a.reel, (f1 - 1) // a.reel + 1):
            f = f"{a.what}/{r:04d}.mkv"; lock = f + ".lock"
            if os.path.exists(f): continue
            try: os.close(os.open(lock, os.O_CREAT | os.O_EXCL))
            except FileExistsError: continue
            if gl is None: gl = GL(layers, W, H, a.grain, (OW, OH)); patch(gl)
            enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", f"{OW}x{OH}", "-r", str(a.fps), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "veryfast", "-crf", "9", "-g", "15", "-pix_fmt", "yuv444p10le", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-threads", "2", f + ".part.mkv"], stdin=subprocess.PIPE)
            for i in range(r * a.reel, min(n, (r + 1) * a.reel)): im = frame(gl, ring, i / a.fps, a.spp, shutter=.45 * FPS / a.fps); enc.stdin.write((np.clip(np.nan_to_num(im.astype(np.float32)), 0, 1) * 65535 + .5).astype("<u2").tobytes()); done += 1; (done % 15 == 0) and print(f"reel {r} frame {i} {(time.time() - t0) / done:.2f} s/frame", flush=True)
            enc.stdin.close(); assert enc.wait() == 0; os.rename(f + ".part.mkv", f); os.remove(lock)
        print("done", done, "frames in", round(time.time() - t0), "s", flush=True)
    elif a.mode == "plan":
        print("total", ring.total, "s"); [print(l["id"], l["name"], "scale 1/%.1f" % (1 / ring.scale[k]), "depth %.1f" % ring.P[k][2], "zoom x%.1f" % (ring.P[k][2] / (ring.P[k][2] - ring.C[k][2]))) for k, l in enumerate(layers)]; print("whole ring magnifies %.2e times" % (1 / np.prod(ring.scale)))


if __name__ == "__main__": main()
