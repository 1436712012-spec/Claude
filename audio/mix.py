"""混音与母带：分轨 → 母线 → 切断点 → 混响 → 逐镜头推子 → 压缩与限幅。python3 mix.py [out.wav]，并打印每个镜头的响度。"""
import hashlib, json, os, sys, time
from concurrent.futures import ProcessPoolExecutor
from scipy import ndimage
from dsp import *
import sfx, stems, score as S
ROOT = os.path.join(sfx.HERE, '..', 'out'); BUSD = os.path.join(ROOT, 'bus')
LS, HS = (lambda f, g: ('ls', f, .8, g)), (lambda f, g: ('hs', f, .8, g)); PK = lambda f, g, q=1.: ('pk', f, q, g); HP = lambda f: ('hp', f, .7); LP = lambda f: ('lp', f, .7)
STR = [HP(38), PK(260, -2), HS(6500, 2.5)]; OST = [HP(70), PK(320, -2), PK(1900, 4, .9), HS(6000, 3)]
STEM = {  # 声部: (增益, 厅堂, 天空, 均衡)
    'v1': (3, -9, -16, STR), 'v2': (2, -9, -16, STR), 'va': (1.5, -9, -17, STR), 'vc': (1, -11, -20, [HP(34), PK(240, -2), PK(1200, 1.5)]), 'cb': (3, -15, None, [HP(28), PK(70, 2.5), PK(250, -2)]),
    't1': (2, -8, -12, [HP(200), HS(5000, 2)]), 't2': (3, -8, -14, [HP(150)]), 't3': (4, -12, -18, [HP(30), PK(60, 2)]),
    'hn': (1.5, -8, -14, [HP(60), PK(330, -2), PK(1300, 2.5, .8)]), 'tb': (-5.5, -10, -18, [HP(40), PK(300, -2.5), PK(2300, 3, .8)]), 'tu': (0, -12, None, [HP(30), PK(220, -2)]), 'tp': (0, -9, -14, [HP(140), PK(2800, 1.5), HS(9000, -1)]), 'b2': (-2, -9, -16, [HP(80), PK(350, -2.5)]),
    'ch': (1.5, -7, -10, [HP(150), PK(320, -3), PK(2700, 2.5, .8), HS(8000, 2)]), 'oo': (3, -6, -7, [HP(160), PK(350, -2)]),
    'sh': (6, -8, -6, [HP(110), PK(420, -1.5), HS(4500, 1.5)]), 'sc': (7, -8, -8, [HP(60), PK(300, -2), PK(1500, 1.5)]), 'sv': (8, -8, -7, [HP(180), HS(5000, 1.5)]),
    'pn': (6, -7, -8, [HP(45), HS(4200, -4), PK(250, 1)]), 'hp': (3, -7, -9, [HP(80), HS(6000, 1)]), 'ce': (5, -7, -7, [HP(200)]), 'gl': (6, -7, -6, []), 'bell': (4, -7, -6, []), 'bg': (6, -8, -7, [HP(200)]),
    'o1': (9, -14, None, OST), 'o2': (9, -13, None, OST), 'o3': (8, -12, -20, OST), 'o4': (10, -18, None, [HP(34), PK(90, 1.5), PK(1200, 4, .9)]),
    'tm': (1, -10, -16, [HP(34), PK(210, -2), PK(1900, 2)]), 'tk': (3.5, -10, -15, [HP(32), PK(64, 3), PK(330, -3.5), PK(3400, 4, .8)]), 'oc': (3, -10, -14, [HP(240), HS(9000, 1)]), 'sn': (6, -10, -17, [HP(140), PK(420, -2), PK(4800, 2.5)])}
BUS = {'str': 'v1 v2 va vc cb', 'trm': 't1 t2 t3', 'brs': 'hn tb tu tp b2', 'cho': 'ch oo', 'sol': 'sh sc sv pn hp ce gl bell bg', 'ost': 'o1 o2 o3 o4', 'prc': 'tm tk oc sn'}
SFX = dict(city=0, lighthouse=0, answers=0, thrust=0, air=0, details=0, dread=0, match=0, anchor=0, charge=0, dawn=0, metal=0, synth=0)
CUT = [(43.215, .035, .0), (72.917, .030, .0), (83.952, .035, .0)]                                  # 混响尾巴在这里一起掐断
GATE = [(43.215, 45.90), (72.917, 73.325), (83.952, 84.90)]                                          # 音乐在两点之间静默
BAL = {}   # 母线自动化：{母线: [(秒, dB)...]}
SEG, HARD = [], ()  # 响度曲线
exec(open(os.path.join(sfx.HERE, 'faders.py'), encoding='utf8').read()) if os.path.exists(os.path.join(sfx.HERE, 'faders.py')) else None

