"""Type made of the same dust as the film: grains drift in wearing their own colours, settle into letters, and blow away."""
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

IVORY = np.array([0.985, 0.955, 0.885], np.float32)
SS = 4                                                       # letters are drawn large and averaged down


def ease(x):
    x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


def smooth_noise(rng, h, w, cell):
    g = rng.random((max(2, int(h / cell) + 2), max(2, int(w / cell) + 2))).astype(np.float32)
    n = cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC); return np.clip(n, 0, 1)


class Line:
    """One line of text, centred on (0, 0)."""

    def __init__(s, text, font, size, track, seed, breath=0.62, column=False):
        f = ImageFont.truetype(font, int(round(size * SS))); rng = np.random.default_rng(seed); s.size = size; lin = ["lnum"]            # lining figures: an old-style 1 reads as the letter I
        x, pos = 0.0, []
        for ch in text:
            if ch == " ": x += (breath * size + track * size * .5) * SS; continue
            adv = size * SS if column else f.getlength(ch, features=lin) * (.55 if ch == "？" else 1); pos.append((ch, x)); x += adv + track * size * SS
        full = x - track * size * SS; pad = int(1.6 * size); W = int(np.ceil(full / SS)) + 2 * pad; H = int(np.ceil(size * 1.5)) + 2 * pad; asc, desc = f.getmetrics()
        if column: W = int(np.ceil(size * 1.5)) + 2 * pad; H = int(np.ceil(full / SS)) + 2 * pad
        im = Image.new("L", (W * SS, H * SS), 0); d = ImageDraw.Draw(im); y0 = H * SS / 2 - (asc + desc) / 2
        for ch, px in pos:
            if column: d.text(((W * SS - f.getlength(ch)) / 2, pad * SS + px + size * SS / 2 - (asc + desc) / 2), ch, font=f, fill=255)
            else: d.text((pad * SS + px, y0), ch, font=f, fill=255, features=lin)
        s.M = cv2.resize(np.asarray(im, np.float32) / 255, (W, H), interpolation=cv2.INTER_AREA); s.W, s.H = W, H; s.width = full / SS
        n = smooth_noise(rng, H, W, size * .9); gx = np.linspace(0, 1, H, dtype=np.float32)[:, None] if column else np.linspace(0, 1, W, dtype=np.float32)[None]
        s.din = .26 * gx + .16 * n; s.dout = .24 * gx + .16 * n                                   # when each spot settles, and when it lets go
        yy, xx = np.nonzero(s.M > .03); k = 3; yy = np.repeat(yy, k); xx = np.repeat(xx, k); m = len(yy)
        s.y, s.x = yy, xx; s.w = s.M[yy, xx] / k; s.jx, s.jy = rng.random((2, m)).astype(np.float32) - .5
        vx, vy = (smooth_noise(rng, H, W, size * .8) - .5, smooth_noise(rng, H, W, size * .8) - .5)
        far = rng.gamma(2.0, .5, m).astype(np.float32); s.vx = (vx[yy, xx] * 3.0 + rng.normal(0, .30, m)) * far * size; s.vy = (vy[yy, xx] * 2.4 + rng.normal(0, .30, m)) * far * size
        hue = rng.random(m) * 6; c = np.stack([np.clip(np.abs((hue + o) % 6 - 3) - 1, 0, 1) for o in (0, 4, 2)], 1); s.c = (.30 + .70 * c).astype(np.float32)
        s.r = rng.random(m).astype(np.float32); s.ang = rng.normal(0, 1, (2, m)).astype(np.float32)

    def _splat(s, x, y, w, col):
        """Bilinear splat into an rgb patch the size of this line's box."""
        ok = (x >= 0) & (y >= 0) & (x < s.W - 1) & (y < s.H - 1) & (w > 1e-4); x, y, w, col = x[ok], y[ok], w[ok], col[ok]
        ix, iy = x.astype(np.int64), y.astype(np.int64); fx, fy = x - ix, y - iy; b = iy * s.W + ix; out = np.zeros((s.H * s.W, 3), np.float32)
        for o, k in ((0, (1 - fx) * (1 - fy)), (1, fx * (1 - fy)), (s.W, (1 - fx) * fy), (s.W + 1, fx * fy)):
            for c in range(3): out[:, c] += np.bincount(b + o, w * k * col[:, c], s.H * s.W)
        return out.reshape(s.H, s.W, 3)

    def dust(s, t, t0, t1, t_in=.42, t_out=.62):
        """-> (alpha of settled letters, rgb light of grains in flight), or None when nothing is on screen."""
        if t < t0 or t > t1: return None
        a, b = t - t0, t - (t1 - t_out - .40); q = ease((a - s.din - .22) / .26); r = ease((b - s.dout) / .22); solid = s.M * q * (1 - r); light = None
        if a < t_in + .75:
            d = s.din[s.y, s.x]; p = np.clip((a - d) / t_in, 0, 1); k = (1 - p) ** 2.4; w = s.w * ease(p * 2.2) * (1 - q[s.y, s.x]) * 1.5
            light = s._splat(s.x + s.jx + s.vx * k, s.y + s.jy + s.vy * k, w, s.c + (IVORY - s.c) * (p[:, None] ** 3))
        if b > 0:
            u = np.clip((b - s.dout[s.y, s.x]) / t_out, 0, 1); w = s.w * r[s.y, s.x] * (1 - ease(u)) * 1.5; k = u ** 1.5
            l = s._splat(s.x + s.jx + (s.vx * .8 + s.size * 1.1 * s.r) * k, s.y + s.jy + (s.vy * .8 - s.size * .9 * s.r) * k, w, IVORY + (s.c - IVORY) * ease(u * 1.6)[:, None]); light = l if light is None else light + l
        return solid, light

    def snap(s, t, t0, t1, t_out=.42):
        """Counter figures: there at once, then thrown apart by the next division."""
        if t < t0 or t > t1 + t_out: return None
        a = t - t0
        if t < t1: g = min(1., .35 + a / .07); return s.M * g, (s.M[..., None] * IVORY * (.8 * np.exp(-a / .10))).astype(np.float32)
        u = np.float32((t - t1) / t_out); k = 1 - (1 - u) ** 3; cx = (s.x - s.W / 2) / s.size
        return None, s._splat(s.x + s.jx + (cx * .16 + s.ang[0] * .30) * s.size * k, s.y + s.jy + s.ang[1] * .34 * s.size * k, s.w * (1 - u) ** 2 * 1.6, s.c)
