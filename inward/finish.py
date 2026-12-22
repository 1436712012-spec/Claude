"""Joins the reels, starts the ring wherever a cut wants to start, writes the rules on it and lays the sound under it.

  finish.py REELS SCORE OUT.mp4 --cut A|B|C            a finished vertical film
  finish.py REELS SCORE OUT.png --cut A --at 1.2,3     single frames of it (seconds of the cut)
  finish.py REELS - OUT.jpg --cover '{"t": 14.6, "line": "..."}'   a cover, 9:16 and 3:4"""
import argparse, glob, json, os, subprocess, sys
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
W, H, FPS, DUR, SS = 1080, 1920, 30, 7.5, 3; N = int(FPS * DUR * 8)
ZH, EN = os.environ["FONT_ZH"], os.environ["FONT_EN"]; INK = np.array([1.0, .965, .90], "f4")
NAMES = ["放学后", "没有岸的泳池", "月亮睁眼", "天井", "碗里的天", "团圆饭", "鱼缸里的城", "床底下"]; NUM = "一二三四五六七八"
RULES = [(("听见有人喊你的名字", "别答应"), "If someone calls your name, do not answer."), (("鸭子转过头之前", "你还有时间"), "Until the duck turns round, you still have time."), (("月亮睁眼的时候", "不要眨眼"), "When the moon opens, do not blink."), (("楼里递来的碗要接住", "别问是谁家的"), "Take the bowl they pass you. Never ask whose it is."),
         (("水母往上飘", "你不要抬头"), "The jellyfish drift up. Do not look up."), (("数一数桌上有几个人", "多出来的那个是你"), "Count who is at the table. The extra one is you."), (("红灯笼是鱼", "别跟着走"), "The red lanterns are fish. Do not follow them."), (("它只是想", "牵着你的手"), "It only wants to hold your hand.")]
