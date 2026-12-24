"""Cut the two brush faces down to the characters the game really writes.

usage: python3 -I tools/fonts.py        (needs fonttools and brotli)
Sources are fetched once (Google Fonts, npm; both faces are SIL OFL 1.1) and kept outside the repository.
"""
import glob, io, os, re, subprocess, sys, tarfile, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'test', '.cache', 'fonts')
MASHAN = 'https://fonts.gstatic.com/s/mashanzheng/v18/NaPecZTRCLxvwo41b4gvzkXaRMQ.ttf'
WENKAI = 'https://registry.npmjs.org/lxgw-wenkai-webfont/-/lxgw-wenkai-webfont-1.7.0.tgz'  # simplified glyphs, cut into a hundred pieces
chars = set(map(chr, range(32, 127))) | set('，。、；：？！“”‘’（）《》…—·×●　％＋－')
for base, _, files in os.walk(os.path.join(ROOT, 'src')):
    for f in files:
        if f.endswith(('.ts', '.css')):
            for line in open(os.path.join(base, f), encoding='utf8'):
                code = re.sub(r'(^|\s)//.*$|/\*.*?\*/', '', line)
                chars |= {c for c in code if ord(c) > 0x2e7f}
os.makedirs(CACHE, exist_ok=True); os.makedirs(os.path.join(ROOT, 'assets', 'fonts'), exist_ok=True)
from fontTools.ttLib import TTFont
from fontTools import merge

def cut(src, out, text):
    subprocess.run([sys.executable, '-m', 'fontTools.subset', src, '--text=' + ''.join(sorted(text)), '--flavor=woff2' if out.endswith('woff2') else '--flavor=', '--layout-features=*', '--no-hinting', '--drop-tables+=GSUB,GPOS,GDEF,vhea,vmtx', '--output-file=' + out], check=True)
def report(name, out):
    have = TTFont(out).getBestCmap(); print(f'{name}: {len(chars)} characters, {os.path.getsize(out) // 1024} KB, missing: {"".join(sorted(c for c in chars if ord(c) not in have and c != "　")) or "none"}')

out = os.path.join(ROOT, 'assets', 'fonts', 'mashan.woff2'); src = os.path.join(CACHE, 'mashan.ttf')
if not os.path.exists(src): urllib.request.urlretrieve(MASHAN, src)
cut(src, out, chars); report('mashan', out)

pieces = os.path.join(CACHE, 'wenkai'); os.makedirs(pieces, exist_ok=True)
if not glob.glob(pieces + '/*.woff2'):
    with tarfile.open(fileobj=io.BytesIO(urllib.request.urlopen(WENKAI).read())) as t:
        for m in t.getmembers():
            if re.search(r'/lxgwwenkai-regular-subset-\d+\.woff2$', m.name): open(os.path.join(pieces, os.path.basename(m.name)), 'wb').write(t.extractfile(m).read())
parts, left = [], set(chars)
for f in sorted(glob.glob(pieces + '/*.woff2')):
    have = {c for c in left if ord(c) in TTFont(f).getBestCmap()}
    if have: part = os.path.join(CACHE, f'part{len(parts)}.ttf'); cut(f, part, have); parts.append(part); left -= have
whole = os.path.join(CACHE, 'wenkai.ttf'); merge.Merger().merge(parts).save(whole)
out = os.path.join(ROOT, 'assets', 'fonts', 'wenkai.woff2'); cut(whole, out, chars); report('wenkai', out)
for f in parts: os.remove(f)
