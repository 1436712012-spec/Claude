"""Last pass: words, a breath of film grain, sound, and the delivery encode.

  finish.py master.mkv score.wav out.mp4 --cut A|B|C [--crf 16] [--maxrate 40M] [--preset slow] [--lang zh,en] [--scale WxH]
  finish.py --still in.ppm t out.png --cut A          one frame, for checking type (add --ui to draw the phone app's own controls)

The master holds the film once, from the single light to its return. A cut enters that loop at its own second and runs once round."""
import argparse, os, queue, subprocess, sys, threading, time
import cv2
import numpy as np
from badge import Badge
from cues import COUNT_IN, COUNT_OUT, CUTS, SPLITS
from type import IVORY, Line

ZH, FONT_COL, EN, NUM = (os.environ.get(k) for k in ("FONT_ZH", "FONT_COL", "FONT_EN", "FONT_NUM"))


def paint(f, solid, light, cx, cy, size):
    """Lays settled letters and flying dust over a 16-bit frame, centred on (cx, cy), quieting the picture behind them only as much as it needs."""
    h, w = (solid if solid is not None else light).shape[:2]; H, W = f.shape[:2]; x0, y0 = int(round(cx - w / 2)), int(round(cy - h / 2)); a0, b0 = max(0, -x0), max(0, -y0); a1, b1 = min(w, W - x0), min(h, H - y0)
    if a1 <= a0 or b1 <= b0: return
    win = np.s_[b0:b1, a0:a1]; reg = f[y0 + b0:y0 + b1, x0 + a0:x0 + a1]; p = reg.astype(np.float32) * (1 / 65535)
    if solid is not None:
        busy = float(np.clip((p.mean() - .10) / .28, 0, 1)); near = np.clip(cv2.GaussianBlur(solid, (0, 0), size * .30) * 2.4, 0, 1)[win][..., None]; wide = np.clip(cv2.GaussianBlur(solid, (0, 0), size * .62) * 2.8, 0, 1)[win][..., None]
        if busy > .02: k = wide * min(1, busy * 1.4) * .88; p = p * (1 - k) + cv2.GaussianBlur(p, (0, 0), size * .42) * k            # a thin mist behind the words
        p = p * (1 - np.maximum(near * (.45 + .25 * busy), wide * .60 * busy)); glow = cv2.GaussianBlur(solid, (0, 0), size * .16)[win][..., None]; p = 1 - (1 - p) * (1 - glow * IVORY * .10); a = solid[win][..., None] * .96; p = p * (1 - a) + IVORY * a
    if light is not None: p = 1 - (1 - np.clip(p, 0, 1)) * (1 - np.clip(light[win], 0, 1))
    reg[...] = (np.clip(p, 0, 1) * 65535 + .5).astype(np.uint16)


def sink(f, t):
    """On tall frames the closed eye's cheek ends a hair above the bottom edge; for that second the vignette runs all the way to black."""
    H, W = f.shape[:2]; k = float(np.clip((t - 64.5) / .5, 0, 1) * np.clip((67.0 - t) / .6, 0, 1))
    if H > W and k > 0: n = int(H * .055); y = np.linspace(0, 1, n, dtype=np.float32); f[H - n:] = (f[H - n:] * (1 - k * np.minimum(1, y * 1.7) ** 2 * (3 - 2 * np.minimum(1, y * 1.7)))[:, None, None]).astype(np.uint16)
    return f


