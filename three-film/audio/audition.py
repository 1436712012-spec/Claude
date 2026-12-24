"""Voice audition: every Mandarin voice reads the same line; we measure pitch, voice quality and intelligibility."""
import sys, os, json, time, numpy as np, soundfile as sf, sherpa_onnx, parselmouth
A = os.environ['ASSETS']; OUT = os.environ['OUT']; os.makedirs(OUT, exist_ok=True)
which, lo, hi = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
root = f'{A}/dl_kokoro11/kokoro-multi-lang-v1_1' if which == 'v11' else f'{A}/dl_kokoro10/kokoro-multi-lang-v1_0'
cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=f'{root}/model.onnx', voices=f'{root}/voices.bin', tokens=f'{root}/tokens.txt',
        data_dir=f'{root}/espeak-ng-data', dict_dir=f'{root}/dict', lexicon=f'{root}/lexicon-us-en.txt,{root}/lexicon-zh.txt'),
    num_threads=1, provider='cpu'), rule_fsts=f'{root}/date-zh.fst,{root}/number-zh.fst')
tts = sherpa_onnx.OfflineTts(cfg)
asrd = f'{A}/dl_asr/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17'
asr = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=f'{asrd}/model.int8.onnx', tokens=f'{asrd}/tokens.txt', num_threads=1, use_itn=False, language='zh')
TXT = '停电那天晚上，全城的人都做了同一件事。推开窗，喊一声，怎么了？'
REF = ''.join(c for c in TXT if '\u4e00' <= c <= '\u9fff')
def cer(a, b):
    d = np.arange(len(b) + 1)
    for i, ca in enumerate(a, 1):
        p = d.copy(); d[0] = i
        for j, cb in enumerate(b, 1): d[j] = min(p[j] + 1, d[j-1] + 1, p[j-1] + (ca != cb))
    return d[-1] / max(1, len(a))
for sid in range(lo, hi):
    t = time.time(); a = tts.generate(TXT, sid=sid, speed=0.82); x = np.array(a.samples, dtype=np.float32); sr = a.sample_rate
    sf.write(f'{OUT}/{which}_{sid:03d}.wav', x, sr)
    s = asr.create_stream(); s.accept_waveform(sr, x); asr.decode_stream(s)
    hyp = ''.join(c for c in s.result.text if '\u4e00' <= c <= '\u9fff')
    snd = parselmouth.Sound(x.astype(float), sr); f0 = snd.to_pitch(time_step=.01, pitch_floor=60, pitch_ceiling=420).selected_array['frequency']; v = f0[f0 > 0]
    hnr = snd.to_harmonicity().values; hnr = hnr[hnr > -100].mean()
    spec = np.abs(np.fft.rfft(x)) ** 2; fr = np.fft.rfftfreq(len(x), 1 / sr); tilt = 10 * np.log10(spec[(fr > 2000) & (fr < 6000)].mean() / spec[(fr > 100) & (fr < 1000)].mean())
    print(json.dumps(dict(v=which, sid=sid, dur=round(len(x)/sr, 2), f0=round(float(np.median(v)), 1), f0sd=round(float(12*np.std(np.log2(v))), 2), hnr=round(float(hnr), 1), tilt=round(float(tilt), 1), cer=round(cer(REF, hyp), 3), hyp=hyp, rt=round(time.time()-t, 1)), ensure_ascii=False), flush=True)
