"""Shot runner: look-dev stills and negative rendering."""
import os, sys, time, importlib, subprocess
import numpy as np
from PIL import Image
from . import engine, lab

FPS = 24
ROOT = os.environ.get('RENDER', '/tmp/claude-0/s/328614251981/scratchpad/render')


def load(name, k):
    m = importlib.import_module(f'shots.{name}'); s = m.Set(k); return s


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
