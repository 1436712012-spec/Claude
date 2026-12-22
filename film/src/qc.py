"""成片质检：vpy qc.py 视频.mp4 [报告.json]
光敏：一次“闪光”= 同一区域相对亮度先升后降（或先降后升）各 ≥10%，且暗态 <0.80，且同向变化的面积 ≥25%；任意 1 秒内不得超过 3 次。
另查：重复帧、异常黑帧、镜头内亮度突跳、画面最大暗部比例。"""
import sys, os, json, subprocess, numpy as np; sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]
import cut
GW, GH = 96, 40
def load(p):
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-vf', f'scale={GW}:{GH}:flags=area', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], capture_output=True).stdout; return np.frombuffer(r, np.uint8).reshape(-1, GH, GW, 3)
def lum(x): c = x.astype(np.float32) / 255; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); return c @ np.array([.2126, .7152, .0722], np.float32)
def flashes(L, th=.10, dark=.80, area=.25, win=3):
    """逐格找 ≥th 的升/降沿，再看同一时刻（win 帧内）同向变化的面积"""
    n = len(L); X = L.reshape(n, -1); ref = X[0].copy(); last = np.zeros(X.shape[1], int); E = np.zeros((2, n, X.shape[1]), bool); hi = X[0].copy(); lo = X[0].copy()
    for i in range(1, n):
        x = X[i]; hi = np.maximum(hi, x); lo = np.minimum(lo, x); up = (x - lo >= th) & (lo < dark) & (last <= 0); dn = (hi - x >= th) & (x < dark) & (last >= 0)
        E[0, i] = up; E[1, i] = dn; last = np.where(up, 1, np.where(dn, -1, last)); hi = np.where(up | dn, x, hi); lo = np.where(up | dn, x, lo)
    ev = []
    for d in (0, 1):
        k = 0
        while k < n:
            a = E[d, max(k - win + 1, 0):k + 1].any(0).mean()
            if a >= area: ev.append((k, d, float(a))); k += win
            k += 1
    ev.sort(); fl = [ev[i + 1][0] for i in range(len(ev) - 1) if ev[i][1] != ev[i + 1][1]]; wc = [sum(1 for g in fl if f <= g < f + 24) for f in fl]; return ev, fl, max(wc, default=0), [f / 24 for f, c in zip(fl, wc) if c > 3]
def main(p, rep=None, t0=0.):
    V = load(p); L = lum(V); n = len(V); m = L.mean((1, 2)); d = np.abs(V[1:].astype(np.int16) - V[:-1]).mean((1, 2, 3)); cuts = sorted({round(s.t0 * 24) for s in cut.SHOT.values()} | {round(s.t1 * 24) for s in cut.SHOT.values()}); f0 = round(t0 * 24)
    vis = m > .0004; dup = [i + 1 for i in range(n - 1) if d[i] == 0 and vis[i]]; iscut = lambda i: any(abs(i + f0 - c) <= 1 for c in cuts); med = np.array([np.median(d[max(i - 6, 0):i + 7]) for i in range(n - 1)]); jump = [round((i + 1 + f0) / 24, 2) for i in range(n - 1) if d[i] > 6 * med[i] + 2.5 and not iscut(i + 1)]
    ev, fl, mx, bad = flashes(L); r = dict(帧数=n, 时长=round(n / 24, 2), 重复帧=len(dup), 重复帧位置=[round((i + f0) / 24, 2) for i in dup[:20]], 镜头内突跳=jump[:40], 大面积闪光次数=len(fl), 一秒内最多闪光=mx, 超标时刻=[round(b + t0, 2) for b in bad], 平均亮度最高=round(float(m.max()), 3))
    print(json.dumps(r, ensure_ascii=False, indent=1)); rep and json.dump(r, open(rep, 'w'), ensure_ascii=False, indent=1); return r
if __name__ == '__main__': main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None, float(os.environ.get('T0', 0)))
