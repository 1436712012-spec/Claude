#!/usr/bin/env python3
"""Cut a film into short MP4 files that a page can stream (Media Source Extensions).

  segment.py <film.mp4> <out dir> <prefix> [seconds per file | table.json of another tier, to be cut at the same moments]
Every file begins with the same header, so each is a complete MP4 and can be opened by itself. Prints the table the page needs."""
import sys, os, struct, subprocess, json, re
src, out, pre = sys.argv[1:4]; arg = sys.argv[4] if len(sys.argv) > 4 else '6'; like = [x[0] for x in json.load(open(arg))['segments']] if arg.endswith('.json') else None; want = 6. if like else float(arg); os.makedirs(out, exist_ok=True); frag = f'{out}/{pre}.frag'
# negative composition offsets: the first picture is shown at exactly 0, not two frames late
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-map', '0:v', '-map', '0:a?', '-c', 'copy', '-movflags', '+frag_keyframe+empty_moov+default_base_moof+negative_cts_offsets', '-f', 'mp4', frag], check=True)
d = open(frag, 'rb').read(); os.remove(frag)
def boxes(b, a=0, e=None):
    e = len(b) if e is None else e
    while a < e:
        n, t = struct.unpack('>I4s', b[a:a + 8]); h = 8
        if n == 1: n = struct.unpack('>Q', b[a + 8:a + 16])[0]; h = 16
        if n == 0: n = e - a
        yield t.decode('latin1'), a, a + h, a + n; a += n
def find(b, path, a, e):
    for t, s, i, x in boxes(b, a, e):
        if t == path[0]: yield from ([(s, i, x)] if len(path) == 1 else find(b, path[1:], i, x))
top = list(boxes(d)); head = b''.join(d[a:e] for t, a, i, e in top if t in ('ftyp', 'moov')); mo = next(x for x in top if x[0] == 'moov')
scale = {}
for s, i, e in find(d, ['trak'], mo[2], mo[3]):
    tk = next(find(d, ['tkhd'], i, e)); mh = next(find(d, ['mdia', 'mdhd'], i, e)); v1 = d[tk[1]]; tid = struct.unpack('>I', d[tk[1] + (20 if v1 else 12):][:4])[0]; v1 = d[mh[1]]; scale[tid] = (struct.unpack('>I', d[mh[1] + (20 if v1 else 12):][:4])[0], d[next(find(d, ['mdia', 'hdlr'], i, e))[1] + 8:][:4])
vid = next(k for k, v in scale.items() if v[1] == b'vide')
fr = []                                                              # (start time, bytes) of every fragment; it starts with a key frame
for k, (t, a, i, e) in enumerate(top):
    if t != 'moof': continue
    t0 = None
    for s, i2, e2 in find(d, ['traf'], i, e):
        th = next(find(d, ['tfhd'], i2, e2)); td = next(find(d, ['tfdt'], i2, e2)); tid = struct.unpack('>I', d[th[1] + 4:][:4])[0]
        if tid == vid: t0 = (struct.unpack('>Q', d[td[1] + 4:][:8])[0] if d[td[1]] else struct.unpack('>I', d[td[1] + 4:][:4])[0]) / scale[vid][0]
    n = top[k + 1]; assert n[0] == 'mdat'; body = d[a:e] + d[n[1]:n[3]]
    if t0 is None: fr[-1][1].append(body)
    else: fr.append((t0, [body]))
total = float(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.split()[0])
groups = []
for t0, b in fr:
    if (any(abs(t0 - x) < .01 for x in like) if like else not groups or t0 - groups[-1][0] >= want - 1e-3): groups.append((t0, []))
    groups[-1][1].extend(b)
for f in os.listdir(out):
    if re.fullmatch(re.escape(pre) + r'\d+\.mp4', f): os.remove(f'{out}/{f}')
assert not like or len(groups) == len(like), f'{len(groups)} of the {len(like)} cuts begin with a key frame'
tab = []
for k, (t0, b) in enumerate(groups):
    x = head + b''.join(b); open(f'{out}/{pre}{k:02d}.mp4', 'wb').write(x); tab.append([round(t0, 4), len(x)])
i = d.index(b'avcC'); codec = 'avc1.' + d[i + 5:i + 8].hex(); json.dump({'codec': codec, 'duration': round(total, 4), 'segments': tab}, open(f'{out}/{pre}.json', 'w'))
print(f'{len(tab)} files  {sum(t[1] for t in tab) / 1e6:.1f} MB  largest {max(t[1] for t in tab) / 1e6:.2f} MB  {codec}  {total:.3f} s')
