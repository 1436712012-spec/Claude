"""Contact prints from the negatives: python tools/look.py out.png scale shot:frame[,frame...] ..."""
import sys, os, glob, subprocess, importlib; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
from PIL import Image
from kino import engine, lab, film, shot
R = os.environ.get('RENDER', '/tmp/claude-0/s/328614251981/scratchpad/render')


def frame(name, f, w=1600, h=670):
    """One linear-light frame of a roll."""
    c = max(p for p in glob.glob(f'{R}/neg/{name}/*.mkv') if not p.endswith('.part.mkv') and int(os.path.basename(p)[:5]) <= f); i = f - int(os.path.basename(c)[:5])
    b = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{i / 24 - .001 if i else 0:.4f}', '-i', c, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gbrp12le', '-'], capture_output=True).stdout
    q = np.frombuffer(b, '<u2').reshape(3, h, w).astype('f4') / 4095; return engine.from_log(np.stack([q[2], q[0], q[1]], -1))


if __name__ == '__main__':
    out, sc = sys.argv[1], float(sys.argv[2]); w, h = int(1920 * sc) // 2 * 2, int(804 * sc) // 2 * 2; k = engine.Kino(64, 64); L = lab.Lab(w, h, k.ctx); rows = []
    for a in sys.argv[3:]:
        n, fr = a.split(':'); m = importlib.import_module(f"shots.{film.PART.get(n, (n, 0))[0]}").Set; s = m.__new__(m)
        for f in fr.split(','):
            f = int(f); x = frame(n, f); x = np.stack([np.asarray(Image.fromarray(x[..., c]).resize((w, h), Image.BICUBIC)) for c in range(3)], -1).clip(0); rows.append(L.develop(x, s.look(f / 24), f / 24))
    Image.fromarray(np.concatenate(rows)).save(out)
