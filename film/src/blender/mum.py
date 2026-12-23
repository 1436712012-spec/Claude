"""秋菊三维模型：葵花籽式黄金角排瓣，外瓣反卷、梢头上勾，内瓣合抱。open 从 0(花苞) 到 1(盛放)，由外向内依次松开。
每片花瓣是一张带沟槽的曲面，全部用 numpy 计算，逐帧更新顶点即可播放开花。"""
import numpy as np
GA = np.pi * (3 - np.sqrt(5))
def _ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class Mum:
    def __init__(s, n=380, seg=28, cross=9, seed=3, width=.052, swirl=.0, wild=.26, length=(.20, 1.10), droop=1.0, tip=1.0):
        r = np.random.default_rng(seed); s.n, s.seg, s.cross = n, seg, cross; i = np.arange(n); s.u = u = (i + .5) / n; s.az = i * GA + r.normal(0, .06, n)
        s.L = (length[0] + (length[1] - length[0]) * u ** .80) * r.uniform(.84, 1.10, n); s.w = width * (.52 + .48 * u ** .5) * r.uniform(.80, 1.22, n); s.side = r.normal(0, wild, n) + swirl; s.tw = r.normal(0, .55, n); s.rnd = r.random(n); s.r2 = r.random(n)
        s.dr = droop * r.uniform(.75, 1.25, n); s.tp = tip * r.uniform(.45, 1.45, n); s.cup = r.uniform(.45, .85, n); s.wav = r.uniform(0, 6.28, n)
        s.s = 1 - (1 - np.linspace(0, 1, seg + 1)) ** 1.75; s.c = np.sin(np.linspace(-1, 1, cross) * np.pi / 2) if cross > 7 else np.linspace(-1, 1, cross)      # 瓣梢加密，圆头才圆
        S, C = np.meshgrid(s.s, s.c, indexing='ij'); s.attrs = dict(s=np.broadcast_to(S, (n, seg + 1, cross)).ravel(), c=np.broadcast_to(C, (n, seg + 1, cross)).ravel(), u=np.repeat(u, (seg + 1) * cross), rnd=np.repeat(s.rnd, (seg + 1) * cross))
    def faces(s):
        from bl import grid_faces
        return grid_faces(s.n, s.seg + 1, s.cross)
    def opening(s, op):
        """每片花瓣自己的开放度：外瓣先松，内瓣后松"""
        return _ss(0, 1, (op * 1.62 - .62 * (1 - s.u) - .06 * s.rnd))
    def verts(s, op=1.0, breathe=0.):
        n, m = s.n, s.seg + 1; o = s.opening(op)[:, None]; u = s.u[:, None]; ss = s.s[None]; ds = np.diff(s.s, append=1.0)[None]
        # 仰角沿瓣长的变化：闭合时贴着花苞合抱；开放时内瓣仍合抱、外瓣外展反卷、梢头上勾
        e_close = np.radians(100 - 46 * u) + np.radians(24 + 78 * u) * ss ** 1.1
        inn = 1 - _ss(.0, getattr(s, 'inner', .62), u)
        e_open = np.radians(86 * inn ** .8 + 27 * (1 - inn)) + inn * np.radians(66) * ss ** 1.5 - (1 - inn) * s.dr[:, None] * np.radians(50) * _ss(.05, .75, ss) + s.tp[:, None] * np.radians(74) * (.35 + .65 * (1 - inn)) * _ss(.62, 1.0, ss) ** 1.3
        e = e_close * (1 - o) + e_open * o + breathe * np.radians(1.2) * np.sin(s.wav)[:, None] * ss
        L = s.L[:, None] * (.42 + .58 * o ** .8); az = s.az[:, None] + s.side[:, None] * ss ** 2.0 * o
        dr = np.cos(e) * L * ds; dz = np.sin(e) * L * ds; rb = getattr(s, 'rb', .105) * np.sqrt(u); zb = .085 * (1 - u) ** 1.2
        cx = np.cumsum(np.pad((dr * np.cos(az))[:, :-1], ((0, 0), (1, 0))), 1) + rb * np.cos(s.az)[:, None]; cy = np.cumsum(np.pad((dr * np.sin(az))[:, :-1], ((0, 0), (1, 0))), 1) + rb * np.sin(s.az)[:, None]; cz = np.cumsum(np.pad(dz[:, :-1], ((0, 0), (1, 0))), 1) + zb
        T = np.stack([np.cos(e) * np.cos(az), np.cos(e) * np.sin(az), np.sin(e)], -1); B = np.stack([-np.sin(az), np.cos(az), np.zeros_like(az)], -1); N = np.cross(B, T)      # N 指向花心一侧（瓣内面）
        N = -N * np.sign((N[..., 2:3] * np.cos(e)[..., None] - (N[..., 0:1] * np.cos(az)[..., None] + N[..., 1:2] * np.sin(az)[..., None]) * np.sin(e)[..., None])) * -1
        tw = (s.tw[:, None] * ss ** 1.6 * o)[..., None]; B2 = B * np.cos(tw) + N * np.sin(tw); N2 = N * np.cos(tw) - B * np.sin(tw)
        prof = np.clip(ss, 0, 1) ** .55 * np.sqrt(np.clip(1 - np.clip((ss - .66) / .34, 0, 1) ** 2.2, 0, 1)) * (.62 + .38 * _ss(.15, .75, ss)) + .10 * (1 - ss) ** 3
        w = (s.w[:, None] * prof * (.55 + .45 * o))[..., None, None]; c = s.c[None, None, :, None]
        ctr = np.stack([cx, cy, cz], -1)[:, :, None]; cup = s.cup[:, None, None, None] * (1 - .35 * ss[..., None, None])
        rip = .05 * np.sin(ss * 17 + s.wav[:, None])[..., None, None] * np.abs(c) ** 2                          # 瓣缘微皱
        p = ctr + B2[:, :, None] * (c * (1 - .16 * c * c * cup)) * w + N2[:, :, None] * (cup * c * c - .10 * np.cos(c * 9.4) * .30 + rip) * w
        s.ctr, s.N, s.B, s.T, s.wid = ctr[:, :, 0], N2, B2, T, w[..., 0, 0]; return p.reshape(-1, 3).astype(np.float32)
