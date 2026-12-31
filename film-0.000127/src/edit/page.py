#!/usr/bin/env python3
"""The screening page, ready to be uploaded: page.py <web dir> <film dir> <out dir> <tier>… [ids=<table.json>] [short=<dir>] [short_ids=<table.json>]

  h m   the wide film, fine and light       u v   the upright film for phones, fine and light
The pieces come from <film dir> (segment.py). A page's own files may hold 256 MiB; the wide film fills that, so the upright one is kept
with the page's assets, which have an allowance of their own. ids= is a table {file name: asset id}: the files named in it are left out,
and the page asks for them at /_blob/<id> instead. short= is the folder with the pieces of the ninety-second film, which the page opens with; short_ids= its table of ids."""
import sys, os, re, shutil, json
arg = [a for a in sys.argv[1:] if '=' not in a]; opt = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); web, film, out, tiers = arg[0], arg[1], arg[2], arg[3:]; ids, sid = (json.load(open(opt[k])) if k in opt else {} for k in ('ids', 'short_ids'))
assert all(re.fullmatch('[0-9a-f]{32}', i) for i in [*ids.values(), *sid.values()]), 'not an asset id'; shutil.rmtree(out, ignore_errors=True); total = []
want = lambda f: os.path.basename(f) not in ids and (not f.startswith('film/') or f == 'film/small.mp4' or (f == 'film/small_v.mp4' and 'v' in tiers) or re.fullmatch(rf"film/[{''.join(tiers)}](\d\d\.mp4|\.json)", f))
files = [(d, f, os.path.relpath(os.path.join(d, f), web)) for d, _, fs in os.walk(web) for f in fs if not os.path.relpath(d, web).startswith('film')] + [(film, f, 'film/' + f) for f in os.listdir(film)]
for d, f, rel in sorted(files, key=lambda x: x[2]):
    if not want(rel): continue
    to = os.path.join(out, rel); os.makedirs(os.path.dirname(to), exist_ok=True); tier = re.fullmatch(r'film/(\w)\.json', rel)
    if rel == 'index.html':
        s = open(os.path.join(d, f), encoding='utf8').read(); s, n = re.subn(r'data-tiers="[^"]*"', f'data-tiers="{" ".join(tiers)}"', s); assert n == 1
        if 'v' in tiers: a = ' Black night sky, stars'; assert s.count(a) == 1; s = s.replace(a, ' On a phone it has an upright framing of its own: turn the phone and the same moment is framed anew.' + a)
        open(to, 'w', encoding='utf8').write(s)
    elif tier and f'{tier[1]}00.mp4' in ids:
        t = json.load(open(os.path.join(d, f))); t['at'] = [ids[f'{tier[1]}{i:02d}.mp4'] for i in range(len(t['segments']))]
        if tier[1] == 'v': t['single'] = ids['small_v.mp4']
        json.dump(t, open(to, 'w'))
    else:
        try: os.link(os.path.join(d, f), to)
        except OSError: shutil.copy2(os.path.join(d, f), to)
    total.append(os.path.getsize(to))
if 'short' in opt:
    d = opt['short']; os.makedirs(out + '/short', exist_ok=True)
    for q in tiers:
        t = json.load(open(f'{d}/{q}.json')); one = {'m': 'small.mp4', 'v': 'small_v.mp4'}.get(q); mine = [f'{q}{i:02d}.mp4' for i in range(len(t['segments']))]
        if sid: t['at'] = [sid[f] for f in mine]; t.update(single=sid[one]) if one else None
        else: [shutil.copy2(f'{d}/{f}', f'{out}/short/{f}') for f in mine + ([one] if one else [])]
        json.dump(t, open(f'{out}/short/{q}.json', 'w'))
    total += [os.path.getsize(f'{out}/short/{f}') for f in os.listdir(out + '/short')]; ids = {**ids, **{'short ' + k: v for k, v in sid.items()}}
print(f'{out}: {len(total)} files, {sum(total) / 2 ** 20:.2f} MiB of 256' + (f', and {len(ids)} assets' if ids else ''))
assert sum(total) < 256 * 2 ** 20, 'too large'
