"""最终合成：成片帧 → （4K：Lanczos 放大 + 锐化 + 4K 新颗粒）→ 原生分辨率字幕 → 编码。
用法：vpy finish.py 输出.mp4 --k 1|2 [--a 0 --b 172] [--audio mix.wav] [--clean 无字] [--clear 看得懂版：补说明字] [--crf 15] [--preset slow] [--draft 缺帧用黑/最近帧]"""
import sys, os, argparse, subprocess, time; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'engine')]
import numpy as np, cv2; from concurrent.futures import ThreadPoolExecutor; import cut, titles
FIN = os.path.join(HERE, '..', 'cache', 'final'); W, H = 1920, 804; MISS = []
def src(f, draft=False):
    s = [s for s in cut.SHOT.values() if round(s.t0 * 24) <= f < round(s.t1 * 24)]
    if not s: return np.zeros((H, W, 3), np.uint8)
    p = f'{FIN}/{s[0].name}/{f:05d}.png'; im = cv2.imread(p)
    if im is None:
        MISS.append(f)
        if not draft: raise SystemExit(f'缺帧 {p}')
        d = f'{FIN}/{s[0].name}'; L = sorted(int(x[:5]) for x in os.listdir(d) if x.endswith('.png') and x[5] == '.') if os.path.isdir(d) else []; im = cv2.imread(f'{d}/{min(L, key=lambda q: abs(q - f)):05d}.png') if L else None
        if im is None: im = np.zeros((H, W, 3), np.uint8)
    return im[..., ::-1]
_G = None
def grain4k(img, f, k):
    """放大后的画面补一层属于新分辨率的细颗粒，亮部少、暗部多，避免 4K 看起来糊成一片"""
    global _G
    if _G is None: r = np.random.default_rng(11); g = r.normal(0, 1, (2048, 2048)).astype(np.float32); g = cv2.GaussianBlur(np.pad(g, 16, mode='wrap'), (0, 0), .75)[16:-16, 16:-16]; _G = g / g.std()
    r = np.random.default_rng(9000 + f); h, w = img.shape[:2]; oy, ox = r.integers(0, 2048, 2); g = np.take(np.take(_G, (np.arange(h) + oy) % 2048, 0), (np.arange(w) + ox) % 2048, 1); x = img.astype(np.float32); l = x.max(-1); a = 1.1 + 2.0 * np.clip(l / 90, 0, 1) * np.clip((255 - l) / 150, 0, 1); a *= np.clip(l / 6, 0, 1); return np.clip(x + (g * a)[..., None] + .5, 0, 255).astype(np.uint8)
def frame(f, k, clean, draft):
    im = src(f, draft); t = f / 24
    if k != 1:
        im = cv2.resize(im, (int(W * k), int(H * k)), interpolation=cv2.INTER_LANCZOS4); b = cv2.GaussianBlur(im, (0, 0), 1.5); im = cv2.addWeighted(im, 1.42, b, -.42, 0); im = grain4k(im, f, k)
    return im if clean else titles.overlay(np.ascontiguousarray(im), t, float(k))
def main():
    p = argparse.ArgumentParser(); p.add_argument('out'); p.add_argument('--k', type=int, default=1); p.add_argument('--a', type=float, default=0.); p.add_argument('--b', type=float, default=cut.END); p.add_argument('--audio'); p.add_argument('--clean', action='store_true'); p.add_argument('--clear', action='store_true'); p.add_argument('--draft', action='store_true'); p.add_argument('--crf', default='15'); p.add_argument('--preset', default='slow'); p.add_argument('--thr', type=int, default=3); p.add_argument('--maxrate', default=''); o = p.parse_args(); titles.CLEAR = o.clear
    f0, f1 = round(o.a * 24), round(o.b * 24); w, h = W * o.k, H * o.k; mr = ['-maxrate', o.maxrate, '-bufsize', o.maxrate.replace('M', '') + 'M'] if o.maxrate else []
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-r', '24', '-i', '-'] + (['-ss', str(o.a), '-t', str(o.b - o.a), '-i', o.audio] if o.audio else []) + ['-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-preset', o.preset, '-crf', o.crf, *mr, '-profile:v', 'high', '-tune', 'film', '-x264-params', 'aq-mode=3:deblock=-1,-1:keyint=48', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'] + (['-c:a', 'aac', '-b:a', '320k', '-ar', '48000'] if o.audio else []) + ['-movflags', '+faststart', o.out]
    e = subprocess.Popen(cmd, stdin=subprocess.PIPE); q = time.time(); n = 0
    with ThreadPoolExecutor(o.thr) as ex:
        it = iter(range(f0, f1)); pend = [ex.submit(frame, f, o.k, o.clean, o.draft) for _, f in zip(range(o.thr * 2), it)]
        while pend:
            e.stdin.write(pend.pop(0).result().tobytes()); n += 1; f = next(it, None); f is not None and pend.append(ex.submit(frame, f, o.k, o.clean, o.draft))
            if n % 240 == 0: print(n, f1 - f0, round(n / (time.time() - q), 1), 'fps', flush=True)
    e.stdin.close(); r = e.wait(); print('编码', r, n, '帧', round(time.time() - q), 's', '缺帧', len(MISS), round(os.path.getsize(o.out) / 1e6, 1), 'MB'); sys.exit(r)
if __name__ == '__main__': main()