def freeze(b):  # 一条母线连同它的混响冻结成一轨；内容不变就不重算
    src = [(k, STEM[k], stems.path(k)) for k in BUS[b].split()] + GATE if b in BUS else [os.stat(os.path.join(sfx.OUT, b + '.npy')).st_mtime_ns]
    f = os.path.join(BUSD, b + '-' + hashlib.md5(repr((src, CUT, N)).encode()).hexdigest()[:10] + '.npy')
    if os.path.exists(f): return f
    [os.remove(os.path.join(BUSD, o)) for o in os.listdir(BUSD) if o.startswith(b + '-')]
    if b in BUS:
        o = np.zeros((3, N, 2), np.float32)
        for k in BUS[b].split():
            g, h, s, e = STEM[k]; x = stems.load(k)[:N]; x = (eq(x, *e) if e else x) * db(g); o[0] += x; o[1] += x * db(h) if h is not None else 0; o[2] += x * db(s) if s is not None else 0
        for a, z in GATE: i, j = int(a * SR), int(z * SR); o[:, i:j] *= np.exp(-np.arange(j - i) / SR / .018).astype(np.float32)[None, :, None]
        d, r = o[0], eq(wet(o[1], HALL) + wet(o[2], SKY), HP(130), PK(300, -2))
    else: o = np.load(os.path.join(sfx.OUT, b + '.npy')); d, r = o[0], eq(wet(o[1], HALL) + wet(o[2], SKY), HP(60))
    np.save(f, d + r); return f
line = lambda p: db(np.interp(np.arange(N) / SR, [a for a, _ in p], [b for _, b in p])).astype(np.float32)
def wet(x, h):  # 分段卷积：切断点之前的尾巴不许越界
    o = np.zeros((N, 2), np.float32); E = [0] + [int(c[0] * SR) for c in CUT] + [N]
    for i in range(len(E) - 1):
        y = signal.fftconvolve(x[E[i]:E[i + 1]], h, axes=0)[:N - E[i]].astype(np.float32)
        if i < len(CUT): m = E[i + 1] - E[i]; tail = len(y) - m; _, f, q = CUT[i]; y[m:] *= (q + (1 - q) * np.exp(-np.arange(tail) / SR / f)).astype(np.float32)[:, None] if tail > 0 else 1
        o[E[i]:E[i] + len(y)] += y
    return o
KW = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585], [1, -2, 1, 1, -1.99004745483398, .99007225036621]])
def kpow(x): y = signal.sosfilt(KW, x, axis=0); return np.concatenate([[0], np.cumsum((y ** 2).sum(1))])
lufs = lambda c, a, b: -.691 + 10 * np.log10(max((c[min(int(b * SR), len(c) - 1)] - c[int(a * SR)]) / max(1, int(b * SR) - int(a * SR)), 1e-9))
def integrated(c): L = np.array([lufs(c, t, t + .4) for t in np.arange(0, DUR - .4, .1)]); L = L[L > -70]; p = 10 ** (L / 10); g = 10 * np.log10(p.mean()) - 10; return 10 * np.log10(p[L > g].mean())
def truepeak(x): return 20 * np.log10(np.abs(signal.resample_poly(x, 4, 1, axis=0)).max() + 1e-9)
def limit(x, ceil=-1.3, look=.0035, rel=.10):
    p = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1)[:len(x) * 4].reshape(-1, 4).max(1); g = np.minimum(1, db(ceil) / np.maximum(p, 1e-9)); L = int(look * SR); B = 32; m = len(g) // B; b = ndimage.minimum_filter1d(g, 2 * L + 1)[:m * B].reshape(m, B).min(1); k = np.exp(-B / SR / rel); c = 1.
    for i, v in enumerate(b): c = v if v < c else v + (c - v) * k; b[i] = c
    e = np.concatenate([np.repeat(b, B), np.full(len(g) - m * B, b[-1])]); e = ndimage.uniform_filter1d(ndimage.minimum_filter1d(e, L), L); return x * e[:, None].astype(np.float32), e
def fader(G):
    P = []
    for (a, b, _), g in zip(SEG, G): P += [(a if a in HARD else a + min(.12, (b - a) / 4), g), (b - min(.12, (b - a) / 4), g)]
    for h in HARD: q = [g for (a, b, _), g in zip(SEG, G) if b <= h + .02][-1]; P.append((h - .03, q))
    return line(sorted(P))