class Titles:
    def __init__(s, cut, W, H, langs):
        s.W, s.H = W, H; short = min(W, H); tall = H > W; zh = short * (.0480 if tall else .0410); en = zh * .70; slot = dict(low=.738 if tall else .880, top=.232 if tall else .135); s.items = []
        for n, (t0, t1, where, a, b, *k) in enumerate(CUTS[cut]["cues"]):
            zh = short * (.0480 if tall else .0410) * (k[0] if k and tall else 1); en = zh * .70 / (k[0] if k and tall else 1) ** .7
            if where == "sky":                                       # an inscription in the night sky, the way a painter signs a scroll
                big = zh * (1.34 if tall else 1.42); x = W * (.128 if tall else .088); y = H * (.112 if tall else .150); cols = a.split("|"); deep = max(map(len, cols)) * 1.24 * big
                if "zh" in langs:
                    for j, c in enumerate(cols[::-1]): s.items.append(("dust", t0 + .14 * (len(cols) - 1 - j), t1, Line(c, FONT_COL, big, .24, 1000 * n + j, column=True), x + j * 1.62 * big, y + (len(c) * 1.24 - .24) * big / 2))      # columns run right to left
                    y += deep + zh * .42
                for j, r in enumerate(b.split("|")): l = Line(r, EN, en if "zh" in langs else zh * 1.02, .035, 1000 * n + 10 + j, breath=.25); s.items.append(("dust", t0 + .18 + .1 * j, t1, l, x - big / 2 + l.width / 2, y + j * zh * .92))
                continue
            rows = [(r, ZH, zh, .20, 0.0) for r in (a.split("|") if tall else [a.replace("|", " ")])] if "zh" in langs else []
            if "en" in langs: rows.append((b, EN, en if "zh" in langs else zh * 1.02, .035 if b != "SAME DUST" else .42, .10 if rows else 0.0))
            y, ys = 0.0, []
            for i, r in enumerate(rows): y += 0 if i == 0 else (1.62 * zh if r[1] == ZH else 1.50 * zh); ys.append(y)
            for i, (r, font, size, track, late) in enumerate(rows):
                l = Line(r, font, size, track, 1000 * n + i, breath=.62 if font == ZH else .25)
                if l.width > W * (.80 if tall else .9): print(f"  wide line ({l.width / W:.2f} of the frame): {r}", file=sys.stderr)
                s.items.append(("dust", t0 + late, t1, l, W / 2, H * slot[where] + ys[i] - y / 2))
        ts = [COUNT_IN] + SPLITS + [COUNT_OUT]; big = short * (.098 if tall else .086); cy = H * slot["low"] - big * .22
        for k in range(9): s.items.append(("snap" if k < 8 else "last", ts[k], ts[k + 1], Line(f"{8 ** k:,}", NUM, big, .045, 7000 + k), W / 2, cy))
        if "zh" in langs: s.items.append(("dust", .45, COUNT_OUT, Line("种颜色", ZH, zh * .66, .62, 7100), W / 2, cy + big * .92))
        else: s.items.append(("dust", .45, COUNT_OUT, Line("colours", EN, zh * .84, .30, 7100), W / 2, cy + big * .86))

    def draw(s, f, t):
        """Paints the words for film time t onto a 16-bit frame, in place."""
        for kind, t0, t1, l, cx, cy in s.items:
            if t < t0 or t > t1 + .5: continue
            if kind == "last":                                       # the full count snaps in like the others but leaves as dust, just before gravity
                got = l.snap(t, t0, t1) if t < t0 + .6 else l.dust(t, t0 - 3, t1)
            else: got = l.snap(t, t0, t1) if kind == "snap" else l.dust(t, t0, t1)
            if got is None: continue
            paint(f, *got, cx, cy, l.size)
        return f


class Grain:
    """Just enough noise to keep the night sky from banding; the picture is grain enough."""

    def __init__(s, W, H, amount=.70, n=5):
        s.W, s.H = W, H; s.rng = np.random.default_rng(3); s.t = []
        for i in range(n):
            g = np.random.default_rng(i).normal(0, 1, (H + 64, W + 64)).astype(np.float32); g = cv2.GaussianBlur(g, (0, 0), .55); g *= amount * 257 / g.std(); s.t.append(cv2.merge([g.astype(np.int16)] * 3))

    def add(s, f, i):
        y, x = s.rng.integers(0, 64, 2); return cv2.add(f, s.t[i % len(s.t)][y:y + s.H, x:x + s.W], dtype=cv2.CV_16U)


def phone_ui(img):
    """The areas a short-video app covers with its own buttons and caption."""
    H, W = img.shape[:2]; o = img.copy()
    for x0, y0, x1, y1 in ((.845, .43, 1, .83), (0, .82, .80, .93), (0, .93, 1, 1), (0, 0, 1, .075)): cv2.rectangle(o, (int(x0 * W), int(y0 * H)), (int(x1 * W), int(y1 * H)), (65535, 30000, 65535), -1)
    return cv2.addWeighted(img, .7, o, .3, 0)


def probe(src):
    p = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-count_packets", "-show_entries", "stream=width,height,nb_read_packets", "-of", "csv=p=0", src], capture_output=True, text=True).stdout.strip().split(","); return int(p[0]), int(p[1]), int(p[2])


