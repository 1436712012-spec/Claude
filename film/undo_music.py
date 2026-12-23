"""《删不掉的灯》配乐。画面里每样东西都是一件乐器，删掉哪样，哪件就停。

  路人   主旋律（八音盒加钢琴）。它只来得及响三个音，句子断在半截
  雪     沙锤
  城市   拨弦分解和弦
  星星   高处的钟
  天空   弦乐
  地面   低音和鼓
  房子   钢琴和弦
  灯     一个一直拉着的 A。它被删四次，自己响回来四次
撤销以后，断掉的旋律从头再来，乐器跟着画面一件件回来，19.2 秒到家，那句话终于落在主音上。
20.4 秒灯自己关了，A 和鼓点都歇下，只剩钢琴；22.5 秒灯再亮，一起回来，接上开头。
"""
import math
import sys

import numpy as np
from scipy.io import wavfile

import apart_music as AM
import music as M
import undo as U
from apart_music import box, gate, pluck, sweep, tock
from music import SR, bell, env_pts, filt, hz, knock, noise, piano, reverb, strings, thump

B = U.BEAT
N = int(round(U.TOTAL * SR))
TT = np.arange(N) / SR
NAMES = ("dry", "wet", "fx", "low", "voice")
BUS = {k: M.Bus(N) for k in NAMES}
END = 1e9


def put(x, t, g=1.0, w=0.35, pan=0.0, cut=END, bus="dry", fade=0.05):
    x = gate(x, t, cut, fade)
    if len(x):
        BUS[bus].add(x, t, g, pan)
        if w:
            BUS["wet"].add(x, t, g * w, pan)


def low(x, t, g=1.0, cut=END):
    put(x, t, g, 0, 0, cut, "low")


D, E, Fs, G, A_, B_, Cs = 2, 4, 6, 7, 9, 11, 1
CH = [(0.0, 38, [D, Fs, A_]), (1.2, 37, [Cs, E, A_]), (2.4, 35, [B_, D, Fs]), (3.6, 43, [G, B_, D]), (4.8, 45, [A_, D, E]),
      (12.0, 35, [B_, D, Fs]), (14.4, 43, [G, B_, D]), (15.6, 42, [Fs, A_, D]), (16.8, 40, [E, G, B_]), (18.0, 45, [A_, D, E]), (18.6, 45, [A_, Cs, E]),
      (19.2, 38, [D, Fs, A_]), (20.4, 42, [Fs, A_, D]), (21.6, 43, [G, B_, D]), (22.8, 45, [A_, Cs, E]), (24.0, 38, [])]
THEME = [  # 时间, 音, 拍数
    (12.0, 78, 1), (12.6, 74, .5), (12.9, 76, .5), (13.2, 78, 1), (13.8, 81, 1),
    (14.4, 83, 1.5), (15.3, 81, .5), (15.6, 78, 1), (16.2, 74, 1), (16.8, 76, 1), (17.4, 79, .5), (17.7, 78, .5), (18.0, 76, 1), (18.6, 81, .5), (18.9, 85, .5),
    (19.2, 86, 2), (20.4, 81, 1), (21.0, 78, 1), (21.6, 83, 1), (22.2, 81, .5), (22.5, 79, .5), (22.8, 76, 1), (23.4, 73, .5), (23.7, 76, .5)]
HOOK = [(0.0, 78, 1), (0.6, 74, .5), (0.9, 76, .5)]              # 同一句的头三个音


def chord(t):
    return [c for c in CH if c[0] <= t + 1e-6][-1]


def theme():
    for t, m, b in HOOK + THEME:
        cut = U.T_MAN if t < U.T_MAN else END
        v = float(np.interp(t, [0, 12, 14.4, 18.9, 19.2, 21, 24], [.74, .56, .64, .80, .98, .72, .72]))
        put(piano(m, v, 3.5), t, 1.10, .40, cut=cut)
        put(piano(m - 12, v * .62, 3.5), t, .95, .30, cut=cut)
        put(box(m + 12, v * .52, 1.6), t, .85, .55, pan=.2, cut=cut)
        if t >= U.T_DONE or t < 1:
            put(bell(m, v * .30, 2.4, .7), t, .9, .8, pan=-.2, cut=cut)
    for i, m in enumerate((62, 66, 69, 74, 78, 81, 86)):          # 到家：主和弦从下往上铺开
        put(piano(m, .62, 5.0), U.T_DONE + .018 * i, .9, .5)
    for i, m in enumerate((86, 90, 93, 98)):
        put(bell(m, .34, 4.0, .6), U.T_DONE + .04 + .075 * i, .9, 1.0, pan=-.3 + .2 * i)
    for t in (12.0, 12.12):                                       # 按了两下铃
        put(bell(95, .30, .6, 2.2) + bell(99, .20, .6, 2.2), t, .8, .5, pan=.4)


