"""地球：真实地貌(Natural Earth) + 真实夜光(VIIRS 2025-03 月合成) + 物理大气"""
import os, numpy as np, cv2, ctypes as C
from core import *; from core import _arg, _pool
DATA = os.environ.get('FILM_DATA', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data'))
F3 = C.c_float * 3
class EP(C.Structure):
    _fields_ = [(k, F3) for k in ('pos', 'r', 'd', 'f')] + [(k, C.c_float) for k in ('foc', 'cx', 'cy')] + [(k, F3) for k in ('sun', 'sunc', 'moon', 'moonc')] + \
               [(k, C.c_float) for k in ('grow', 'light', 'cloud', 'ctime', 'airglow', 'fire', 'jx', 'jy')] + [('seed', C.c_int)]
def atm_lut(Rt=1.0165, Hr=.001256, Hm=.000190, LH=128, LM=256, n=256):
    x = np.linspace(0, 1, LH)[:, None]; y = np.linspace(0, 1, LM)[None]; r = 1 + x * x * (Rt - 1); r = np.maximum(r, 1.00001); mh = -np.sqrt(1 - 1 / r**2); mu = mh + y * y * (1 - mh)
    L = -r * mu + np.sqrt(np.maximum((r * mu)**2 - r * r + Rt * Rt, 0)); od = np.zeros((LH, LM, 3)); k = (np.arange(n) + .5) / n
    for t in k:
        h = np.maximum(np.sqrt(r * r + (L * t)**2 + 2 * r * mu * L * t) - 1, 0); od[..., 0] += np.exp(-h / Hr); od[..., 1] += np.exp(-h / Hm); od[..., 2] += np.maximum(0, 1 - np.abs(h - 3.1 * Hr) / (1.9 * Hr))
    return np.ascontiguousarray(od * (L / n)[..., None], np.float32)
def spread(n, shape):
    """每盏灯的点亮时刻：由乌巢向外传开；城心先亮，再一粒一粒往外点满"""
    h, w = shape; b = cv2.resize(n, (w, h), interpolation=cv2.INTER_AREA); la, lo = np.meshgrid(60 - 72 * (np.arange(h) + .5) / h, 60 + 100 * (np.arange(w) + .5) / w, indexing='ij'); d = np.hypot((la - 35.3), (lo - 114.3) * np.cos(np.radians(la))) * 111 / 2600
    r = np.random.default_rng(12); big = cv2.resize(r.normal(0, 1, (70, 100)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC); fine = r.random((h, w)).astype(np.float32); fine = np.minimum(fine, cv2.resize(r.random((h // 3, w // 3)).astype(np.float32), (w, h), interpolation=cv2.INTER_NEAREST) + .25)
    wide = np.log1p(cv2.GaussianBlur(b, (0, 0), 5) * 3); rk = np.clip(wide / np.percentile(wide, 99.95), 0, 1); loc = b / (cv2.GaussianBlur(b, (0, 0), 9) + 1.5); loc = np.clip(loc / 2.2, 0, 1); return np.clip(.03 + .36 * np.clip(d + .10 * big, 0, 1.3) ** .9 + .24 * (1 - rk ** .7) + .15 * (1 - loc) + .30 * fine ** 1.3 - .06, .03, .91).astype(np.float32)
_T = None
def textures():
    global _T
    if _T: return _T
    c = f'{DATA}/earth_cache.npz'
    if not os.path.exists(c):
        import rasterio; from rasterio.enums import Resampling
        d = rasterio.open(f'{DATA}/ne/NE1_HR_LC_SR_W_DR.tif'); g = np.moveaxis(d.read([1, 2, 3], out_shape=(3, 2700, 5400), resampling=Resampling.average), 0, -1)
        n = np.load(f'{DATA}/night_asia.npy'); n = np.maximum(n - .55, 0); n = np.minimum(n, 260)
        b = cv2.GaussianBlur(cv2.resize(n, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), (0, 0), 5); lb = np.log1p(b * 3); rk = np.clip(lb / np.percentile(lb, 99.95), 0, 1)
        r = np.random.default_rng(5); nz = cv2.resize(r.normal(0, 1, (270, 375)).astype(np.float32), (b.shape[1], b.shape[0]), interpolation=cv2.INTER_CUBIC); nz2 = cv2.resize(r.normal(0, 1, (1080, 1500)).astype(np.float32), (b.shape[1], b.shape[0]), interpolation=cv2.INTER_LINEAR)
        birth = np.clip(.93 - .80 * rk ** .62 + .055 * nz + .035 * nz2, .10, .92).astype(np.float32)          # 大城先亮，乡野后亮
        glow = cv2.GaussianBlur(cv2.resize(n, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), (0, 0), 4.5)
        gn = np.load(f'{DATA}/night_global.npy'); gn = cv2.resize(np.clip(gn - .6, 0, 200), (5400, 2100), interpolation=cv2.INTER_AREA)
        np.savez(c, g=g, n=n.astype(np.float32), birth=birth, glow=glow.astype(np.float32), gn=gn.astype(np.float32))
    z = np.load(c); from PIL import Image; birth = spread(z['n'], z['birth'].shape)
    cl = np.asarray(Image.open(f'{DATA}/clouds.png').convert('RGBA'), np.float32); cl = (cl[..., 3] / 255. if cl[..., 3].std() > 1 else cl[..., 0] / 255.)
    la = np.load(f'{DATA}/land_asia.npy'); to = lambda a: np.ascontiguousarray(a.astype(np.float32) / 255.)
    _T = dict(lut=atm_lut(), land=to(la), night=z['n'], birth=birth, glow=z['glow'], gland=to(z['g']), gnight=z['gn'], ct=np.ascontiguousarray(cl)); return _T
def ll(lat, lon, r=1.0): a, o = np.radians(lat), np.radians(lon); return r * np.array([np.cos(a) * np.cos(o), np.cos(a) * np.sin(o), np.sin(a)])
def draw(img, cam, sun, sunc, moon, moonc, grow=0, light=1, cloud=.5, ctime=0, airglow=1, aa=1):
    T = textures(); h, w = img.shape[:2]; tr = np.zeros((h, w), np.float32); nz = lambda v: np.array(v, float) / np.linalg.norm(v); acc = 0; trs = 0
    for j in range(aa):
        p = EP(); p.pos, p.r, p.d, p.f = (F3(*map(float, v)) for v in (cam.pos, cam.r, cam.d, cam.f)); p.foc, p.cx, p.cy = cam.foc, cam.cx, cam.cy
        p.sun, p.sunc, p.moon, p.moonc = F3(*nz(sun)), F3(*sunc), F3(*nz(moon)), F3(*moonc); p.grow, p.light, p.cloud, p.ctime, p.airglow = grow, light, cloud, ctime, airglow
        p.jx, p.jy = ((0, 0) if aa == 1 else ((j * .7549) % 1 - .5, (j * .5698) % 1 - .5)); o = np.zeros_like(img)
        rows('earth', 'earth', o, C.byref(p), tr, T['lut'], T['land'], T['land'].shape[1], T['land'].shape[0], T['night'], T['birth'], T['glow'], T['night'].shape[1], T['night'].shape[0],
             T['gland'], T['gland'].shape[1], T['gland'].shape[0], T['gnight'], T['gnight'].shape[1], T['gnight'].shape[0], T['ct'], T['ct'].shape[1], T['ct'].shape[0])
        acc = acc + o; trs = trs + tr
    img += acc / aa; return trs / aa
