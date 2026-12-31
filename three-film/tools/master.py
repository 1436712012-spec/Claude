"""From negatives to a film you can send.

  master.py print [cut ...]    develop every cut whose negatives are complete; skips prints that are still fresh
  master.py draft [cut ...]    the whole picture at eight frames a second from whatever exists, to judge the teaching before the render is done
  master.py encode [h] [a]     h: H.264 + AAC, one file that plays everywhere.  a: AV1 + Opus, 10 bit, for the projection page
  master.py check <file>       length, frames, loudness, silences, and a contact sheet next to the file
  master.py split <file> <dir> <letter>    self-contained pieces of about six seconds, with a list, for the projection page
  master.py clips <file> <dir>             seven silent loops, one for each thing to do, without the matte

Environment: RENDER (work folder). The finished sound is $RENDER/mix.wav.
"""
import glob, json, os, re, struct, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, HERE)
from kino import film, titles
R = os.environ.get('RENDER', '/tmp/claude-0/s/328614251981/scratchpad/render'); Q = f'{R}/queue'; OUT = f'{R}/out'; N = 96
CODE = [f'{HERE}/kino/{m}.py' for m in ('titles', 'finish', 'lab', 'ink', 'cues', 'film')] + [f'{HERE}/audio/spoken.json']
ROLL = {n: r for n, r, _, _ in film.CUTS}


# ------------------------------------------------------------------ prints
def rolls(cut): return [ROLL[s[0]] for s in titles.SLITS] if cut == 'recap' else [ROLL[cut]] if ROLL[cut] else []


def complete(roll):
    """Has the farm delivered every frame of this roll?"""
    done = set()
    for f in glob.glob(f'{Q}/*__{roll}__*'):
        k, x = os.path.basename(f).rsplit('.', 1)
        if x in ('job', 'run', 'fail'): return False
        if x == 'done': a, b, _ = k.split('__')[2].split('_'); done |= set(range(int(a), int(b)))
    return len(done) >= film.LEN[roll]


def fresh(cut, a):
    p = [f'{R}/{d}/{cut}/{a:05d}.mkv' for d in ('print', 'web')]
    if not all(os.path.exists(q) for q in p): return False
    src = CODE + [f'{HERE}/shots/{film.PART.get(r, (r,))[0]}.py' for r in rolls(cut)] + [q for r in rolls(cut) for q in glob.glob(f'{R}/neg/{r}/*.mkv')]
    return min(os.path.getmtime(q) for q in p) > max(os.path.getmtime(q) for q in src)


def pieces(cut): l = next(c[3] for c in film.CUTS if c[0] == cut); return [(a, min(l, a + N)) for a in range(0, l, N)]


def prints(cuts, workers=4):
    todo, wait = [], []
    for c in cuts or [c[0] for c in film.CUTS]:
        if not all(complete(r) for r in rolls(c)): wait.append(c); continue
        for q in glob.glob(f'{R}/print/{c}/*.mkv') + glob.glob(f'{R}/web/{c}/*.mkv'):
            if int(os.path.basename(q)[:5]) not in [a for a, _ in pieces(c)]: os.remove(q)      # left over from a test
        todo += [(c, a, b) for a, b in pieces(c) if not fresh(c, a)]
    print(len(todo), 'pieces to print;', 'waiting for negatives:', ' '.join(wait) or '-', flush=True); todo.sort(key=lambda q: q[1] - q[2]); t0 = time.time(); bad = []

    def one(j):
        c, a, b = j; r = subprocess.run([sys.executable, '-m', 'kino.finish', 'print', c, str(a), str(b)], cwd=HERE, env={**os.environ, 'LP_NUM_THREADS': '1', 'OPENBLAS_NUM_THREADS': '1'}, capture_output=True, text=True)
        print(f'{time.time() - t0:5.0f}s', r.stdout.strip() or (c, a, b, 'FAILED', r.stderr[-400:]), flush=True)
        if r.returncode: bad.append(j)
    with ThreadPoolExecutor(workers) as ex: list(ex.map(one, todo))
    if bad or wait: sys.exit(f'not complete: failed {bad}, waiting {wait}')


def sketch(cut, a, b):
    """A piece of the draft: every third frame, shown three times."""
    import numpy as np
    from PIL import Image
    from kino import finish
    f0 = film.START[cut]; d = f'{R}/draft/{cut}'; os.makedirs(d, exist_ok=True); k = finish.Bench(); q = f'{d}/{a:05d}'
    ff = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '1280x720', '-r', '24', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '10', '-pix_fmt', 'yuv420p', *TAG, f'{q}.part.mkv'], stdin=subprocess.PIPE)
    for i in range(a, b):
        if (i - a) % 3 == 0: x = np.asarray(Image.fromarray(np.ascontiguousarray(k.frame(f0 + i, (.5,))[0])).resize((1280, 720), Image.LANCZOS)).tobytes()
        ff.stdin.write(x)
    ff.stdin.close(); assert ff.wait() == 0; os.rename(f'{q}.part.mkv', f'{q}.mkv')


