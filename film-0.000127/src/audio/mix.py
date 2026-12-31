#!/usr/bin/env python3
"""0.000127 - the mix.   mix.py rooms <section..>   put sections into their rooms (parallel)
                         mix.py final               voice chain, ducking, master -> audio/mix.wav
                         mix.py bare                without the narrator -> audio/mix_bare.wav
                         mix.py report              loudness against time, voice against background"""
import sys
from orch import E
from desk import run
SOFT = dict(a1=.55, a5=.8, m2=.8, m3=.8, m4=.8, k1=.8)                      # lines that share the stage with the tune
SMALL = dict(rt=.55, pre=.005, bright=.5, early=1.2, size=.6)
OVER = {'coffee.plk': (.10, SMALL), 'typing.pno': (.16, dict(rt=1.5, pre=.015, bright=.4, early=.7)), 'box.plk': (.16, SMALL), 'napkin.plk': (.20, dict(rt=.9, pre=.01, bright=.5, early=1., size=.8)),
        'snd_rain.fx': (.10, dict(rt=2.6, pre=.03, bright=.4)), 'snd_rock.fx': (.18, dict(rt=4.5, pre=.03, bright=.25, size=1.6)), 'snd_title.fx': (.18, dict(rt=3.2, pre=.03, bright=.5)), 'title.pno': (.27, dict(rt=3.6, pre=.03, bright=.5, early=.35)), 'title.str': (.42, dict(rt=3.8, pre=.03, bright=.45, early=.4, size=1.4))}
# where the picture cuts, the room is cut too: (time, sections, fade)
CUT = [(E('black'), 'origin snd_origin', .012), (53.0, 'coffee snd_coffee', .12), (75.0, 'wind snd_butterfly', .10), (141.0, 'rain snd_rain', .12), (E('no'), 'petrov snd_petrov', .014), (171.0, 'petrov snd_petrov', .06), (E('hit'), 'rock', .02), (209.0, 'flames snd_flames', .08), (E('shut'), 'box', .02), (217.0, 'box snd_box', .06), (228.5, 'napkin snd_napkin', .03),
       (E('ghosts'), 'stadium', .02), (245.5, 'stadium snd_stadium', .12), (261.0, 'wind2 snd_wind2', .06), (E('look'), 'collapse', .012), (293.5, 'china snd_china', .15), (E('b_split'), 'balls', .05), (E('x_just'), 'montage', .06), (E('x_then'), 'montage snd_montage', .015), (E('flap'), 'attractor snd_attractor', .03), (357.95, 'attractor snd_attractor', .5)]
VOX = dict(p1=-.5, m1=1.0, m4=.5, g6=1.5, e3=.3, e2=.5)
if __name__ == '__main__': run(sys.argv, DUR=394.5, SOFT=SOFT, OVER=OVER, CUT=CUT, VOX=VOX)
