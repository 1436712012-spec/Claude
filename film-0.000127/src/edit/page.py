#!/usr/bin/env python3
"""One edition of the screening page, ready to be uploaded: page.py <web dir> <out dir> <tier> <tier>

  h m   the wide film in two qualities, for large screens
  m v   for phones: wide and upright. The page asks for the framing that fits the way the phone is held
The pieces come from <web dir>/film (segment.py). An edition may hold 256 MiB at most."""
import sys, os, re, shutil
web, out, tiers = sys.argv[1], sys.argv[2], sys.argv[3:]; shutil.rmtree(out, ignore_errors=True); total = []
want = lambda f: not f.startswith('film/') or f == 'film/small.mp4' or (f == 'film/small_v.mp4' and 'v' in tiers) or re.fullmatch(rf"film/[{''.join(tiers)}](\d\d\.mp4|\.json)", f)
for d, _, fs in os.walk(web):
    for f in fs:
        rel = os.path.relpath(os.path.join(d, f), web)
        if not want(rel): continue
        to = os.path.join(out, rel); os.makedirs(os.path.dirname(to), exist_ok=True)
        if rel == 'index.html':
            s = open(os.path.join(d, f), encoding='utf8').read(); s, n = re.subn(r'data-tiers="[^"]*"', f'data-tiers="{" ".join(tiers)}"', s); assert n == 1; open(to, 'w', encoding='utf8').write(s)
        else:
            try: os.link(os.path.join(d, f), to)
            except OSError: shutil.copy2(os.path.join(d, f), to)
        total.append(os.path.getsize(to))
print(f'{out}: {len(total)} files, {sum(total) / 2 ** 20:.1f} MiB of 256')
assert sum(total) < 256 * 2 ** 20, 'too large'
