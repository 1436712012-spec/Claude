#!/usr/bin/env python3
"""Can every sentence still be understood once the music is under it?  A recogniser listens to the finished sound, sentence by
sentence, and what it writes is compared with the script by sound (homophones are the same).

  hear.py [mix|vo]        $FILM_SCRATCH/audio/mix.wav, or the voice alone"""
import json, os, re, sys, numpy as np, soundfile as sf, soxr, sherpa_onnx
from pypinyin import lazy_pinyin
from align import MODEL
S = os.environ.get('FILM_SCRATCH', '.'); T, V = (json.load(open(f'{S}/{f}')) for f in ('edit/timeline.json', 'vo/vo.json')); han = lambda s: re.sub(r'[^\u4e00-\u9fff]', '', s)
x = np.load(S + '/audio/final_vo.npy') if sys.argv[1:] == ['vo'] else sf.read(S + '/audio/mix.wav', dtype='float32')[0]; x = soxr.resample(x.mean(1), 48000, 16000).astype('f4')
m = [f for f in ('model.int8.onnx', 'model.onnx') if os.path.exists(f'{MODEL}/{f}')][0]; R = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=f'{MODEL}/{m}', tokens=MODEL + '/tokens.txt', language='zh', use_itn=False, num_threads=2); bad = 0
for n, t in sorted(T['vo'].items(), key=lambda z: z[1]):
    s = R.create_stream(); s.accept_waveform(16000, x[max(0, int((t + V[n]['on'] - .15) * 16000)):int((t + V[n]['off'] + .25) * 16000)]); R.decode_stream(s)
    h, w = han(s.result.text), han(''.join(c['text'] for c in V[n]['clauses'])); ok = lazy_pinyin(h) == lazy_pinyin(w); bad += not ok; print(n, w + ('' if ok else '     heard: ' + h))
print(f'{len(T["vo"]) - bad} of {len(T["vo"])} sentences are heard as written')
