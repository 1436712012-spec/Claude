"""The mixing desk both films share: rooms, the voice, ducking, master, report. A film hands over its own settings with run(): see mix.py and short/mix.py."""
import sys, glob, time
from orch import *
from scipy.ndimage import uniform_filter1d
ROOM = dict(pno=(.20, dict(rt=2.3, pre=.025, bright=.45, early=.4)), str=(.34, dict(rt=2.9, pre=.03, bright=.40, early=.5, size=1.3)), plk=(.24, dict(rt=2.2, pre=.02, bright=.6, early=.5)),
            pad=(.25, dict(rt=3.4, pre=.02, bright=.4)), drm=(.22, dict(rt=2.6, pre=.02, bright=.3, early=.8, size=1.4)), fx=(.07, dict(rt=1.4, pre=.01, bright=.5, early=.6)), amb=(0, {}))
# what a film sets: its length, lines that share the stage with the tune, rooms of single buses, cuts of the rooms, holes (nothing at all sounds there but the narrator), dB per section, dB per line, how firmly clauses are ridden to one level, how much of the narrator's own difference between sentences stays, colour of the voice
DUR = N = None; SOFT = {}; OVER = {}; CUT = []; HOLE = []; TRIM = {}; VOX = {}; RIDE = (.75, -3, 5); KEEP = 0.; TONE = dict(low=70, warm=1.8, mud=-1.8, near=1.6, comp=((-24, 2.0, .012, .16), (-16, 2.6, .003, .08)))
def secs(): return sorted(os.path.basename(f)[:-5] for f in glob.glob(AUD + '/*.json') if os.path.basename(f) not in ('calibration.json', 'trim.json'))
def rooms(names):
    for n in names:
        t0, t1 = json.load(open(f'{AUD}/{n}.json')); tail = 6.0; L = n_(min(DUR, t1 + tail) - t0); cuts = [(t, f) for t, who, f in CUT if n in who.split()]
        for k in ROOM:
            fn = f'{AUD}/{n}.{k}.npy'
            if not os.path.exists(fn): continue
            x = np.load(fn); mix, r = OVER.get(f'{n}.{k}', ROOM[k]); out = np.zeros((L, 2), f32); edges = [t0] + [t for t, _ in cuts] + [1e9]
            for i in range(len(edges) - 1):
                a, b = n_(edges[i] - t0), min(len(x), n_(min(edges[i + 1], t1 + 1) - t0))
                if b <= a or np.abs(x[a:b]).max() < 1e-6: continue
                y = x[a:b].copy()
                y = wet(y, mix, **r) if mix else y; m = min(len(y), L - a); y = y[:m]
                if edges[i + 1] < 1e8:
                    c = n_(edges[i + 1] - t0) - a; f = n_(cuts[i][1]); g = np.ones(m, f32)
                    if c < m: g[c:] = 0; w = min(f, c); g[c - w:c] = np.cos(np.linspace(0, np.pi / 2, w)) ** 2
                    y = y * g[:, None]
                out[a:a + m] += y
            for a, b, who in HOLE:
                if n in who.split(): i, j, f = n_(a - t0), n_(b - t0), n_(.006); out[i - f:i] *= np.linspace(1, 0, f, dtype=f32)[:, None]; out[i:j] = 0; out[j:j + f] *= np.linspace(0, 1, f, dtype=f32)[:, None]
            np.save(f'{AUD}/room/{n}.{k}.npy', out)
