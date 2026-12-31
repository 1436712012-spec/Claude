#!/usr/bin/env python3
"""The three sentences that stand in the water at the end of the upright film: title_v.fimg, one sentence per channel.

  title_v.py <fonts dir> <title_v.fimg>

Every sentence is one column of five characters with a gap where the comma is spoken. The renderer (s_end.h) places, ripples and times them; the layout here and there must agree:
a texture covers .10 x .36 half-heights, a character is .050 high, the pitch is .0605 and the gap .55 of a pitch."""
import sys, struct, numpy as np
from PIL import Image, ImageDraw, ImageFont
fonts, out = sys.argv[1:3]; HH = 1920; W, H = round(.10 * HH), round(.36 * HH); size, pitch = .050 * HH, .0605 * HH  # twice the pixels of the finished film
ft = ImageFont.truetype(f'{fonts}/NotoSerifSC%5Bwght%5D.ttf', round(size)); ft.set_variation_by_axes([600]); a = np.zeros((H, W, 3), np.float32)
for c, s in enumerate(('过去读懂它', '现在做好它', '未来抬头看')):
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for j, ch in enumerate(s): d.text((W / 2, (.5 + j + (.55 if j > 1 else 0)) * pitch), ch, font=ft, fill=255, anchor='mm')
    a[..., c] = np.asarray(im, np.float32) / 255
open(out, 'wb').write(b'FIMG' + struct.pack('<4i', W, H, 3, 3) + a.astype('<f2').tobytes()); print(out, W, H)
