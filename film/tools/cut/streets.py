# Two streets of our own time, painted in oils from photographs (both CC BY 2.0, changed here: people taken out, extended, resigned, repainted).
# lane:  "French Concession, Shanghai, China" by Fabio Achilli, flickr.com/photos/travelourplanet/9740731696
# night: "Nanjing Donglu" by roevin | Urban Capture, flickr.com/photos/roevin/305323251
# SRC is the 1024 px copy in Open Images; V holds views for checking and, for the night, the signs:
#   node tools/cut/signs.js V/signs.png 1.95 && python3 tools/cut/streets.py night SRC.jpg assets/gallery/night V
#   python3 tools/cut/streets.py lane SRC.jpg assets/gallery/lane V
import sys, os, time, subprocess; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import cut, numpy as np
from oil import oil
from PIL import Image
from scipy import ndimage as nd
which, SRC, OUT, V = sys.argv[1:5]; t = time.time(); os.makedirs(OUT, exist_ok=True); im = Image.open(SRC).convert('RGB')
sm = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
def grade(a, sat, con, warm, cool, gam=1.):
    a = (np.clip(a, 0, 255) / 255.) ** gam; y = (a * [.3, .59, .11]).sum(-1, keepdims=True); a = y + (a - y) * sat; a = (a - .5) * con + .5; hi, lo = sm(.45, .95, y), 1 - sm(.05, .5, y); return np.clip((a + hi * np.array(warm) + lo * np.array(cool)) * 255, 0, 255).astype(np.uint8)
def put(n, a, al=None, q=88): cut.save(OUT + f'/{n}.webp', a, al, q=q); print(n, a.shape, round(time.time() - t, 1))
if which == 'lane':
    k = 2.1; A = np.array(im).astype(np.float32); Y, X = np.mgrid[0:768, 0:1024].astype(np.float32); my, mx = Y.copy(), X.copy()
    # two passers-by step aside: door, wall and pavement are carried on from right next to them
    boy = (X > 284) & (X < 337) & (Y > 552); girl = (X >= 334) & (X < 399) & (Y > 540); door = boy & (Y < 640); my[door] = 553 - (Y[door] - 552) * .3; w = girl & (Y < 638); mx[w] = 400 + (399 - X[w]) * .4; g = (boy | girl) & (Y >= 638) & (Y < 706); mx[g] = 400 + (X[g] - 284) * .48; B = np.stack([nd.map_coordinates(A[..., c], [my, mx], order=1) for c in range(3)], -1); m = nd.gaussian_filter((((boy | girl) & (Y < 706))).astype(np.float32), 1.2)[..., None]; A = A * (1 - m) + B * m
    for x0, x1, y0, y1 in [(57, 89, 517, 540), (489, 512, 512, 533), (877, 893, 511, 527)]: A[y0:y1, x0:x1] = (44, 84, 150) # house numbers used to be blue enamel
    r = A[704:766, 520:1022]; r = np.concatenate([r[:, ::-1], r, r[:, ::-1]], 1)[::-1][:, 210:1234]; A = np.concatenate([A[:764], r, r[::-1][:20]], 0); I = np.array(Image.fromarray(np.clip(A, 0, 255).astype(np.uint8)).resize((round(1024 * k), round(A.shape[0] * k)), Image.LANCZOS)); I = np.concatenate([I[:, ::-1][:, -181:-1], I, I[:, ::-1][:, 30:420]], 1); print('people out', I.shape, round(time.time() - t, 1))
    I = grade(I, 1.3, 1.06, (.03, -.005, -.13), (.03, -.01, .08), 1.02); a = oil(I, (20, 10, 5, 2.8), t=30, length=5, jitter=.13, relief=.42, seed=4); put('street', a)
else:
    k = 1.95; I = np.array(im.resize((round(1024 * k), round(680 * k)), Image.LANCZOS)); sh = I.shape[:2]; P = lambda *ps: cut.poly(sh, *[[(x * k, y * k) for x, y in p] for p in ps])
    hole = P([(676, 690), (690, 560), (730, 520), (840, 545), (846, 690)], [(840, 690), (850, 545), (890, 540), (930, 528), (976, 520), (1030, 600), (1030, 690)], [(-5, 690), (-5, 505), (180, 505), (180, 690)], [(340, 690), (346, 540), (440, 520), (600, 520), (600, 640), (560, 690)]) > .5; ok = P([(180, 440), (1024, 440), (1024, 640), (180, 640)]) > .5; I = cut.fill(I, hole, ok=ok & ~hole, seed=2, em=2); print('people out', round(time.time() - t, 1))
    sg = np.array(Image.open(V + '/signs.png').convert('RGBA').resize((sh[1], sh[0]), Image.LANCZOS)).astype(np.float32); al = sg[..., 3:] / 255; F = I.astype(np.float32) * (1 - al) + sg[..., :3] * al
    y = (F * [.3, .59, .11]).sum(-1); Y, X = np.mgrid[0:sh[0], 0:sh[1]].astype(np.float32); sky = P([(505, 0), (806, 0), (802, 330), (770, 380), (700, 385), (690, 392), (650, 392), (640, 330), (620, 300), (590, 262), (560, 250), (522, 236)]); sky = nd.gaussian_filter(sky, 2) * (1 - sm(40, 90, y)); gsk = np.stack([14 + 60 * (Y / (400 * k)) ** 1.5, 16 + 26 * (Y / (400 * k)) ** 1.5, 58 + 74 * (Y / (400 * k))], -1); F = F * (1 - sky[..., None]) + gsk * sky[..., None]
    # rain has fallen: everything above, again, below
    g = P([(-5, 632), (180, 596), (300, 574), (470, 566), (700, 566), (836, 574), (1030, 640), (1030, 690), (-5, 690)]); H1 = sh[0] + 210; F = np.concatenate([F, np.zeros((210, sh[1], 3), np.float32)], 0); g = np.concatenate([g, np.ones((210, sh[1]))], 0); g = nd.gaussian_filter(g, 2); Y, X = np.mgrid[0:H1, 0:sh[1]].astype(np.float32); hz = 560 * k; d = np.maximum(Y - hz, 0); rng = np.random.default_rng(4); wob = nd.gaussian_filter(rng.normal(size=(H1, sh[1])), (2.2, 46)); wob /= wob.std(); my = np.clip(hz - 6 - d * 1.5 - 5 * wob, 0, H1 - 1); mx = np.clip(X + wob * (5 + d * .07), 0, sh[1] - 1); R = np.stack([nd.map_coordinates(nd.gaussian_filter(F[..., c], (9, 2.5)), [my, mx], order=1) for c in range(3)], -1); R = R * 1.05 + np.array([18, 10, 34]) ; line = np.abs(((X - 690 * k) / np.maximum(d + 26, 1) * 1.9) % 1 - .5) > .478; row = np.abs((np.log(d + 26) * 6.5) % 1 - .5) > .47; R *= (1 - .3 * (line | row))[..., None]; F = F * (1 - g[..., None]) + R * g[..., None]; F = np.concatenate([F[:, ::-1][:, -190:-1], F, F[:, ::-1][:, 1:300]], 1)
    I = grade(F, 1.22, 1.1, (.05, .01, -.02), (.02, -.01, .08), .86); a = oil(I, (18, 9, 4.6, 2.6), t=28, length=6, jitter=.12, relief=.44, lean=-.15, seed=7); put('street', a, q=90); cut.view(V + '/night.jpg', a, None, 1600)
