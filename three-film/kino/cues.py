"""The cue sheet. When each line is spoken, each question asked, each answer given - in seconds of film.

The sound mix and the titles both read from here, so what you hear and what you read cannot come apart.
"""
import json, os
from . import film

FPS = film.FPS
S0 = {k: v / FPS for k, v in film.START.items()}
SPOKEN = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'audio', 'spoken.json')))      # {line: [length, [[start, end] of each phrase]]}, measured by audio/phrases.py
def at(cut, t=0.): return S0[cut] + t
def story(cut, roll, s): return at(cut, film.when(roll, s))      # a moment in the characters' time -> film time


CUE = dict(
    a01=at('card', .7), a02=at('card', 3.6), b01=at('s02', 6.75), b02=at('s02', 11.95), b03=at('s02', 16.3), c01=at('s03', 5.5), c02=at('s03', 9.2),
    d01=at('s04a', .15), d02=at('q1', .35), d03=at('flow', .25), d04=at('flow', 1.5), d05=at('flow', 6.2), d06=at('wall', .5), d07=at('eye', 1.),
    e01=at('lift', -.45), e02=at('lift', 3.98), e03=at('lift', 10.55), e04=at('stairs', .9), e05=at('lock', .4),
    f01=at('facade', -.3), f02=at('facade', 5.1), f03=at('facade', 10.85), f04=at('facade', 14.3), f05=at('inside', 1.7), f06=at('inside', 4.6),
    g01=at('drop', -.35), g02=at('drop', 3.36), g03=at('drop', 10.8), g04=at('vessels', .3), g05=at('vessels', 4.4), g06=at('vessels', 9.8), g07=at('heater', 2.9), g08=at('heater', 7.9),
    h01=at('bite', .55), h02=at('bite', 6.62), h03=at('bite', 11.15), h04=at('tub', .35), h05=at('tub', 3.3),
    i01=at('aisles', 1.), i02=at('aisles', 5.2), i03=at('aisles', 9.48), i04=at('q5', .12), i05=at('black_tin', .25), i06=at('table', .5),
    j01=at('roof', .8), j02=at('roof', 5.6), j03=at('answer', -.3), j04=at('answer', 8.75), j05=at('answer', 14.1), j06=at('answer', 19.), j07=at('door1', .5), j08=at('within', .4), j09=at('bolts', .07),
    l01=at('you', 1.6), l02=at('you', 6.9), l03=at('you', 10.), l04=at('you', 18.3), l05=at('you', 20.85), l06=at('you', 23.45), l07=at('close', .62), l08=at('close', 1.80), l09=at('close', 3.02), m01=at('knock', 1.2))
_t = at('recap', .25)
for _i in range(1, 7): CUE[f'k0{_i}'] = _t; _t += SPOKEN[f'k0{_i}'][0] + .35
RECAP = [CUE[f'k0{i}'] for i in range(1, 7)]; RECAP_END = _t - .35

# question: first tick. Three ticks a second apart, then the answer
COUNT = dict(q1=at('q1', 2.1), q2=at('lift', 7.15), q3=at('facade', 7.55), q4=at('drop', 7.6), qx=at('bite', 3.45), q5=at('q5', 3.5), q6=at('answer', 3.05))
FREEZES = [(at('q1'), film.FREEZE['s04a_run'][1]), *((at(c, film.FREEZE[r][0]), film.FREEZE[r][1]) for c, r in (('lift', 's05b_lift'), ('facade', 's06a_facade'), ('drop', 's07a_drop'), ('bite', 's07c_bite'))), (at('q5'), 6.92)]
STAMP = dict(c1=at('wall', 2.78), c2=at('lock', 3.02), c3=story('facade', 's06a_facade', 5.36), c4=at('drop', 11.92), cx=at('bite', 6.95), c5=at('black_tin', 3.95), c6=at('dawn', 1.1))
KNOCKS = (4.9, 5.5, 6.1, 7.9)      # in the dark, at the very end
RUNG = [at('s03', 9.05 + (i + 1) / 3) for i in range(6)]      # the ladder: a third of a second apart, so that rungs 3 and 6 land with the second and third lid
LAND = RECAP_END + .5                                          # six answers have become one window
ROW = [at('end', 5.45 + i * .408) for i in range(7)]           # the answer sheet, line by line
SHUT = at('end', 21.62)                                        # the screen goes off


def ph(k, i=0, e=0): return CUE[k] + SPOKEN[k][1][i][e]            # when phrase i of a line begins (e=1: ends)


if __name__ == '__main__':                                                      # nobody may start the clock before the question has been asked
    for q, k in (('q1', 'd02'), ('q2', 'e02'), ('q3', 'f02'), ('q4', 'g02'), ('qx', 'h01'), ('q5', 'i04'), ('q6', 'j03')): print(f'{q}  asked {ph(k):7.2f}-{ph(k, -1, 1):7.2f}   clock {COUNT[q]:7.2f}-{COUNT[q] + 3:7.2f}   margin {COUNT[q] - ph(k, -1, 1):+.2f}')
    o = sorted((CUE[k], CUE[k] + SPOKEN[k][1][-1][1], k) for k in CUE)
    for (a, b, k), (c, d, n) in zip(o, o[1:]):
        if c < b + .10: print(f'{k} ends {b:.2f}, {n} starts {c:.2f}')
