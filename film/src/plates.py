"""底版工具：多灯组 EXR 逐组降噪缓存 → 逐帧重新打光 → 按深度重投影出真正有视差的推轨 → 三维飘雪。"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, 'engine'), os.path.join(HERE, 'blender')]
import numpy as np, cv2, ctypes as C
from core import *; from core import _arg, _pool, NT
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache'); PL = os.path.join(CACHE, 'plates')
class Plate:
    def __init__(s, path, guide=True, fov=None):
        c = path[:-4] + '.npz'
        if not os.path.exists(c) or os.path.getmtime(c) < os.path.getmtime(path):
            import bl, exr
            d = exr.layers(path); al, no = d.get('Denoising Albedo'), d.get('Denoising Normal'); g = {k[9:]: bl.denoise(v[..., :3], al if guide else None, no if guide else None).astype(np.float16) for k, v in d.items() if k.startswith('Combined_')}
            tmp = c[:-4] + f'_{os.getpid()}.npz'; np.savez(tmp, __a=d['Combined'][..., 3].astype(np.float16), __z=np.minimum(d['Depth'][..., 0], 6e4).astype(np.float16), **{'g_' + k: v for k, v in g.items()}); os.replace(tmp, c)
        z = np.load(c); s.a = np.clip(z['__a'].astype(np.float32), 0, 1); s.z = np.nan_to_num(z['__z'].astype(np.float32), nan=6e4, posinf=6e4); s.z[s.z <= 0] = 6e4; s.g = {k[2:]: z[k].astype(np.float32) for k in z.files if k.startswith('g_')}; s.h, s.w = s.a.shape; s.fov = fov
    def light(s, **w):
        """w: 组名=亮度（标量或 RGB）；未列出的组不亮"""
        out = np.zeros((s.h, s.w, 3), np.float32)
        for k, v in w.items():
            if k in s.g and np.any(np.asarray(v) != 0): cv2.scaleAdd(s.g[k].reshape(-1, 3), float(v), out.reshape(-1, 3), out.reshape(-1, 3)) if np.isscalar(v) else np.add(out, s.g[k] * np.asarray(v, np.float32), out=out)
        return out
    def foc(s): return .5 * s.w / np.tan(np.radians(s.fov) / 2)
    def cam(s, T=(0, 0, 0), rot=(0, 0, 0), zoom=1.0, w=W):
        """T: 相机位移（右,下,前；世界单位）；rot: 偏航/俯仰/滚转(弧度)。返回 (M 旧->新, Mi 新->旧, 输出焦距)"""
        y, p, r = rot; Ry = np.array([[np.cos(y), 0, -np.sin(y)], [0, 1, 0], [np.sin(y), 0, np.cos(y)]]); Rx = np.array([[1, 0, 0], [0, np.cos(p), -np.sin(p)], [0, np.sin(p), np.cos(p)]]); Rz = np.array([[np.cos(r), np.sin(r), 0], [-np.sin(r), np.cos(r), 0], [0, 0, 1]]); R = Rz @ Rx @ Ry; M = np.concatenate([R, (-R @ np.asarray(T, float))[:, None]], 1); Mi = np.concatenate([R.T, np.asarray(T, float)[:, None]], 1); return M.astype(np.float32), Mi.astype(np.float32), s.foc() * w / s.w * zoom
    def view(s, img, cam, w=W, h=H):
        """img: (h,w,3|4) 源分辨率线性画面；返回 (h,w,4) 与新视角深度"""
        M, Mi, fo = cam; q = np.dstack([img, s.a]) if img.shape[-1] == 3 else img; return warp(q, s.z, M, Mi, s.foc(), fo, w, h)[:2]
def dim(q, k):
    """去掉亮点的底图：给被遮挡后露出的区域取色用，避免把灯拉成条"""
    h, w = q.shape[:2]; e = cv2.erode(cv2.resize(q, (w // 2, h // 2), interpolation=cv2.INTER_AREA), np.ones((k // 2 | 1, k // 2 | 1), np.uint8)); b = np.minimum(q, cv2.resize(cv2.GaussianBlur(e, (0, 0), k * .25), (w, h), interpolation=cv2.INTER_LINEAR) * 1.25 + .002); b[..., 3] = q[..., 3]; return np.ascontiguousarray(b)
def warp(q, z, M, Mi, f, fo, w=W, h=H, fill=True):
    """深度重投影。返回 画面(4 通道), 深度, 有效性(0=遮挡后露出、靠猜的)"""
    q = np.ascontiguousarray(q, np.float32); z = np.ascontiguousarray(z, np.float32); sh, sw = z.shape; bgd = dim(q, max(9, sw // 96) | 1) if fill else q; L = lib('warp'); e = np.linspace(0, sh, NT + 1).astype(int); zb = [np.full((h, w), 1e9, np.float32) for _ in range(NT)]; F = C.c_float; M, Mi = np.ascontiguousarray(M, np.float32), np.ascontiguousarray(Mi, np.float32)
    list(_pool.map(lambda i: L.zsplat(_arg(z), sw, sh, int(e[i]), int(e[i + 1]), _arg(M), F(f), F(sw / 2), F(sh / 2), F(fo), F(w / 2), F(h / 2), w, h, _arg(zb[i])), range(NT))); Z = np.ascontiguousarray(np.minimum.reduce(zb)); L.zfill(_arg(Z), w, h); out, ok = np.zeros((h, w, 4), np.float32), np.zeros((h, w), np.float32)
    list(_pool.map(lambda y: L.resample(_arg(q), _arg(bgd), _arg(z), sw, sh, _arg(Z), w, h, y, min(h, y + 24), _arg(Mi), F(f), F(sw / 2), F(sh / 2), F(fo), F(w / 2), F(h / 2), _arg(out), _arg(ok)), range(0, h, 24))); return out, Z, ok
def pose(A, B):
    """两台 core.Cam 之间的变换：A 相机坐标 -> B 相机坐标"""
    R = lambda c: np.stack([c.r, c.d, c.f]); q = R(B) @ R(A).T; t = R(B) @ (np.asarray(A.pos) - np.asarray(B.pos)); return np.concatenate([q, t[:, None]], 1).astype(np.float32)
class Keys:
    """关键帧 + 双向重投影：相机真实移动，只渲染每 N 帧；遮挡处由另一侧关键帧补上。目录里是 %04d.npz（z, a, 各灯组）"""
    def __init__(s, d, path):
        import glob
        s.d, s.path, s.c = d, path, {}; s.k = sorted(int(os.path.basename(p)[:4]) for p in glob.glob(d + '/[0-9][0-9][0-9][0-9].npz'))
    def key(s, k):
        if k not in s.c:
            q = np.load(f'{s.d}/{k:04d}.npz'); g = {n: q[n].astype(np.float32) for n in q.files}; g['cam'] = c = s.path(k / 24); h, w = g['z'].shape; g['f'] = c.foc * w / c.w
            y, x = np.mgrid[:h, :w].astype(np.float32); X, Y = (x + .5 - w / 2) / g['f'] * g['z'], (y + .5 - h / 2) / g['f'] * g['z']; g['P'] = (X[..., None] * c.r + Y[..., None] * c.d + g['z'][..., None] * c.f + c.pos).astype(np.float32)      # 每个像素的世界坐标
            if len(s.c) > 2: s.c.pop(next(iter(s.c)))
            s.c[k] = g
        return s.c[k]
    def at(s, t, mix, w=W, h=H):
        """mix(关键帧字典)->RGB；返回 画面(4), 深度, 相机"""
        cam = s.path(t); f = min(max(t * 24, s.k[0]), s.k[-1]); i = min(np.searchsorted(s.k, f + 1e-6, 'right') - 1, len(s.k) - 1); ks = [(s.k[i], 1.)] if i + 1 >= len(s.k) or abs(f - s.k[i]) < 1e-3 else [(s.k[i], 1 - (f - s.k[i]) / (s.k[i + 1] - s.k[i])), (s.k[i + 1], (f - s.k[i]) / (s.k[i + 1] - s.k[i]))]
        acc = 0; wt = 0; zz = 0
        for k, u in ks: g = s.key(k); q = np.dstack([mix(g), g['a']]); o, z, ok = warp(q, g['z'], pose(g['cam'], cam), pose(cam, g['cam']), g['f'], cam.foc * w / cam.w, w, h); a = (u * ok + 1e-4)[..., None]; acc = acc + o * a; wt = wt + a; zz = zz + z * a[..., 0]
        return np.ascontiguousarray(acc / wt, np.float32), np.ascontiguousarray(zz / wt[..., 0], np.float32), cam
def cam2d(img, zoom=1., dx=0., dy=0., rot=0., w=W, h=H):
    """二维推拉摇：从大底版里取景，子像素精度；dx, dy 以画幅宽为单位"""
    H0, W0 = img.shape[:2]; k = w / W0 * zoom; c, s = np.cos(rot) * k, np.sin(rot) * k; M = np.array([[c, -s, w / 2 - c * W0 / 2 + s * H0 / 2 - dx * w], [s, c, h / 2 - s * W0 / 2 - c * H0 / 2 - dy * w]], np.float32); return cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_CUBIC if k >= .8 else cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)
def fog(c, z, dist, col): f = np.exp(-np.clip(z, 0, 1e4) / dist)[..., None]; return c * f + np.asarray(col, np.float32) * (1 - f)
def hand(t, seed=0, amp=1.0):
    """手持呼吸感：三个低频正弦叠加，返回 yaw, pitch, roll（弧度）"""
    r = np.random.default_rng(seed); f, p = r.uniform(.12, .75, (3, 4)), r.uniform(0, 6.28, (3, 4)); a = np.array([.0042, .0030, .0022]) * amp / 2; return tuple(float(a[i] * np.sum(np.sin(2 * np.pi * f[i] * t + p[i]) / (1 + 2 * f[i]))) for i in range(3))
_SN = {}
def snow(img, t, z, cam, n=26000, box=(9., 5., 14.), wind=(1.6, .75, -.3), size=.0045, col=(.10, .14, .22), lamps=(), seed=3, dens=1.0, shutter=.5, near=.35):
    """三维飘雪。相机坐标系 (右,下,前)；box 半宽/半高/纵深（世界单位），循环填充；lamps=[(位置, 颜色, 半径)]，近灯的雪被染亮"""
    A = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float); Q = np.eye(3) if isinstance(cam, tuple) else np.stack([cam.r, cam.d, cam.f]) @ A.T                         # 世界相机：雪盒固定在世界坐标系里，相机可以自由转动
    M, Mi, fo = cam if isinstance(cam, tuple) else (None, np.concatenate([np.eye(3), (A @ np.asarray(cam.pos))[:, None]], 1), cam.foc); h, w = img.shape[:2]
    if (seed, n) not in _SN: r = np.random.default_rng(seed); _SN[(seed, n)] = (r.random((n, 3)), r.normal(0, 1, (n, 3)), r.uniform(0, 6.28, (n, 3)), r.lognormal(0, .45, n))
    U, V, Ph, Sz = _SN[(seed, n)]; B = np.array([2 * box[0], 2 * box[1], box[2]]); C0 = Mi[:, 3]
    def pos(t): p = U * B + np.array(wind) * t * (1 + .25 * V) + .10 * np.sin(Ph + t * (1.3 + .5 * V)) * box[0] * .12; p = np.mod(p - C0 + [box[0], box[1], 0], B) - [box[0], box[1], 0]; return p
    p, q = pos(t), pos(t + shutter / 24); jump = np.abs(q - p).max(1) > box[1] * .5; W0 = p + C0; p, q = p @ Q.T, q @ Q.T; zc = p[:, 2]; ok = (zc > near) & ~jump; p, q, zc, sz, W0 = p[ok], q[ok], zc[ok], Sz[ok], W0[ok]
    a = np.stack([p[:, 0] / zc * fo + w / 2, p[:, 1] / zc * fo + h / 2], -1); b = np.stack([q[:, 0] / np.maximum(q[:, 2], .05) * fo + w / 2, q[:, 1] / np.maximum(q[:, 2], .05) * fo + h / 2], -1); vis = (a[:, 0] > -40) & (a[:, 0] < w + 40) & (a[:, 1] > -40) & (a[:, 1] < h + 40); a, b, zc, p, sz, W0 = a[vis], b[vis], zc[vis], p[vis], sz[vis], W0[vis]; ix, iy = np.clip(a[:, 0].astype(int), 0, w - 1), np.clip(a[:, 1].astype(int), 0, h - 1); vis = z[iy, ix] > zc; a, b, zc, p, sz, W0 = a[vis], b[vis], zc[vis], p[vis], sz[vis], W0[vis]
    L = np.broadcast_to(np.array(col, np.float32), (len(p), 3)).copy(); W_ = W0 if isinstance(cam, tuple) else W0 @ A
    for lp, lc, lr in lamps: d2 = ((W_ - np.asarray(lp)) ** 2).sum(1); L += np.asarray(lc, np.float32) * (1 / (1 + d2 / lr ** 2))[:, None].astype(np.float32)
    sg = np.maximum(size * sz * fo / zc, .42); foc = 1 + np.abs(1 / zc - 1 / (box[2] * .35)) * .9; sg2 = sg * foc; area = (size * sz * fo / zc) ** 2 * 6.0; fade = np.clip((box[2] - zc) / (box[2] * .3), 0, 1) * np.clip((zc - near) / near, 0, 1); streaks(img, a, b, L * (area * fade * dens)[:, None].astype(np.float32), np.minimum(sg2, 16).astype(np.float32)); return img
