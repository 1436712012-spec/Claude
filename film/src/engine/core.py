"""渲染核心：编译 ISPC/C++ 内核，封装成 numpy 接口。"""
import os, subprocess, ctypes as C, numpy as np, glob
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '..', '..', 'cache', 'build'); os.makedirs(CACHE, exist_ok=True)
W, H, FPS = int(os.environ.get('RW', 1920)), int(os.environ.get('RH', 804)), 24          # 竖版预告用 RW=1080 RH=1920
NT = int(os.environ.get('NT', '4'))
_pool = ThreadPoolExecutor(NT)
_libs = {}

def lib(name):
    """name.ispc 或 name.cpp -> .so（源码更新时自动重编译）"""
    if name in _libs: return _libs[name]
    so = f'{CACHE}/{name}.so'; isp = f'{HERE}/{name}.ispc'; cpp = f'{HERE}/{name}.cpp'
    src = isp if os.path.exists(isp) else cpp
    deps = [src] + glob.glob(f'{HERE}/*.isph')
    if not os.path.exists(so) or os.path.getmtime(so) < max(map(os.path.getmtime, deps)):
        tmp = f'{so}.{os.getpid()}'
        if src == isp:
            subprocess.check_call(['ispc', '-O3', '--pic', '--target=avx512spr-x16', '--math-lib=fast', '--opt=fast-math', '--woff', src, '-o', tmp + '.o'])
            subprocess.check_call(['g++', '-shared', '-o', tmp, tmp + '.o']); os.remove(tmp + '.o')
        else:
            subprocess.check_call(['g++', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', tmp, src])
        os.replace(tmp, so)
    _libs[name] = C.CDLL(so); return _libs[name]

def _arg(a):
    if isinstance(a, np.ndarray):
        if not a.flags.c_contiguous: raise ValueError(f'数组不是行优先连续内存: shape={a.shape} strides={a.strides}')
        return a.ctypes.data_as(C.c_void_p)
    if isinstance(a, (bool, int, np.integer)): return C.c_int(int(a))
    if isinstance(a, (float, np.floating)): return C.c_float(float(a))
    return a

def rows(libname, fn, out, *args, w=None, h=None, chunk=12):
    """按行分块多线程调用 fn(out, W, H, y0, y1, *args)"""
    f = getattr(lib(libname), fn); f.restype = None
    h = h or out.shape[0]; w = w or out.shape[1]; a = [_arg(x) for x in args]
    def job(y): f(_arg(out), C.c_int(w), C.c_int(h), C.c_int(y), C.c_int(min(h, y + chunk)), *a)
    list(_pool.map(job, range(0, h, chunk))); return out

def P(*v): return np.array(v, np.float32)
def frame(w=W, h=H): return np.zeros((h, w, 3), np.float32)

# ---------- 粒子 ----------
def _bands(h): e = np.linspace(0, h, NT + 1).astype(int); return list(zip(e[:-1], e[1:]))
def splat(img, xy, rgb, s):
    n = len(xy); xy = np.ascontiguousarray(xy, np.float32); rgb = np.ascontiguousarray(rgb, np.float32)
    s = np.full(n, s, np.float32) if np.isscalar(s) else np.ascontiguousarray(s, np.float32)
    f = lib('splat').splat2d; h, w = img.shape[:2]
    list(_pool.map(lambda b: f(_arg(img), C.c_int(w), C.c_int(h), C.c_int(int(b[0])), C.c_int(int(b[1])), _arg(xy), _arg(rgb), _arg(s), C.c_long(n)), _bands(h))); return img
def streaks(img, a, b, rgb, s):
    n = len(a); a, b, rgb = (np.ascontiguousarray(v, np.float32) for v in (a, b, rgb)); s = np.full(n, s, np.float32) if np.isscalar(s) else np.ascontiguousarray(s, np.float32)
    f = lib('splat').streaks; h, w = img.shape[:2]
    list(_pool.map(lambda q: f(_arg(img), C.c_int(w), C.c_int(h), C.c_int(int(q[0])), C.c_int(int(q[1])), _arg(a), _arg(b), _arg(rgb), _arg(s), C.c_long(n)), _bands(h))); return img

class Cam:
    """右手系相机：pos 看向 look；fov 为水平视角(度)"""
    def __init__(s, pos, look, up=(0, 0, 1), fov=40, w=W, h=H, roll=0, shift=(0, 0)):
        s.pos = np.array(pos, np.float64); f = np.array(look, np.float64) - s.pos; f /= np.linalg.norm(f)
        r = np.cross(f, np.array(up, np.float64)); r /= np.linalg.norm(r); d = np.cross(f, r)
        if roll: c, k = np.cos(roll), np.sin(roll); r, d = r * c + d * k, d * c - r * k
        s.r, s.d, s.f = r, d, f; s.w, s.h = w, h; s.foc = .5 * w / np.tan(np.radians(fov) / 2)
        s.cx, s.cy = w * (.5 + shift[0]), h * .5 + w * shift[1]
    def M(s): return np.array([[*a, -a @ s.pos] for a in (s.r, s.d, s.f)], np.float32)
    def pack(s): return P(*s.pos, *s.r, *s.d, *s.f, s.foc, s.cx, s.cy)          # 15 个数，给 ISPC 内核
    def project(s, p):
        p = np.ascontiguousarray(p, np.float32); n = len(p); xy = np.empty((n, 2), np.float32); z = np.empty(n, np.float32); M = np.ascontiguousarray(s.M())
        f = lib('splat').project; e = np.linspace(0, n, NT + 1).astype(int)
        list(_pool.map(lambda b: f(_arg(p), C.c_long(int(b[0])), C.c_long(int(b[1])), _arg(M), C.c_float(s.foc), C.c_float(s.cx), C.c_float(s.cy), _arg(xy), _arg(z)), zip(e[:-1], e[1:]))); return xy, z

# ---------- 工具 ----------
def ss(a, b, x): t = np.clip((np.asarray(x, np.float64) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def ease(t): t = np.clip(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10)
def lerp(a, b, t): return np.asarray(a) * (1 - t) + np.asarray(b) * t
def bbody(T):
    """黑体色温 -> 线性 RGB，亮度归一"""
    T = np.asarray(T, np.float64); x = np.empty(T.shape); t = np.clip(T, 1667, 25000)
    x = np.where(t < 4000, -.2661239e9/t**3 - .2343589e6/t**2 + .8776956e3/t + .179910, -3.0258469e9/t**3 + 2.1070379e6/t**2 + .2226347e3/t + .240390)
    y = np.where(t < 2222, -1.1063814*x**3 - 1.34811020*x**2 + 2.18555832*x - .20219683, np.where(t < 4000, -.9549476*x**3 - 1.37418593*x**2 + 2.09137015*x - .16748867, 3.0817580*x**3 - 5.87338670*x**2 + 3.75112997*x - .37001483))
    X, Z = x / y, (1 - x - y) / y
    c = np.stack([3.2406*X - 1.5372 - .4986*Z, -.9689*X + 1.8758 + .0415*Z, .0557*X - .2040 + 1.0570*Z], -1)
    return np.clip(c, 0, None).astype(np.float32)
AMBER = np.array([1.0, .52, .16], np.float32)     # 人类的灯
DENEB = np.array([.74, .87, 1.0], np.float32)     # 天津四的光