def voice():
    """voice chain: warmth, presence, de-esser, two gentle compressors, rebuilt air above 11 kHz, a small room"""
    V_ = np.zeros(N, f32); own = {k: lufs(soxr.resample(*[q(f'{S}/vo/{k}.wav') for q in (lambda f: sf.read(f, dtype='float32')[0], lambda f: sf.info(f).samplerate)], SR).astype(f32)) for k in T['vo']} if KEEP else {}; mid = float(np.median(list(own.values()))) if own else 0.
    for k, t in T['vo'].items():
        x, r = sf.read(f'{S}/vo/{k}.wav', dtype='float32'); x = soxr.resample(x, r, SR, 'VHQ').astype(f32); x = hp(x, TONE['low'], 2); x = peak(x, 170, TONE['warm'], .8); x = peak(x, 380, TONE['mud'], .9); x = peak(x, 3100, TONE['near'], .7)
        s_ = bp(x, 5200, 10000); full = follow(x, .004, .06); e = follow(s_, .001, .03); r_ = 20 * np.log10((e + 1e-5) / (full + 1e-4)); cut = db(-np.clip((r_ + 11) * .7, 0, 6)).astype(f32); cut = uniform_filter1d(cut, n_(.004)); x = x - s_ * (1 - cut)
        for q in TONE['comp']: x = compress(x, *q)
        h = bp(x, 4200, 10800); a = hp(np.abs(h) * 2 - h * h * 6, 11200, 4); a = lp(a, 16500, 2); x = x + a * f32(min(1.2, TONE.get('air', .30) * np.std(bp(x, 8000, 11000)) / (np.std(a) + 1e-9)))
        x = loud(x, -17.5); L = [lufs(x[n_(c['t0']):n_(c['t1'])]) for c in VO[k]['clauses']]; p = []       # ride every clause towards the same level
        for c, l in zip(VO[k]['clauses'], L): q = float(np.clip((-17.2 - l) * RIDE[0], RIDE[1], RIDE[2])); p += [(c['t0'] - .03, q), (c['t1'] + .02, q)]
        p = np.array(p); x = x * db(np.interp(np.arange(len(x)) / SR, np.maximum.accumulate(p[:, 0]), p[:, 1])).astype(f32); x = limit(np.stack([x, x], 1), -5.5)[:, 0]; x = loud(x, -17.5 + VOX.get(k, 0) + float(np.clip(KEEP * (own.get(k, mid) - mid), -3, 3))); i = n_(t); m = min(len(x), N - i); V_[i:i + m] += x[:m]
    return V_
def split3(x, lo=170, hi=6500):
    a = signal.sosfiltfilt(sos('low', lo, 1), x, axis=0).astype(f32); c = signal.sosfiltfilt(sos('high', hi, 1), x, axis=0).astype(f32); return a, x - a - c, c
def total(kind):
    y = np.zeros((N, 2), f32)
    for n in secs():
        if n.startswith('snd_') != (kind != 'music'): continue
        t0, _ = json.load(open(f'{AUD}/{n}.json'))
        for k in (('pno', 'str', 'plk', 'pad', 'drm') if kind == 'music' else (kind,)):
            fn = f'{AUD}/room/{n}.{k}.npy'
            if os.path.exists(fn): x = np.load(fn, mmap_mode='r'); a = n_(t0); b = max(0, -a); a = max(0, a); m = min(len(x) - b, N - a); y[a:a + m] += x[b:b + m] * f32(db(TRIM.get(n, 0) + TRIM.get(f'{n}.{k}', 0)))
    return y
