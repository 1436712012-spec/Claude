#!/usr/bin/env python3
"""After a correction: make only those pieces of the page's film again that hold corrected frames, and leave the other files as they are.

  repiece.py <picture of the tier, old.mp4> <new intermediate.mp4> <sound.m4a> <film dir> <tier> <maxrate kbps> <x264 params> <first:count,...> [preset=slow] [gop=48]
Every piece is a complete file with its own header, so a new one may stand between two old ones. Neighbouring pieces are encoded together, in two passes, at the rate the
old ones had. pieces.json gives the moments; the table of the tier in <film dir> gets the new sizes. Needs PyAV."""
import sys, os, subprocess, json, shutil, tempfile, av
old, new, sound, film, tier, maxrate, xp, ranges = sys.argv[1:9]; opt = dict(a.split('=', 1) for a in sys.argv[9:]); gop = int(opt.get('gop', 48)); here = os.path.dirname(os.path.abspath(__file__)); TB = 1000   # one picture in the 24000 time base
def packets(fn):
    c = av.open(fn); s = c.streams.video[0]; k = s.time_base.denominator // 24; P = [(bytes(p), p.pts * TB // k, p.dts * TB // k, p.is_keyframe) for p in c.demux(s) if p.dts is not None]; c.close(); return P
P = packets(old); n = len(P); table = json.load(open(f'{film}/{tier}.json')); cut = [round(x[0] * 24) for x in table['segments']] + [n]; want = [tuple(map(int, x.split(':'))) for x in ranges.split(',')]
assert cut == [round(x[0] * 24) for x in json.load(open(f'{here}/pieces.json'))['segments']] + [n] and all(P[k][3] and P[k][1] == k * TB + P[0][1] for k in cut[:-1])
hit = [i for i in range(len(cut) - 1) if any(cut[i] < a + m and cut[i + 1] > a for a, m in want)]; runs = []
for i in hit: runs[-1].append(i) if runs and runs[-1][-1] == i - 1 else runs.append([i])
for run in runs:
    a, b = cut[run[0]], cut[run[-1] + 1]; kbps = sum(len(p[0]) for p in P[a:b]) * 8 * 24 / (b - a) / 1000; tmp = tempfile.mkdtemp(dir=os.path.dirname(os.path.abspath(old))); part = f'{tmp}/part.mp4'
    force = ','.join('%.4f' % ((cut[i] - a - .4) / 24) for i in run[1:]); more = ['-force_key_frames', force] if force else []
    for no in (1, 2):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '%.4f' % max(0, (a - .4) / 24), '-i', new, '-frames:v', str(b - a), '-an', '-c:v', 'libx264', '-preset', opt.get('preset', 'slow'), '-b:v', f'{kbps:.0f}k', '-maxrate', f'{maxrate}k', '-bufsize', f'{2 * int(maxrate)}k', '-g', str(gop), '-keyint_min', str(gop // 2), *more,
                        '-flags', '+cgop', '-x264-params', xp, '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-video_track_timescale', '24000', '-pass', str(no), '-passlogfile', f'{tmp}/log'] + (['-f', 'null', '-'] if no == 1 else [part]), check=True)
    Q = packets(part); assert len(Q) == b - a and Q[0][1] == 0 and all(Q[cut[i] - a][3] for i in run); L = P[:a] + [(d, p + a * TB + P[0][1], t + a * TB + P[0][1], k) for d, p, t, k in Q] + P[b:]
    assert all(L[i][2] < L[i + 1][2] for i in range(n - 1)) and sorted(p[1] for p in L) == [P[0][1] + i * TB for i in range(n)], 'the order of the pictures is broken'
    # a whole film with the header of the new part: only the new pieces are taken from it, and they sit exactly where the old ones did
    i = av.open(part); src = i.streams.video[0]; o = av.open(f'{tmp}/v.mp4', 'w', format='mp4', options={'video_track_timescale': '24000'}); s = o.add_stream_from_template(src)
    for d, pts, dts, key in L: p = av.Packet(d); p.stream = s; p.time_base = src.time_base; k = src.time_base.denominator // 24; p.pts = pts * k // TB; p.dts = dts * k // TB; p.duration = k; p.is_keyframe = key; o.mux(p)
    o.close(); i.close(); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{tmp}/v.mp4', '-i', sound, '-map', '0:v', '-map', '1:a', '-c', 'copy', '-video_track_timescale', '24000', f'{tmp}/film.mp4'], check=True)
    subprocess.run([sys.executable, f'{here}/segment.py', f'{tmp}/film.mp4', f'{tmp}/cut', tier, f'{here}/pieces.json'], check=True, stdout=subprocess.DEVNULL); t = json.load(open(f'{tmp}/cut/{tier}.json')); assert t['codec'] == table['codec']
    for i in run: f = f'{tier}{i:02d}.mp4'; print(f, table['segments'][i], '->', t['segments'][i], flush=True); assert abs(t['segments'][i][0] - table['segments'][i][0]) < 1e-3; shutil.move(f'{tmp}/cut/{f}', f'{film}/{f}'); table['segments'][i][1] = t['segments'][i][1]
    shutil.rmtree(tmp)
json.dump(table, open(f'{film}/{tier}.json', 'w')); print(tier, sum(x[1] for x in table['segments']), 'bytes in', len(table['segments']), 'pieces')
