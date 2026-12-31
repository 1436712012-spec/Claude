#!/usr/bin/env python3
"""What the screening page reads for the ninety-second film: the words with their times and the grain of every shot. Same shape as the page's film.json.
webdata.py <timeline.json> <texts.json from titles.py> <out.json>"""
import json, os, sys
T, X = (json.load(open(f)) for f in sys.argv[1:3]); r = lambda t: round(float(t), 3); start = {c['shot']: c['start'] / 24. for c in reversed(T['cuts'])}; cue = {c['shot']: c['cue'] for c in T['cuts']}; E = {n: t for t, n, *_ in reversed(T['events'])}
GR = dict(petrov=.038, glint=.045, typing=.034); a, rate, t0, dur = start['ocean'], *(cue['ocean'][k] for k in ('rate', 't0', 'dur')); C = X['credits']; stand = {'过去，读懂它', '现在，做好它', '未来，抬头看'}
film = dict(duration=T['frames'] / 24., most=12, cards=[[zh, en, r(p), r(q)] + ([1] if zh in stand else []) for zh, p, q, en in X['cards']],
            digits=[[c, r(t)] for c, t, _ in X['digits']], digitsEnd=r(X['digits'][0][2]), fade=.5, dark=[r(E['you'] - .05), r(X['digits'][-1][1])],        # the glass is black until the last sign has been typed
            captions=[[s, r(p), r(q), 0] for s, p, q in X['captions']], running=dict(month=[r(a - t0 / rate), r(a + (dur - t0) / rate)]), last=[X['last'][0], 'The next note is yours.', r(X['last'][1]), r(X['last'][2])], pace=[.12, .22],
            credits=[], colophon=['\n'.join(C['wide']), r(C['on']), r(C['off'])], up=dict(credits=[], colophon='\n'.join(C['tall'])),
            chapters=[[n, r(start[s])] for n, s in zip(['咖啡', '蝴蝶', '海', '饭', '云', '火', '球', '你'], ['typing', 'butterfly', 'ocean', 'pork', 'glint', 'flames', 'stadium', 'window'])], grain=[[r(c['start'] / 24.), GR.get(c['shot'], .030)] for c in T['cuts']])
json.dump(film, open(sys.argv[3], 'w'), ensure_ascii=False, separators=(',', ':')); print(len(film['cards']), 'cards', os.path.getsize(sys.argv[3]), 'bytes')
