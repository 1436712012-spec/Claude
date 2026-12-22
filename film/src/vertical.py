"""竖屏预告（1080×1920，27.5 秒）：三联挂轴 → 整幅面罩 → 舰队之菊 → 竖版日蚀片名。
三幅宽银幕从下往上点亮：一盏灯 / 一座城 / 一支舰队。声音直接取母带，按拍拼接。
用法：vpy vertical.py 输出.mp4 [混音.wav] ；预览 vpy vertical.py 目录 秒 秒 …"""
import sys, os, subprocess, tempfile; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'engine')]
import numpy as np, cv2, titles as TT; from concurrent.futures import ThreadPoolExecutor; import cut
W, H, FPS = 1080, 1920, 24; FIN = f'{HERE}/../cache/final'; VF = f'{HERE}/../cache/vfinal'; PH = 452; GAP = 30; Y0 = 188; PY = [Y0 + i * (PH + GAP) for i in range(3)]                                     # 上、中、下三幅
# 声音拼接：(预告起点, 母带起点, 时长)。全部落在 60 BPM 的拍点上
AUD = [(0., 73.5, 4.0), (4.0, 85.5, 4.5), (8.5, 90.0, 5.0), (13.5, 117.5, 2.5), (16.0, 129.0, 2.0), (18.0, 131.0, 3.0), (21.0, 144.5, 6.5)]; DUR = 27.5
ss = TT.ss
def src(f):
    s = [s for s in cut.SHOT.values() if round(s.t0 * 24) <= f < round(s.t1 * 24)]; im = cv2.imread(f'{FIN}/{s[0].name}/{f:05d}.png') if s else None; return np.zeros((804, 1920, 3), np.uint8) if im is None else im[..., ::-1]
def panel(out, row, f, a=1.):
    if a <= .003: return
    im = cv2.resize(src(f), (W, PH), interpolation=cv2.INTER_AREA).astype(np.float32) * a; y = PY[row]; out[y:y + PH] = np.maximum(out[y:y + PH], im)
def fill(f, cx=.5):
    """中心对称的画面直接取竖条放大到满屏"""
    s = src(f); w = int(804 * W / H); x = int(np.clip(cx * 1920 - w / 2, 0, 1920 - w)); im = cv2.resize(s[:, x:x + w], (W, H), interpolation=cv2.INTER_LANCZOS4); b = cv2.GaussianBlur(im, (0, 0), 2.2); return cv2.addWeighted(im, 1.35, b, -.35, 0).astype(np.float32)
def vfr(name, f):
    im = cv2.imread(f'{VF}/{name}/{f:05d}.png'); return np.zeros((H, W, 3), np.float32) if im is None else im[..., ::-1].astype(np.float32)
