"""How many grains before you know what it is?  One picture lit grain by grain: 1, 10, 100 ... 16,777,216.

  ladder.py plan   whale      choose the first grain, write the shot list, look up where every early grain sits
  ladder.py sound  whale      the count as music: each grain is a note, its height in the picture sets the pitch, its side the pan
  ladder.py shoot  whale      render the master            (--draft for a quick look)
  ladder.py finish whale      words, sound, delivery encode

The picture, the count and the notes come from one list: grain k of the shuffle lights up at the moment the count reaches k."""
import json, os, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path[:0] = [os.path.join(HERE, "../finish"), os.path.join(HERE, "../audio")]
BAKE = os.environ.get("TONGCHEN_BAKE", ROOT + "/build/bake"); OUT = os.environ.get("SHORTS_OUT", ROOT + "/build/shorts"); ENGINE = os.environ.get("TONGCHEN", ROOT + "/build/tongchen")
N, FPS, LEN = 1 << 24, 30, 22.8
MARKS = [(0, 1), (1.2, 1), (2.4, 10), (4.2, 100), (7.2, 1000), (10.8, 10000), (13.2, 100000), (15.0, 1000000), (16.8, N)]
FULL, DROP = 16.8, 21.6

# film: (seconds of the short, seconds of the film); hero: (type file, type, where in the frame) of grain number one
EPS = {
    "whale":  dict(film=[(0, 34.42), (FULL, 35.50), (DROP, 36.62)], hero=("sea_k", 2, (.03, .10)), root="D3", scale=(0, 3, 5, 7, 10), chord=(0, 7, 15, 22, 26), voice="whale"),
    "eye":    dict(film=[(0, 66.95), (FULL, 68.35), (18.0, 68.68), (18.9, 69.22), (DROP, 71.3)], hero=("eye_k", 7, (-.14, .07)), root="A2", scale=(0, 2, 4, 7, 9), chord=(0, 7, 16, 23, 28), voice="glass"),
    "tree":   dict(film=[(0, 59.0), (FULL, 60.9), (DROP, 62.75)], hero=("tr_k", 15, (.0, .07)), root="G2", scale=(0, 2, 4, 7, 9), chord=(0, 7, 14, 16, 23), voice="xiao"),
    "valley": dict(film=[(0, 45.0), (FULL, 46.9), (DROP, 49.7)], hero=("mt_k", 10, (.02, -.02)), root="E2", scale=(0, 2, 5, 7, 9), chord=(0, 7, 12, 14, 21), voice="qin"),
    "galaxy": dict(film=[(0, 22.3), (FULL, 24.0), (DROP, 26.8)], hero=("gal", 0, (.0, .0)), root="C3", scale=(0, 2, 4, 7, 11), chord=(0, 7, 14, 16, 23), voice="choir"),
}


def count(t):
    """Grains alight at second t of the short."""
    t = np.asarray(t, np.float64); a, b = np.array(MARKS, np.float64).T; up = 10 ** np.interp(t, a, np.log10(b)); u = np.clip((t - DROP) / (LEN - .12 - DROP), 0, 1); u = u * u * (3 - 2 * u); return np.where(t < DROP, np.floor(up + 1e-6), np.maximum(1, np.floor(2.0 ** (24 * (1 - u)))))


def film(ep, t):
    k = np.array(EPS[ep]["film"] + [(LEN, EPS[ep]["film"][0][1])], np.float64); fine = np.arange(-1, LEN + 1, 1 / 240); v = np.interp(fine, k[:, 0], k[:, 1]); g = np.hanning(121); g /= g.sum(); s = np.convolve(np.pad(v, 60, "edge"), g, "valid"); return np.interp(t, fine, s)


def rank(x):
    m = np.uint64(0xFFFFFF); u = np.uint64; x = x.astype(np.uint64); x = (x * u(0x5F3759D) + u(0x3C6EF3)) & m; x ^= x >> u(11); x = (x * u(0x2545F49)) & m; x ^= x >> u(13); x = (x * u(0x9E3779B)) & m; return (x ^ (x >> u(12))).astype(np.int64)


def trace(name, ids, times):
    """Position (frame widths, heights from the centre), depth and light of the given grains at the given film times."""
    np.asarray(ids, np.int32).tofile(f"{OUT}/{name}.i32"); open(f"{OUT}/{name}.trace.txt", "w").write("".join(f"{t:.5f} {N} 1 0 0\n" for t in times))
    subprocess.run([ENGINE, "--shots", f"{OUT}/{name}.trace.txt", "--trace", f"{OUT}/{name}.i32", f"{OUT}/{name}.f32"], check=True); return np.fromfile(f"{OUT}/{name}.f32", np.float32).reshape(len(times), len(ids), 4)


