"""Record the narration with Kokoro (v1.1-zh) and proof-listen with a speech recogniser."""
import os, sys, json, numpy as np, soundfile as sf, sherpa_onnx
sys.path.insert(0, os.path.dirname(__file__)); from script import LINES
A = os.environ['ASSETS']; OUT = os.environ['OUT']; os.makedirs(OUT, exist_ok=True); SID = int(sys.argv[1]); part, parts = int(sys.argv[2]), int(sys.argv[3]); only = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None
root = f'{A}/dl_kokoro11/kokoro-multi-lang-v1_1'
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=f'{root}/model.onnx', voices=f'{root}/voices.bin', tokens=f'{root}/tokens.txt', data_dir=f'{root}/espeak-ng-data', dict_dir=f'{root}/dict', lexicon=f'{root}/lexicon-us-en.txt,{root}/lexicon-zh.txt'), num_threads=2, provider='cpu'), rule_fsts=f'{root}/date-zh.fst,{root}/number-zh.fst'))
asrd = f'{A}/dl_asr/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17'; asr = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=f'{asrd}/model.int8.onnx', tokens=f'{asrd}/tokens.txt', num_threads=1, use_itn=False, language='zh')
han = lambda s: ''.join(c for c in s if '\u4e00' <= c <= '\u9fff')


def trim(x, sr):
    e = np.convolve(np.abs(x), np.ones(240) / 240, 'same'); on = np.where(e > e.max() * .025)[0]; x = x[max(0, on[0] - 480):on[-1] + 1900]; return x * np.minimum(1, np.arange(len(x))[::-1] / 1200)


def split(x, sr, n):
    """Cut one breath into n pieces at its n-1 longest pauses near the end of the phrase."""
    e = np.convolve(np.abs(x), np.ones(480) / 480, 'same') < np.abs(x).max() * .02; g, a = [], None
    for i, q in enumerate(e):
        if q and a is None: a = i
        if not q and a is not None: g.append((i - a, a, i)); a = None
    g = [q for q in g if q[1] > .2 * sr and q[2] < len(x) - .25 * sr]; g = sorted(sorted(g, reverse=True)[:n - 1], key=lambda q: q[1]) if n > 2 else [max(g, key=lambda q: q[1])]
    c = [0] + [(q[1] + q[2]) // 2 for q in g] + [len(x)]; return [x[c[i]:c[i + 1]] for i in range(n)]


for i, (k, say, sub, sp) in enumerate(LINES):
    ids = k.split('+')
    if i % parts != part or (only and not only & set(ids)): continue
    b = [tts.generate(q, sid=SID, speed=sp) for q in say.split('|')]; sr = b[0].sample_rate; b = [trim(np.array(a.samples, 'f4'), sr) for a in b]     # | : take a breath here
    x = np.concatenate([y for a in b for y in (np.zeros(int(.24 * sr), 'f4'), a)][1:])
    s = asr.create_stream(); s.accept_waveform(sr, np.concatenate([np.zeros(4000, 'f4'), x, np.zeros(6000, 'f4')])); asr.decode_stream(s); d = []
    for q, y in zip(ids, split(x, sr, len(ids)) if len(ids) > 1 else [x]): y = trim(y, sr); sf.write(f'{OUT}/{q}.wav', y, sr); d.append(round(len(y) / sr, 2))
    print(json.dumps(dict(id=k, dur=d, ok=han(s.result.text) == han(say), hyp=han(s.result.text), ref=han(say)), ensure_ascii=False), flush=True)
