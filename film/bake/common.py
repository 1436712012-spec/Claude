"""Shared paths and the ctypes bridge to kernels.cpp."""
import ctypes, os, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
BAKE = os.environ.get("TONGCHEN_BAKE", os.path.join(HERE, "..", "..", "build", "bake"))
N = 1 << 24
os.makedirs(BAKE, exist_ok=True)

_so = os.path.join(BAKE, "kernels.so")
_src = os.path.join(HERE, "kernels.cpp")
if not os.path.exists(_so) or os.path.getmtime(_so) < os.path.getmtime(_src):
    subprocess.check_call(["g++", "-O3", "-march=native", "-ffast-math", "-fopenmp", "-shared", "-fPIC", "-std=c++17", _src, "-o", _so])
K = ctypes.CDLL(_so)

def fp(a):
    assert a.dtype == np.float32 and a.flags["C_CONTIGUOUS"]
    return a.ctypes.data_as(ctypes.POINTER(ctypes.c_float))

def ip(a):
    return a.ctypes.data_as(ctypes.POINTER(ctypes.c_int32))

def path(name):
    return os.path.join(BAKE, name)

def save(name, a):
    a.tofile(path(name) + ".tmp"); os.replace(path(name) + ".tmp", path(name))

def morton_lattice(bits=8):
    """Grain index -> (r, g, b) lattice site, in Morton order so neighbours stay close in memory."""
    i = np.arange(1 << (3 * bits), dtype=np.uint32)
    out = []
    for k in range(3):
        v = np.zeros_like(i)
        for b in range(bits):
            v |= ((i >> (3 * b + k)) & 1) << b
        out.append(v.astype(np.uint8))
    return out

def match(a, b, iters=24, seed=1):
    """Assign every grain of cloud a (3 arrays) to one point of cloud b along a near-optimal transport map."""
    w = [x.copy() for x in a]
    K.sliced_ot(fp(w[0]), fp(w[1]), fp(w[2]), fp(b[0]), fp(b[1]), fp(b[2]), ctypes.c_int64(len(w[0])), iters, seed)
    m = np.empty(len(w[0]), np.int32)
    K.kd_match(fp(w[0]), fp(w[1]), fp(w[2]), fp(b[0]), fp(b[1]), fp(b[2]), ctypes.c_int64(len(m)), ip(m))
    return m
