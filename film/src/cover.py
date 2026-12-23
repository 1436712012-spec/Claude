"""封面：从底版重出高分辨率静帧 → 16:9 / 4:3 排版。用法：RW=2592 RH=1086 vpy cover.py 输出目录"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'engine')]
import numpy as np, cv2, titles as TT, cut, importlib
def still(n, t): s = cut.SHOT[n]; return importlib.import_module(s.mod).still(t + s.off, round((s.t0 + t) * 24), **s.kw)
def crop(im, w, h, cx): x = int(np.clip(cx * im.shape[1] - w / 2, 0, im.shape[1] - w)); y = (im.shape[0] - h) // 2; return im[y:y + h, x:x + w].copy()
def shade(im, side='r', k=.62, a=.40, b=.95):
    """文字一侧压暗，字才立得住"""
    w = im.shape[1]; u = np.linspace(0, 1, w); u = u if side == 'r' else 1 - u; m = 1 - k * np.clip((u - a) / (b - a), 0, 1) ** .8; return im.astype(np.float32) / 255 * m[None, :, None].astype(np.float32)
def text(im, items): [TT.T(*a, 0., 99., **{**dict(sp=0.), **k}).draw(im, 50., 1.) for a, k in items]; return (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)
def dash(im, x0, x1, y, h=9):
    q = np.zeros(im.shape[:2], np.float32); cv2.rectangle(q, (x0, y - h // 2), (x1, y + h // 2), 1., -1); u = np.clip((x1 - np.arange(im.shape[1])) / (x1 - x0), 0, 1) ** .55; q *= u[None]; im[:] = im * (1 - q[..., None]) + TT.WARM * q[..., None]; g = cv2.GaussianBlur(q, (0, 0), 14)[..., None] * TT.AMB * .7; im[:] = 1 - (1 - im) * (1 - np.clip(g, 0, 1))
def save(p, im): cv2.imwrite(p, im[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 95]); print(p, im.shape)
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); a = still('S21', 1.75)
    im = shade(crop(a, 1920, 1080, .60)); text(im, []); x = 1150; o = text(im, [(('我花', 'heavy', 228, x, 470), dict(tr=26)), (('开后', 'heavy', 228, x, 736), dict(tr=26)), (('群星  ·  人类联邦', 'semi', 47, x + 8, 220), dict(tr=9)), (('COMMONWEALTH OF MAN', 'med', 25, x + 10, 862), dict(tr=8.4, a=.85)), (('一支没有喊口号的宣传片', 'med', 33, x + 10, 916), dict(tr=5, a=.9, col=np.array([1., .80, .50], np.float32)))]).astype(np.float32) / 255; dash(o, x + 14, 1920, 800); save(f'{out}/封面_16x9.jpg', (o * 255).astype(np.uint8))
    im = shade(crop(a, 1448, 1086, .632), a=.42, k=.72); x = 850; o = text(im, [(('我花', 'heavy', 212, x, 470), dict(tr=22)), (('开后', 'heavy', 212, x, 720), dict(tr=22)), (('群星 · 人类联邦', 'semi', 46, x + 6, 232), dict(tr=7))]).astype(np.float32) / 255; dash(o, x + 10, 1448, 784); save(f'{out}/封面_4x3.jpg', (o * 255).astype(np.uint8))
