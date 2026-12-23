"""EXR 读取：layers() 返回 {层名: float32}；rgba() 直接取合成层（预乘 alpha）。"""
import OpenEXR, numpy as np
def layers(path):
    out = {}
    with OpenEXR.File(path, separate_channels=True) as f:
        for part in f.parts:
            g = {}
            for k, c in part.channels.items(): a, b = k.rsplit('.', 1) if '.' in k else ('', k); g.setdefault(a, {})[b] = c.pixels
            for a, d in g.items(): ks = [k for k in 'RGBA' if k in d] or [k for k in 'XYZ' if k in d] or sorted(d); out[a.split('.', 1)[-1] if a.startswith('ViewLayer') else (a or 'Combined')] = np.stack([d[k] for k in ks], -1).astype(np.float32)
    return out
def rgba(path): return layers(path)['Combined'][..., :4]
