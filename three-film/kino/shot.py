"""Shot runner: look-dev stills and negative rendering."""
import os, sys, time, importlib, subprocess
import numpy as np
from PIL import Image
from . import engine, film, lab

FPS = 24
ROOT = os.environ.get('RENDER', '/tmp/claude-0/s/328614251981/scratchpad/render')


class Stopped:
    """A question. The story clock stops, the rain hangs in the air, and only the camera keeps moving."""

    def __init__(s, scene, base, f0):
        s.s, s.base, s.t0, s.cull = scene, base, f0 / FPS, None
        for a in ('shutter', 'K'):
            if hasattr(scene, a): setattr(s, a, getattr(scene, a))

    def at(s, t):
        t += s.t0; T0, H = film.FREEZE[s.base][:2]; u = film.tau(s.base, t); a = s.s.at(u); a.clock = u; q = (t - T0) / H
        if q > 0:
            if getattr(s.s, 'close', False): s.cull = lambda M: False                 # a shot about a hand keeps its owner
            if s.cull is None: c = s.s.drift(s.s.at(u).cam, 1., t).eye; s.cull = lambda M: np.hypot(*(M[0][:, :3] @ [0, .95, 0] + M[0][:, 3] - c)[[0, 2]]) < 1.45      # nobody may stop in front of the lens
            a.chars = [x for x in a.chars if not s.cull(x[2])]; q = min(q, 1.); a.cam = s.s.drift(a.cam, q * q * (3 - 2 * q), t); v = film.speed(s.base, t); p = a.sprites
            if v < 1 and p is not None and len(p) and (p[:, 11] == 1).any(): p = p.copy(); r = p[:, 11] == 1; p[r, 4:7] *= .06 + .94 * v; p[r, 3] *= 1.5 - .5 * v; p[r, 8:11] *= 3.2 - 2.2 * v; a.sprites = p      # streaks become beads
        return a

    def look(s, t): return s.s.look(film.tau(s.base, t + s.t0))


def load(name, k):
    base, f0 = film.PART.get(name, (name, 0)); s = importlib.import_module(f'shots.{base}').Set(k)
    return Stopped(s, base, f0) if name in film.PART or (name in film.FREEZE and name not in [b for b, _ in film.PART.values()]) else s


def still(name, times, K=6, out=None, scale=1., raw=False):
    w, h = int(1920 * scale) // 2 * 2, int(804 * scale) // 2 * 2; k = engine.Kino(w, h); s = load(name, k); L = lab.Lab(w, h, k.ctx); fr = []
    for t in times:
        t0 = time.time(); x = k.expose(s.at, t, K=K, shutter=getattr(s, 'shutter', .5)); lk = s.look(t) if hasattr(s, 'look') else lab.Look(); im = L.develop(x, lk, t); fr.append(im); print(f'{name} t={t:.2f} {time.time()-t0:.1f}s mean {x.mean():.4f} p99 {np.percentile(x, 99):.3f}', flush=True)
    if out: Image.fromarray(np.concatenate(fr, 0)).save(out)
    return fr


SCALE = float(os.environ.get('SCALE', .83334))          # negative size; the lab blows it up to 1920 before printing


def negative(name, f0, f1, K=8, tag=None):
    """Render frames [f0, f1) of a shot to a lossless 12-bit log movie."""
    k = engine.Kino(round(1920 * SCALE), round(804 * SCALE)); s = load(name, k); d = f'{ROOT}/neg/{name}'; os.makedirs(d, exist_ok=True); p = f'{d}/{f0:05d}.mkv'; tmp = p + '.part.mkv'
    ff = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'gbrp12le', '-s', f'{k.w}x{k.h}', '-r', '24', '-i', '-', '-c:v', 'ffv1', '-level', '3', '-g', '1', '-threads', '1', tmp], stdin=subprocess.PIPE)
    for f in range(f0, f1):
        t0 = time.time(); x = k.expose(s.at, f / FPS, K=getattr(s, 'K', K), shutter=getattr(s, 'shutter', .5)); y = (engine.to_log(x) * 4095 + .5).astype('<u2'); ff.stdin.write(np.stack([y[..., 1], y[..., 2], y[..., 0]]).tobytes()); print(f'{name} {f} {time.time()-t0:.2f}', flush=True)
    ff.stdin.close(); ff.wait(); os.replace(tmp, p)


if __name__ == '__main__':
    a = sys.argv
    if a[1] == 'still': still(a[2], [float(x) for x in a[3].split(',')], int(a[4]) if len(a) > 4 else 6, a[5] if len(a) > 5 else f'{ROOT}/{a[2]}.png', float(a[6]) if len(a) > 6 else 1.)
    else: negative(a[2], int(a[3]), int(a[4]), int(a[5]) if len(a) > 5 else 8)
