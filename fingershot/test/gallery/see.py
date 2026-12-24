"""python3 test/gallery/see.py <piece> … → test/out/see-<piece>.png : notes, spectrum and the strength of every player on one time line"""
import json, os, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out'); W = 1800; LEFT = 90
HUE = dict(zheng='#ffd166', xiao='#7fe3ff', flute='#b8f2ff', erhu='#ff7b72', strings='#8f7bff', tremolo='#6a5cc4', spic='#5ab0ff', pizz='#5fd38d', horn='#ff9f43', glass='#e0e0ff', bowed='#c0a0ff', chime='#ffffff', bell='#ffe9a8', handbell='#fff6d0', muyu='#c98f5a')
def bark(f): return 13 * np.arctan(0.00076 * f) + 3.5 * np.arctan((f / 7500) ** 2)
for name in sys.argv[1:]:
    J = json.load(open(f'{OUT}/music-{name}.json')); w = wave.open(f'{OUT}/music-{name}.wav'); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2).astype(np.float32) / 32768; T = len(x) / sr; m = x.mean(1); X = lambda t: LEFT + t / T * (W - LEFT)
    im = Image.new('RGB', (W, 1120), '#0b0d1a'); d = ImageDraw.Draw(im); F = ImageFont.load_default()
    # notes
    lo, hi, H = 24, 100, 520; Y = lambda n: H - (n - lo) / (hi - lo) * H
    for n in range(lo, hi):
        if (n - 59) % 12 == 0: d.line([(LEFT, Y(n)), (W, Y(n))], fill='#2a2f4d'); d.text((4, Y(n) - 6), f'1 ({n})', fill='#889', font=F)
    for t, root, n in J['bars']:
        d.line([(X(t), 0), (X(t), H)], fill='#30375c' if n else '#7a5a2a'); d.text((X(t) + 2, 2), {0: '1', 2: '2', 4: '3', 5: '4', 7: '5', 9: '6'}.get(int(root), root), fill='#caa', font=F)
    for inst, midi, a, b, v in J['notes']:
        if midi < 0: continue
        c = HUE.get(inst, '#999'); rgb = tuple(int(int(c[i:i + 2], 16) * (0.35 + 0.65 * min(1, v / 0.7))) for i in (1, 3, 5)); d.rectangle([X(a), Y(midi) - 3, max(X(a) + 2, X(min(b, T)) - 1), Y(midi) + 2], fill=rgb)
    # spectrum
    N = 4096; hop = max(1, len(m) // (W - LEFT)); win = np.hanning(N); fr = np.fft.rfftfreq(N, 1 / sr); rows = 300; edges = np.interp(np.linspace(bark(30), bark(16000), rows + 1), bark(fr), np.arange(len(fr))); S = np.zeros((rows, W - LEFT), np.float32)
    for i in range(W - LEFT):
        seg = m[i * hop:i * hop + N]
        if len(seg) < N: break
        p = np.abs(np.fft.rfft(seg * win)) ** 2; c = np.concatenate([[0], np.cumsum(p)]); a = np.floor(edges[:-1]).astype(int); z = np.maximum(a + 1, np.ceil(edges[1:]).astype(int)); S[:, i] = (c[z] - c[a]) / (z - a)
    dB = 10 * np.log10(S / (N / 4) ** 2 + 1e-12); k = np.clip((dB + 95) / 75, 0, 1)[::-1]; img = np.stack([k ** 0.8 * 255, k ** 1.7 * 235, 40 + k ** 3 * 200], -1).astype(np.uint8); im.paste(Image.fromarray(img), (LEFT, H + 10))
    for f in (60, 125, 250, 500, 1000, 2000, 4000, 8000): y = H + 10 + rows - (bark(f) - bark(30)) / (bark(16000) - bark(30)) * rows; d.text((4, y - 6), f'{f} Hz', fill='#889', font=F)
    # players
    y0 = H + 20 + rows; st = sorted(J['stems'], key=lambda s: -max(s[1])); h = min(20, 270 // max(1, len(st)))
    for i, (inst, e) in enumerate(st):
        y = y0 + i * h; d.text((4, y + 2), inst, fill=HUE.get(inst, '#aaa'), font=F); c = HUE.get(inst, '#aaaaaa')
        for j, v in enumerate(e): q = np.clip((v + 60) / 45, 0, 1); d.rectangle([X(j * 0.1), y + h - 2 - q * (h - 3), X(j * 0.1 + 0.1), y + h - 2], fill=c)
    im.save(f'{OUT}/see-{name}.png')
    # tone balance against a calm orchestral reference (pink-ish, -4.5 dB per octave above 200 Hz)
    P = np.zeros(N // 2 + 1); [P.__iadd__(np.abs(np.fft.rfft(m[i:i + N] * win)) ** 2) for i in range(0, len(m) - N, N)]; bands = [(30, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]; B = [10 * np.log10(P[(fr >= a) & (fr < b)].sum() + 1e-9) for a, b in bands]; side = np.sqrt(np.mean((x[:, 0] - x[:, 1]) ** 2) / np.mean((x[:, 0] + x[:, 1]) ** 2)); print(name, 'octaves 45 Hz…12 kHz:', ' '.join(f'{v - max(B):.0f}' for v in B), f'| width {side:.2f}')
