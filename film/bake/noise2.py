"""Small vectorised noise helpers for the bake scripts."""
import ctypes
import numpy as np
from common import K, fp

def _hash(x, y, s):
    x = x.astype(np.int64); y = y.astype(np.int64)
    h = (x * 374761393 + y * 668265263 + s * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (h ^ (h >> 16)) & 0xFFFFFFFF

def perlin(x, y, seed=0, px=None):
    """2-D gradient noise, about [-1, 1]. px makes the x axis periodic with that integer period."""
    x, y = np.broadcast_arrays(np.asarray(x, np.float32), np.asarray(y, np.float32)); s = x.shape
    x = np.ascontiguousarray(x).reshape(-1); y = np.ascontiguousarray(y).reshape(-1); o = np.empty_like(x)
    K.perlin2(fp(x), fp(y), ctypes.c_int64(x.size), int(seed), int(px or 0), fp(o))
    return o.reshape(s)

def _perlin_reference(x, y, seed=0, px=None):
    """Plain NumPy version, kept to check the kernel against."""
    x0 = np.floor(x); y0 = np.floor(y); fx = (x - x0).astype(np.float32); fy = (y - y0).astype(np.float32)
    u = fx**3 * (fx * (fx * 6 - 15) + 10); v = fy**3 * (fy * (fy * 6 - 15) + 10)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            xi = x0 + dx
            if px: xi = np.mod(xi, px)
            a = _hash(xi, y0 + dy, seed).astype(np.float32) * np.float32(2 * np.pi / 2**32)
            g = np.cos(a) * (fx - dx) + np.sin(a) * (fy - dy)
            out = out + g * (u if dx else 1 - u) * (v if dy else 1 - v)
    return out * 1.5

def fbm(x, y, seed=0, octaves=5, gain=0.5, lac=2, px=None):
    s = 0; a = 1; n = 0
    for o in range(octaves):
        s = s + a * perlin(x, y, seed + o * 17, px); n += a
        x = x * lac; y = y * lac; a *= gain
        if px: px *= lac
    return s / n

def ridged(x, y, seed=0, octaves=5, gain=0.5, px=None):
    s = 0; a = 1; n = 0
    for o in range(octaves):
        s = s + a * (1 - np.abs(perlin(x, y, seed + o * 17, px)))**2; n += a
        x = x * 2; y = y * 2; a *= gain
        if px: px *= 2
    return s / n

def sample_image(img, count, rng):
    """Draw count points from a density image. Returns x, y in [0,1) with blue-ish stratified spacing."""
    h, w = img.shape
    c = np.cumsum(img.reshape(-1).astype(np.float64)); c /= c[-1]
    u = (np.arange(count) + rng.random(count)) / count
    k = np.searchsorted(c, u).clip(0, h * w - 1)
    return (((k % w) + rng.random(count)) / w).astype(np.float32), (((k // w) + rng.random(count)) / h).astype(np.float32)