class Blossom(Mum):
    """异星花：少瓣、宽瓣的轮生花，用于银河地图上的「百花」"""
    def __init__(s, whorls, seed=0, width=.34, seg=12, cross=5, curl=.25):
        n = sum(whorls); super().__init__(n=n, seg=seg, cross=cross, seed=seed, width=width, wild=.10, swirl=curl, length=(.70, 1.0), droop=.75, tip=.7); az = []
        for k, m in enumerate(whorls): az.append(np.arange(m) * 2 * np.pi / m + k * 1.13)
        s.rb = .02; s.az = np.concatenate(az) + np.random.default_rng(seed).normal(0, .05, n); s.u = np.concatenate([np.full(m, .35 + .6 * (k + 1) / len(whorls)) for k, m in enumerate(whorls)]); s.attrs['u'] = np.repeat(s.u, (seg + 1) * cross); s.w = np.concatenate([np.full(m, width * min(1.0, 7. / m) * 1.0) for m in whorls])
def petal_tex(path, w=256, h=1024, seed=2):
    """预烘焙瓣面贴图：R=纤维明暗, G=细脉, B=斑点。比每次命中都算程序噪声快数倍"""
    import cv2, os
    if os.path.exists(path): return path
    r = np.random.default_rng(seed); x = np.linspace(-1, 1, w)[None]; y = np.linspace(0, 1, h)[:, None]
    def nz(sx, sy): a = cv2.GaussianBlur(np.pad(r.normal(0, 1, (h, w)).astype(np.float32), 64, mode='wrap'), (0, 0), sigmaX=sx, sigmaY=sy)[64:-64, 64:-64]; return a / a.std()
    fib = nz(1.1, 60) * .6 + nz(3.0, 90) * .5 + nz(.8, 14) * .22; warp = nz(9, 70) * .05; vein = np.exp(-((np.abs(((x + warp) * 4.5) % 1 - .5)) / .09) ** 2); spot = nz(1.2, 1.4)
    im = np.stack([np.clip(.5 + .16 * fib, 0, 1), np.clip(vein, 0, 1) * np.ones_like(fib), np.clip(.5 + .2 * spot, 0, 1)], -1); cv2.imwrite(path, (im[..., ::-1] * 65535).astype(np.uint16)); return path
def tex_node(n, path, reps=1.0):
    """按 (c, s, 随机偏移) 采样瓣面贴图，返回 RGB 分离节点"""
    import bpy
    c, s, r = n.attr('c'), n.attr('s'), n.attr('rnd'); im = bpy.data.images.load(path, check_existing=True); im.colorspace_settings.name = 'Non-Color'
    t = n('Img', {0: n('Comb', {0: n.math('MULTIPLY_ADD', c, .47, .5), 1: n.math('ADD', n.math('MULTIPLY', s, reps), n.math('MULTIPLY', r, 7.31))})}); t.image = im; return t, n('ShaderNodeSeparateColor', {0: t.outputs[0]})
