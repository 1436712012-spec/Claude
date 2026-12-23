"""混音与母带。python3 mix.py → out/war/mix.wav，并打印每段的响度、音乐与音效的比例、压限量与手机外放的损失。"""
import json, time
from concurrent.futures import ProcessPoolExecutor
from scipy import ndimage
from band import *
import stems, fx
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'out', 'war'); BUSD = os.path.join(ROOT, 'bus'); os.makedirs(BUSD, exist_ok=True)
LS, HS, PK, HP, LP = (lambda f, g: ('ls', f, .8, g)), (lambda f, g: ('hs', f, .8, g)), (lambda f, g, q=1.: ('pk', f, q, g)), (lambda f: ('hp', f, .7)), (lambda f: ('lp', f, .7))
STR, OST = [HP(90), PK(260, -2), HS(6500, 2.5)], [HP(110), PK(320, -2), PK(1900, 4, .9), HS(6000, 3)]
STEM = {  # 声部: (增益, 厅堂, 天空, 均衡)
    'v1': (4, -9, -16, STR), 'v2': (3, -9, -16, STR), 'va': (1, -9, -17, STR), 'vc': (0, -12, -20, [HP(48), PK(240, -2), PK(1200, 1.5)]), 'cb': (0, -16, None, [HP(34), PK(250, -2)]), 't2': (3, -8, -14, [HP(150)]),
    'hn': (3, -8, -14, [HP(90), PK(330, -2), PK(1300, 2.5, .8)]), 'tb': (-2, -10, -18, [HP(60), PK(300, -2.5), PK(2300, 3, .8)]), 'tu': (0, -13, None, [HP(38), PK(220, -2)]), 'tp': (2, -9, -14, [HP(140), PK(2800, 1.5)]),
    'ch': (3.5, -7, -10, [HP(170), PK(320, -3), PK(2700, 2.5, .8), HS(8000, 2)]), 'oo': (3, -6, -7, [HP(160), PK(350, -2)]), 'sc': (7, -8, -8, [HP(60), PK(300, -2), PK(1500, 1.5)]), 'pn': (6, -7, -8, [HP(45), HS(4200, -3)]), 'gl': (6, -7, -6, []),
    'o1': (8, -14, None, OST), 'o2': (8, -13, None, OST), 'o3': (7.5, -12, -20, OST), 'tm': (0, -10, -16, [HP(38), PK(210, -2), PK(1900, 2)]), 'tk': (2.5, -10, -15, [HP(36), PK(330, -3.5), PK(3400, 4, .8)]), 'oc': (2, -10, -14, [HP(300)]), 'sn': (5, -10, -17, [HP(150), PK(420, -2), PK(4800, 2.5)]),
    'gtr': (-1.5, -20, None, [HP(82), PK(240, -1.5)]), 'bass': (1, None, None, [HP(32)]), 'lead': (0, -12, -16, [HP(180)]), 'pluck': (3, -9, -12, [HP(200)])}
BUS = {'str': 'v1 v2 va vc cb t2 sc pn gl', 'brs': 'hn tb tu tp', 'cho': 'ch oo', 'ost': 'o1 o2 o3', 'prc': 'tm tk oc sn', 'gtr': 'gtr', 'bass': 'bass', 'syn': 'lead pluck', 'kick': '', 'snare': '', 'cym': '', 'chip': '', 'crt': ''}
GAIN = dict(str=0, brs=-1, cho=0, ost=0, prc=-1, gtr=-2, bass=-3, syn=-3, kick=-4, snare=-5, cym=-8, chip=-6, crt=-6); FX = {k: 0 for k in fx.G}; BAL = {}
CUT = [((1160 + 39) / 24, .02), ((1400 + 156) / 24, .02)]   # 白场结束、网吧收尾：混响尾巴一起掐断
SEG = []
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'faders.py'), encoding='utf8').read())
line = lambda p: db(np.interp(np.arange(N) / SR, [a for a, _ in p], [b for _, b in p])).astype(np.float32)
def wet(x, h):  # 分段卷积：切断点之前的尾巴不许越界
    o = np.zeros((N, 2), np.float32); E = [0] + [int(c * SR) for c, _ in CUT] + [N]
    for i in range(len(E) - 1):
        y = signal.fftconvolve(x[E[i]:E[i + 1]], h, axes=0)[:N - E[i]].astype(np.float32)
        if i < len(CUT): m = E[i + 1] - E[i]; q = len(y) - m; q > 0 and np.multiply(y[m:], np.exp(-np.arange(q) / SR / CUT[i][1]).astype(np.float32)[:, None], out=y[m:])
        o[E[i]:E[i] + len(y)] += y
    return o