def master(x, info=None):
    lo = flt(x, 'lp', 110); x = x + (np.repeat(lo.mean(1, keepdims=True), 2, 1) - lo); x = eq(x, HP(27), LS(44, -4), PK(88, 1.4, .9), PK(280, -1.6, .8), PK(3000, .8, .8), HS(8000, 3))  # 低频归中，整体修色
    h = flt(x, 'hp', 3000, n=2); x = x + flt(np.abs(h), 'hp', 6800, n=2) * .55 + flt(np.tanh(h * 5) / 5, 'hp', 6800, n=2) * .30   # 谐波激励：给高频补一口空气
    L, H = flt(x, 'lp', 140, n=2), flt(x, 'hp', 2800, n=2); x = comp(L, -16, 2.6, .012, .13, 1.5) + comp(x - L - H, -15, 1.7, .025, .20, .5) + comp(H, -24, 1.5, .006, .09, 1.0)  # 三段压缩
    y = np.abs(x); a = db(-4); z = np.where(y > a, np.sign(x) * (a + (1.12 - a) * np.tanh((y - a) / (1.12 - a))), x).astype(np.float32)
    if info is not None: info.append(z - x); info.append(x)
    return limit(z)
def main(out):
    t0 = time.time(); os.makedirs(BUSD, exist_ok=True); stems.ensure(); names = list(BUS) + list(SFX); V = '-v' in sys.argv
    with ProcessPoolExecutor(4) as ex: F = dict(zip(names, ex.map(freeze, names)))
    print('冻结', round(time.time() - t0, 1), 's', flush=True); mus, fx, part = np.zeros((N, 2), np.float32), np.zeros((N, 2), np.float32), {}
    for b, f in F.items():
        x = np.load(f) * (line(BAL[b])[:, None] if b in BAL else 1) * np.float32(db(SFX.get(b, 0)))
        if b in BUS: mus += x
        else: fx += x
        if V: part[b] = kpow(x)
    duck = follow(flt(fx, 'lp', 160), .004, .16); mus *= db(-np.clip((20 * np.log10(duck + 1e-6) + 13) * .45, 0, 4.0)).astype(np.float32)[:, None]  # 重击给音乐让出一口气
    raw = mus + fx; C0 = kpow(raw); G = np.array([np.clip(z - lufs(C0, a, b), -26, 9) for a, b, z in SEG])
    for k in range(3):  # 推子求解：先按原始响度估一遍，再按母带之后的实际响度修正
        ride = fader(G); inf = []; x, e = master(raw * ride[:, None], inf); C = kpow(x); err = np.array([z - lufs(C, a, b) for a, b, z in SEG])
        if k == 2 or np.abs(err).max() < .5: break
        G = np.clip(G + err * .9, -26, 12)
    x[-int(.25 * SR):] *= np.linspace(1, 0, int(.25 * SR), dtype=np.float32)[:, None]; writewav(out, x); np.save(os.path.join(ROOT, 'ride.npy'), G); CM, CX = kpow(mus * ride[:, None]), kpow(fx * ride[:, None])
    print(f'综合响度 {integrated(C):.1f} LUFS  真峰值 {truepeak(x):.2f} dBTP  最大压限 {20 * np.log10(e.min()):.1f} dB  用时 {time.time() - t0:.0f}s\n   起     止    目标   实际   推子 | 音乐   音效   峰值  压限  削波误差  手机')
    phone = kpow(flt(x, 'hp', 220, n=2))
    for (a, b, z), g in zip(SEG, G): i, j = int(a * SR), int(b * SR); print(f'{a:6.2f} {b:6.2f} {z:6.1f} {lufs(C, a, b):6.1f} {g:6.1f} | {lufs(CM, a, b):5.1f} {lufs(CX, a, b):6.1f} {20 * np.log10(np.abs(x[i:j]).max() + 1e-9):6.1f} {20 * np.log10(e[i:j].min()):5.1f} {10 * np.log10(((inf[0][i:j] ** 2).mean() + 1e-12) / ((inf[1][i:j] ** 2).mean() + 1e-12)):7.0f} {lufs(phone, a, b) - lufs(C, a, b):6.1f} ', ' '.join(f'{q}{lufs(c, a, b):.0f}' for q, c in part.items() if lufs(c, a, b) > lufs(C0, a, b) - 18) if V else '')
if __name__ == '__main__': main(next((a for a in sys.argv[1:] if a.endswith('.wav')), os.path.join(ROOT, 'mix.wav')))