def spans(cut, back):
    """这件乐器响着的几段时间：删掉之前、回来以后、灯再亮以后。"""
    return ((0.0, cut), (back, U.T_REST), (U.T_AGAIN, U.TOTAL))


def rhythm():
    n = int(.07 * SR)
    # 雪：沙锤。近景里跟着车跑起来
    for a, b in spans(U.T_SNOW, U.T_RIDE):
        for i in range(int(round((b - a) / .15))):
            t = a + .15 * i
            j = int(round(t / .15)) % 4
            x = noise(.07, 5200, 13000, 500 + i) * np.exp(-np.arange(n) / SR / (.030 if j == 2 else .016))
            put(x * .105 * (1.0 if j == 2 else .62 if j == 0 else .40), t, 1, .15, pan=.25, cut=U.T_SNOW if a == 0 else END)
    # 地面：底鼓、低音
    for a, b in spans(U.T_GROUND, U.T_RIDE):
        cut = U.T_GROUND if a == 0 else END
        for i in range(int(round((b - a) / .30))):
            t = a + .30 * i
            g = float(np.interp(t, [0, 12, 14.4, 18, 19.2, 24], [.95, .62, .72, .95, 1.0, .95]))
            bass = chord(t)[1]
            if i % 2 == 0:
                low(thump(104, 47, .34, 1.0, .5), t, g, cut)
                put(knock(168, .22, .13 * g), t, 1, .2, cut=cut)
            put(piano(bass if i % 2 == 0 else bass + 12, .50 * g, 1.2), t, 1.0, .1, cut=cut)
            low(thump(98, 55, .22, .7, .2), t, .22 * g, cut)
            if i % 4 == 2:                                        # 第二、四拍：轻轻一响指
                put(noise(.09, 1100, 6500, 60 + i % 3) * np.exp(-np.arange(int(.09 * SR)) / SR / .013) * .125 * g, t, 1, .5, pan=-.1, cut=cut)
    # 城市：拨弦
    for a, b in spans(U.T_CITY, U.T_RIDE + 1.2):
        for i in range(int(round((b - a) / .15))):
            t = a + .15 * i
            j = int(round(t / .15)) % 8
            tones = [q for q in range(62, 86) if q % 12 in chord(t)[2]]
            k = float(np.interp(t, [0, 13.2, 15, 19.2, 24], [.62, .22, .40, .62, .62]))
            put(pluck(tones[(0, 2, 1, 3, 2, 4, 3, 1)[j] % len(tones)], k * (1.0 if j % 4 == 0 else .8), 1.2, .6, 1.0), t, .9, .35, pan=-.35 + .1 * j, cut=U.T_CITY if a == 0 else END)
    # 星星：反拍上的钟
    for a, b in spans(U.T_STARS, U.T_WIDE):
        for i in range(int(round((b - a) / .30))):
            t = a + .30 * i
            if int(round(t / .30)) % 2:
                tones = [q for q in range(81, 95) if q % 12 in chord(t)[2]]
                put(bell(tones[(i * 3) % len(tones)], .30, 1.8, .9), t, .9, .8, pan=.5 * (-1) ** (i // 2), cut=U.T_STARS if a == 0 else END)


def pads():
    # 天空：弦乐
    for (t, b, pcs), (t1, *_) in zip(CH, CH[1:]):
        if not pcs or t == 4.8:
            continue
        cut = U.T_SKY if t < U.T_SKY else END
        if t == 3.6:
            continue
        lv = float(np.interp(t, [0, 12, 14.4, 18.6, 19.2, 22.8], [.80, .22, .55, 1.05, 1.15, .85]))
        base = [q for q in range(50, 75) if q % 12 in pcs]
        for q in sorted({base[0], base[len(base) // 3], base[2 * len(base) // 3], base[-1]}) + ([q for q in range(74, 83) if q % 12 in pcs][:2] if t >= 16.8 or t < 5 else []):
            put(strings(q, t, t1, lv * (1 if q < 66 else .78), att=.03 if t in (0.0, 19.2) else .16, rel=.6, bright=.6 + .45 * lv), t, .66, .5, cut=cut)
        # 房子：钢琴和弦
    for (t, b, pcs), (t1, *_) in zip(CH, CH[1:]):
        if not pcs or not (t < U.T_HOUSE or t >= U.T_DONE):
            continue
        for q in range(4):
            tt = t + .30 * q
            if tt < t1 and q % 4 != 2:
                for m in [m for m in range(57, 70) if m % 12 in pcs][:3]:
                    put(piano(m, .40 if q == 0 else .27, 1.6), tt, .95, .3, cut=U.T_HOUSE if t < 5 else END)
    # 房子缩进灯里、又从灯里画出来：一串音下去，一串音上来
    down = [86, 83, 81, 78, 76, 74, 71, 69]
    for i, m in enumerate(down):
        put(pluck(m, .55 - .03 * i, 1.0, .7, .8), U.T_HOUSE + .5 * (i / 8) ** .625, .9, .4, pan=-.5 + .1 * i, cut=5.55)
    up = [57, 61, 64, 69, 73, 76, 81, 85]
    for i in range(16):
        t = U.T_HOME + .075 * i
        put(pluck(up[i // 2] + 12 * (i % 2), .30 + .022 * i, 1.4, .7), t, .9, .5, pan=.5 - .06 * i)
        put(piano(up[i // 2] + 12 * (i % 2), .22 + .020 * i, 2.0), t, .85, .4)


def lamp():
    """那个不肯停的 A。"""
    ctl = 500
    t = np.arange(int(U.TOTAL * ctl) + 1) / ctl
    m = np.where(t < U.T_DONE, 69.0, 74.0)
    m[t > 22.6] = 69.0
    w = np.hanning(int(.12 * ctl))
    m = np.convolve(np.pad(m, 100, "edge"), w / w.sum(), "same")[100:-100]
    vd = np.interp(t, [0, 5, 9, 11.8, 12, 24], [.05, .05, .14, .14, .06, .05])
    ex = env_pts([(0, .20), (4.6, .20), (5.4, .46), (8.3, .60), (9.0, .42), (11.4, .62), (12.0, .30), (17, .34), (19.1, .62), (20, .46), (23, .22), (24, .20)], t=TT, smooth=.1)
    on = np.ones(N)
    for a, b in U.OFF + [(U.T_REST, U.T_AGAIN)]:
        k = 48 * 6 if a < 10 else 48 * 240
        i0, i1 = int(a * SR), int(b * SR)
        on[i0:i1] = 0
        on[i0:i0 + k] = np.linspace(1, 0, k)
        on[i1:i1 + k] = np.linspace(0, 1, k)
    on *= np.interp(TT, [U.T_FAIL - .02, U.T_FAIL, U.T_FAIL + .5, U.T_FAIL + 1.0], [1, .25, .25, 1])
    BUS["voice"].a[:N] += M.bowed(t, m, vd, ex, np.ones(N) * .6, np.random.default_rng(24)) * on[:, None]
    put(tock(430, .30), U.T_REST, 1, .5, pan=.1)                  # 到家以后自己关的那一声，很轻
    for j, q in enumerate((81, 86, 90)):
        put(bell(q, .44, 3.0, .6), U.T_AGAIN + .05 * j, .95, .9, pan=.15)
    # 删：一声“嗒”；自己亮回来：一声钟，一次比一次高
    for i, (a, b) in enumerate(U.OFF):
        put(tock(620, .42), a, 1, .0, pan=.1)
        nx = U.OFF[i + 1][0] if i < 3 else END
        for j, q in enumerate((81, 86) if i < 3 else (81, 86, 90, 93)):
            put(bell(q + (0, 0, 2, 4)[i], .50, 3.0, .7), b + .045 * j, .95, .7, pan=.15, cut=nx)
        put(noise(.03, 1800, 7000, 77 + i) * np.exp(-np.arange(int(.03 * SR)) / SR / .0028) * .26, b, 1, .3)


def scenes():
    for i, (_, t) in enumerate(U.CUTS):                           # 每删一样，一声闸刀加一点往下掉的低频
        put(tock((980, 1500, 1320, 1180, 900, 520, 700)[i], .46), t, 1, .15, pan=.15)
        low(thump(150, 46, .30, .9, .8), t, .55)
    # 删除失败：两声闷的
    for dt, f, g in ((0, 196, 1.0), (.15, 147, .9)):
        q = np.arange(int(.22 * SR)) / SR
        x = sum(np.sin(2 * np.pi * f * k * q) / k ** 1.2 for k in (1, 2, 3, 5)) * np.exp(-q / .075) * np.minimum(1, q / .002)
        put(x * .30 * g, U.T_FAIL + dt, 1, .35)
        low(thump(110, 60, .25, .9, .4), U.T_FAIL + dt, .9)
    # 还有人没到家：钢琴慢慢说出来
    for t, m, v in ((9.6, 74, .40), (9.6, 57, .30), (9.9, 73, .32), (10.2, 69, .36), (10.5, 66, .34), (10.5, 47, .30)):
        put(piano(m, v, 4.5), t, 1.25, .8)
    put(tock(1250, .16), U.T_BTN, 1, .3)
    put(tock(760, .50), U.T_PRESS, 1, .3)
    put(bell(86, .30, 1.6, .6), U.T_PRESS, .9, .8)
    # 倒吸一口气，切到骑手
    x = sum(strings(m, 0, .2, 1.0, att=.02, rel=.4, bright=1.2) for m in (47, 54, 62, 66, 78))[::-1]
    k = int(.5 * SR)
    put(x[-k:] * np.linspace(0, 1, k)[:, None] ** 2, U.T_RIDE - .5, .85, .1)
    low(thump(90, 40, 1.6, 1.0, .6), U.T_RIDE, 1.0)
    low(thump(84, 36.7, 2.2, 1.0, .5), U.T_DONE, 1.0)
    # 近景里的风和电机
    r = np.random.default_rng(3)
    g = env_pts([(0, .25), (1.8, .25), (3.6, .2), (3.8, 0), (11.7, 0), (12.0, 1.3), (14.3, 1.2), (14.45, .45), (18, .35), (19.2, .25), (24, .25)], t=TT, smooth=.03)
    BUS["fx"].a[:N] += filt(r.standard_normal((N, 2)), 260, 1500) * (g * .034 * (1 + .3 * np.sin(TT * 2.3)))[:, None]
    v = np.array([abs(U.rider_x(min(24, q + .02)) - U.rider_x(q)) / .02 if q >= U.T_RIDE and not 14.36 < q < 14.42 else 0 for q in np.arange(0, 24, .02)])
    v = np.interp(TT, np.arange(0, 24, .02), v)
    ph = 2 * np.pi * np.cumsum(120 + 95 * v) / SR
    mot = (np.sin(ph) + .5 * np.sin(2.01 * ph) + .3 * np.sin(3.02 * ph)) * np.clip(v / 1.4, 0, 1) * np.interp(TT, [11.9, 12.1, 14.38, 14.44, 18, 19.2], [0, 1, 1, .35, .3, 0])
    BUS["fx"].a[:N] += (mot * .020)[:, None]
    put(sweep(1.2, [(400, 1400), (1400, 4500), (3500, 11000)], [(0, 0), (.6, .4), (1, 1)], 9) * .085, U.T_DONE - 1.2, 1, .5)


JOBS = (theme, rhythm, pads, lamp, scenes)


def _job(i):
    np.random.seed(0)
    M.rng = np.random.default_rng(4000 + i)
    for b in BUS.values():
        b.a[:] = 0
    JOBS[i]()
    return [b.a.astype(np.float32) if b.a.any() else None for b in BUS.values()]


def render():
    from multiprocessing import Pool
    S = {k: np.zeros((N + SR * 8, 2)) for k in NAMES}
    with Pool(4) as p:
        for r in p.imap_unordered(_job, range(len(JOBS))):
            for k, a in zip(NAMES, r):
                if a is not None:
                    S[k][:len(a)] += a[:len(S[k])]
    v = S["voice"]
    rv = reverb(S["wet"] + v * .5 + S["fx"] * .10)
    # 房子删掉以后余响也收干；灯每次被删，连回声都没有
    q = np.arange(len(rv)) / SR
    ga = np.interp(q, [0, 5.3, 5.6, 5.95, 6.0, 6.03, 6.58, 6.62], [1, 1, .25, .25, .25, 0, 0, 1])
    for a, b in U.OFF[1:]:
        ga *= 1 - np.interp(q, [a, a + .03, b - .01, b], [0, 1, 1, 0])
    rv = rv * ga[:, None]
    stems = dict(voice=v * .80, music=S["dry"] * .90, reverb=rv * .55, fx=S["fx"], low=S["low"] * .42)
    for a in stems.values():                                       # 片尾没响完的接回开头
        a[:int(1.2 * SR)] += a[N:N + int(1.2 * SR)] * .8 * np.linspace(1, 0, int(1.2 * SR))[:, None] ** .5
    ride = env_pts([(0, 1.0), (4.8, 1.0), (5.4, 1.30), (9.0, 1.30), (9.5, 1.55), (11.4, 1.55), (12.0, 1.05), (18.6, 1.0), (19.2, .95), (20.4, 1.0), (20.7, 1.25), (22.3, 1.25), (22.5, 1.0), (24, 1.0)], t=TT)[:, None]
    stems = {k: a[:N] * ride for k, a in stems.items()}
    return M.master(sum(stems.values())), stems


if __name__ == "__main__":
    out = sys.argv[1]
    y, stems = render()
    print(f"综合响度 {M.lufs(y)[0]:.2f} LUFS，峰值 {20 * np.log10(np.abs(y).max()):.2f} dBFS，时长 {len(y) / SR:.3f}s")
    wavfile.write(out, SR, (y * 32767).astype(np.int16))
    if len(sys.argv) > 2:
        np.savez(sys.argv[2], **{k: a.astype(np.float32) for k, a in stems.items()})
