"""胶片质感后期：辉光、红晕、变形宽银幕拉丝、色散、AgX、颗粒。所有镜头都走同一条管线，保证是"一部片子"。"""
import numpy as np, cv2, ctypes as C
from core import lib, _arg, _pool, P
cv2.setNumThreads(4)
_rng = np.random.default_rng(7)
GW, GH = 2048, 1024
def _wrapblur(g, s): return cv2.GaussianBlur(np.pad(g, 16, mode='wrap'), (0, 0), s)[16:-16, 16:-16]     # 无缝循环
def _grain():
    a = _wrapblur(_rng.normal(0, 1, (GH, GW)).astype(np.float32), .62); b = _wrapblur(_rng.normal(0, 1, (GH, GW)).astype(np.float32), 1.6)
    a = a / a.std() + .45 * b / b.std(); return (a / a.std()).astype(np.float32)
GRAIN = _grain()
BASE = dict(exp=1.0, vig=.42, grain=.030, con=1.20, sat=1.24, sh=(-.05, .0, .07), hl=(.015, .004, -.012), black=.0, fade=1.0,
            bloom=.10, halo=.035, streak=.0, streak_col=(.55, .75, 1.0), ca=.0009, thr=1.0)

def bloom(img, k, halo, streak, scol, thr):
    h, w = img.shape[:2]; lv = []; cur = np.minimum(img, 400.)
    for i in range(7):
        cur = cv2.resize(cur, (max(2, cur.shape[1] // 2), max(2, cur.shape[0] // 2)), interpolation=cv2.INTER_AREA); cur = cv2.GaussianBlur(cur, (0, 0), 1.35, borderType=cv2.BORDER_REPLICATE); lv.append(cur)
    wt = np.array([.26, .22, .17, .13, .10, .07, .05]); acc = lv[-1] * wt[-1]
    for i in range(5, -1, -1): acc = cv2.resize(acc, (lv[i].shape[1], lv[i].shape[0]), interpolation=cv2.INTER_LINEAR) + lv[i] * wt[i]
    out = img * (1 - k) + cv2.resize(acc, (w, h), interpolation=cv2.INTER_LINEAR) * k
    if halo > 0:            # 胶片背面反射产生的橙红光晕，只来自高光
        q = lv[1]; l = q.max(-1, keepdims=True); q = q * np.clip((l - thr) / (l + 1e-6), 0, 1); q = cv2.GaussianBlur(q, (0, 0), 3.2)
        l = q @ np.array([.5, .35, .15], np.float32); out += halo * cv2.resize(l, (w, h), interpolation=cv2.INTER_LINEAR)[..., None] * np.array([1.0, .30, .08], np.float32)
    if streak > 0:          # 变形镜头横向拉丝
        q = lv[1]; l = q.max(-1, keepdims=True); q = (q * np.clip((l - 2.5 * thr) / (l + 1e-6), 0, 1)).max(-1); s = 0
        for sg, a in ((10, .5), (34, .32), (110, .18)): s = s + a * cv2.GaussianBlur(q, (0, 0), sigmaX=sg, sigmaY=.7)
        out += streak * cv2.resize(s, (w, h), interpolation=cv2.INTER_LINEAR)[..., None] * np.array(scol, np.float32)
    return out

def chroma(img, a):
    if a <= 0: return img
    h, w = img.shape[:2]; o = img.copy()
    for ch, s in ((0, 1 + a), (2, 1 - a)):
        M = np.float32([[s, 0, (1 - s) * w / 2], [0, s, (1 - s) * h / 2]]); o[..., ch] = cv2.warpAffine(img[..., ch], M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return o

def finish(img, fi=0, **kw):
    """线性 HDR -> 8bit RGB"""
    q = {**BASE, **kw}; img = np.ascontiguousarray(img, np.float32) * q['exp']
    img = chroma(bloom(img, q['bloom'], q['halo'], q['streak'], q['streak_col'], q['thr']), q['ca']).astype(np.float32); h, w = img.shape[:2]
    p = P(1.0, q['vig'], q['grain'], q['con'], q['sat'], *q['sh'], *q['hl'], q['black'], q['fade']); dst = np.empty((h, w, 3), np.uint8)
    r = np.random.default_rng(1000 + fi); gx, gy = (int(v) for v in r.integers(0, 1 << 20, 2)); f = lib('post').finish; img = np.ascontiguousarray(img)
    list(_pool.map(lambda y: f(_arg(img), _arg(GRAIN), _arg(dst), w, h, y, min(h, y + 16), GW, GH, gx % GW, gy % GH, _arg(p), fi), range(0, h, 16))); return dst
def save(path, img8): cv2.imwrite(path, img8[..., ::-1], [cv2.IMWRITE_PNG_COMPRESSION, 1])
