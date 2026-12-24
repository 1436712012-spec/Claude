"""The rule of the game. The title is a clock: every second one stroke of 三 goes out, and then it is dark."""
from . import s03_title as T3
from .common import *

T0 = T3.Set.dur; OUT = (9.05, 10.05, 11.05)          # seconds on the title's own clock


class Set:
    dur = 5.75

    def __init__(s, K):
        s.a = T3.Set(K)
        for i, (cx, cy, hw, hh) in enumerate(SLIT): q = Mesh(); q.box((cx, cy, -.075), (2 * hw + .34, 2 * hh + .13, .024), (.05, .035, .022), (3, .8, 0, .2 + i * .21), None, .004, True); K.add_set(f'lid{i}', q.done())

    def at(s, t):
        t += T0; a = s.a.at(t); j = 0.; left = sum(1 - smooth(o - .05, o + .06, t) for o in OUT) / 3; a.sprites = a.sprites.copy(); a.sprites[:, 8:11] *= .03 + .97 * left; a.points = [(p, np.asarray(c) * (.12 + .88 * left), q) for p, c, q in a.points]
        for i, o in enumerate(OUT):
            u = t - o
            if u > -.12: k = np.clip((u + .12) / .12, 0, 1) ** 2; a.props.append((f'lid{i}', T((1 - k) * (2.3 if i % 2 else -2.3), 0, 0))); j += np.exp(-max(0, u) * 14) * (u > 0)
        a.cam.eye = a.cam.eye + np.array([.008 * np.sin(t * 90), .010 * np.cos(t * 77), 0]) * j; return a

    def look(s, t): return s.a.look(t + T0)
