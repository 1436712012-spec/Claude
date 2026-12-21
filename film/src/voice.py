"""旁白生成：Kokoro-82M (Apache-2.0) 本地推理。每句单独出一条 24kHz wav，便于按时间线摆放。"""
import sys, os, json, re
import numpy as np, onnxruntime as ort, soundfile as sf
from kokoro_onnx.tokenizer import Tokenizer

VDIR = os.environ.get('VOICE_DIR', '/tmp/claude-0/s/397428368590/scratchpad/voice')

# (id, 文本, 语速, 说话人)  —— "|" 表示句内气口，分别合成后再拼，气口长度由时间线控制
LINES = [
    ('v01', "This is the Sun.", .78, 'nar'),
    ('v02', "From Deneb, you cannot see it with the naked eye.", .84, 'nar'),
    ('v03', "Its light has been travelling for two thousand years.", .82, 'nar'),
    ('v04', "On the night it left, the brightest thing on Earth was a granary, burning.", .84, 'nar'),
    ('v05', "That light has no idea we were ever born.", .82, 'nar'),
    ('v06', "Six arks. One and a half million people.", .84, 'nar'),
    ('v07', "Each ship, named for a flower.", .82, 'nar'),
    ('v08', "Five of them never answered.", .80, 'nar'),
    ('v09', "The Chrysanthemum came down on a world that did not know us.", .84, 'nar'),
    ('v10', "That first winter, we put out every light, and saved the power for the children.", .84, 'nar'),
    ('v11', "Every light but one.", .80, 'nar'),
    ('v12', "In case someone was still looking.", .82, 'nar'),
    ('v13', "No one came.", .76, 'nar'),
    ('v14', "The lights of home need another two thousand years to reach this sky.", .84, 'nar'),
    ('v15', "We stopped waiting.", .78, 'nar'),
    ('m1', "One lamp.", .80, 'nar'), ('m2', "One city.", .80, 'nar'),
    ('m3', "One fleet.", .80, 'nar'), ('m4', "One mankind.", .78, 'nar'),
    ('r1', "Unidentified vessels, this is the United Nations of Earth. Please respond.", .98, 'une'),
    ('e1', "Earth.", .74, 'nar'),
    ('e2', "By the time you see our light,", .82, 'nar'),
    ('e3', "we will already be here.", .78, 'nar'),
]
# 说话人 = 若干音色向量加权混合（造一个现实里不存在的声音，不克隆任何人）
CAST = {
    'nar':  {'lang': 'en-gb', 'mix': {'bf_emma': .62, 'af_heart': .38}},
    'une':  {'lang': 'en-us', 'mix': {'am_michael': .7, 'am_fenrir': .3}},
}
_sess = None
def sess():
    global _sess
    if _sess is None:
        o = ort.SessionOptions(); o.intra_op_num_threads = 4
        _sess = ort.InferenceSession(f'{VDIR}/kokoro-q8.onnx', o, providers=['CPUExecutionProvider'])
    return _sess
def style(mix, n):
    v = 0
    for k, w in mix.items():
        a = np.fromfile(f'{VDIR}/{k}.bin', np.float32).reshape(-1, 256); v = v + w * a[min(n, len(a) - 1)]
    return v[None].astype(np.float32)
_tok = Tokenizer()
def say(text, speed, cast, phon=None):
    ph = phon or _tok.phonemize(text, cast['lang'])
    ids = _tok.tokenize(ph)
    x = np.array([[0, *ids, 0]], np.int64)
    w = sess().run(None, {'input_ids': x, 'style': style(cast['mix'], len(ids)), 'speed': np.array([speed], np.float32)})[0][0]
    return w, ph
def trim(w, thr=.006):
    i = np.where(np.abs(w) > thr)[0]
    return w[max(0, i[0] - 480): i[-1] + 2400] if len(i) else w

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); info = {}
    for vid, text, sp, who in LINES:
        w, ph = say(text, sp, CAST[who]); w = trim(w)
        sf.write(f'{out}/{vid}.wav', w, 24000); info[vid] = round(len(w) / 24000, 2)
        print(vid, info[vid], 's', '|', ph)
    json.dump(info, open(f'{out}/dur.json', 'w'), indent=1); print('合计', round(sum(info.values()), 1), 's')