def freeze(b):
    import hashlib
    if b in fx.G: src = os.stat(os.path.join(fx.OUT, b + '.npy')).st_mtime_ns
    else: src = [(k, STEM[k], stems.path(k)) for k in BUS[b].split()] or stems.path(dict(chip='chip', crt='crt').get(b, 'drum'))
    f = os.path.join(BUSD, b + '-' + hashlib.md5(repr((src, CUT)).encode()).hexdigest()[:10] + '.npy')
    if os.path.exists(f): return f
    [os.remove(os.path.join(BUSD, o)) for o in os.listdir(BUSD) if o.startswith(b + '-')]; z = np.zeros((3, N, 2), np.float32)
    if b in fx.G: z = np.load(os.path.join(fx.OUT, b + '.npy')); r = eq(wet(z[1], HALL) + wet(z[2], SKY), HP(70))
    elif b in ('kick', 'snare', 'cym'): x = np.load(stems.path('drum'))[b[0]]; z[0] = x; r = 0 if b == 'kick' else eq(wet(x * db(-14 if b == 'snare' else -16), HALL), HP(200)) + eq(wet(x * db(-6 if b == 'snare' else -20), ROOM), HP(160))
    elif b == 'chip': x = np.load(stems.path('chip')); x = eq(x, HP(120), PK(1800, 2)); z[0] = pan(x, 0); z[0] = z[0] * line([(0, 0), (2.7, 0), (2.75, 0), (3.1, -30)])[:, None] if False else z[0]; r = eq(wet(z[0] * db(-22), HALL), HP(300))
    elif b == 'crt': x = np.load(stems.path('crt')); x = eq(np.tanh(x * 1.6), HP(330), ('hp', 330, .8), PK(1500, 5, 1.1), PK(3200, 3, 1.5), LP(5200)); z[0] = pan(x, -.08); r = wet(z[0] * db(-9), ROOM)
    else:
        for k in BUS[b].split(): g, h, s, e = STEM[k]; x = np.load(stems.path(k))[:N]; x = (eq(x, *e) if e else x) * db(g); z[0] += x; z[1] += x * db(h) if h is not None else 0; z[2] += x * db(s) if s is not None else 0
        r = eq(wet(z[1], HALL) + wet(z[2], SKY), HP(140), PK(300, -2))
    np.save(f, (z[0] + r).astype(np.float32)); return f
KW = np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585], [1, -2, 1, 1, -1.99004745483398, .99007225036621]])
def kpow(x): y = signal.sosfilt(KW, x, axis=0); return np.concatenate([[0], np.cumsum((y ** 2).sum(1))])
lufs = lambda c, a, b: -.691 + 10 * np.log10(max((c[min(int(b * SR), len(c) - 1)] - c[int(a * SR)]) / max(1, int(b * SR) - int(a * SR)), 1e-9))
def integrated(c): L = np.array([lufs(c, t, t + .4) for t in np.arange(0, DUR - .4, .1)]); L = L[L > -70]; p = 10 ** (L / 10); g = 10 * np.log10(p.mean()) - 10; return 10 * np.log10(p[L > g].mean())
def truepeak(x): return 20 * np.log10(np.abs(signal.resample_poly(x, 4, 1, axis=0)).max() + 1e-9)
def limit(x, ceil=-1.4, look=.0035, rel=.09):
    p = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1)[:len(x) * 4].reshape(-1, 4).max(1); g = np.minimum(1, db(ceil) / np.maximum(p, 1e-9)); L = int(look * SR); B = 32; m = len(g) // B; b = ndimage.minimum_filter1d(g, 2 * L + 1)[:m * B].reshape(m, B).min(1); k = np.exp(-B / SR / rel); c = 1.
    for i, v in enumerate(b): c = v if v < c else v + (c - v) * k; b[i] = c
    e = np.concatenate([np.repeat(b, B), np.full(len(g) - m * B, b[-1])]); e = ndimage.uniform_filter1d(ndimage.minimum_filter1d(e, L), L); return x * e[:, None].astype(np.float32), e
