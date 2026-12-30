#!/usr/bin/env python3
"""The note after the last one belongs to the viewer. Eight keys (0 = rest, 1-7 = do..ti), eight ways the music can go on.
answers.py <out dir>  ->  a0..a7.mp3 (the first press, with the answer of the orchestra), n0..n7.mp3 (every later press), wait.mp3 (the open chord)"""
import sys, subprocess
from orch import *
from mix import ROOM
KEY = {1: 'C5', 2: 'D5', 3: 'E5', 4: 'F5', 5: 'G4', 6: 'A4', 7: 'B4'}
def bounce(s, name, dur, target, a=.002, b=1.6, kbps=160):
    x = np.zeros((n_(dur), 2), f32)
    for k, B in s.B.items():
        if np.abs(B.x).max() < 1e-6: continue
        m, r = ROOM[k]; y = wet(B.x, m * 1.25, **dict(r, rt=3.4)) if m else B.x; q = min(len(y), len(x)); x[:q] += y[:q]
    x = hp(x, 25); x = x * f32(db(target - 20 * np.log10(np.abs(x).max() + 1e-9))); x = fade(limit(x, -1.5), a, b); fn = f'{OUT}/{name}'; sf.write(fn + '.wav', x, SR, subtype='PCM_16'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', fn + '.wav', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', fn + '.mp3'], check=True); os.remove(fn + '.wav'); print(name, '%.1f s' % dur, os.path.getsize(fn + '.mp3') // 1024, 'KB', '%.1f LUFS' % lufs(x))
def answer(n):
    s = Stage(0, 13); st_ = lambda t, c, d, l=-10., **k: s.strings(t, c, d, l, **dict(dict(att=1.0, rel=2.6, quiet=False), **k))
    if n == 0: s.hit(0, 0, 6.); st_(5.2, 'G2 D3 G3 D4', 4.4, -19, att=2.4, quiet=True); return s                          # nothing sounds; much later the open fifth is still there
    s.P(0, KEY[n], 80, 7, 5.5)
    if n == 1: s.P(0, 'C2 G2 E3 C4 E4', 62, 7, -2, roll=.03); st_(.05, 'C2 G2 C3 E3 G3 C4 E4', 7.4, -8, shape=[(0, .6), (.35, 1.4), (1, .5)]); [s.play('FHornSus', k, .4, 6, -10, 80, 'str', p, 1.2, 2.6) for k, p in (('C3', .3), ('G3', 0), ('E4', -.3))]; s.harp(2.5, 'C3 G3 C4 E4 G4 C5 E5 G5', -5, .06); s.play('SViolinVib-Quiet', 'G5', 2.6, 5, -13, 50, 'str', 0, 1.6, 2.2)
    if n == 2: s.P(0, 'B2 G3 D4', 58, 6, -2, roll=.03); st_(.05, 'B1 B2 G3 D4', 3.4, -9); st_(3.4, 'C2 C3 G3 E4', 4.4, -9); s.P(1.7, 'E5', 62, 1.6, 2); s.P(3.4, 'G5', 64, 5, 2); s.harp(3.45, 'C3 G3 E4 G4', -7, .07)
    if n == 3: s.P(0, 'A2 E3 C4 G4', 58, 6, -2, roll=.03); st_(.05, 'A1 A2 E3 C4 G4', 3.4, -9); st_(3.4, 'F1 F2 C3 A3 E4', 4.6, -9); s.glock(1.7, 'G6', -11, .4, 3.); s.glock(2.55, 'E6', -13, -.4, 3.); s.P(3.4, 'C5', 60, 5, 1.5); s.play('FluteExpVib', 'E5', 3.5, 3.6, -12, 60, 'str', .1, .5, 1.6)
    if n == 4: s.P(0, 'F2 C3 A3 E4', 58, 7, -2, roll=.04); s.pad(.05, 'F2 C3 G3 A3 B3 E4', 7.6, -9, 1.6, 3., spread=1.); st_(.6, 'F2 C3 A3', 6.4, -12, quiet=True); s.harp(2.2, 'F3 A3 B3 E4 G4 B4 E5', -6, .13); s.play('SViolinVib-Quiet', 'B5', 3.0, 4.6, -14, 50, 'str', 0, 1.6, 2.4)
    if n == 5: s.P(0, 'C3 G3 E4', 50, 1.6, -3, roll=.03); s.P(1.84, 'A4', 66, .95, 4); s.P(1.84, 'A2 E3 C4', 50, 1., -3, roll=.03); s.missing(2.76, .30, 4.); st_(4.0, 'F1 F2 C3 A3 E4', 4.4, -11); s.P(4.4, 'G4', 62, 1.8, 4); s.P(6.24, 'A4', 62, 5, 4)
    if n == 6: s.P(0, 'F2 C3 E3 C4', 58, 3.2, -2, roll=.03); st_(.05, 'F2 C3 A3 E4', 3.0, -10); st_(3.0, 'E2 B2 G3 D4', 2.0, -10); st_(5.0, 'A1 A2 E3 C4', 3.4, -10); s.play('SViolinVib', 'G5', 1.5, 1.4, -8, 80, 'str', -.12, .1, .5); s.play('SViolinVib', 'E5', 3.0, 1.9, -8, 80, 'str', -.12, .08, .5); s.play('SViolinVib', 'C5', 5.0, 3.2, -9, 80, 'str', -.12, .08, 1.8)
    if n == 7: s.P(0, 'G2 D3 G3 D4', 54, 7, -3, roll=.04); s.pad(.05, 'G2 D3 A3 B3 D4 G4', 7.8, -10, 2.0, 3.2, spread=1.); s.P(3.0, 'B4', 58, 3, 2); s.P(6.0, 'B4', 50, 5, 0); s.glock(4.5, 'B6', -15, .3, 3.)
    return s
if __name__ == '__main__':
    OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); part = [int(x) for x in sys.argv[2].split(',')] if len(sys.argv) > 2 else range(9)
    for n in part:
        if n < 8:
            bounce(answer(n), f'a{n}', 11.5 if n else 11., -4. if n else -9.); s = Stage(0, 5)
            if n: s.P(0, KEY[n], 74, 3.6, 5.)
            else: s.hit(0, 1, 6.)
            bounce(s, f'n{n}', 4.6 if n else 1.6, -7. if n else -11., b=.8, kbps=112)
        else:
            s = Stage(0, 26); s.pad(0, 'G2 D3 G3 B3 D4', 25, -14, 3., 3., spread=1.); s.strings(0, 'B4', 24.6, -18, att=3, rel=1.); s.play('SViolinVib-Quiet', 'B5', 3, 20, -22, 40, 'str', 0, 4, 3); bounce(s, 'wait', 26, -20, 2.5, 2.5, 112)
