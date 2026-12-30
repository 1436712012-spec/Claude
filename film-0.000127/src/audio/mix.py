#!/usr/bin/env python3
"""0.000127 - the mix.   mix.py rooms <section..>   put sections into their rooms (parallel)
                         mix.py final               voice chain, ducking, master -> audio/mix.wav
                         mix.py report              loudness against time, voice against background"""
import sys, glob
from orch import *
from scipy.ndimage import uniform_filter1d
DUR = 394.5; N = n_(DUR)
SOFT = dict(a1=.55, a5=.8, m2=.8, m3=.8, m4=.8, k1=.8)                      # lines that share the stage with the tune
ROOM = dict(pno=(.20, dict(rt=2.3, pre=.025, bright=.45, early=.4)), str=(.34, dict(rt=2.9, pre=.03, bright=.40, early=.5, size=1.3)), plk=(.24, dict(rt=2.2, pre=.02, bright=.6, early=.5)),
            pad=(.25, dict(rt=3.4, pre=.02, bright=.4)), drm=(.22, dict(rt=2.6, pre=.02, bright=.3, early=.8, size=1.4)), fx=(.07, dict(rt=1.4, pre=.01, bright=.5, early=.6)), amb=(0, {}))
SMALL = dict(rt=.55, pre=.005, bright=.5, early=1.2, size=.6)
OVER = {'coffee.plk': (.10, SMALL), 'typing.pno': (.16, dict(rt=1.5, pre=.015, bright=.4, early=.7)), 'box.plk': (.16, SMALL), 'napkin.plk': (.20, dict(rt=.9, pre=.01, bright=.5, early=1., size=.8)),
        'snd_rain.fx': (.10, dict(rt=2.6, pre=.03, bright=.4)), 'snd_rock.fx': (.18, dict(rt=4.5, pre=.03, bright=.25, size=1.6)), 'snd_title.fx': (.18, dict(rt=3.2, pre=.03, bright=.5)), 'title.pno': (.27, dict(rt=3.6, pre=.03, bright=.5, early=.35)), 'title.str': (.42, dict(rt=3.8, pre=.03, bright=.45, early=.4, size=1.4))}
# where the picture cuts, the room is cut too: (time, sections, fade)
CUT = [(E('black'), 'origin snd_origin', .012), (53.0, 'coffee snd_coffee', .12), (75.0, 'wind snd_butterfly', .10), (141.0, 'rain snd_rain', .12), (E('no'), 'petrov snd_petrov', .014), (171.0, 'petrov snd_petrov', .06), (E('hit'), 'rock', .02), (209.0, 'flames snd_flames', .08), (E('shut'), 'box', .02), (217.0, 'box snd_box', .06), (228.5, 'napkin snd_napkin', .03),
       (E('ghosts'), 'stadium', .02), (245.5, 'stadium snd_stadium', .12), (261.0, 'wind2 snd_wind2', .06), (E('look'), 'collapse', .012), (293.5, 'china snd_china', .15), (E('b_split'), 'balls', .05), (E('x_just'), 'montage', .06), (E('x_then'), 'montage snd_montage', .015), (E('flap'), 'attractor snd_attractor', .03), (357.95, 'attractor snd_attractor', .5)]
TRIM = dict()                                                         # dB per section, set by ear and by the report
TRIM.update(json.load(open(S + '/audio/trim.json')) if os.path.exists(S + '/audio/trim.json') else {})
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
            np.save(f'{AUD}/room/{n}.{k}.npy', out)
def voice():
    """voice chain: warmth, presence, de-esser, two gentle compressors, rebuilt air above 11 kHz, a small room"""
    V_ = np.zeros(N, f32)
    for k, t in T['vo'].items():
        x, r = sf.read(f'{S}/vo/{k}.wav', dtype='float32'); x = soxr.resample(x, r, SR, 'VHQ').astype(f32); x = hp(x, 70, 2); x = peak(x, 170, 1.8, .8); x = peak(x, 380, -1.8, .9); x = peak(x, 3100, 1.6, .7)
        s_ = bp(x, 5200, 10000); full = follow(x, .004, .06); e = follow(s_, .001, .03); r_ = 20 * np.log10((e + 1e-5) / (full + 1e-4)); cut = db(-np.clip((r_ + 11) * .7, 0, 6)).astype(f32); cut = uniform_filter1d(cut, n_(.004)); x = x - s_ * (1 - cut)
        x = compress(x, -24, 2.0, .012, .16); x = compress(x, -16, 2.6, .003, .08); h = bp(x, 4200, 10800); a = hp(np.abs(h) * 2 - h * h * 6, 11200, 4); a = lp(a, 16500, 2); x = x + a * f32(min(1.2, .30 * np.std(bp(x, 8000, 11000)) / (np.std(a) + 1e-9)))
        x = loud(x, -17.5); L = [lufs(x[n_(c['t0']):n_(c['t1'])]) for c in VO[k]['clauses']]; p = []       # ride every clause towards the same level
        for c, l in zip(VO[k]['clauses'], L): q = float(np.clip((-17.2 - l) * .75, -3, 5)); p += [(c['t0'] - .03, q), (c['t1'] + .02, q)]
        p = np.array(p); x = x * db(np.interp(np.arange(len(x)) / SR, np.maximum.accumulate(p[:, 0]), p[:, 1])).astype(f32); x = limit(np.stack([x, x], 1), -5.5)[:, 0]; x = loud(x, -17.5 + VOX.get(k, 0)); i = n_(t); m = min(len(x), N - i); V_[i:i + m] += x[:m]
    return V_
VOX = dict(p1=-.5, m1=1.0, m4=.5, g6=1.5, e3=.3, e2=.5)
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
    y = bg + vs; y = hp(y, 22, 2); y = compress(y, -13, 1.6, .025, .30); L = lufs(y); y = y * f32(db(-16.5 - L)); y = limit(y, -1.2); y[-n_(.35):] *= np.linspace(1, 0, n_(.35))[:, None] ** 2; sf.write(AUD + '/mix.wav', y, SR, subtype='PCM_24')
    pk4 = np.abs(signal.resample_poly(y, 4, 1, axis=0)).max(); print(f'before {L:.1f}  after {lufs(y):.1f} LUFS   true peak {20 * np.log10(pk4):.2f} dB')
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
if __name__ == '__main__':
    import time; t = time.time(); os.makedirs(AUD + '/room', exist_ok=True); c = sys.argv[1]
    if c == 'rooms': rooms(sys.argv[2:] or secs())
    if c == 'final': final()
    if c == 'report': BG = np.load(AUD + '/final_bg.npy', mmap_mode='r'); report(float(sys.argv[2]) if len(sys.argv) > 2 else 4.)
    print(f'{c} {time.time() - t:.1f} s', file=sys.stderr)
