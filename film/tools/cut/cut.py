"""Takes a painting apart: SAM masks with edges refined on the picture itself, holes repainted from the same picture.
Models: vit_b-encoder-quant.onnx / vit_b-decoder-quant.onnx (Segment Anything, Apache 2.0), folder in $SAM."""
import os, ctypes, numpy as np, onnxruntime as ort
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__)); SAM = os.environ.get('SAM', '')
_enc = _dec = None

def load(p, box=None, w=None):
    im = Image.open(p).convert('RGB')
    if box: im = im.crop(box)
    if w: im = im.resize((w, round(w * im.height / im.width)), Image.LANCZOS)
    return np.asarray(im).copy()

class Sam:
    """One crop of a painting, encoded once; ask it for masks by points (+ in, - out) or boxes, all in picture pixels."""
    def __init__(s, img, box=None):
        global _enc, _dec
        if _enc is None:
            o = ort.SessionOptions(); o.intra_op_num_threads = 4
            _enc = ort.InferenceSession(SAM + '/vit_b-encoder-quant.onnx', o, providers=['CPUExecutionProvider']); _dec = ort.InferenceSession(SAM + '/vit_b-decoder-quant.onnx', o, providers=['CPUExecutionProvider'])
        H, W = img.shape[:2]; s.box = box or (0, 0, W, H); x0, y0, x1, y1 = s.box; c = img[y0:y1, x0:x1]; s.full = (H, W); s.h, s.w = c.shape[:2]; s.k = 1024 / max(s.h, s.w)
        r = np.asarray(Image.fromarray(c).resize((round(s.w * s.k), round(s.h * s.k)), Image.BILINEAR)).astype(np.float32); s.rh, s.rw = r.shape[:2]
        r = (r - np.array([123.675, 116.28, 103.53], np.float32)) / np.array([58.395, 57.12, 57.375], np.float32); p = np.zeros((1024, 1024, 3), np.float32); p[:s.rh, :s.rw] = r
        s.emb = _enc.run(None, {_enc.get_inputs()[0].name: p.transpose(2, 0, 1)[None]})[0]
    def mask(s, plus=(), minus=(), box=None, pick=None):
        """logits at crop size, pasted into a full-size float array (soft 0..1)"""
        pts, lab = [], []
        for q in plus: pts.append(q); lab.append(1)
        for q in minus: pts.append(q); lab.append(0)
        if box: pts += [(box[0], box[1]), (box[2], box[3])]; lab += [2, 3]
        else: pts.append((s.box[0], s.box[1])); lab.append(-1)
        P = np.array([[(x - s.box[0]) * s.k, (y - s.box[1]) * s.k] for x, y in pts], np.float32)[None]; L = np.array(lab, np.float32)[None]
        if not box: P[0, -1] = 0
        m, iou, low = _dec.run(None, {'image_embeddings': s.emb, 'point_coords': P, 'point_labels': L, 'mask_input': np.zeros((1, 1, 256, 256), np.float32), 'has_mask_input': np.zeros(1, np.float32), 'orig_im_size': np.array([s.h, s.w], np.float32)})
        i = int(np.argmax(iou[0])) if pick is None else pick; a = 1 / (1 + np.exp(-np.clip(m[0, i] * 1.2, -20, 20))); out = np.zeros(s.full, np.float32); out[s.box[1]:s.box[3], s.box[0]:s.box[2]] = a; return out

def poly(shape, *ps, blur=0):
    im = Image.new('L', (shape[1], shape[0]), 0); d = ImageDraw.Draw(im)
    for p in ps: d.polygon([tuple(q) for q in p], fill=255)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im).astype(np.float32) / 255

def grow(m, r):  # + grows, - shrinks
    if r == 0: return m
    f = nd.maximum_filter if r > 0 else nd.minimum_filter; return f(m, size=2 * abs(int(r)) + 1)

def blobs(m, least):  # drop specks smaller than `least` pixels
    l, n = nd.label(m > .5); s = nd.sum(m > .5, l, range(1, n + 1)); keep = np.zeros(n + 1, bool); keep[1:] = s >= least; return m * keep[l]

def grab(img, sure=None, maybe=None, never=None, box=None, k=.5, it=4):
    """GrabCut inside a box (picture pixels): sure = certainly it, maybe = probably it, never = certainly not"""
    import cv2
    H, W = img.shape[:2]; x0, y0, x1, y1 = [int(v) for v in (box or (0, 0, W, H))]; x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1); w, h = round((x1 - x0) * k), round((y1 - y0) * k)
    rs = lambda a: np.asarray(Image.fromarray(a[y0:y1, x0:x1]).resize((w, h), Image.BOX)); c = rs(img).copy(); g = np.full((h, w), cv2.GC_BGD, np.uint8)
    b = lambda a, v=.5: rs((np.clip(a, 0, 1) * 255).astype(np.uint8)) > 255 * v
    if maybe is not None: g[b(maybe)] = cv2.GC_PR_FGD
    if maybe is not None: r = b(nd.maximum_filter(maybe, 25)); g[r & (g == 0)] = cv2.GC_PR_BGD
    if sure is not None: g[b(sure)] = cv2.GC_FGD
    if never is not None: g[b(never)] = cv2.GC_BGD
    cv2.setRNGSeed(1); cv2.grabCut(c[..., ::-1].copy(), g, None, np.zeros((1, 65)), np.zeros((1, 65)), it, cv2.GC_INIT_WITH_MASK)
    m = ((g == 1) | (g == 3)).astype(np.uint8) * 255; m = np.asarray(Image.fromarray(m).filter(ImageFilter.GaussianBlur(1)).resize((x1 - x0, y1 - y0), Image.BICUBIC)).astype(np.float32) / 255; o = np.zeros((H, W), np.float32); o[y0:y1, x0:x1] = m; return o

