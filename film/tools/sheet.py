"""Contact sheet of still frames: python sheet.py out.jpg height a.ppm b.ppm ..."""
import sys
from PIL import Image
out, h, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f).convert("RGB") for f in files]
ims = [i.resize((round(i.width * h / i.height), h), Image.LANCZOS) for i in ims]
s = Image.new("RGB", (sum(i.width for i in ims) + 6 * (len(ims) - 1), h), (40, 40, 40)); x = 0
for i in ims: s.paste(i, (x, 0)); x += i.width + 6
s.save(out, quality=92)
