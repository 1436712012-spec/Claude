"""One small line in the top left corner while a film opens: how the picture was made."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
TEXT, HOLD, FADE = "纯代码制作，非扩散模型", 5.0, .6
IVORY = np.array([1., .965, .90], np.float32)

class Badge:
    def __init__(s, W, H):
        z = min(W, H) * (.036 if H > W else .030); f = ImageFont.truetype(os.environ["FONT_ZH"], round(z)); m = round(z * 1.2); gap = z * .06; w = sum(f.getlength(c) + gap for c in TEXT)
        im = Image.new("L", (int(w + 2 * m), int(z * 1.3 + 2 * m))); d = ImageDraw.Draw(im); x = m
        for c in TEXT: d.text((x, im.height / 2), c, font=f, fill=255, anchor="lm"); x += f.getlength(c) + gap
        s.a = np.asarray(im, np.float32)[..., None] / 255; s.dim = np.clip(np.asarray(im.filter(ImageFilter.GaussianBlur(z * .35)), np.float32)[..., None] / 255 * 1.6, 0, 1) * .55
        s.x = round(W * (.055 if H > W else .035)) - m; s.y = round(H * (.085 if H > W else .055)) - im.height // 2; assert s.x + im.width < W

    def draw(s, f, t):
        """Onto one frame of any integer depth, in place; there from the very first frame."""
        k = float(np.clip((HOLD + FADE - t) / FADE, 0, 1))
        if k <= 0: return f
        top = np.iinfo(f.dtype).max; r = f[max(s.y, 0):s.y + s.a.shape[0], max(s.x, 0):s.x + s.a.shape[1]]; o, q = max(-s.x, 0), max(-s.y, 0); a, d = s.a[q:, o:] * k * .94, s.dim[q:, o:] * k; p = r.astype(np.float32) / top * (1 - d); r[...] = ((p * (1 - a) + IVORY * a) * top + .5).astype(f.dtype); return f