def lab(img):
    import cv2
    return cv2.cvtColor(img, cv2.COLOR_RGB2LAB).astype(np.float32)

def refine(img, m, r=8, eps=2e-4, lo=.12, hi=.88):
    """guided filter: the edge of the mask settles on the edge in the paint"""
    ys, xs = np.where(m > .02)
    if not len(ys): return m
    y0, y1, x0, x1 = max(0, ys.min() - 4 * r), ys.max() + 4 * r, max(0, xs.min() - 4 * r), xs.max() + 4 * r
    I = img[y0:y1, x0:x1].astype(np.float32) / 255; p = m[y0:y1, x0:x1].astype(np.float32); f = lambda a: nd.uniform_filter(a, 2 * r + 1, mode='nearest')
    mI = np.stack([f(I[..., c]) for c in range(3)], -1); mp = f(p); cov = np.stack([f(I[..., c] * p) - mI[..., c] * mp for c in range(3)], -1); S = np.empty(I.shape[:2] + (3, 3), np.float32)
    for a in range(3):
        for b in range(a, 3): S[..., a, b] = S[..., b, a] = f(I[..., a] * I[..., b]) - mI[..., a] * mI[..., b]
    S += np.eye(3, dtype=np.float32) * eps; A = np.linalg.solve(S, cov[..., None])[..., 0]; b = mp - (A * mI).sum(-1); q = sum(f(A[..., c]) * I[..., c] for c in range(3)) + f(b); o = m.copy(); o[y0:y1, x0:x1] = np.clip((q - lo) / (hi - lo), 0, 1); return o

_L = None
def fill(img, hole, ok=None, scale=.5, em=4, pm=4, seed=1):
    """repaint `hole` from the rest of the painting; `ok` limits where paint may be borrowed from"""
    global _L
    if _L is None: _L = ctypes.CDLL(HERE + '/fill.so')
    H, W = img.shape[:2]; hole = hole > .02; ok = (~hole if ok is None else (ok > .5) & ~hole); lv = []; k = 1.
    while True:
        w, h = round(W * k), round(H * k); lv.append((w, h)); k *= .5
        if min(w, h) < 90: break
    lv = lv[::-1]; cur = nnf = None
    for i, (w, h) in enumerate(lv):
        rs = lambda a, m: np.asarray(Image.fromarray(a).resize((w, h), m))
        im = rs(img, Image.BOX if w < W else Image.NEAREST).copy(); ho = (rs((hole * 255).astype(np.uint8), Image.BOX) > 0).astype(np.uint8); o = (rs((ok * 255).astype(np.uint8), Image.BOX) > 250).astype(np.uint8)
        if cur is None: # start from the average colour spreading inward
            ind = nd.distance_transform_edt(ho, return_distances=False, return_indices=True); im = im[ind[0], ind[1]]; f = nd.gaussian_filter(im.astype(np.float32), (4, 4, 0)); im = np.where(ho[..., None] > 0, f, im).astype(np.uint8); nn = np.full((h, w, 2), -1, np.int32)
        else:
            up = np.asarray(Image.fromarray(cur).resize((w, h), Image.BICUBIC)); im = np.where(ho[..., None] > 0, up, im).astype(np.uint8); ph, pw = nnf.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; py, px = np.minimum(yy // 2, ph - 1), np.minimum(xx // 2, pw - 1); nn = np.empty((h, w, 2), np.int32); nn[..., 0] = np.clip(nnf[py, px, 0] * 2 + (xx & 1), 0, w - 1); nn[..., 1] = np.clip(nnf[py, px, 1] * 2 + (yy & 1), 0, h - 1); nn[nnf[py, px, 0] < 0] = -1
        im = np.ascontiguousarray(im); nn = np.ascontiguousarray(nn); big = w * h > 3e6
        _L.fill_level(im.ctypes.data_as(ctypes.c_void_p), np.ascontiguousarray(ho).ctypes.data_as(ctypes.c_void_p), np.ascontiguousarray(o).ctypes.data_as(ctypes.c_void_p), w, h, nn.ctypes.data_as(ctypes.c_void_p), int(cur is not None), 2 if big else em + max(0, 3 - i), 2 if big else pm, seed + i); cur, nnf = im, nn
    a = nd.gaussian_filter(hole.astype(np.float32), 1.2)[..., None]; return np.clip(img * (1 - a) + cur * a, 0, 255).astype(np.uint8)

def save(path, img, a=None, q=88):
    """webp, with paint bled under the soft edge so no halo of the old background shows"""
    if a is None: Image.fromarray(img).save(path, quality=q, method=5); return
    solid = a > .85; ind = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True) if solid.any() and not solid.all() else None
    c = img if ind is None else np.where((a > .85)[..., None], img, img[ind[0], ind[1]]); Image.fromarray(np.dstack([c, (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)])).save(path, quality=q, method=5, alpha_quality=92)

def view(path, img, a=None, w=1300, box=None, bg=(255, 0, 200)):
    im = img if a is None else (img * a[..., None] + np.array(bg) * (1 - a[..., None])).astype(np.uint8)
    if box: im = im[box[1]:box[3], box[0]:box[2]]
    p = Image.fromarray(im); p.resize((w, round(w * p.height / p.width)), Image.LANCZOS).save(path, quality=86)
