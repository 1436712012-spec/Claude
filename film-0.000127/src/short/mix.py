#!/usr/bin/env python3
"""0.000127, the ninety-second cut - the mix.   mix.py rooms <section..> | final | bare | report      (the desk itself: audio/desk.py; bare: without the narrator)

The narrator reads the whole text in one breath; nothing is cut into it and little is done to it: a touch of presence, one soft
compressor, and half of the loudness differences between sentences are left as they were spoken."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio'))
from orch import E, T
from desk import run
SOFT = {'1a': .85}                    # sentences that share the stage with the tune
SMALL = dict(rt=.55, pre=.005, bright=.5, early=1.2, size=.6)
OVER = {'open.pno': (.16, dict(rt=1.5, pre=.015, bright=.4, early=.7)), 'open.plk': (.10, SMALL), 'missing.str': (.20, dict(rt=1.2, pre=.01, bright=.4, early=.8)), 'missing.plk': (.14, dict(rt=1., pre=.01, bright=.5, early=.8)), 'missing.drm': (.16, dict(rt=1.2, pre=.01, bright=.3, early=.8)),
        'snd_title.fx': (.18, dict(rt=3.2, pre=.03, bright=.5)), 'title.pno': (.27, dict(rt=3.2, pre=.03, bright=.5, early=.35)), 'title.str': (.40, dict(rt=3.2, pre=.03, bright=.45, early=.4, size=1.4))}
# where the picture cuts, the room is cut too: (time, sections, fade)
CUT = [(E('wing'), 'open snd_open', .05), (E('sea'), 'wings snd_wings', .10), (E('satellite'), 'chain snd_chain', .10), (E('no'), 'eye snd_eye', .012), (E('flames'), 'eye snd_eye', .12), (E('stadium'), 'line snd_line', .08), (E('look'), 'goal', .012), (E('run20'), 'goal snd_goal', .05),
       (E('you'), 'missing', .015), (E('flap'), 'answer', .03), (E('beat0') - .1, 'answer snd_answer', .4)]
HOLE = [(E('less'), E('less') + next(c['cue']['hold'] for c in T['cuts'] if c['shot'] == 'montage'), 'missing snd_missing')]      # one picture is missing, and so is its sound: only the word is left
if __name__ == '__main__': run(sys.argv, DUR=float(T['dur']), SOFT=SOFT, OVER=OVER, CUT=CUT, HOLE=HOLE, TRIM={'answer': -1.5, 'title': -.8}, KEEP=.5, RIDE=(.35, -2, 2.5), TONE=dict(low=75, warm=.6, mud=-1.2, near=1.2, air=0., comp=((-21, 1.8, .012, .18),)))
