#!/usr/bin/env python3
"""One edition of the screening page, ready to be uploaded: page.py <web dir> <film dir> <out dir> <tier> <tier>

  h m   the wide film in two qualities, for large screens
  m v   for phones: wide and upright. The page asks for the framing that fits the way the phone is held
The pieces come from <film dir> (segment.py). An edition may hold 256 MiB at most."""
import sys, os, re, shutil
web, film, out, tiers = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]; shutil.rmtree(out, ignore_errors=True); total = []
want = lambda f: not f.startswith('film/') or f == 'film/small.mp4' or (f == 'film/small_v.mp4' and 'v' in tiers) or re.fullmatch(rf"film/[{''.join(tiers)}](\d\d\.mp4|\.json)", f)
files = [(d, f, os.path.relpath(os.path.join(d, f), web)) for d, _, fs in os.walk(web) for f in fs if not os.path.relpath(d, web).startswith('film')] + [(film, f, 'film/' + f) for f in os.listdir(film)]
for d, f, rel in sorted(files, key=lambda x: x[2]):
    if not want(rel): continue
    to = os.path.join(out, rel); os.makedirs(os.path.dirname(to), exist_ok=True)
    if rel == 'index.html':
        s = open(os.path.join(d, f), encoding='utf8').read(); s, n = re.subn(r'data-tiers="[^"]*"', f'data-tiers="{" ".join(tiers)}"', s); assert n == 1
        if 'v' in tiers:
            for a, b in [('<title>0.000127</title>', '<title>0.000127 手机版</title>'), ('content="A cinematic short film, six and a half minutes long, about', 'content="Phone edition of a cinematic short film, six and a half minutes long: turn the phone and the same moment is framed anew, upright or wide. It is about')]: assert s.count(a) == 1; s = s.replace(a, b)
        open(to, 'w', encoding='utf8').write(s)
    else:
        try: os.link(os.path.join(d, f), to)
        except OSError: shutil.copy2(os.path.join(d, f), to)
    total.append(os.path.getsize(to))
print(f'{out}: {len(total)} files, {sum(total) / 2 ** 20:.1f} MiB of 256')
assert sum(total) < 256 * 2 ** 20, 'too large'
