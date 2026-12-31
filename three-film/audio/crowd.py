"""Voices for the street: the same speech model, ninety different throats.

crowd.py <part> <parts>    ->  $OUT/<group>_<n>.wav
"""
import os, sys, numpy as np, soundfile as sf, sherpa_onnx
A = os.environ['ASSETS']; OUT = os.environ['OUT']; os.makedirs(OUT, exist_ok=True); part, parts = int(sys.argv[1]), int(sys.argv[2])
root = f'{A}/dl_kokoro11/kokoro-multi-lang-v1_1'
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=f'{root}/model.onnx', voices=f'{root}/voices.bin', tokens=f'{root}/tokens.txt', data_dir=f'{root}/espeak-ng-data', dict_dir=f'{root}/dict', lexicon=f'{root}/lexicon-us-en.txt,{root}/lexicon-zh.txt'), num_threads=1, provider='cpu'), rule_fsts=f'{root}/date-zh.fst,{root}/number-zh.fst'))
W, M = list(range(3, 58)), list(range(58, 103)); r = np.random.default_rng(3)
panic = ['快跑！快跑！', '救命啊！', '别挤了！别挤了！', '妈！妈！', '让开！让一让！', '往这边！快！', '后面来了！', '啊！啊！', '怎么回事啊！', '别推我！', '孩子！我的孩子！', '跑啊！别停！', '前面过不去了！', '等等我！', '不要啊！', '小心！小心！']
window = ['怎么了？', '喂！怎么了？', '停电了吗？', '楼上也停了？', '怎么回事啊？', '有人吗？', '你们家有电吗？', '哎！什么声音？', '怎么了？怎么了？']
jobs = [('panic', i, panic[i % len(panic)], int(r.choice(W if i % 2 else M)), float(r.uniform(1.15, 1.5))) for i in range(40)] + [('window', i, window[i % len(window)], int(r.choice(W if i % 3 else M)), float(r.uniform(.9, 1.1))) for i in range(14)] + [('radio', 0, '全市停电。请留在家中，关好门窗，不要外出。', 28, .92)] + [('human', 0, '谁？', 64, .9), ('human', 1, '有人！', 12, 1.)]
for i, (g, n, tx, sid, sp) in enumerate(jobs):
    if i % parts != part: continue
    a = tts.generate(tx, sid=sid, speed=sp); x = np.array(a.samples, 'f4'); e = np.convolve(np.abs(x), np.ones(240) / 240, 'same'); on = np.where(e > e.max() * .03)[0]; x = x[max(0, on[0] - 240):on[-1] + 1200]; sf.write(f'{OUT}/{g}_{n:02d}.wav', x, a.sample_rate); print(g, n, tx, sid, round(len(x) / a.sample_rate, 2), flush=True)
