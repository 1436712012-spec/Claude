#!/usr/bin/env python3
"""Cut one take of the whole narration into its sentences, without touching the inside of any sentence.

  pieces.py <take.wav> <take.json from align.py> <vo dir>      -> 1a.wav 1b.wav ... and vo.json

The narrator reads the whole text in one breath, so the melody runs on from sentence to sentence. Only the pauses between
sentences are ours: a breath always stays with the sentence it is taken for."""
import json, sys, numpy as np, soundfile as sf
take, table, out = sys.argv[1:4]; x, sr = sf.read(take, dtype='float32'); x = x if x.ndim == 1 else x.mean(1); A = json.load(open(table)); V = {}
S = []                                                                             # (name, clauses)
for i, p in enumerate(A['par'], 1):
    k, cur = 0, []
    for c in p:
        cur.append(c)
        if any(q in c['pun'] for q in '。？！'): S.append((f'{i}{"abcdef"[k]}', cur)); k += 1; cur = []
    assert not cur, p
w = int(.010 * sr); c = np.cumsum(np.concatenate([[0], x.astype(np.float64) ** 2])); L = lambda t: (c[min(len(x), int(t * sr) + w)] - c[max(0, int(t * sr) - w)]) / (2 * w)
def quietest(a, b):
    """the stillest moment between two times"""
    q = np.arange(a, max(b, a + .011), .005); return float(q[int(np.argmin([L(t) for t in q]))])
edge = [max(0., S[0][1][0]['t0'] - .25)]
for (_, a), (_, b) in zip(S, S[1:]): e, s = a[-1]['t1'], b[0]['t0']; edge.append(quietest(min(e + .06, s), min(e + .30, max(e + .06, s - .05))))
edge.append(min(len(x) / sr, S[-1][1][-1]['t1'] + .45))
for (n, cl), a, b in zip(S, edge, edge[1:]):
    y = x[int(a * sr):int(b * sr)].copy(); f = int(.008 * sr); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); sf.write(f'{out}/{n}.wav', y, sr, subtype='FLOAT'); r = lambda t: round(t - a, 3)
    q = [dict(text=c['text'], pun=c['pun'], t0=r(c['t0']), t1=r(c['t1']), syl=[(r(t), r(u)) for t, u in zip(c['ch'], c['ch'][1:] + [c['t1']])]) for c in cl]; V[n] = dict(dur=round(b - a, 3), on=q[0]['t0'], off=q[-1]['t1'], pause=round(cl[0]['t0'] - (edge[0] if n == '1a' else prev), 3), clauses=q); prev = cl[-1]['t1']
json.dump(V, open(out + '/vo.json', 'w'), ensure_ascii=False, indent=0)
for n, v in V.items(): print(f"{n}  {v['dur']:5.2f} s   pause before {v['pause']:.2f}   " + ''.join(c['text'] + c['pun'] for c in v['clauses']))
print('spoken: %.2f s' % sum(v['off'] - v['on'] for v in V.values()))