def plan(ep):
    e = EPS[ep]; kind, ty, (hx, hy) = e["hero"]; rng = np.random.default_rng(1); t0 = float(film(ep, 0))
    if kind == "gal": cand = rng.choice(N, 400000, replace=False)
    else: k = np.fromfile(f"{BAKE}/{kind}.u8", np.uint8); cand = np.flatnonzero(k == ty); cand = np.sort(rng.choice(cand, min(len(cand), 400000), replace=False))
    p = trace(ep + ".hero", cand, [t0])[0]; ok = (p[:, 3] > np.percentile(p[:, 3], 40)) & (p[:, 2] > .02); d = np.hypot((p[:, 0] - hx) * 9 / 16, p[:, 1] - hy) + np.where(ok, 0, 9); near = np.argsort(d)[:40]; hero = int(cand[near[np.argmin(p[near, 2])]])
    ts = np.arange(int(LEN * FPS)) / FPS; n = count(ts); open(f"{OUT}/{ep}.shots.txt", "w").write("".join(f"{a:.5f} {int(b)} 1 0 0\n" for a, b in zip(film(ep, ts), n)))
    r = rank(np.arange(N)) ^ rank(np.array([hero]))[0]; K = 9000; first = np.argpartition(r, K)[:K]; first = first[np.argsort(r[first])]; assert first[0] == hero and (np.sort(r[first]) == np.arange(K)).all()
    a, b = np.array(MARKS, np.float64).T; when = np.interp(np.log10(np.arange(1, K + 1)), np.log10(b[1:]), a[1:]); when[0] = .15; look = np.arange(0, 12.1, 1.0); q = trace(ep + ".notes", first, film(ep, look)); j = np.clip(np.round(when).astype(int), 0, len(look) - 1); q = q[j, np.arange(K)]
    rgb = [np.fromfile(f"{BAKE}/id_{c}.u8", np.uint8)[hero] for c in "rgb"]; np.savez(f"{OUT}/{ep}.npz", hero=hero, when=when, pos=q, ids=first); json.dump(dict(hero=hero, colour="#%02X%02X%02X" % tuple(rgb), first=[float(v) for v in q[0]]), open(f"{OUT}/{ep}.json", "w"))
    print(ep, "first grain", hero, "#%02X%02X%02X" % tuple(rgb), "at", q[0].round(3), "| in frame:", int(((abs(q[:, 0]) < .5) & (abs(q[:, 1]) < .5)).sum()), "of", K, "| film %.2f..%.2f" % (film(ep, ts).min(), film(ep, ts).max()))