GAIN = dict(music=2.0, fx=0., amb=0.)
DUCK = dict(music=(8.0, 3.0), fx=(4.0, 1.5), amb=(6.0, 2.5)); CLEAR = 10.  # dB the voice must stand above everything else
def final():
    from concurrent.futures import ThreadPoolExecutor as Pool
    with Pool(4) as p: fv = p.submit(voice); K3 = {k: p.submit(total, k) for k in DUCK}; v = fv.result(); K3 = {k: f.result() for k, f in K3.items()}
    from scipy.ndimage import maximum_filter1d
    e = 20 * np.log10(follow(v, .02, .25) + 1e-5); g = np.clip((e + 44) / 18, 0, 1); d = 48; q = maximum_filter1d(g[::d], n_(.55) // d); q = uniform_filter1d(q, n_(.42) // d); g = np.interp(np.arange(N), np.arange(len(q)) * d, q).astype(f32); soft = np.ones(N, f32)      # hold through the short pauses, breathe out slowly
    for k, z in SOFT.items(): soft[n_(T['vo'][k]) - n_(.3):n_(T['vo'][k] + VO[k]['dur']) + n_(.2)] = z
    soft = uniform_filter1d(soft, n_(.3)); g = g * soft
    B3 = {k: split3(K3[k]) for k in DUCK}; band_ = lambda x: 20 * np.log10(np.std(x) + 1e-7); more = np.zeros(N, f32); md = {k: (B3[k][1] * db(-DUCK[k][0] * g + GAIN[k]).astype(f32)[:, None]) for k in DUCK}; low = bp(v, 300, 4500)
    for k, t in T['vo'].items():                                          # every clause: is it understood? if not, the world steps back
        last = None
        for c in VO[k]['clauses']:
            a, b = n_(t + c['t0']), n_(t + c['t1']); w = max(0, a - 4800); r = band_(low[a:b]) - band_(bp(sum(md[q][w:b] for q in DUCK), 300, 4500)[a - w:]); z = float(np.clip(CLEAR * SOFT.get(k, 1.) - r, 0, 11)); more[max(0, a - n_(.10)):b + n_(.02)] = z
            if last and a - last[0] < n_(.9): more[last[0]:max(last[0], a - n_(.10))] = .75 * min(z, last[1])
            last = (b + n_(.02), z)
    k1 = np.hanning(n_(.22)); more = signal.oaconvolve(more, k1 / k1.sum(), 'same').astype(f32)
    def duck(k):
        a, b, c = B3[k]; m, o = DUCK[k]; return (a + c) * db(-o * g - .55 * more + GAIN[k]).astype(f32)[:, None] + b * db(-m * g - more + GAIN[k]).astype(f32)[:, None]
    with Pool(3) as p: D = dict(zip(DUCK, p.map(duck, DUCK)))
    bg = sum(D.values()); vs = wet(v, .045, rt=.45, pre=.008, bright=.35, early=1., size=.7)[:N]; np.save(AUD + '/final_vo.npy', vs); np.save(AUD + '/final_bg.npy', bg); [np.save(f'{AUD}/final_{k}.npy', D[k]) for k in D]
    master(bg + vs, 'mix', -16.5)
def master(y, name, to):
    y = hp(y, 22, 2); y = compress(y, -13, 1.6, .025, .30); L = lufs(y); y = y * f32(db(to - L)); y = limit(y, -1.2); y[-n_(.35):] *= np.linspace(1, 0, n_(.35))[:, None] ** 2; sf.write(f'{AUD}/{name}.wav', y, SR, subtype='PCM_24')
    pk4 = np.abs(signal.resample_poly(y, 4, 1, axis=0)).max(); print(f'before {L:.1f}  after {lufs(y):.1f} LUFS   true peak {20 * np.log10(pk4):.2f} dB')
def bare():
    """music and sounds without the narrator, and without making room for one: for another voice, or for reading"""
    master(sum(total(k) * f32(db(GAIN[k])) for k in DUCK), 'mix_bare', -18.)
def report(step=4.):
    q = {k: np.load(f'{AUD}/final_{k}.npy', mmap_mode='r') for k in ('vo', 'music', 'fx', 'amb')}; y = sf.read(AUD + '/mix.wav', dtype='float32')[0]
    def M(x): p = (kweight(np.asarray(x)) ** 2).mean(0).sum(); return -.691 + 10 * np.log10(p + 1e-9)
    print('    t     vo  music    fx   amb |   mix  peak')
    for t in np.arange(0, DUR, step): a, b = n_(t), min(N, n_(t + step)); r = [M(q[k][a:b]) for k in q]; print(f'{t:6.1f} ' + ' '.join('%5.1f' % v if v > -65 else '    .' for v in r) + ' | %5.1f %5.1f' % (M(y[a:b]), 20 * np.log10(np.abs(y[a:b]).max() + 1e-9)) + '  ' + '#' * int(max(0, M(y[a:b]) + 45)))
    print('\nvoice over background in the speech band (dB):'); o = []
    for k, t in sorted(T['vo'].items(), key=lambda z: z[1]):
        for i, c in enumerate(VO[k]['clauses']):
            a, b = n_(t + c['t0']), n_(t + c['t1']); w = max(0, a - 4800)
            def f(x): return 20 * np.log10(np.std(bp(np.asarray(x[w:b]), 300, 4500)[a - w:]) + 1e-7)
            o.append((f(q['vo']) - f(BG), k, c['text'], {z: round(float(f(q[z]))) for z in ('music', 'fx', 'amb')}))
    [print('%5.1f  %s  %s  %s' % z) for z in sorted(o, key=lambda z: z[0])[:28]]
def run(argv, **settings):
    global N, BG
    globals().update(settings); N = n_(DUR); TRIM.update(json.load(open(S + '/audio/trim.json')) if os.path.exists(S + '/audio/trim.json') else {}); t = time.time(); os.makedirs(AUD + '/room', exist_ok=True); c = argv[1]
    if c == 'rooms': rooms(argv[2:] or secs())
    if c == 'final': final()
    if c == 'bare': bare()
    if c == 'report': BG = np.load(AUD + '/final_bg.npy', mmap_mode='r'); report(float(argv[2]) if len(argv) > 2 else 4.)
    print(f'{c} {time.time() - t:.1f} s', file=sys.stderr)
