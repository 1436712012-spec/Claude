"""Frames without words, for the projection page: the poster and the pictures behind the retest.   stills.py [name ...]"""
import os, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, HERE)
import numpy as np
from PIL import Image
from kino import film, finish, ink
OUT = f'{HERE}/page/img'
#       cut, second of the cut, exposure on top of the print
PICK = dict(poster=('you', 9.0, 0.), q1=('wall', 2.6, .3), q2=('lift', 8.4, .2), q3=('inside', 5.0, .3), q4=('vessels', 3.0, .2), q5=('bite', 1.0, .2), q6=('table', 5.0, .2), q7=('answer', 12.0, .5), q8=('dawn', 3.0, .1))

if __name__ == '__main__':
    k = finish.Bench(); os.makedirs(OUT, exist_ok=True)
    for n in sys.argv[1:] or PICK:
        cut, c, ev = PICK[n]; roll, i, l = finish.CUT[cut]; f = i + min(int(c * film.FPS), l - 1); look = finish.printer(roll, f); look = look(grain=look.d['grain'] * .4, ev=look.d['ev'] + ev)
        im = Image.fromarray(np.ascontiguousarray(k.lab.develop(np.ascontiguousarray(k.neg(roll, f)), look, f / film.FPS)))
        if n == 'poster': p = Image.new('RGB', (1920, 1080)); p.paste(im, (0, finish.TOP)); im = p
        else: im = im.resize((1600, 670), Image.LANCZOS)
        im.save(f'{OUT}/{n}.jpg', quality=84, optimize=True, progressive=True); print(n, im.size, os.path.getsize(f'{OUT}/{n}.jpg') // 1024, 'KB', flush=True)