CX = W / 2 / 1.0
def txt(zh, en, t0, t1, y, s=74, **kw): return [TT.T(zh, 'heavy', s, CX, y, t0, t1, tr=s * .26, anchor='c', mode='lamp', sp=.5, **kw), TT.T(en, 'reg', 25, CX, y + 52, t0 + .3, t1, tr=2.6, anchor='c', sp=.4, a=.85, **kw)]
TX = txt('没有人来', 'No one came.', .95, 3.9, 1755) + txt('我们不等了', 'We stopped waiting.', 4.3, 8.45, 1755) + txt('一盏灯', 'One lamp.', 8.5, 10.4, 1755) + txt('一座城', 'One city.', 10.5, 12.4, 1755) + txt('一支舰队', 'One fleet.', 12.5, 13.5, 1755, hard=True) + txt('一个人类', 'One mankind.', 13.55, 16., 330, 92, hard=True)
TX += [TT.T('待到秋来九月八', 'heavy', 104, 900, 420, 16.0, 18.25, vert=True, pitch=1.2, mode='lamp', sh=.85, each=[16. + .125 * i for i in range(7)])]
TX += [TT.T('人类', 'heavy', 124, CX - 296, 960, 22.7, 27.45, tr=34, mode='lamp', out=.45, sh=0), TT.T('联邦', 'heavy', 124, CX + 20, 960, 23.5, 27.45, tr=34, mode='lamp', out=.45, sh=0), TT.T('COMMONWEALTH OF MAN', 'med', 28, CX, 1022, 24.7, 27.45, tr=8.6, anchor='c', sp=.35, out=.45, sh=0), TT.T('我花开后——', 'semi', 38, CX, 1098, 25.3, 27.45, tr=8, anchor='c', sp=.4, out=.45, a=.95, sh=0, col=np.array([1., .80, .50], np.float32)), TT.T('《群星》非官方同人短片', 'sans', 20, CX, 1196, 25.3, 27.45, tr=1.6, anchor='c', sp=.2, out=.45, a=.62, sh=0), TT.T('AI 协作生成', 'sans', 18, CX, 1226, 25.3, 27.45, tr=1.6, anchor='c', sp=.2, out=.45, a=.5, sh=0), TT.T('AI 协作生成影像', 'sans', 19, W - 60, 120, .3, 4.0, tr=1.2, anchor='r', a=.45, sp=.2, sh=0)]
def frame(i):
    t = i / FPS; o = np.zeros((H, W, 3), np.float32); F = lambda b: int(round(b * 24))
    if t < 4.0: panel(o, 1, F(73.5 + t), ss(0, .5, t) * (1 - ss(3.6, 4.0, t)))
    elif t < 8.5: panel(o, 2, F(85.5 + t - 4), ss(4.0, 4.6, t))
    elif t < 13.5:
        panel(o, 2, F(90 + t - 8.5)); t >= 10.5 and panel(o, 1, F(min(98.72 + (t - 10.5) * 2.05, 104.95)), ss(10.5, 10.58, t)); t >= 12.5 and panel(o, 0, F(125.9 + (t - 12.5) * 3.2), ss(12.5, 12.58, t))
    elif t < 16.0: o = vfr('S21', F(117.5 + t - 13.5))
    elif t < 18.0: o = fill(F(129 + t - 16))
    elif t < 21.0: o = fill(F(131 + t - 18))
    else: o = vfr('S26', F(144.5 + t - 21))
    img = np.clip(o, 0, 255) / 255; [s.draw(img, t, 1.) for s in TX if s.t0 <= t < s.t1]; return (np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)
def audio(mix, out):
    import soundfile as sf; x, sr = sf.read(mix, dtype='float32'); y = np.zeros((int(DUR * sr), 2), np.float32); k = int(.012 * sr)
    for a, b, d in AUD: n = int(d * sr); s = x[int(b * sr) - k:int(b * sr) + n].copy(); s[:k] *= np.linspace(0, 1, k)[:, None]; s[-k:] *= np.linspace(1, 0, k)[:, None]; i = int(a * sr) - k; j = max(i, 0); m = min(len(s) - (j - i), len(y) - j); y[j:j + m] += s[j - i:j - i + m]
    y[-int(.4 * sr):] *= np.linspace(1, 0, int(.4 * sr))[:, None]; sf.write(out, np.clip(y, -1, 1), sr, subtype='PCM_24')
if __name__ == '__main__':
    if len(sys.argv) > 2 and not sys.argv[2].endswith(('.wav', '.flac')):
        for a in sys.argv[2:]: cv2.imwrite(f'{sys.argv[1]}/v_{a}.png', frame(int(round(float(a) * 24)))[..., ::-1])
        sys.exit()
    wav = tempfile.mktemp('.wav'); audio(sys.argv[2], wav); e = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '24', '-i', '-', '-i', wav, '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-profile:v', 'high', '-tune', 'film', '-x264-params', 'aq-mode=3', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', sys.argv[1]], stdin=subprocess.PIPE)
    with ThreadPoolExecutor(3) as ex:
        for im in ex.map(frame, range(int(DUR * FPS))): e.stdin.write(im.tobytes())
    e.stdin.close(); print('编码', e.wait()); os.remove(wav)