def sound(ep):
    import synth as S; from synth import SR, bell, boom, choir, env, hz, piano, pluck, strings, swell, taiko, tt, whale, xiao; from score import bell_eq, exciter, limiter, shelf, write; from scipy.signal import fftconvolve
    S.rng = np.random.default_rng(77); e = EPS[ep]; d = np.load(f"{OUT}/{ep}.npz"); n = int(LEN * SR); T = n + 4 * SR; dry, hall = np.zeros((2, T), np.float32), np.zeros((2, T), np.float32); f0 = hz(e["root"]); sc = e["scale"]; st = lambda k: f0 * 2 ** (k / 12); deg = lambda i: st(sc[i % len(sc)] + 12 * (i // len(sc)))
    def add(t, y, g=1.0, send=.5):
        i = int(t * SR); y = y[:, :max(0, T - i)]; dry[:, i:i + y.shape[1]] += y * g; hall[:, i:i + y.shape[1]] += y * g * send
    # every grain a note: height is pitch, side is pan
    lo = int(np.ceil(np.log2(330 / f0) * len(sc))); span = 3 * len(sc) + 2; bank = {}
    for k, (t, (x, y, z, c)) in enumerate(zip(d["when"], d["pos"])):
        if abs(x) > .55 or abs(y) > .55 or z <= 0 or c <= 0: continue
        i = lo + int(np.clip((y + .5) * span, 0, span)); L = 1.5 if k < 60 else .7 if k < 700 else .32; key = (i, L)
        if key not in bank: q = tt(L); f = deg(i); bank[key] = ((np.sin(2 * np.pi * f * q) + .30 * np.sin(4 * np.pi * f * q) * np.exp(-q * 9) + .12 * np.sin(6 * np.pi * f * q) * np.exp(-q * 16)) * np.exp(-q * (3.0 / L)) * (1 - np.exp(-q / .0015)) * np.clip((L - q) / .05, 0, 1) * (440 / max(f, 440)) ** .35).astype(np.float32)
        add(t, S.pan(bank[key], np.clip(x * 1.9, -1, 1)), .30 * (1 + k / 26) ** -.62, .8)
    add(.15, bell(deg(lo + len(sc)), 3.0, .5), .55, .9)
    # past ten thousand the notes run together into weather
    q = tt(8.2); y = S.bp(S.noise(8.2), 1800, 7500) * .030 * (q / 8.2) ** 2.2 * np.clip((8.2 - q) / .1, 0, 1); add(8.45, y.astype(np.float32), .85, .5)
    for k, (t, m) in enumerate(MARKS[2:8]):
        add(t, taiko(.30 + .10 * k, 58, 1.6), .55, .35); add(t, piano(st((0, 7, 3 if 3 in sc else 4, 5, 7, 7)[k] - 12), .45 + .06 * k, 4.0), .50, .5); add(t, bell(deg(lo + 2 * k), 2.5, .4, (-.4, .4)[k % 2]), .30, .9)
    for t, L, ks, g, br in ((4.2, 6.4, (0, 7), .16, 700), (10.8, 2.3, (5, 12, 17), .26, 1200), (13.2, 1.7, (7, 14, 19), .34, 1700), (15.0, 1.55, (7, 14, 19, 26), .46, 2600)):
        for k in ks: add(t, strings(st(k - 12 if k < 6 else k), L, br, 6, a=min(1.6, L * .5), r=.35), g, .5)
    add(14.2, swell(2.45, 260, 7000, .5), .55, .3)
    # all of them
    add(FULL, boom(4.5, 110, f0 / 2 if f0 > 70 else f0, .85), .75, .25); add(FULL, taiko(1.0, 55, 2.2), .8, .4)
    for j, k in enumerate(e["chord"]): add(FULL, strings(st(k), DROP - FULL - .2, 2600, 7, a=.10, r=1.0), .34, .55); add(FULL + .06 * j, piano(st(k + 12), .6, 5.0, (-.5, .5, -.2, .3, 0)[j]), .42, .7)
    for k in e["chord"][1:4]: add(FULL, choir(st(k + 12), DROP - FULL - .4, .5, 1.2, "a", 6), .20, .7)
    v = e["voice"]
    if v == "whale": add(17.5, whale([(0, 150), (.5, 240), (1.1, 420), (1.6, 310), (2.3, 180)], 2.5, .7), .8, 1.0)
    if v == "glass": [add(18.72 + .11 * j, bell(deg(lo + 14 - j), 2.5, .5, (-.6, .6)[j % 2]), .30, .9) for j in range(6)]
    if v == "xiao": add(17.3, xiao([(0, deg(lo + 3), .7), (.7, deg(lo + 4), .35), (1.05, deg(lo + 6), 1.2), (2.25, deg(lo + 5), .4), (2.65, deg(lo + 4), 1.2)], .6), .95, .8)
    if v == "qin": [add(17.4 + t, pluck(deg(i), 4.0, .7, p, .05), .75, .6) for t, i, p in ((0, 5, -.2), (.6, 7, .2), (.9, 8, .1), (1.8, 10, -.1), (2.4, 9, .25), (3.0, 7, 0))]
    if v == "choir": [add(17.2 + 1.2 * j, choir(st(k), 1.3, .5, 1.0, "u", 7), .34, 1.0) for j, k in enumerate((19, 23, 26))]
    # the lights go out from the last to the first
    for j in range(46): u = (j / 46) ** .8; add(DROP + u * 1.05, S.pan(bank.get((lo + span - int(u * span), .32), next(iter(bank.values()))), float(np.sin(j * 2.4)) * .8), .10 * (1 - .5 * u), .6)
    S.rng = np.random.default_rng(5); y = dry + fftconvolve(S.hp(hall, 120), S.reverb_ir(2.8, .018, 1.1), axes=1)[:, :T] * .55; t = np.arange(T) / SR; gate = 1 - .94 * np.clip((t - 16.60) / .05, 0, 1) * np.clip((FULL - .004 - t) / .002, 0, 1); fade = 1 - np.clip((t - DROP) / 1.1, 0, 1) * .75; y = y * gate * np.where(t < DROP, 1, fade)
    loop = y[:, :n].copy(); loop[:, :T - n] += y[:, n:] * .5; c = np.concatenate([loop] * 3, 1); c = S.hp(c, 28); c = shelf(c, 62, -3.5, False); c = bell_eq(c, 190, 3.0, .8); c = bell_eq(c, 3200, 2.0, .7); c = exciter(c); c = shelf(c, 7500, 4.0, True)
    g = float(os.environ.get("GAIN", 1.0)); c = c * g; c = np.where(np.abs(c) < .55, c, np.sign(c) * (.55 + .45 * np.tanh((np.abs(c) - .55) / .45))); c, cut = limiter(c); loop = c[:, n:2 * n]; write(f"{OUT}/{ep}.wav", loop); print(ep, "sound: peak %.2f  rms %.3f  limiter %.1f dB" % (abs(loop).max(), np.sqrt((loop ** 2).mean()), cut))


def shoot(ep, draft):
    size, extra, name = ("540x960", ["--draft", "2"], ep + ".draft") if draft else ("1080x1920", [], ep); hero = json.load(open(f"{OUT}/{ep}.json"))["hero"]; log = open(f"{OUT}/{name}.log", "w")
    e = subprocess.Popen([ENGINE, "--size", size, "--shots", f"{OUT}/{ep}.shots.txt", "--first", str(hero), "--raw", "-", *extra], stdout=subprocess.PIPE, stderr=log)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", size, "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv444p10le", "-c:v", "libx264", "-preset", "veryfast", "-crf", "9", "-g", "15", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", f"{OUT}/{name}.mkv"], stdin=e.stdout, check=True); e.wait(); print("shot", name)


