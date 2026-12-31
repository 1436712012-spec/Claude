#!/usr/bin/env python3
"""Where every character of the script falls in a recording.

  align.py <take.wav> <script.txt> <out.json>

A recogniser gives characters with times; they are matched to the script by sound (pinyin), so a homophone is not an error. The
edges of the clauses are then moved to where the voice itself starts and stops - a breath does not count as voice."""
import json, os, re, sys, numpy as np, soundfile as sf, soxr, sherpa_onnx as so
from pypinyin import lazy_pinyin
MODEL = os.environ.get('FILM_SCRATCH', '.') + '/models/asr/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17'
H = .005                                                                                 # seconds per step of the level curve
def load(f): x, sr = sf.read(f, dtype='float32'); x = x if x.ndim == 1 else x.mean(1); return soxr.resample(x, sr, 16000) if sr != 16000 else x
def level(x, h=80, w=320):
    n = len(x) // h; p = np.concatenate([np.zeros(w // 2), x, np.zeros(w)]); c = np.cumsum(np.concatenate([[0], p.astype(np.float64) ** 2])); a = np.arange(n) * h; return 10 * np.log10((c[a + w] - c[a]) / w + 1e-12)
def stretches(L, gap=.26, thr=-38):
    """speech between real pauses: [(from, to)] in seconds"""
    on = np.concatenate([[False], L > np.percentile(L, 95) + thr, [False]]); d = np.flatnonzero(np.diff(on.astype(int))).reshape(-1, 2); o = []
    for a, b in d:
        if o and (a - o[-1][1]) * H < gap: o[-1][1] = b
        else: o.append([a, b])
    return [(a * H, b * H) for a, b in o if (b - a) * H > .09]
def heard(x, L):
    """characters and their times; neighbouring stretches go together, up to eight seconds, so that the recogniser has context"""
    m = [f for f in ('model.int8.onnx', 'model.onnx') if os.path.exists(f'{MODEL}/{f}')][0]; R = so.OfflineRecognizer.from_sense_voice(model=f'{MODEL}/{m}', tokens=MODEL + '/tokens.txt', language='zh', use_itn=False, num_threads=2); G, out = [], []
    for a, b in stretches(L):
        if G and b - G[-1][0] < 8: G[-1][1] = b
        else: G.append([a, b])
    for a, b in G:
        a0 = max(0, a - .15); s = R.create_stream(); s.accept_waveform(16000, np.concatenate([x[int(a0 * 16000):int((b + .2) * 16000)], np.zeros(3200, np.float32)])); R.decode_stream(s)
        out += [(ch, a0 + t) for tk, t in zip(s.result.tokens, s.result.timestamps) for ch in re.findall(r'[\u4e00-\u9fff]', tk)]
    return out
def match(ref, hyp):
    """for every character of the script the time of the character heard in its place, or None"""
    a, b = lazy_pinyin(ref), lazy_pinyin(''.join(h[0] for h in hyp)); n, m = len(a), len(b); cost = lambda p, q: 0 if p == q else .6 if p[:1] == q[:1] or p[-1:] == q[-1:] else 1.1; D = np.zeros((n + 1, m + 1)); D[:, 0] = np.arange(n + 1); D[0] = np.arange(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1): D[i, j] = min(D[i - 1, j] + 1, D[i, j - 1] + 1, D[i - 1, j - 1] + cost(a[i - 1], b[j - 1]))
    i, j, at = n, m, [None] * n
    while i and j:
        if abs(D[i, j] - D[i - 1, j - 1] - cost(a[i - 1], b[j - 1])) < 1e-9: at[i - 1] = hyp[j - 1][1]; i -= 1; j -= 1
        elif abs(D[i, j] - D[i - 1, j] - 1) < 1e-9: i -= 1
        else: j -= 1
    return at
def edges(C, L, end):
    """from the times of the characters to where each clause starts and stops: a breath is at least 28 dB below the voice, a consonant is not"""
    top = np.percentile(L, 95)
    for u, c in enumerate(C):
        lo = C[u - 1]['ch'][-1] + .08 if u else 0; f = c['ch'][0]; j = int(max(0, lo) / H); w = np.arange(max(j, int((f - .04) / H)), min(len(L), int((f + .22) / H))); loud = w[L[w] > top - 20]; k = i = int(loud[0]) if len(loud) else int(f / H)
        while k > j and not (L[max(j, k - 5):k + 1] < top - 28).all(): k -= 1
        c['t0'] = round(min(k * H + H, f + .10), 3) if k > j else round(float(np.arange(j, i + 1)[np.argmin(L[j:i + 1])] * H), 3)
    for u, c in enumerate(C):
        hi = C[u + 1]['t0'] if u + 1 < len(C) else end; k = int((c['ch'][-1] + .08) / H); e = min(len(L) - 1, int(hi / H))
        while k < e and not (L[k:k + 8] < top - 30).all(): k += 1
        c['t1'] = round(k * H, 3)
if __name__ == '__main__':
    take, script, out = sys.argv[1:4]; x = load(take); L = level(x); hyp = heard(x, L); P = [re.findall(r'([\u4e00-\u9fff]+)([，。？！：、；…]*)', p) for p in open(script, encoding='utf8').read().strip().split('\n')]; ref = ''.join(c for p in P for c, _ in p)
    at = match(ref, hyp); known = [i for i, t in enumerate(at) if t is not None]; miss = ''.join(ref[i] for i, t in enumerate(at) if t is None); t = np.interp(np.arange(len(ref)), known, [at[i] for i in known]); k = 0; par = []
    for p in P:
        par.append([])
        for c, q in p: par[-1].append(dict(text=c, pun=q, ch=[round(float(z), 3) for z in t[k:k + len(c)]])); k += len(c)
    edges([c for p in par for c in p], L, len(x) / 16000); json.dump(dict(dur=len(x) / 16000, heard=''.join(h[0] for h in hyp), missing=miss, par=par), open(out, 'w'), ensure_ascii=False, indent=0)
    print(f'{len(x) / 16000:.2f} s   {len(known)} of {len(ref)} characters found; not found: {miss or "-"}')
    for p in par: print(' | '.join('%s %.2f-%.2f' % (c['text'], c['t0'], c['t1']) for c in p))