def fader(G): P = []; [P.extend([(a + min(.06, (b - a) / 4), g), (b - min(.06, (b - a) / 4), g)]) for (a, b, _), g in zip(SEG, G)]; return line(sorted(P))
def master(x, info=None):
    lo = flt(x, 'lp', 110); x = x + (np.repeat(lo.mean(1, keepdims=True), 2, 1) - lo); x = eq(x, HP(30), LS(52, -4), PK(95, 1.5, .9), PK(280, -1.6, .8), PK(3000, .8, .8), HS(8500, 2.5))
    L, H = flt(x, 'lp', 140, n=2), flt(x, 'hp', 2800, n=2); x = comp(L, -16, 2.6, .012, .13, 1.0) + comp(x - L - H, -15, 1.8, .025, .20, .8) + comp(H, -24, 1.5, .006, .09, 1.2); y = np.abs(x); a = db(-4); z = np.where(y > a, np.sign(x) * (a + (1.12 - a) * np.tanh((y - a) / (1.12 - a))), x).astype(np.float32)
    if info is not None: info += [z - x, x]
    return limit(z)
def main(out):
    t0 = time.time(); stems.ensure(); names = list(BUS) + list(fx.G)
    with ProcessPoolExecutor(4) as ex: F = dict(zip(names, ex.map(freeze, names)))
    X = {b: np.load(f) * np.float32(db(GAIN.get(b, 0) + FX.get(b, 0))) * (line(BAL[b])[:, None] if b in BAL else 1) for b, f in F.items()}
    k = follow(X['kick'], .002, .10); X['bass'] *= db(-np.clip((20 * np.log10(k + 1e-6) + 20) * .5, 0, 6)).astype(np.float32)[:, None]; X['gtr'] *= db(-np.clip((20 * np.log10(k + 1e-6) + 20) * .2, 0, 2)).astype(np.float32)[:, None]  # 低鼓让贝斯退半步
    mus, sf = sum(X[b] for b in BUS), sum(X[b] for b in fx.G); d = follow(sf, .004, .18); mus = mus * db(-np.clip((20 * np.log10(d + 1e-6) + 14) * .48, 0, 5.0)).astype(np.float32)[:, None]
    raw = mus + sf; C0 = kpow(raw); G = np.array([np.clip(z - lufs(C0, a, b), -26, 14) for a, b, z in SEG])
    for i in range(3):
        ride = fader(G); inf = []; x, e = master(raw * ride[:, None], inf); C = kpow(x); err = np.array([z - lufs(C, a, b) for a, b, z in SEG])
        if i == 2 or np.abs(err).max() < .4: break
        G = np.clip(G + err * .9, -26, 16)
    x[-int(.2 * SR):] *= np.linspace(1, 0, int(.2 * SR), dtype=np.float32)[:, None]; writewav(out, x); CM, CX = kpow(mus * ride[:, None]), kpow(sf * ride[:, None]); part = {b: kpow(v) for b, v in X.items()} if '-v' in sys.argv else {}
    if '-d' in sys.argv: np.save(os.path.join(ROOT, 'mus.npy'), mus * ride[:, None]); np.save(os.path.join(ROOT, 'sf.npy'), sf * ride[:, None])
    print(f'综合响度 {integrated(C):.1f} LUFS  真峰值 {truepeak(x):.2f} dBTP  最大压限 {20 * np.log10(e.min()):.1f} dB  单声道损失 {lufs(kpow(np.repeat(x.mean(1, keepdims=True), 2, 1)), 0, DUR) - lufs(C, 0, DUR):.1f} dB  用时 {time.time() - t0:.0f}s\n  起帧  止帧   目标   实际   推子 |  音乐   音效   峰值   压限  削波  手机'); ph = kpow(flt(x, 'hp', 220, n=2))
    for (a, b, z), g in zip(SEG, G): i, j = int(a * SR), int(b * SR); print(f'{a * 24:6.0f}{b * 24:6.0f}{z:7.1f}{lufs(C, a, b):7.1f}{g:7.1f} |{lufs(CM, a, b):6.1f}{lufs(CX, a, b):7.1f}{20 * np.log10(np.abs(x[i:j]).max() + 1e-9):7.1f}{20 * np.log10(e[i:j].min()):7.1f}{10 * np.log10(((inf[0][i:j] ** 2).mean() + 1e-12) / ((inf[1][i:j] ** 2).mean() + 1e-12)):6.0f}{lufs(ph, a, b) - lufs(C, a, b):6.1f} ', ' '.join(f'{q}{lufs(c, a, b):.0f}' for q, c in sorted(part.items(), key=lambda q: -lufs(q[1], a, b)) if lufs(c, a, b) > lufs(C0, a, b) - 17))
if __name__ == '__main__': main(next((a for a in sys.argv[1:] if a.endswith('.wav')), os.path.join(ROOT, 'mix.wav')))