class Words:
    def __init__(s, W, H):
        from PIL import ImageFont; import finish as F; from type import Line, SS; s.W, s.H, s.F = W, H, F; zh = min(W, H) * .052; s.zh = zh; s.big = min(W, H) * .118; s.SS = SS; s.font = ImageFont.truetype(F.NUM, int(s.big * SS)); s.items = []
        for t0, t1, a, b in ((.35, 9.4, "猜猜 这是什么？", "What is this?"), (17.7, 21.5, "你在第几粒 认出来的？", "At which grain did you know?")):
            s.items += [(t0, t1, Line(a, F.ZH, zh, .20, int(t0 * 10)), H * .135), (t0 + .12, t1, Line(b, F.EN, zh * .70, .035, int(t0 * 10) + 1, breath=.25), H * .135 + 1.45 * zh)]
        s.cy = H * .755; s.items.append((.25, 21.5, Line("粒光", F.ZH, zh * .74, .62, 9), s.cy + s.big * .88))

    def number(s, n):
        from PIL import Image, ImageDraw; import cv2
        t = f"{int(n):,}"; ft = ["lnum", "tnum"]; w = s.font.getlength(t, features=ft) + .03 * s.big * s.SS * len(t); W = int(w / s.SS) + int(s.big * 1.2); H = int(s.big * 2.2); im = Image.new("L", (W * s.SS, H * s.SS)); d = ImageDraw.Draw(im); x = (W * s.SS - w) / 2; a, de = s.font.getmetrics()
        for ch in t: d.text((x, H * s.SS / 2 - (a + de) / 2), ch, font=s.font, fill=255, features=ft); x += s.font.getlength(ch, features=ft) + .03 * s.big * s.SS
        return cv2.resize(np.asarray(im, np.float32) / 255, (W, H), interpolation=cv2.INTER_AREA)

    def draw(s, f, t):
        from type import IVORY
        for t0, t1, l, y in s.items:
            if t0 <= t <= t1 and (g := l.dust(t, t0, t1)): s.F.paint(f, *g, s.W / 2, y, l.size)
        M = s.number(count(t)); hit = max((np.exp(-(t - m) / .16) for m, _ in MARKS[2:] if t >= m), default=0); fade = np.clip((LEN - .02 - t) / .3, .0, 1) * np.clip(t / .2, 0, 1); s.F.paint(f, M * (.82 + .18 * hit) * fade, M[..., None] * IVORY * .8 * hit, s.W / 2, s.cy, s.big * .5); return f


def finish(ep, draft):
    import finish as F
    name = ep + (".draft" if draft else ""); src = f"{OUT}/{name}.mkv"; W, H, n = F.probe(src); w, g = Words(W, H), F.Grain(W, H); out = f"{OUT}/{name}.mp4"
    F.run(F.encoder(out, W, H, FPS, f"{OUT}/{ep}.wav", crf="16", maxrate="40M", preset="veryfast" if draft else "slow"), F.frames(src, W, H, n, 0, n, FPS), lambda f, i, k: g.add(w.draw(f, i / FPS), k), n, out)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); do, ep, draft = sys.argv[1], sys.argv[2], "--draft" in sys.argv
    if do in ("plan", "sound"): globals()[do](ep)
    else: globals()[do](ep, draft)
