"""Contact strip of mocap clips on a cast member: python tools/clips.py out.png body heading clip[@t0] ..."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
from PIL import Image
from shots.common import *
from kino import engine, lab
out, body, hd = sys.argv[1], sys.argv[2], float(sys.argv[3]); k = Kino(1600, 420); bodies(k, [body]); g = Mesh(); g.ground(-9, 9, -4, 4, (2, 2), 0, (.3, .3, .3), (0, .9, 0, 0)); g.quad((-9, 0, -2), (9, 0, -2), (9, 5, -2), (-9, 5, -2), (.4, .42, .45), (0, .9, 0, 0)); k.add_set('g', g.done()); L = lab.Lab(1600, 420, k.ctx); rows = []
for c in sys.argv[4:]:
    n, _, t0 = c.partition('@'); c0 = clip(n); ts = np.linspace(float(t0 or 0), min(c0.dur - .1, float(t0 or 0) + 12), 10); ch = []
    for i, t in enumerate(ts): a = Actor(BODY[body], n, float(t), hd, (-4.95 + i * 1.1, 0, 0), stay=True, rate=0.); ch.append((body, 1, a.pose(0.), (1.6, 1.6, 1.6)))
    s = Shot(Cam((0, 1.2, 9.5), (0, .95, 0), 29), [Light((4, 7, 7), (0, .8, 0), (1, .95, .9), 260, 45, .5, .3, near=1, far=20, vol=0, bias=.002)], [], None, ((.16, .18, .22), (.10, .10, .10)), None, ch, [('g', None)]); im = L.develop(k.expose(lambda t: s, 0., 3), lab.Look(grain=0, vig=0, ev=.4)); rows.append(im); print(n, f'{c0.dur:.1f}s', 'times', np.round(ts, 1).tolist(), flush=True)
Image.fromarray(np.concatenate(rows)).save(out)