def draft(names, workers=4):
    """Whatever is missing or named is sketched again; then the whole picture goes on one small reel with the finished sound."""
    todo = [(c[0], a, b) for c in film.CUTS for a, b in pieces(c[0]) if c[0] in names or not os.path.exists(f'{R}/draft/{c[0]}/{a:05d}.mkv')]; print(len(todo), 'pieces to sketch', flush=True)
    with ThreadPoolExecutor(workers) as ex: r = list(ex.map(lambda j: subprocess.run([sys.executable, __file__, 'sketch', *map(str, j)], env={**os.environ, 'LP_NUM_THREADS': '1', 'OPENBLAS_NUM_THREADS': '1'}).returncode, todo))
    if any(r): sys.exit('draft failed')
    def small(q): subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', q, '-an', '-vf', 'hqdn3d=3:2:6:4', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-aq-mode', '3', '-pix_fmt', 'yuv420p', '-threads', '1', *TAG, q[:-4] + '.mp4'], check=True); return q[:-4] + '.mp4'
    reel('draft'); l = [re.search(r"'(.+)'", q)[1] for q in open(f'{OUT}/draft.txt')]                   # each piece by itself, four at a time
    with ThreadPoolExecutor(workers) as ex: open(f'{OUT}/draft.txt', 'w').write(''.join(f"file '{q}'\n" for q in ex.map(small, l)))
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', f'{OUT}/draft.txt', '-i', f'{R}/mix.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', *META, '-movflags', '+faststart', f'{OUT}/draft_h264.mp4'], check=True)


# ------------------------------------------------------------------ encodes
def reel(kind):
    os.makedirs(OUT, exist_ok=True); p = f'{OUT}/{kind}.txt'; l = [f'{R}/{kind}/{c[0]}/{a:05d}.mkv' for c in film.CUTS for a, _ in pieces(c[0])]; miss = [q for q in l if not os.path.exists(q)]
    if miss: sys.exit(f'{len(miss)} pieces are not printed, first {miss[0]}')
    open(p, 'w').write(''.join(f"file '{q}'\n" for q in l)); return ['-f', 'concat', '-safe', '0', '-i', p]


TAG = ['-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709']; KEY = ['-force_key_frames', 'expr:gte(t,n_forced*6)']; META = ['-metadata', 'title=三：假如丧尸爆发，你能活多久', '-metadata:s:a:0', 'language=chi']


def h264(rate='2120k'):
    """Two passes, a little under 100 MB for the whole picture."""
    v = ['-map', '0:v', '-c:v', 'libx264', '-preset', 'slow', '-b:v', rate, '-maxrate', '6M', '-bufsize', '12M', '-g', '144', '-bf', '4', '-refs', '4', '-aq-mode', '3', '-aq-strength', '.9', '-psy-rd', '1.0:0.12', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.0', *TAG, *KEY, '-passlogfile', f'{OUT}/x264']
    run = lambda *a: subprocess.run(['ffmpeg', '-y', '-v', 'error', '-stats', '-stats_period', '60', *a], check=True)
    run(*reel('web'), *v, '-pass', '1', '-an', '-f', 'null', '/dev/null')
    run(*reel('web'), '-i', f'{R}/mix.wav', *v, '-pass', '2', '-map', '1:a', '-c:a', 'aac', '-b:a', '160k', *META, '-movflags', '+faststart', f'{OUT}/three_h264.mp4')


def av1(crf='30'):
    """Ten bits for the night sky; the grain is measured here and grown again in the viewer's machine."""
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-stats', '-stats_period', '60', *reel('print'), '-i', f'{R}/mix.wav', '-map', '0:v', '-c:v', 'libsvtav1', '-preset', '6', '-crf', crf, '-pix_fmt', 'yuv420p10le', '-g', '144', '-svtav1-params', 'tune=0:film-grain=10:enable-qm=1:qm-min=2:scd=1', *TAG, *KEY,
                    '-map', '1:a', '-c:a', 'libopus', '-b:a', '128k', *META, '-movflags', '+faststart', f'{OUT}/three_av1.mp4'], check=True)


