"""秋菊：全片唯一的形状母题。
长短错落、向内卷曲的细瓣，瓣数取斐波那契数，刻意避开 16 瓣对称纹章与直线放射，保证读作"中国秋菊"而不是别的东西。"""
import numpy as np, ctypes as C
from core import *; from core import _arg
A12, A15 = C.c_float * 12, C.c_float * 15
class FPs(C.Structure):
    _fields_ = [('cam', A15)] + [(k, C.c_float) for k in 'ox oy scale rot bright edge opac glowf px seed tcol sheen'.split()] + [('nr', C.c_int)] + [(k, A12) for k in ('n', 'L', 'w', 'curl', 'z', 'grow')]
# 由内到外：瓣数、长度、宽度、卷曲
RINGS = [(13, .15, .125, 1.0), (21, .25, .100, .90), (34, .37, .082, .78), (34, .50, .080, .66), (55, .64, .062, .58), (55, .79, .060, .50), (89, .94, .044, .44), (89, 1.10, .042, .40)]
def draw(img, cam, center=(0, 0), scale=1.0, rot=0., grow=1.0, stagger=.0, lift=.06, bright=1.0, edge=1.0, opac=.94, glowf=0., seed=0, sheen=.35, rings=RINGS):
    """grow: 标量或每层数组；stagger 让内层先开"""
    p = FPs(); p.cam = A15(*cam.pack()); p.ox, p.oy = center; p.scale, p.rot, p.bright, p.edge, p.opac, p.glowf, p.px, p.seed, p.sheen = scale, rot, bright, edge, opac, glowf, 1.0, seed, sheen; p.nr = len(rings)
    gr = np.broadcast_to(np.asarray(grow, float), (len(rings),)) if stagger == 0 else np.array([1.12 * ease((grow * (1 + stagger * len(rings)) - stagger * k)) for k in range(len(rings))])
    for k, (n, L, w, cu) in enumerate(rings): p.n[k], p.L[k], p.w[k], p.curl[k], p.grow[k] = n, L, w, cu, gr[k]; p.z[k] = lift * scale * (1 - k / len(rings))
    cov = np.zeros(img.shape[:2], np.float32); rows('petal', 'petals', img, C.byref(p), cov, chunk=8); return cov
def petals(seed=9, rings=((34, .42, .55), (55, .72, .8), (89, 1.0, 1.0)), curl=.55):
    """粒子版花瓣参数：方位角、长度、卷曲、层序、宽度（城市灯火、舰队阵列用）"""
    r = np.random.default_rng(seed); out = []; ga = np.pi * (3 - np.sqrt(5)); k = 0
    for ri, (n, L, w) in enumerate(rings):
        for i in range(n):
            out.append((k * ga + r.normal(0, .05), L * r.uniform(.72, 1.10), curl * r.uniform(.55, 1.45), ri + r.uniform(0, .6), w * r.uniform(.8, 1.2))); k += 1
    return np.array(out, np.float32)
def curve(p, s):
    """花瓣中线：s∈[0,1] 沿瓣长。根部近径向，梢部卷起"""
    th = p[:, None, 0] + p[:, None, 2] * s ** 1.7; rad = p[:, None, 1] * (s - .16 * s ** 6)
    return np.stack([np.cos(th) * rad, np.sin(th) * rad], -1)
