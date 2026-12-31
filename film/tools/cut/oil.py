# The oil painter (native/gallery.c) for Python: oil(rgb or rgba array, radii=(wide..fine), ...)
import ctypes as ct, numpy as np, os
_l = ct.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../native/libgallery.so'))
def oil(im, radii=(16, 8, 4, 2.2), t=26, length=5, jitter=.09, relief=.34, lean=-.5, seed=1):
    a = np.dstack([im, np.full(im.shape[:2], 255, np.uint8)]) if im.shape[2] == 3 else im.copy(); a = np.ascontiguousarray(a, np.uint8); R = np.array(radii, np.float32)
    _l.oil(a.ctypes.data_as(ct.c_void_p), ct.c_int(a.shape[1]), ct.c_int(a.shape[0]), ct.c_int(len(R)), R.ctypes.data_as(ct.c_void_p), ct.c_float(t), ct.c_float(length), ct.c_float(jitter), ct.c_float(relief), ct.c_float(lean), ct.c_uint32(seed)); return a[..., :im.shape[2]]
