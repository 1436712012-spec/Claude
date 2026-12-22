"""总混：声部按段落自动配平 → 旁白闪避 → 母带。用法 vpy mix.py 素材目录 旁白目录 输出目录"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsp import *; import soundfile as sf
VO = dict(v01=2.6, v02=5.2, v03=9.2, v04=14.2, v05=20.0, v06=29.8, v07=34.2, v08=47.2, v09=51.5, v10=58.8, v11=65.8, v12=69.0, v13=74.5, v14=79.0, v15=85.8, m1=105.3, m2=109.2, m3=113.2, m4=117.3, r1=151.8, e1=158.3, e2=159.8, e3=162.6)
# 段落目标响度（LUFS）：弦 / 固定音型 / 独奏 / 铜管 / 合唱 / 打击 / 合成低频；None=不动
TG = [(0, 13, -33, None, -27, None, None, None, -27), (13, 23.5, -31, None, -33, None, -34, -31, None), (23.5, 29, -21, -25, -23, None, None, -26, None), (29, 37, -21, -31, None, -20, None, -25, -28), (37, 44, -19, None, -27, None, None, -20, None), (44, 50, None, None, -29, None, None, None, None), (50, 58, -32, None, -24, None, None, None, None), (58, 65, -26, None, -28, None, None, None, None), (65, 72.5, -36, None, -27, None, None, None, None), (72.5, 78, None, None, -25, None, None, None, None), (78, 84.4, -27, None, -34, None, None, None, None), (84.4, 90, -21, -28, -26, -23.5, -23, -24, None), (90, 95.5, -17, None, -28, -15.5, -17.5, -15.5, -20), (95.5, 105, -16, None, -29, -14.5, -16, -15, -19.5), (105, 111, -22.5, -18.5, None, -17.5, None, -15.5, -20.5), (111, 113, -27, None, -21, None, -26, None, None), (113, 117.5, -20, -17.5, None, -15.5, -18.5, -14.5, -19.5), (117.5, 120, -22, -20.5, -20, -20, -22.5, -20, -22), (120, 123.9, -17, None, None, -14.5, -16.5, -15, -18), (123.9, 125.5, -20.5, None, None, -16.5, -20.5, -15, -20), (125.5, 131, -15.5, -25, None, -14.5, -15, -14.5, -19), (131, 134, -16.5, None, -25, -15.5, -16, -14.5, -17), (134, 142, -23.5, None, -26, None, -25.5, None, None), (144, 151, -26, None, -21, -25, -25.5, -25, -25), (151, 160.9, -32, None, -34, None, None, None, -31), (160.9, 165.05, -17, None, -29, -17, -15.5, -17.5, -20), (165.05, 169, None, None, -30, None, None, None, None)]
ST = ('str', 'ost', 'solo', 'brs', 'chr', 'prc', 'syn')
def balance(X):
    Y = {}
    for k, s in enumerate(ST):
        x = X[s]; g = np.zeros(len(TG) * 2); tt = np.zeros(len(TG) * 2); last = 0.
        for i, r in enumerate(TG):
            a, b, tg = r[0], r[1], r[2 + k]; seg = x[int(a * SR):int(b * SR)]; v = lufs(seg) if len(seg) > SR // 2 else -99; d = np.clip(tg - v, -20, 16) if tg is not None and v > -60 else last if tg is None else 0.; last = d; tt[2 * i], tt[2 * i + 1] = a + .03, b - .03; g[2 * i] = g[2 * i + 1] = d
        Y[s] = x * (10 ** (np.interp(T(N), tt, g) / 20))[:, None].astype(np.float32)
    return Y
# 落点前的“真空”：(时刻, 抽空时长, 抽空深度dB, 渐退时长, 渐退dB, 落点提升dB)
HITS = [(29., .11, -14, .9, -2.5, 1.5), (90., .17, -22, 1.6, -4., 2.2), (95.55, .08, -8, .3, -1.5, 1.), (96.73, .07, -7, .3, -1.5, 1.), (98.72, .07, -7, .3, -1.5, 1.), (100.54, .07, -7, .3, -1.5, 1.), (102.49, .09, -10, .4, -2., 1.6), (105., .12, -16, .5, -3., 1.6), (107., .05, -6, .2, -1., .8), (109., .05, -6, .2, -1., .8), (114.5, .06, -8, .25, -1.5, 1.), (116., .06, -8, .25, -1.5, 1.), (117.5, .06, -8, .2, -1., 0.), (120., .16, -20, 1.2, -4., 2.2), (125.5, .09, -10, .5, -2., 1.8), (128.5, .06, -7, .3, -1., 1.), (131.74, .0, 0, .5, -3., 1.6)]
def inhale():
    g = np.zeros(N, np.float32); t = T(N)
    for h, gap, dp, ld, l, up in HITS:
        i, j, k = int((h - gap - ld) * SR), int((h - gap) * SR), int((h - .004) * SR); g[i:j] += np.linspace(0, 1, j - i) ** 1.6 * l
        if k > j: e = np.clip(np.arange(k - j) / (.018 * SR), 0, 1); g[j:k] += l + (dp - l) * e * e * (3 - 2 * e)
        m = int(.55 * SR); g[k:k + m] += up * np.exp(-np.arange(m) / (.20 * SR))
    return 10 ** (g / 20)
def flame_gain():
    t = T(N) - 65; g = np.ones(N, np.float32); m = (t > 0) & (t < 7.5); q = t[m]
    for a, d in ((1.35, .62), (4.65, .80)): q = q; g[m] *= 1 - d * np.exp(-((t[m] - a) / .13) ** 2) - .35 * d * np.exp(-((t[m] - a - .32) / .07) ** 2)
    return g
def narration(d):
    dry, wet, rad = (np.zeros((N, 2), np.float32) for _ in range(3))
    for k, t in VO.items():
        w, sr = sf.read(f'{d}/{k}.wav', dtype='float32'); w = signal.resample_poly(w, SR // 1000, sr // 1000).astype(np.float32); w = filt(w, 75, 'high'); v = lufs(np.stack([w, w], -1))
        if k == 'r1':                                                         # 地联的无线电：窄带、过载、断续
            w = w * 10 ** ((-21 - v) / 20); w = filt(filt(w, (420, 2900), 'band', 3) * 3.2, 5200); w = sat(w, 2.4) * .32; r = rng(5); g = np.interp(T(len(w)), np.linspace(0, len(w) / SR, 60), np.clip(r.normal(.9, .22, 60), .35, 1.1)); place(rad, w * g, t, 1.0, 0.); continue
        w = shelf(w, 170, 2.2); w = peak(w, 320, -1.6, 1.); w = peak(w, 3300, 1.8, .9); w = shelf(w, 9000, 1.5, True); s = np.stack([w, w], -1) * 10 ** ((-19 - v) / 20); hi = filt(s, 5600, 'high'); s = s - hi + comp(hi, -38, 3.5, .001, .05); s = comp(s, -22, 2.6, .010, .16); s = s * 10 ** (((-16.5 if k in ('m1', 'm2', 'm3', 'm4', 'e3') else -18.5) - lufs(s)) / 20); place(dry, fade(s, .01, .03), t); place(wet, fade(s, .01, .03), t)
    room, hall = ir(.45, .004, .9, 31, .7), ir(3.6, .055, .45, 32); return dry, conv(filt(wet, 160, 'high'), room) * .10 + conv(filt(filt(wet, 240, 'high'), 5200), hall) * .13, rad
def master(x, target=-14.):
    x = filt(x, 24, 'high'); lo = filt(x, 110, 'low'); mono = lo.mean(1, keepdims=True); x = x - lo + mono * .8 + lo * .2          # 低频收中
    x = comp(x, -13, 1.5, .040, .28, 10); g = target - lufs(x)
    for _ in range(4): y = limiter(x * 10 ** (g / 20), -1.3); g += target - lufs(y)
    return y, g
def main(src, vd, out):
    os.makedirs(out, exist_ok=True); L = lambda k: np.load(f'{src}/{k}.npy').astype(np.float32); M = balance({k: L(k) for k in ST}); fg = flame_gain()[:, None]
    M['str'] *= fg; M['solo'] *= fg; music = sum(M.values()); sfx = L('amb') + L('fx') + L('lfe') * .85 + L('fxw') * .9
    cut = np.ones(N, np.float32); q = T(N); cut[(q >= 43.96)] *= np.interp(q[q >= 43.96], [43.96, 44.0, 44.8, 46.5], [1, .22, .30, 1.]); cut[(q >= 141.97) & (q < 144.5)] = 0; cut[(q >= 164.995) & (q < 165.6)] = 0; k = int(.018 * SR)
    for a in (141.97, 164.995): i = int(a * SR); cut[i - k:i] *= np.linspace(1, 0, k)
    ih = inhale(); music *= (cut * ih)[:, None]; sfx *= ih[:, None]; sfx *= np.where((q >= 141.97) & (q < 144.5) | (q >= 164.995) & (q < 165.15), 0, 1)[:, None].astype(np.float32)
    dry, wet, rad = narration(vd); e = np.maximum.reduceat(np.abs(filt(dry[:, 0] + rad[:, 0] * .8, 900)), np.arange(0, N, 480)); y = np.zeros_like(e); v = 0.
    for i, z in enumerate(e): v = max(z, v * .985) if z > v else v * .985 + z * .015; y[i] = v
    y = np.convolve(np.minimum(y / .05, 1.), np.hanning(17) / np.hanning(17).sum(), 'same'); d = np.interp(np.arange(N), np.arange(len(y)) * 480 + 240, y).astype(np.float32)
    lv = np.interp(T(N), *lufs(music + sfx, True)); need = np.clip(lv + 28.5, 0, 13.); dm = 10 ** (-(d * need) / 20); ds = 10 ** (-(d * need * .7) / 20)     # 只在背景真的压过人声时才让路
    vox = dry + wet; bed = music * dm[:, None] + sfx * ds[:, None]; full = bed + vox + rad
    mix, g = master(full); me, _ = master(music + sfx, -14.5); sf.write(f'{out}/mix.wav', mix, SR, subtype='PCM_24'); sf.write(f'{out}/mix_no_vo.wav', me, SR, subtype='PCM_24'); np.save(f'{out}/vox.npy', (vox + rad).astype(np.float16)); np.save(f'{out}/bed.npy', bed.astype(np.float16))
    t, l = lufs(mix, True); print('母带 LUFS', round(lufs(mix), 2), '峰值 dBTP', round(20 * np.log10(np.abs(signal.resample_poly(mix, 4, 1, axis=0)).max()), 2), '推子', round(g, 1)); print('分段(4s 最大瞬时):', ' '.join(f'{int(a)}:{l[(t >= a) & (t < a + 4)].max():.0f}' for a in range(0, 169, 4)))
    tb, lb = lufs(bed, True); tv, lw = lufs(vox + rad, True); print('人声-背景 dB:', ' '.join(f"{k}:{np.percentile(lw[(tv >= a) & (tv < a + 3.6) & (lw > -34)] , 60) - np.percentile(lb[(tb >= a) & (tb < a + 1.6)], 60):+.0f}" for k, a in VO.items())); print('左右相关', round(float(np.corrcoef(mix[::7].T)[0, 1]), 2), '静默段 dB', round(20 * np.log10(np.abs(mix[int(142.2 * SR):int(144.4 * SR)]).max() + 1e-9), 1))
if __name__ == '__main__': main(*sys.argv[1:4])
