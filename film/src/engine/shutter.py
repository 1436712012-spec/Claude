"""快门：给高速运动补上真实摄影机的运动模糊。smear 沿已知速度场积分；accum 在快门打开的时间里多次曝光取平均。"""
import numpy as np, cv2
def smear(img, fl, step=1.6, nmax=25):
    """fl：快门打开期间每个像素走过的位移（像素），以当前时刻为中心。采样间距约 step 像素"""
    h, w = img.shape[:2]; fl = np.ascontiguousarray(fl, np.float32); m = float(np.percentile(np.hypot(fl[..., 0], fl[..., 1]), 98)); n = int(np.clip(np.ceil(m / step), 1, nmax))
    if n < 2: return img
    yy, xx = np.mgrid[:h, :w].astype(np.float32); o = np.zeros_like(img)
    for u in (np.arange(n) + .5) / n - .5: o += cv2.remap(img, xx - np.float32(u) * fl[..., 0], yy - np.float32(u) * fl[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return o / n
def accum(fn, t, n, ang=.45): return sum(fn(t + ((i + .5) / n - .5) * ang / 24) for i in range(n)) / np.float32(n)
def ball_flow(cam, a, b, RP, w, h):
    """球面（球心在 (0,0,-RP)）上每个像素从相机 a 到相机 b 的屏幕位移；cam 为当前相机。双精度，贴地与高空都稳"""
    x, y = np.meshgrid((np.arange(w) - cam.cx) / cam.foc, (np.arange(h) - cam.cy) / cam.foc); d = x[..., None] * cam.r + y[..., None] * cam.d + cam.f; d /= np.linalg.norm(d, axis=-1, keepdims=True); o = cam.pos + [0, 0, RP]
    B = d @ o; alt = np.linalg.norm(o) - RP; c = alt * (alt + 2 * RP); D = B * B - c; hit = (D > 0) & (B < 0); s = c / np.maximum(-B + np.sqrt(np.maximum(D, 0)), 1e-9); P = cam.pos + d * s[..., None]                   # 用共轭形式求近根，避免大数相减
    def pj(k): v = P - k.pos; z = np.maximum(v @ k.f, 1e-6); return np.stack([k.cx + v @ k.r / z * k.foc, k.cy + v @ k.d / z * k.foc], -1)
    return np.where(hit[..., None], pj(b) - pj(a), 0).astype(np.float32)
