#!/usr/bin/env python3
"""Put the finished pieces together: decode -> finish (titles, grain, dither) -> x264, many stretches at a time, then join and add the sound.

  master.py <pieces dir> <cuts.txt> <layers.bin> <finish binary> <out.mp4> [key=value ...]

  audio=mix.wav   crf=17  or  kbps=1700 (two passes)   preset=slow   grain=1   bits=8   jobs=4   cuts=1,3   work=<dir>   x264=<extra params>   gop=48   abr=256   size=1280x536   frame=1080x1920 (the shape of the pieces, when it is not 1920x804)
Stretches are finished one by one in the work directory and are not made twice."""
import os, sys, subprocess, threading, queue, time, hashlib
pieces, cutfile, layers, finish, out = sys.argv[1:6]; pieces = os.path.abspath(pieces); opt = dict(a.split('=', 1) for a in sys.argv[6:]); O = lambda k, d: type(d)(opt.get(k, d))
(W, H), FPS = map(int, opt.get('frame', '1920x804').split('x')), 24
only = [int(x) for x in opt['cuts'].split(',')] if 'cuts' in opt else None
# ---- the pieces, in order, without a hole
cuts = [(int(f[0]), f[1], int(f[2]), int(f[3])) for f in (l.split() for l in open(cutfile)) if len(f) >= 4 and not f[0].startswith('#')]
have = {}
for fn in os.listdir(pieces):
    if fn.endswith('.mkv') and '.part' not in fn: k, rest = fn.split('_', 1); shot, a, m = rest[:-4].rsplit('_', 2); have.setdefault((int(k), shot), []).append((int(a), int(m), fn))
seq = []
for k, shot, start, n in cuts:
    if only is not None and k not in only: continue
    at = 0
    for a, m, fn in sorted(have.get((k, shot), [])):
        if a != at: sys.exit(f'cut {k} {shot}: frame {at} is missing (next piece starts at {a})')
        seq.append((start + a, m, fn)); at += m
    if at != n: sys.exit(f'cut {k} {shot}: {at} of {n} frames')
if only is None:
    e = 0
    for s, m, fn in seq:
        if s != e: sys.exit(f'{fn}: starts at {s}, expected {e}')
        e += m
# ---- stretches of about ten seconds that never run across a cut: a cut made again later touches nothing but its own stretches
jobs, cur = [], []; firsts = {c[2] for c in cuts}
for p in seq:
    if cur and (p[0] in firsts or p[0] != cur[-1][0] + cur[-1][1] or sum(q[1] for q in cur) >= O('stretch', 240)): jobs.append(cur); cur = []
    cur.append(p)
