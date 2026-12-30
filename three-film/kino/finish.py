"""The finishing bench: negatives in, picture out.

  finish.py print <cut> [f0 f1]           develop a cut with its titles -> $RENDER/print/<cut>/<f0>.mkv and $RENDER/web/...
  finish.py proof out.png scale t [t...]  single frames, by film time (12.5) or cut time (q1:2.4)
  finish.py cam <roll> [roll...]          camera moves, for the labels that hold on to things

Everything the film says in writing lives in kino/titles.py.
"""
import os, sys, glob, subprocess, importlib
import numpy as np
from PIL import Image
from . import cues, engine, film, ink, lab, titles

R = os.environ.get('RENDER', '/tmp/claude-0/s/328614251981/scratchpad/render'); W, H, FW, FH = ink.W, ink.H, lab.FW, lab.FH; TOP = (FH - H) // 2
CUT = {n: (r, i, l) for n, r, i, l in film.CUTS}
LIN = engine.from_log(np.arange(4096) / 4095.).astype('f4')
PRINTS = dict(print=1., web=.5)                       # two prints off every exposure. The one for the network carries finer grain, so that the bits go to the picture


# ------------------------------------------------------------------ negatives
class Roll:
    """Frames of one roll, in order, blown up to projection size while still logarithmic."""

    def __init__(s, name): s.name, s.p, s.next, s.end = name, None, -1, -1

    def get(s, f):
        while s.p and s.next < f <= s.next + 12:                   # reading past a few frames is cheaper than opening the roll again
            if len(s.p.stdout.read(W * H * 6)) < W * H * 6: s.close()
            s.next += 1
        if s.p is None or f != s.next or f >= s.end:
            s.close(); c = [p for p in sorted(glob.glob(f'{R}/neg/{s.name}/*.mkv')) if not p.endswith('.part.mkv') and int(os.path.basename(p)[:5]) <= f]
            if not c: return s.proxy(f)
            a = int(os.path.basename(c[-1])[:5]); s.p = subprocess.Popen(['ffmpeg', '-v', 'quiet', '-ss', f'{max(0, (f - a) / 24 - .001):.4f}', '-i', c[-1], '-vf', f'scale={W}:{H}:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'gbrp12le', '-'], stdout=subprocess.PIPE); s.next = f; s.end = 1 << 30
        n = W * H * 6; b = s.p.stdout.read(n)
        if len(b) < n:                                             # end of this chunk
            s.close()
            if getattr(s, 'miss', None) == f: s.miss = None; return s.proxy(f)
            s.miss = f; return s.get(f)
        s.next = f + 1; q = LIN[np.frombuffer(b, '<u2').reshape(3, H, W)]; return np.stack([q[2], q[0], q[1]], -1)

    def proxy(s, f):
        d = sorted(glob.glob(f'{R}/proxy/{s.name}/*.npy'))
        if not d: return np.zeros((H, W, 3), 'f4')
        p = min(d, key=lambda q: abs(int(os.path.basename(q)[:5]) - f)); x = np.load(p).astype('f4') / 65535; x = np.stack([np.asarray(Image.fromarray(x[..., c]).resize((W, H), Image.BICUBIC)) for c in range(3)], -1); return engine.from_log(x.clip(0, 1)).astype('f4')

    def close(s):
        if s.p: s.p.kill(); s.p.stdout.close(); s.p.wait(); s.p = None


class Stage:
    """Stands in for the renderer when only the camera matters."""
    bodies, sets = {}, {}
    def __getattr__(s, k): return lambda *a, **kw: None


def camera(roll):
    """World -> screen for every frame of a roll, and the focus distance. The scene is played through once without being drawn."""
    p = f'{R}/cam/{roll}.npz'; here = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); src = [f'{here}/shots/{film.PART.get(roll, (roll,))[0]}.py', f'{here}/kino/film.py']
    if not os.path.exists(p) or os.path.getmtime(p) < max(map(os.path.getmtime, src)):          # a moved camera moves the labels
        from . import shot
        os.makedirs(os.path.dirname(p), exist_ok=True); s = shot.load(roll, Stage()); m, z = [], []
        for f in range(film.LEN[roll]): c = s.at(f / film.FPS).cam; tx = 18. / c.mm; m.append(engine.persp(tx, tx * H / W, c.near, c.far, 0, 0, *c.shift) @ engine.look(c.eye, c.at, c.roll)); z.append(c.focus)
        q = f'{p[:-4]}.{os.getpid()}.npz'; np.savez(q, m=np.array(m), z=np.array(z)); os.replace(q, p)
    q = np.load(p); return q['m'], q['z']


class View:
    """Where things in the scene are on the screen."""

    def __init__(s, roll): s.m, s.z = camera(roll)
    def see(s, f, X): q = s.m[min(max(int(f), 0), len(s.m) - 1)] @ np.array([*X, 1.]); return np.array([(q[0] / q[3] * .5 + .5) * W, (.5 - q[1] / q[3] * .5) * H])

    def pin(s, t, x, y, d=None, up=None):
        """The point of the world that is at pixel (x, y) at second t of the roll: d metres away, or at height up."""
        f = min(int(t * film.FPS + 1e-6), len(s.m) - 1); m = s.m[f]; A = m[[0, 1, 3]]; ray = lambda d: np.linalg.solve(A[:, :3], d * np.array([2 * x / W - 1, 1 - 2 * y / H, 1.]) - A[:, 3])
        if up is None: return ray(d or s.z[f])
        a, b = ray(1.), ray(2.); return a + (b - a) * (up - a[1]) / (b[1] - a[1])


BLACK = lab.Look(ev=0., blm=.14, hal=.24, stk=.04, sat=1.08, con=1.24, lift=(0, .003, .006))
PLAIN = BLACK(blm=.09, hal=.16, stk=.02, dist=0., ca=.0004, grain=.040, vig=.45)          # the answer sheet: made to be read


def printer(roll, f):
    """The print recipe for a frame of a roll."""
    if roll is None: return PLAIN if f is None else BLACK
    base, f0 = film.PART.get(roll, (roll, 0)); m = importlib.import_module(f'shots.{base}').Set
    if base not in _set: _set[base] = m.__new__(m); _set[base].__dict__.update(getattr(m, 'STUB', {}))
    if base == 's03_rule' and not hasattr(_set[base], 'a'): n = importlib.import_module('shots.s03_title').Set; _set[base].a = n.__new__(n)
    t = (f + f0) / film.FPS; return _set[base].look(film.tau(base, t) if base in film.FREEZE else t)
_set = {}; _vig = {}


class Bench:
    def __init__(s): s.lab, s.roll, s.cam = lab.Lab(W, H), {}, {}

    def neg(s, roll, f): s.roll.setdefault(roll, Roll(roll)); return s.roll[roll].get(f)
    def view(s, roll):
        if roll not in s.cam: s.cam[roll] = View(roll)
        return s.cam[roll]

    def frame(s, n, grains=(1.,)):
        """Film frame n, finished: a list of 1920 x 1080 RGB prints. The last reel leaves the 2.39 matte: it is no longer the film speaking."""
        cut = max((c for c in film.CUTS if film.START[c[0]] <= n), key=lambda c: film.START[c[0]]); name, roll, i, l = cut; f = i + n - film.START[name]; t = n / film.FPS; tall = name == 'end'; look = printer(roll, None if tall else f); d = look.d; h = FH if tall else H
        x = np.zeros((h, W, 3), 'f4') if roll is None else s.neg(roll, f); x = np.ascontiguousarray(x)
        if (d['vig'], h) not in _vig: _vig[d['vig'], h] = ink.vignette(d['vig'], h)
        gain = (1 / (_vig[d['vig'], h][..., None] * np.asarray(d['wb'], 'f4') * 2. ** d['ev'] * max(d['fade'], .02))).astype('f4'); p = ink.Plate(x, gain); titles.write(p, t, name, (n - film.START[name]) / film.FPS, f, roll, s)
        if tall: s.big = getattr(s, 'big', None) or lab.Lab(FW, FH); return s.big.develop(p.x, look, t, grains=grains)
        o = [np.zeros((FH, FW, 3), 'u1') for _ in grains]
        for full, im in zip(o, s.lab.develop(p.x, look, t, grains=grains)): full[TOP:TOP + H] = im; titles.caption(full, t, name)
        return o

    def slit(s, cut, c, y, h):
        """A strip of another shot, h pixels high around y, at second c of its cut, as bright as it was printed there."""
        roll, i, l = CUT[cut]; f = i + min(int(c * film.FPS + 1e-6), l - 1); d = printer(roll, f).d; y0 = int(min(max(y - h // 2, 0), H - h)); return s.neg(roll, f)[y0:y0 + h] * (2. ** d['ev'] * np.asarray(d['wb'], 'f4'))


def printing(cut, a=0, b=None):
    l = CUT[cut][2]; b = min(l, b or l); k = Bench(); out = [f'{R}/{q}/{cut}/{a:05d}.mkv' for q in PRINTS]; ff = []
    for o in out:
        os.makedirs(os.path.dirname(o), exist_ok=True)
        ff.append(subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{FW}x{FH}', '-r', '24', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '7', '-pix_fmt', 'yuv444p',
                                    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-threads', '1', o + '.part.mkv'], stdin=subprocess.PIPE))
    for f in range(a, b):
        for p, x in zip(ff, k.frame(film.START[cut] + f, tuple(PRINTS.values()))): p.stdin.write(np.ascontiguousarray(x).tobytes())
    for p in ff: p.stdin.close()
    if any([p.wait() for p in ff]): sys.exit(f'{cut} {a} {b}: ffmpeg failed')
    for o in out: os.replace(o + '.part.mkv', o)
    print(cut, a, b, 'printed', flush=True)


if __name__ == '__main__':
    v = sys.argv
    if v[1] == 'print': printing(v[2], *(int(q) for q in v[3:]))
    elif v[1] == 'cam': [print(q, camera(q)[0].shape, flush=True) for q in v[2:]]
    else:
        k = Bench(); im = []
        for q in v[4:]: t = cues.at(q.split(':')[0], float(q.split(':')[1])) if ':' in q else float(q); im.append(Image.fromarray(k.frame(int(t * film.FPS + 1e-6))[0]))
        z = float(v[3]); c = 1 if len(im) < 4 else 2; w, h = int(FW * z), int(FH * z); sh = Image.new('RGB', (w * c, h * ((len(im) + c - 1) // c)))
        for i, m in enumerate(im): sh.paste(m.resize((w, h), Image.LANCZOS), (i % c * w, i // c * h))
        sh.save(v[2])