# ------------------------------------------------------------------ inspection
def check(f):
    g = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_format', '-show_streams', '-count_packets', '-of', 'json', f], capture_output=True, text=True).stdout); v, a = [next(s for s in g['streams'] if s['codec_type'] == t) for t in ('video', 'audio')]
    print(os.path.basename(f), f"{int(g['format']['size']) / 1e6:.1f} MB", g['format']['duration'], 's', v['codec_name'], v['pix_fmt'], v['width'], v['height'], v['nb_read_packets'], 'frames', a['codec_name'], a['sample_rate'])
    e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f, '-map', '0:a', '-af', 'ebur128=peak=true,silencedetect=-60dB:d=0.8', '-f', 'null', '-'], capture_output=True, text=True).stderr
    print(re.findall(r'I:\s+\S+ LUFS', e)[-1], re.findall(r'Peak:\s+\S+ dBFS', e)[-1]); print('silence', re.findall(r'silence_(?:start|end): [\d.]+', e))
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', f, '-vf', "fps=1/4,scale=480:-1,tile=8x11", '-frames:v', '1', f[:-4] + '_sheet.jpg'], check=True)
    assert int(v['nb_read_packets']) == film.TOTAL, (v['nb_read_packets'], film.TOTAL)


# ------------------------------------------------------------------ pieces for the page
def boxes(b, i=0, e=None):
    e = len(b) if e is None else e
    while i < e:
        n, k = struct.unpack('>I4s', b[i:i + 8]); h = 8
        if n == 1: n = struct.unpack('>Q', b[i + 8:i + 16])[0]; h = 16
        yield k.decode('latin1'), i, i + h, i + n; i += n


def find(b, path, i=0, e=None):
    k, *rest = path.split('/')
    for q, _, a, z in boxes(b, i, e):
        if q == k:
            if not rest: yield a, z
            else: yield from find(b, '/'.join(rest), a, z)


def split(f, d, letter, least=5.9):
    """Every piece is a complete little film with its own header, carrying the time it belongs to: pieces can be fed to a player one after another, or joined into one file."""
    os.makedirs(d, exist_ok=True); [os.remove(q) for q in glob.glob(f'{d}/{letter}[0-9][0-9].mp4')]; t = f'{d}/{letter}_all.mp4'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', f, '-map', '0', '-c', 'copy', '-movflags', '+frag_keyframe+empty_moov+default_base_moof+negative_cts_offsets', t], check=True); b = open(t, 'rb').read(); os.remove(t)
    top = list(boxes(b)); head = b''.join(b[i:z] for k, i, _, z in top if k in ('ftyp', 'moov')); scale = []
    for a, z in find(b, 'moov/trak/mdia/mdhd'): scale.append(struct.unpack('>I', b[a + (20 if b[a] else 12):][:4])[0])
    frag, i = [], 0
    for n, (k, s, a, z) in enumerate(top):
        if k != 'moof': continue
        x, _ = next(find(b, 'traf/tfdt', a, z)); at = struct.unpack('>Q' if b[x] else '>I', b[x + 4:][:8 if b[x] else 4])[0] / scale[0]; frag.append((at, b[s:top[n + 1][3]]))
    out = []
    for at, x in frag:
        if not out or at - out[-1][0] >= least: out.append([at, b''])
        out[-1][1] += x
    for n, (at, x) in enumerate(out): open(f'{d}/{letter}{n:02d}.mp4', 'wb').write(head + x)
    m = dict(at=[round(q[0], 4) for q in out], head=len(head), bytes=sum(len(q[1]) for q in out) + len(head)); json.dump(m, open(f'{d}/{letter}.json', 'w')); print(letter, len(out), 'pieces', f"{m['bytes'] / 1e6:.1f} MB, largest {max(len(q[1]) for q in out) / 1e6:.1f} MB", m['at'][:4]); return m


#        the crowd      the stairs     lock, block    the sum        the wound      what to eat    three flashes
LOOPS = [(50.9, 8.1), (87.5, 6.2), (93.75, 8.25), (144.3, 7.0), (171.2, 5.9), (211.1, 7.0), (231.5, 9.0)]


def clips(f, d):
    os.makedirs(d, exist_ok=True)
    def one(i): a, n = LOOPS[i]; subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', str(a), '-i', f, '-t', str(n), '-an', '-vf', 'crop=iw:iw*804/1920,scale=1280:536:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-aq-mode', '3', '-pix_fmt', 'yuv420p', *TAG, '-movflags', '+faststart', f'{d}/{i + 1}.mp4'], check=True)
    with ThreadPoolExecutor(3) as ex: list(ex.map(one, range(len(LOOPS))))
    print([f"{os.path.getsize(f'{d}/{i + 1}.mp4') / 1e3:.0f} KB" for i in range(len(LOOPS))])


if __name__ == '__main__':
    v = sys.argv
    if v[1] == 'print': prints(v[2:])
    elif v[1] == 'draft': draft(v[2:])
    elif v[1] == 'sketch': sketch(v[2], int(v[3]), int(v[4]))
    elif v[1] == 'encode':
        with ThreadPoolExecutor(2) as ex: [q.result() for q in [ex.submit(dict(h=h264, a=av1)[k]) for k in (v[2:] or ['h', 'a'])]]
    elif v[1] == 'check': check(v[2])
    elif v[1] == 'split': split(*v[2:5])
    elif v[1] == 'clips': clips(*v[2:4])