def frames(src, W, H, N, start, total, fps, scale=None):
    """Yields (frame number, 16-bit rgb) from the master, going round the loop when it runs past the end."""
    q = queue.Queue(6); size = W * H * 6

    def read():
        left, a = total, start
        while left > 0:
            n = min(left, N - a); vf = ["-vf", f"scale={W}:{H}:flags=lanczos"] if scale else []
            p = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-ss", f"{max(0, a - .5) / fps:.6f}", "-i", src, *vf, "-frames:v", str(n), "-f", "rawvideo", "-pix_fmt", "rgb48le", "-"], stdout=subprocess.PIPE, bufsize=size)
            for i in range(n):
                b = p.stdout.read(size)
                if len(b) < size: q.put(RuntimeError(f"master ended early at frame {a + i}")); return
                q.put((a + i, np.frombuffer(bytearray(b), np.uint16).reshape(H, W, 3)))
            p.stdout.close(); p.wait(); left -= n; a = 0
        q.put(None)
    threading.Thread(target=read, daemon=True).start()
    while (item := q.get()) is not None:
        if isinstance(item, Exception): raise item
        yield item


def encoder(out, W, H, fps, wav, af="anull", crf="16", maxrate="40M", preset="slow"):
    return subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-", "-i", wav, "-map", "0:v", "-map", "1:a", "-af", af,
        "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+bicubic,format=yuv420p", "-c:v", "libx264", "-preset", preset, "-crf", str(crf), "-profile:v", "high", "-maxrate", maxrate, "-bufsize", str(2 * int(maxrate[:-1])) + "M",
        "-x264-params", "aq-mode=3:aq-strength=0.85:deblock=-1,-1:bframes=4:ref=4:keyint=60", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-movflags", "+faststart", "-shortest", out], stdin=subprocess.PIPE, bufsize=W * H * 6)


def run(enc, src, paint, total, out):
    t0 = time.time()
    for k, (i, f) in enumerate(src):
        enc.stdin.write(paint(f, i, k).tobytes())
        if k % 60 == 59: print(f"{k + 1}/{total}  {(k + 1) / (time.time() - t0):.1f} fps", file=sys.stderr, flush=True)
    enc.stdin.close(); enc.wait(); print("written", out, os.path.getsize(out) // 1000000, "MB", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("files", nargs="+"); ap.add_argument("--cut", default="A"); ap.add_argument("--lang", default="zh,en"); ap.add_argument("--crf", default="16"); ap.add_argument("--maxrate", default="40M")
    ap.add_argument("--preset", default="slow"); ap.add_argument("--fps", type=float, default=30); ap.add_argument("--scale"); ap.add_argument("--still", action="store_true"); ap.add_argument("--ui", action="store_true"); ap.add_argument("--clean", action="store_true"); ap.add_argument("--first", type=float); ap.add_argument("--dur", type=float)
    o = ap.parse_args(); langs = o.lang.split(",")
    if o.still:
        im = cv2.imread(o.files[0], cv2.IMREAD_UNCHANGED)[..., ::-1]; im = im.astype(np.uint16) * (257 if im.dtype == np.uint8 else 1); H, W = im.shape[:2]
        im = Grain(W, H, n=1).add(Titles(o.cut, W, H, langs).draw(np.ascontiguousarray(im), float(o.files[1])), 0); im = Badge(W, H).draw(im, (float(o.files[1]) - CUTS[o.cut]["start"]) % 79); im = phone_ui(im) if o.ui else im; cv2.imwrite(o.files[2], (im[..., ::-1] / 257 + .5).astype(np.uint8)); return
    src, wav, out = o.files; W, H, N = probe(src); W, H = map(int, o.scale.split("x")) if o.scale else (W, H); start = CUTS[o.cut]["start"] if o.first is None else o.first; s0 = int(round(start * o.fps)) % N; total = int(o.dur * o.fps) if o.dur else N
    titles = None if o.clean else Titles(o.cut, W, H, langs); grain = Grain(W, H); mark = Badge(W, H)
    af = f"aloop=loop=2:size={int(round(N / o.fps * 48000))},atrim=start={s0 / o.fps:.6f}:duration={total / o.fps:.6f},asetpts=PTS-STARTPTS"          # the score follows the picture round the loop
    run(encoder(out, W, H, o.fps, wav, af, o.crf, o.maxrate, o.preset), frames(src, W, H, N, s0, total, o.fps, o.scale), lambda f, i, k: mark.draw(grain.add(titles.draw(sink(f, i / o.fps), i / o.fps) if titles else sink(f, i / o.fps), k), k / o.fps), total, out)


if __name__ == "__main__": main()
