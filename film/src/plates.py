"""底版：读取多灯组 EXR，逐组降噪并缓存；镜头里只需改每组灯的亮度就能"重新打光"。"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, 'engine'), os.path.join(HERE, 'blender')]
import numpy as np, cv2
CACHE = os.path.join(HERE, '..', 'cache'); PL = os.path.join(CACHE, 'plates')
class Plate:
    def __init__(s, path, guide=True):
        c = path[:-4] + '.npz'
        if not os.path.exists(c) or os.path.getmtime(c) < os.path.getmtime(path):
            import bl
            d = bl.read(path); al, no = d.get('Denoising Albedo'), d.get('Denoising Normal'); g = {k[9:]: bl.denoise(v, al if guide else None, no if guide else None).astype(np.float16) for k, v in d.items() if k.startswith('Combined_')}
            np.savez(c, __a=d['Combined'][..., 3].astype(np.float16), __z=np.minimum(d['Depth'][..., 0], 6e4).astype(np.float16), **{'g_' + k: v for k, v in g.items()})
        z = np.load(c); s.a = z['__a'].astype(np.float32); s.z = z['__z'].astype(np.float32); s.g = {k[2:]: z[k].astype(np.float32) for k in z.files if k.startswith('g_')}; s.h, s.w = s.a.shape
    def light(s, **w):
        """w: 组名=亮度（标量或 RGB）；未列出的组不亮"""
        out = np.zeros((s.h, s.w, 3), np.float32)
        for k, v in w.items():
            if k in s.g and np.any(np.asarray(v) != 0): out += s.g[k] * np.asarray(v, np.float32)
        return out
def cam2d(img, zoom=1., dx=0., dy=0., rot=0., w=1920, h=804):
    """二维推拉摇：从大底版里取景，子像素精度；dx, dy 以画幅宽为单位"""
    H0, W0 = img.shape[:2]; k = w / W0 * zoom; c, s = np.cos(rot) * k, np.sin(rot) * k; M = np.array([[c, -s, w / 2 - c * W0 / 2 + s * H0 / 2 - dx * w], [s, c, h / 2 - s * W0 / 2 - c * H0 / 2 - dy * w]], np.float32); return cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_CUBIC if k >= .8 else cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)
def fog(c, z, dist, col): f = np.exp(-np.clip(z, 0, 1e4) / dist)[..., None]; return c * f + np.asarray(col, np.float32) * (1 - f)
def hand(t, seed=0, amp=1.0):
    """手持呼吸感：三个低频正弦叠加，返回 dx, dy, rot"""
    r = np.random.default_rng(seed); f, p = r.uniform(.12, .75, (3, 4)), r.uniform(0, 6.28, (3, 4)); a = np.array([.0022, .0016, .0016]) * amp / 2; return tuple(a[i] * np.sum(np.sin(2 * np.pi * f[i] * t + p[i]) / (1 + 2 * f[i])) for i in range(3))
