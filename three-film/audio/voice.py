"""Record the narration with Kokoro (v1.1-zh) and proof-listen with a speech recogniser."""
import os, sys, json, numpy as np, soundfile as sf, sherpa_onnx
sys.path.insert(0, os.path.dirname(__file__)); from script import LINES
A = os.environ['ASSETS']; OUT = os.environ['OUT']; os.makedirs(OUT, exist_ok=True); SID = int(sys.argv[1]); part, parts = int(sys.argv[2]), int(sys.argv[3]); only = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None
root = f'{A}/dl_kokoro11/kokoro-multi-lang-v1_1'
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=f'{root}/model.onnx', voices=f'{root}/voices.bin', tokens=f'{root}/tokens.txt', data_dir=f'{root}/espeak-ng-data', dict_dir=f'{root}/dict', lexicon=f'{root}/lexicon-us-en.txt,{root}/lexicon-zh.txt'), num_threads=2, provider='cpu'), rule_fsts=f'{root}/date-zh.fst,{root}/number-zh.fst'))
asrd = f'{A}/dl_asr/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17'; asr = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=f'{asrd}/model.int8.onnx', tokens=f'{asrd}/tokens.txt', num_threads=1, use_itn=False, language='zh')
han = lambda s: ''.join(c for c in s if '\u4e00' <= c <= '\u9fff')
for i, (k, say, sub, sp) in enumerate(LINES):
    if i % parts != part or (only and k not in only): continue
    a = tts.generate(say, sid=SID, speed=sp); x = np.array(a.samples, 'f4'); sr = a.sample_rate
    e = np.convolve(np.abs(x), np.ones(240) / 240, 'same'); on = np.where(e > e.max() * .025)[0]; x = x[max(0, on[0] - 480):on[-1] + 1900]; f = np.minimum(1, np.arange(len(x))[::-1] / 1200); x = x * f
    sf.write(f'{OUT}/{k}.wav', x, sr); s = asr.create_stream(); s.accept_waveform(sr, np.concatenate([np.zeros(4000, 'f4'), x, np.zeros(6000, 'f4')])); asr.decode_stream(s)
    print(json.dumps(dict(id=k, dur=round(len(x) / sr, 2), ok=han(s.result.text) == han(say), hyp=han(s.result.text), ref=han(say)), ensure_ascii=False), flush=True)
