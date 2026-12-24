"""Type made of light.

Titles are not pasted on the print. They are exposed onto the linear negative before it is developed, so they
bloom, bleed red at the edges and carry grain exactly like the three slits of light they belong to.
"""
import functools
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, gaussian_filter1d

N = '/usr/share/fonts/opentype/noto/'
SERIF, SANS, SANSB = (N + 'NotoSerifCJK-Black.ttc', 2), (N + 'NotoSansCJK-Medium.ttc', 2), (N + 'NotoSansCJK-Bold.ttc', 2)
W, H = 1920, 804
WHITE, AMBER, RED, DIM = np.array((1., .945, .86)) * 2.7, np.array((1., .43, .080)) * 3.1, np.array((1., .10, .05)) * 3.2, np.array((1., .95, .88)) * .85


def smooth(a, b, x): x = np.clip((x - a) / (b - a), 0., 1.); return x * x * (3 - 2 * x)
def out(a, b, x): return 1 - (1 - np.clip((x - a) / (b - a), 0., 1.)) ** 3


@functools.lru_cache(None)
def font(f, size): return ImageFont.truetype(f[0], size, index=f[1])


@functools.lru_cache(4096)
def glyphs(text, f, size, track=0.):
    """Coverage mask of a line of text. Returns (mask, x offset, baseline offset, advance)."""
    F = font(f, size); x, xs = 0., []
    for c in text: xs.append(x); x += F.getlength(c) + track
    pad = 6; im = Image.new('L', (int(x) + 2 * pad + size // 2, int(size * 1.6) + 2 * pad), 0); d = ImageDraw.Draw(im); base = int(size * 1.15) + pad
    for c, u in zip(text, xs): d.text((u + pad, base), c, 255, font=F, anchor='ls')
    return np.asarray(im, 'f4') / 255, pad, base, x - track


@functools.lru_cache(1024)
def halo(text, f, size, track, s):
    m, p, b, a = glyphs(text, f, size, track); q = int(3 * s); return np.clip(gaussian_filter(np.pad(m, q), s) * 1.7, 0, 1), q


def width(text, f, size, track=0.): return glyphs(text, f, size, track)[3]


class Plate:
    """One frame of negative with things written on it. gain: what the printer will do to each pixel, undone here."""

    def __init__(s, x, gain): s.x, s.g = x, gain; s.h, s.w = x.shape[:2]

    def _box(s, x, y, m):
        x, y = int(round(x)), int(round(y)); a, b, c, d = max(0, x), max(0, y), min(s.w, x + m.shape[1]), min(s.h, y + m.shape[0]); return None if a >= c or b >= d else (slice(b, d), slice(a, c), slice(b - y, d - y), slice(a - x, c - x))

    def lay(s, m, x, y, col, a=1.):
        """Expose a mask."""
        q = s._box(x, y, m)
        if q is None or a <= .002: return
        k = (m[q[2], q[3]] * a)[..., None]; r = s.x[q[0], q[1]]; r *= 1 - k; r += k * np.asarray(col, 'f4') * s.g[q[0], q[1]]

    def shade(s, m, x, y, a):
        q = s._box(x, y, m)
        if q is not None and a > .002: s.x[q[0], q[1]] *= (1 - m[q[2], q[3]] * a)[..., None]

    def text(s, t, x, y, f=SANS, size=40, col=WHITE, a=1., track=0., align='l', shade=.55, wipe=1., rise=0.):
        """y is the baseline. wipe < 1 reveals from the left; rise slides up into place."""
        if a <= .002 or not t: return 0.
        m, p, b, w = glyphs(t, f, size, track); x0 = x - (0 if align == 'l' else w / 2 if align == 'c' else w); y0 = y + rise
        if wipe < 1: e = np.linspace(0, 1, m.shape[1]) * (m.shape[1]); edge = wipe * (w + 2 * p + 40); k = np.clip((edge - e) / 40., 0, 1).astype('f4'); m = m * k[None]
        if shade: h, q = halo(t, f, size, track, max(7., size * .24)); s.shade(h * (1 if wipe >= 1 else np.pad(k, q, 'edge')[None]), x0 - p - q, y0 - b - q, a * shade)
        s.lay(m, x0 - p, y0 - b, col, a); return w

    def bar(s, x0, x1, y, h, col, a=1.):
        """A horizontal stroke with soft ends and exact sub-pixel edges."""
        if x1 - x0 < .5 or a <= .002: return
        X = np.arange(int(x0) - 2, int(x1) + 4); Y = np.arange(int(y - h / 2) - 2, int(y + h / 2) + 4); c = lambda u, a_, b_: np.clip(np.minimum(u + 1 - a_, b_ - u), 0, 1); s.lay(np.outer(c(Y, y - h / 2, y + h / 2), c(X, x0, x1)).astype('f4'), X[0], Y[0], col, a)

    def line(s, p, q, w, col, a=1.):
        p, q = np.asarray(p, float), np.asarray(q, float); L = np.hypot(*(q - p))
        if L < .5 or a <= .002: return
        x0, y0 = np.floor(np.minimum(p, q) - w - 2).astype(int); x1, y1 = np.ceil(np.maximum(p, q) + w + 3).astype(int); X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); d = (q - p) / L; u = np.clip((X - p[0]) * d[0] + (Y - p[1]) * d[1], 0, L); r = np.hypot(X - p[0] - u * d[0], Y - p[1] - u * d[1]); s.lay(np.clip(w / 2 + .5 - r, 0, 1).astype('f4'), x0, y0, col, a)

    def ring(s, c, r, w, col, a=1., k=1.):
        """A circle, drawn clockwise from the top as k goes 0 -> 1."""
        if a <= .002 or r < .5: return
        R = int(r + w + 3); x0, y0 = int(c[0]) - R, int(c[1]) - R; X, Y = np.meshgrid(np.arange(2 * R + 1) + x0 + .5 - c[0], np.arange(2 * R + 1) + y0 + .5 - c[1]); m = np.clip(w / 2 + .5 - np.abs(np.hypot(X, Y) - r), 0, 1)
        if k < 1: m = m * ((np.arctan2(X, -Y) / (2 * np.pi)) % 1 < k)
        s.lay(m.astype('f4'), x0, y0, col, a)

    def dot(s, c, r, col, a=1.): s.ring(c, r / 2, r, col, a)

    def frame(s, x, y, w, h, t, col, a=1.):
        for p, q in (((x, y), (x + w, y)), ((x + w, y), (x + w, y + h)), ((x + w, y + h), (x, y + h)), ((x, y + h), (x, y))): s.line(p, q, t, col, a)


# ------------------------------------------------------------------ the mark
MARK = (222, 690); PX = 150 / 1.84                                                    # pixels per metre at the mark's distance
STROKES = ((0., -.465, .74, .031), (.03, -.005, .50, .029), (-.01, .465, .92, .034))   # the three gaps between the boards, measured from the middle


def mark(p, lit=(1, 1, 1), col=WHITE, a=1., flare=0., c=MARK, k=1., wipe=(1, 1, 1)):
    """三, as big as a window across the street."""
    if a <= .002: return
    if flare > .01: r = int(260 * k); X, Y = np.meshgrid(np.arange(-r, r) / (92. * k), np.arange(-r, r) / (46. * k)); g = np.clip(np.exp(-(X * X + Y * Y) ** .62) - .012, 0, 1) * .030 * flare * a; q = p._box(c[0] - r, c[1] - r, g); p.x[q[0], q[1]] += (g[q[2], q[3]][..., None] * np.asarray(col, 'f4') * p.g[q[0], q[1]]).astype('f4')
    for (cx, cy, hw, hh), l, w in zip(STROKES, lit, wipe):
        if l <= .002 or w <= 0: continue
        x0, x1 = c[0] + (cx - hw) * PX * k, c[0] + (cx + hw) * PX * k; p.bar(x0, x0 + (x1 - x0) * w if w >= 0 else x1, c[1] + cy * PX * k, 2 * hh * PX * k, np.asarray(col) * (1 + flare * .8), a * l)


def vignette(vig, h=H):
    """The printer's fall-off, so that light in the corner prints like light in the middle."""
    y, x = np.mgrid[0:h, 0:W].astype('f4'); u = ((x + .5) / W - .5) * 2.39 * .82; v = ((y + .5) / h - .5) * .82; r = u * u + v * v; return 1 - vig + vig / (1 + .9 * r) ** 2