if cur: jobs.append(cur)
bits, grain, preset, gop = O('bits', 8), O('grain', 1.), O('preset', 'slow'), O('gop', 48); kbps = O('kbps', 0); crf = O('crf', 17.)
xp = O('x264', 'aq-mode=3:aq-strength=0.8:deblock=-2,-2:psy-rd=1.0,0.15:qcomp=0.65:bframes=5:ref=5'); tag = hashlib.md5(f'{bits}{grain}{preset}{gop}{kbps}{crf}{xp}{os.path.getmtime(layers)}'.encode()).hexdigest()[:8]
size = O('size', f'{W}x{H}'); small = size != f'{W}x{H}'; fb = 10 if small else bits; vin = 'yuv420p10le' if fb == 10 else 'yuv420p'   # a smaller film is scaled from ten bits and dithered once, at its own size
if small: tag = hashlib.md5((tag + size).encode()).hexdigest()[:8]
work = O('work', out + '.work'); os.makedirs(work, exist_ok=True); vf = 'yuv420p10le' if bits == 10 else 'yuv420p'
Q = queue.Queue(); [Q.put((i, j)) for i, j in enumerate(jobs)]; bad = []; t0 = time.time(); done = [0]; total = sum(q[1] for q in seq); lock = threading.Lock()
def one(i, j):
    f0, n = j[0][0], sum(q[1] for q in j); key = hashlib.md5(' '.join(f'{q[2]}:{os.path.getmtime(pieces + "/" + q[2])}' for q in j).encode()).hexdigest()[:6]; base = f'{work}/{tag}_{f0:05d}_{n:04d}_{key}'; fn = base + '.mp4'
    if os.path.exists(fn): return fn
    with open(base + '.txt', 'w') as f: f.writelines(f"file '{pieces}/{q[2]}'\n" for q in j)
    def run(extra, dst):
        a = subprocess.Popen(['ffmpeg', '-v', 'error', '-threads', '1', '-f', 'concat', '-safe', '0', '-i', base + '.txt', '-f', 'rawvideo', '-pix_fmt', 'yuv444p10le', '-'], stdout=subprocess.PIPE)
        b = subprocess.Popen([finish, layers, str(f0), str(W), str(H), str(grain), str(fb)], stdin=a.stdout, stdout=subprocess.PIPE); a.stdout.close()
        c = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', vin, '-s', f'{W}x{H}', '-r', str(FPS), '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-i', '-'] + (['-vf', f"scale={size.replace('x', ':')}:flags=lanczos+accurate_rnd+full_chroma_int:sws_dither=ed"] if small else []) + ['-c:v', 'libx264', '-threads', '1',
              '-preset', preset, '-g', str(gop), '-keyint_min', str(min(gop, 24)), '-flags', '+cgop', '-x264-params', xp] + extra + ['-pix_fmt', vf, '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-video_track_timescale', '24000'] + dst, stdin=b.stdout); b.stdout.close()
        return c.wait() | b.wait() | a.wait()
    part = f'{base}.{os.getpid()}.part.mp4'   # two runs at the same time must not write into one file
    r = (run(['-b:v', f'{kbps}k', '-maxrate', f'{kbps * 3}k', '-bufsize', f'{kbps * 6}k', '-pass', '1', '-passlogfile', base], ['-f', 'null', '-']) or run(['-b:v', f'{kbps}k', '-maxrate', f'{kbps * 3}k', '-bufsize', f'{kbps * 6}k', '-pass', '2', '-passlogfile', base], ['-an', part])) if kbps else run(['-crf', str(crf)], ['-an', part])
    if not r:   # as many pictures as went in, and nothing a decoder stumbles over
        p = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '1', '-i', part, '-f', 'null', '-', '-progress', 'pipe:1'], capture_output=True, text=True); r = p.stderr.strip() or [l for l in p.stdout.split() if l.startswith('frame=')][-1:] != [f'frame={n}']
    if r: bad.append(f'{fn} {r}'); return None
    os.rename(part, fn); return fn
files = {}
def worker():
    while True:
        try: i, j = Q.get_nowait()
        except queue.Empty: return
        files[i] = one(i, j)
        with lock: done[0] += sum(q[1] for q in j); print(f'{done[0]}/{total} frames  {time.time() - t0:.0f} s', flush=True)
T = [threading.Thread(target=worker) for _ in range(O('jobs', 4))]; [t.start() for t in T]; [t.join() for t in T]
if bad: sys.exit('failed: ' + ' '.join(bad))
lst = f'{work}/{tag}_all.txt'; open(lst, 'w').writelines(f"file '{os.path.abspath(files[i])}'\n" for i in range(len(jobs)))
au = opt.get('audio'); cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst] + (['-i', au, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', f"{O('abr', 256)}k"] if au else []) + ['-c:v', 'copy', '-video_track_timescale', '24000', '-movflags', '+faststart', '-metadata', 'title=0.000127', out]
subprocess.run(cmd, check=True); n = os.path.getsize(out); print(f'{out}  {n / 1e6:.1f} MB  {n * 8 / (total / FPS) / 1e6:.2f} Mb/s  {total} frames')