CUTS = {"A": dict(start=0, y=1165, hook=("欢迎回来", "上次你走到第几层？", "Welcome back. How deep did you get last time?")), "B": dict(start=5, hook=("数一数", "桌上有几个人？", "Count them. How many are at the table?")), "C": dict(start=7, hook=("你小时候", "床底下有没有东西？", "When you were small, was there something under the bed?"))}
def ease(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


class Line:
    """Letters that come out of the air one after another, like breath on a window, and go the same way."""
    def __init__(s, text, font, size, track, y, seed=1):
        f = ImageFont.truetype(font, size * SS); w = [f.getlength(c) / SS * (.5 if c == '？' else 1) for c in text]; full = sum(w) + track * size * (len(text) - 1); x = (W - full) / 2; pad = int(size * 1.3); s.g = []; r = np.random.default_rng(seed); a, d = f.getmetrics()
        for c, cw in zip(text, w):
            if c != " ":
                bw, bh = int(cw) + 2 * pad, int(size * 1.5) + 2 * pad; im = Image.new("L", (bw * SS, bh * SS)); ImageDraw.Draw(im).text((pad * SS + (x % 1) * SS, bh * SS / 2 - (a + d) / 2), c, font=f, fill=255); m = cv2.resize(np.asarray(im, "f4") / 255, (bw, bh), interpolation=cv2.INTER_AREA)
                k = size / 46; lv = [m] + [cv2.GaussianBlur(m, (0, 0), b * k) for b in (1.6, 3.6, 7.5, 13)]; s.g.append((int(x) - pad, int(y - bh / 2), lv, cv2.GaussianBlur(m, (0, 0), 9 * k), (lambda q: np.clip(q / (q.max() + 1e-6) * 1.25, 0, 1))(cv2.GaussianBlur(m, (0, 0), max(20 * k, 15)))))
            x += cw + track * size
    def draw(s, im, t, t0, t1, amp=1.0):
        if t < t0 or t > t1: return
        n = len(s.g); st = min(.055, .8 / n); todo = []; top = max(min(g[1] for g in s.g) - 8, 0); dark = np.zeros((min(max(g[1] + g[4].shape[0] for g in s.g) + 8, H) - top, W), "f4")
        for i, (x, y, lv, glow, shade) in enumerate(s.g):
            a = ease((t - t0 - i * st) / .55); b = ease((t1 - t - (n - 1 - i) * st * .36 - .02) / .50); q = a * b
            if q < .004: continue
            z = (1 - q) * (len(lv) - 1); j = min(int(z), len(lv) - 2); m = lv[j] + (lv[j + 1] - lv[j]) * (z - j); Y0, X0 = y + int(round((1 - a) * 5 - (1 - b) * 7)), x; y0, x0, y1, x1 = max(Y0, 0), max(X0, 0), min(Y0 + m.shape[0], H), min(X0 + m.shape[1], W); cut = np.s_[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0]; e = q ** .7 * amp
            d = dark[y0 - top:y1 - top, x0:x1]; np.maximum(d, shade[cut] * e, out=d); todo.append((np.s_[y0:y1, x0:x1], m[cut], glow[cut], e))
        if todo: im[top:top + dark.shape[0]] *= (1 - .37 * dark)[..., None]                                    # one soft shade under the whole line, so that it holds on bright rooms
        for at, m, glow, e in todo:
            p = im[at]
            for c, dx in ((0, -1), (1, 0), (2, 1)): mm = np.roll(m, dx, 1) * e; p[..., c] += mm * (INK[c] - p[..., c]) + glow * e * .16 * INK[c] * (1 - p[..., c])


def script(cut):
    c = CUTS[cut]; out = []; Y = 250
    for i in range(8):
        k = (c["start"] + i) % 8; t = i * DUR; tag = Line(f"第{NUM[k]}层  {NAMES[k]}", ZH, 30, .34, Y, k); (a, b), en = RULES[k]
        if i == 0:
            Z = c.get("y", Y); a, b, en = c["hook"]; out += [(Line(a, ZH, 58, .20, Z + 74, 3), t + .10, t + 4.6), (Line(b, ZH, 58, .16, Z + 158, 4), t + 1.05, t + 4.6), (Line(en, EN, 31, .04, Z + 232, 5), t + 1.5, t + 4.5)]
            if cut != "A": (a, b), en = RULES[k]; out += [(Line(a + b if cut == "C" else b, ZH, 50, .18, Y + 74, 6), t + 4.9, t + 7.3)]
            else: out += [(tag, t + 4.9, t + 7.3)]
        else: out += [(tag, t + .45, t + 6.6), (Line(a, ZH, 50, .18, Y + 74, 7 + k), t + 1.10, t + 6.6), (Line(b, ZH, 50, .18, Y + 150, 17 + k), t + 2.55, t + 6.6), (Line(en, EN, 29, .04, Y + 218, 27 + k), t + 3.0, t + 6.5)]
    return out


def reader(reels, f0):
    """Frames from f0 round the ring, as float rgb."""
    fs = sorted(glob.glob(reels + "/[0-9]*.mkv")); fs = [f for f in fs if ".part" not in f]; per = N // len(fs) if len(fs) else 0
    for r in range(len(fs)):
        f = fs[(f0 // per + r) % len(fs)]; p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", f, "-vf", "scale=in_color_matrix=bt709:in_range=tv:out_range=pc", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-"], stdout=subprocess.PIPE)
        while len(b := p.stdout.read(W * H * 6)) == W * H * 6: yield np.frombuffer(b, "<u2").reshape(H, W, 3).astype("f4") / 65535
        p.wait()


def frame_at(reels, g):
    f = f"{reels}/{g // 30:04d}.mkv"
    if not os.path.exists(f): return np.full((H, W, 3), .45, "f4")
    b = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-vf", f"select=eq(n\\,{g % 30}),scale=in_color_matrix=bt709:in_range=tv:out_range=pc", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-"], capture_output=True, check=True).stdout; return np.frombuffer(b, "<u2").reshape(H, W, 3).astype("f4") / 65535


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("reels"); ap.add_argument("score"); ap.add_argument("out"); ap.add_argument("--cut", default="A"); ap.add_argument("--at"); ap.add_argument("--crf", default="16"); ap.add_argument("--cover"); a = ap.parse_args(); L = script(a.cut); f0 = int(CUTS[a.cut]["start"] * DUR * FPS)
    paint = lambda im, t: [l.draw(im, t, x, y) for l, x, y in L]
    if a.cover:                                              # the still that sells it: one frame, the name, one line, kept inside the middle 3:4 that every feed shows
        o = json.loads(a.cover); im = frame_at(a.reels, int(o["t"] * FPS) % N).copy(); y = o.get("y", 1330); g = np.clip((np.arange(H) - (y - 330)) / 330, 0, 1); im *= (1 - .62 * (g * g * (3 - 2 * g)))[:, None, None]
        for l in (Line("往里", os.environ["TITLE_FONT"], 300, .02, y, 1), Line(o["line"], ZH, 50, .20, y + 215, 2)): l.draw(im, 50, 0, 99)
        im = (im[..., ::-1] * 255 + .5).clip(0, 255).astype("u1"); cv2.imwrite(a.out, im, [cv2.IMWRITE_JPEG_QUALITY, 95]); cv2.imwrite(a.out.replace(".jpg", "_3x4.jpg"), im[240:1680], [cv2.IMWRITE_JPEG_QUALITY, 95]); return
    if a.at:                                                 # on real frames if they exist, else on a plate
        ims = []
        for t in map(float, a.at.split(",")):
            im = frame_at(a.reels, (f0 + int(t * FPS)) % N)
            im = im.copy(); paint(im, t); ims.append(im)
        cv2.imwrite(a.out, (np.hstack(ims)[..., ::-1] * 255 + .5).clip(0, 255).astype("u1")); return
    T = CUTS[a.cut]["start"] * DUR; af = f"[1:a]asplit[p][q];[p]atrim=start={T},asetpts=PTS-STARTPTS[x];[q]atrim=end={T},asetpts=PTS-STARTPTS[y];[x][y]concat=n=2:v=0:a=1[a]" if T else "[1:a]anull[a]"; tmp = os.path.join(os.path.dirname(a.out), ".part_" + os.path.basename(a.out))
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", a.score, "-filter_complex", af + ";[0:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]", "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-tune", "grain", "-crf", a.crf, "-maxrate", "40M", "-bufsize", "60M", "-g", "60", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", tmp], stdin=subprocess.PIPE); rng = np.random.default_rng(5); n = 0
    noise = [(rng.random((H, W, 3), "f4") - .5) / 255 for _ in range(4)]
    for im in reader(a.reels, f0): im = im.copy(); paint(im, n / FPS); enc.stdin.write(((im + noise[n % 4]) * 255 + .5).clip(0, 255).astype("u1").tobytes()); n += 1; n % 150 == 0 and print(f"{a.cut} {n}/{N}", flush=True)
    enc.stdin.close(); assert enc.wait() == 0 and n == N, n; os.rename(tmp, a.out); print(a.out, os.path.getsize(a.out) // 10 ** 6, "MB")


if __name__ == "__main__": main()
