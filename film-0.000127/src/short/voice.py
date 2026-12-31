#!/usr/bin/env python3
"""The narrator of the ninety-second film reads the whole text once, in one breath.

The first narrator of the long film was assembled phrase by phrase, with measured silence between the phrases. Every phrase then
starts its melody anew, and that is what sounds strange. Here the model (Qwen3-TTS 1.7B VoiceDesign, Apache-2.0) is given the
description of a person and the complete text; the melody runs through, and the breaths are the ones it takes itself. The voice is
invented from the description: it belongs to nobody.

  voice.py <model dir> <script.txt> <out dir> [seed ...]       one take per seed: <out dir>/<seed>.wav, about seven minutes each on four cores
The film uses seed 7. FILM_WHO describes another narrator. Then align.py (where every character falls) and pieces.py (sentences, without touching their inside)."""
import os, sys, time, types
from importlib.machinery import ModuleSpec
import numpy as np, soundfile as sf, torch, transformers, librosa                      # noqa: F401   (the last two look for the modules below: load them first)
WHO = os.environ.get('FILM_WHO') or '三十岁左右的女性，声音温柔干净，音调偏低，靠近话筒，像在对一个老朋友讲故事，语气真诚，有自然的气息。语速自然流畅，不拖沓，没有播音腔。'
for m in ('onnxruntime', 'torchaudio', 'torchaudio.compliance', 'torchaudio.compliance.kaldi', 'sox'):
    if m not in sys.modules:                                                            # only needed to imitate a recorded voice, which is not done here
        try: __import__(m)
        except ImportError: q = types.ModuleType(m); q.__spec__ = ModuleSpec(m, None); q.__path__ = []; sys.modules[m] = q
if not hasattr(sys.modules['torchaudio'], 'compliance'): sys.modules['torchaudio'].compliance = sys.modules['torchaudio.compliance']; sys.modules['torchaudio.compliance'].kaldi = sys.modules['torchaudio.compliance.kaldi']
from qwen_tts import Qwen3TTSModel
if __name__ == '__main__':
    model, script, out = sys.argv[1:4]; seeds = [int(q) for q in sys.argv[4:]] or [7]; text = open(script, encoding='utf8').read().strip(); os.makedirs(out, exist_ok=True)
    M = Qwen3TTSModel.from_pretrained(model, device_map='cpu', dtype=torch.bfloat16, attn_implementation='sdpa')
    if hasattr(M.model.speech_tokenizer, 'model'): M.model.speech_tokenizer.model.float()
    for s in seeds:
        f = f'{out}/{s}.wav'
        if os.path.exists(f): continue
        torch.manual_seed(s); np.random.seed(s); t = time.time(); w, sr = M.generate_voice_design(text=text, instruct=WHO, language='Chinese', temperature=.9, subtalker_temperature=.9, max_new_tokens=1500)
        x = np.asarray(w[0], np.float32); sf.write(f, x, sr, subtype='FLOAT'); print(f'{f}: {len(x) / sr:.1f} s of speech in {time.time() - t:.0f} s', flush=True)
