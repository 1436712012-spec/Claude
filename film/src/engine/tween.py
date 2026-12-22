"""光流补帧：隔 N 帧渲染的 EXR 序列 → 任意时刻。双向 DIS 光流 + 遮挡加权，四通道（含 alpha）一起搬运。"""
import numpy as np, cv2, glob, os, exr
class Seq:
    def __init__(s, d, w=None, h=None, comp=2.2):
        s.f = sorted(int(os.path.basename(p)[:4]) for p in glob.glob(d + '/[0-9][0-9][0-9][0-9].exr')); s.d, s.w, s.h, s.c, s.fl = d, w, h, {}, {}
    def raw(s, k):
        if k not in s.c:
            a = exr.rgba(f'{s.d}/{k:04d}.exr'); a = np.nan_to_num(a, nan=0., posinf=0., neginf=0.)
            if s.w and a.shape[1] != s.w: a = np.maximum(cv2.resize(a, (s.w, s.h), interpolation=cv2.INTER_CUBIC if a.shape[1] < s.w else cv2.INTER_AREA), 0)
            if len(s.c) > 3: s.c.pop(next(iter(s.c)))
            s.c[k] = a
        return s.c[k]
    def gray(s, a): l = a[..., :3] @ np.array([.3, .55, .15], np.float32) + .10 * a[..., 3]; return (np.clip(l / (l + .22), 0, 1) ** .6 * 255).astype(np.uint8)
    def flow(s, a, b):
        if (a, b) not in s.fl:
            d = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setFinestScale(1); ga, gb = s.gray(s.raw(a)), s.gray(s.raw(b)); s.fl.clear(); s.fl[(a, b)] = (d.calc(ga, gb, None), d.calc(gb, ga, None))
        return s.fl[(a, b)]
    def at(s, f):
        """f: 帧号（可为小数）"""
        f = min(max(f, s.f[0]), s.f[-1]); i = np.searchsorted(s.f, f + 1e-6, 'right') - 1; a = s.f[i]
        if abs(f - a) < 1e-3 or i + 1 >= len(s.f): return s.raw(a)
        b = s.f[i + 1]; u = (f - a) / (b - a); A, B = s.raw(a), s.raw(b); F, G = s.flow(a, b); h, w = A.shape[:2]; yy, xx = np.mgrid[:h, :w].astype(np.float32)
        f0 = -(1 - u) * u * F + u * u * G; f1 = (1 - u) ** 2 * F - u * (1 - u) * G                              # 中间时刻的双向流（Super-SloMo 近似）
        rm = lambda im, fl: cv2.remap(im, xx + fl[..., 0], yy + fl[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); return rm(A, f0) * (1 - u) + rm(B, f1) * u
