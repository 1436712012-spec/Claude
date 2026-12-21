"""C++ 渲染核心的 Python 封装：编译、装入参数、逐层绘制。"""
import ctypes as C
import hashlib
import os
import subprocess

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "..", "build")


def _lib():
    src = os.path.join(HERE, "core", "render.cpp")
    tag = hashlib.sha1(open(src, "rb").read()).hexdigest()[:12]
    so = os.path.join(BUILD, f"render-{tag}.so")
    if not os.path.exists(so):
        os.makedirs(BUILD, exist_ok=True)
        tmp = f"{so}.{os.getpid()}"
        subprocess.check_call(["g++", "-O3", "-march=native", "-ffast-math", "-funroll-loops", "-shared", "-fPIC",
                               "-std=c++17", "-o", tmp, src])
        os.replace(tmp, so)
    return C.CDLL(so)


F, P, I = C.c_float, C.c_void_p, C.c_int


def fp(a):
    return a.ctypes.data_as(P)


class Engine:
    def __init__(self, W, H):
        self.W, self.H = W, H
        L = self.L = _lib()
        L.fp_names.restype = C.c_char_p
        self.names = L.fp_names().decode().strip(",").split(",")
        self.idx = {n: i for i, n in enumerate(self.names)}
        L.rc_new.restype = P
        L.rc_new.argtypes = [I, I]
        L.rc_begin.argtypes = [P, P, P, I, F, P, I]
        L.rc_stars.argtypes = [P, P, I]
        L.rc_bokeh.argtypes = [P, P, I, F, F]
        L.rc_boxes.argtypes = [P, P, I, F, F, F]
        L.rc_glyph.argtypes = [P, P, P, I, I] + [F] * 8
        L.rc_layer.argtypes = [P, P, P, I, I, I, I, F]
        L.rc_shade.argtypes = [P] + [F] * 5
        L.rc_hills.argtypes = [P, F, P, F, F, F]
        L.rc_corona.argtypes = [P] + [F] * 8
        L.rc_finish.argtypes = [P, P]
        L.rc_img.restype = P
        L.rc_img.argtypes = [P]
        for n in ("rc_sky", "rc_ground", "rc_line", "rc_snow", "rc_free"):
            getattr(L, n).argtypes = [P]
        self.c = L.rc_new(W, H)
        self.out = np.zeros((H, W, 3), np.uint8)
        self.par = np.zeros(len(self.names), np.float32)

    def begin(self, par, pts, step, lights):
        self.par[:] = 0
        for k, v in par.items():
            self.par[self.idx[k]] = v
        lights = np.asarray(lights, np.float32).reshape(-1, 4)
        self.L.rc_begin(self.c, fp(self.par), fp(pts), len(pts), step, fp(lights), len(lights))

    def sky(self): self.L.rc_sky(self.c)
    def ground(self): self.L.rc_ground(self.c)
    def line(self): self.L.rc_line(self.c)
    def snow(self): self.L.rc_snow(self.c)

    def stars(self, a):
        a = np.ascontiguousarray(a, np.float32)
        self.L.rc_stars(self.c, fp(a), len(a))

    def bokeh(self, a, horizon, stretch):
        a = np.ascontiguousarray(a, np.float32)
        self.L.rc_bokeh(self.c, fp(a), len(a), horizon, stretch)

    def boxes(self, a, col):
        a = np.ascontiguousarray(a, np.float32)
        self.L.rc_boxes(self.c, fp(a), len(a), *col)

    def glyph(self, a, tm, x, y, prog, op, col, hot):
        self.L.rc_glyph(self.c, fp(a), fp(tm), a.shape[1], a.shape[0], x, y, prog, op, *col, hot)

    def layer(self, rgb, x, y, op=1.0, mul=None):
        rgb = np.ascontiguousarray(rgb, np.float32)
        self.L.rc_layer(self.c, fp(rgb), None if mul is None else fp(mul), rgb.shape[1], rgb.shape[0], x, y, op)

    def shade(self, x, y, rx, ry, k): self.L.rc_shade(self.c, x, y, rx, ry, k)

    def hills(self, op, cols, ybase, hgt, shift):
        k = np.asarray(cols, np.float32).ravel()
        self.L.rc_hills(self.c, op, fp(k), ybase, hgt, shift)

    def corona(self, x, y, R, w, col, inside=1.0): self.L.rc_corona(self.c, x, y, R, w, *col, inside)

    def finish(self):
        self.L.rc_finish(self.c, fp(self.out))
        return self.out
