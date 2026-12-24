"""Scene 7: a human eye in macro, one iris radius = 1 unit. Grains store surface parameters, so lids, lashes and pupil can move."""
import numpy as np, os, time
from common import N, save, path
from noise2 import perlin, fbm, ridged

rng = np.random.default_rng(88); t0 = time.time()
IRIS, SCLERA, UPPER, LOWER, LASHU, LASHL, WET, CATCH, COSMOS, DRIFT = range(10)
cnt = {IRIS: 6_200_000, SCLERA: 1_450_000, UPPER: 3_900_000, LOWER: 2_500_000, LASHU: 1_250_000, LASHL: 260_000, WET: 260_000, CATCH: 330_000, COSMOS: 380_000}
cnt[DRIFT] = N - sum(cnt.values()); assert cnt[DRIFT] > 0
A = np.zeros((3, N), np.float32); C = np.zeros((3, N), np.uint8); S = np.zeros(N, np.float32); T = np.zeros(N, np.uint8)
def lin(c): return np.clip(np.sqrt(np.clip(c, 0, 1)) * 255, 0, 255)
def r2(n, seed=0):
    """Low-discrepancy pairs: even coverage without grain noise."""
    i = np.arange(n, dtype=np.float64) + .5 + seed * 1000; return ((i * .7548776662466927) % 1), ((i * .5698402909980532) % 1)
def across(u):                                                       # half the grains crowd into |x| < 2
    X = np.array([-3.3, -2, 2, 3.3]); p = np.array([.5 / 6.6, .5 / 6.6 + .125, .5 / 6.6]); return np.interp(u, np.r_[0, np.cumsum(p * np.diff(X))], X)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def title(n):
    """Points inside the two characters of the title, packed into the unit square (x right, y up)."""
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("L", (2400, 2400), 0); d = ImageDraw.Draw(im); ft = ImageFont.truetype(FONT, 1120)
    for ch, cy in (("同", 640), ("尘", 1760)):
        x0, y0, x1, y1 = d.textbbox((0, 0), ch, font=ft); d.text((1200 - (x0 + x1) / 2, cy - (y0 + y1) / 2), ch, font=ft, fill=255)
    m = np.asarray(im, np.float32) / 255; y, x = np.where(m > .5); k = np.linspace(0, len(x) - 1, n).astype(np.int64); print("title ink share %.3f" % (len(x) / m.size))
    return (x[k] + rng.random(n)) / 2400, 1 - (y[k] + rng.random(n)) / 2400
FONT = os.environ.get("TITLE_FONT", "/tmp/claude-0/s/533012288091/scratchpad/fonts_npm/node_modules/@expo-google-fonts/ma-shan-zheng/400Regular/MaShanZheng_400Regular.ttf")   # Ma Shan Zheng, OFL

# ---- iris: a polar relief map, u around, v from pupil edge (0) to limbus (1) ------------------
W, H = 7680, 1280; U, V = np.meshgrid((np.arange(W, dtype=np.float32) + .5) / W, (np.arange(H, dtype=np.float32) + .5) / H)
u = U + (.0045 * perlin(U * 14, V * 2.6, 1, px=14) + .0022 * perlin(U * 44, V * 5, 2, px=44)) * (.4 + V)
s1 = ridged(u * 64, V * 1.0, 3, 3, .55, px=64); s2 = ridged(u * 190, V * 1.7 + 5, 4, 2, .5, px=190); s3 = ridged(u * 420, V * 2.6 + 9, 5, 1, px=420)
fib = np.clip(.62 * s1**2.6 + .42 * s2**2.4 + .20 * s3**2, 0, 1.4)
rc = .30 + .050 * perlin(U * 22, U * 0, 6, px=22) + .022 * perlin(U * 57, U * 0, 7, px=57); ring = np.exp(-((V - rc) / .040)**2)
cn = perlin(u * 30, V * 4.2, 8, px=30) + .55 * perlin(u * 62, V * 7.5, 9, px=62); crypt = .60 * ss(.18, .75, cn) * ss(.10, .30, V) * (1 - ss(.55, .78, V))
fur = .5 + .5 * np.cos((V + .012 * perlin(U * 9, V * 3, 10, px=9)) * 2 * np.pi * 10); fur = fur * ss(.60, .72, V) * (1 - ss(.86, .95, V))
arcs = np.clip(1.6 * ridged(u * 26, V * 6.5, 11, 2, px=26)**5, 0, 1) * ss(.36, .5, V) * (1 - ss(.78, .92, V))
relief = .55 * fib + .55 * ring - .75 * crypt - .10 * fur + .15 * arcs
val = np.clip(.16 + 1.15 * fib + .55 * ring + .35 * arcs - .62 * crypt - .16 * fur, .03, 2.2) * (1 - .93 * ss(.84, 1.0, V)) * (.35 + .65 * ss(0, .05, V))
kv = [0, .06, .16, .30, .40, .54, .72, .88, 1]; kc = np.array([(.10, .035, .010), (.70, .27, .045), (1.0, .50, .10), (.95, .58, .17), (.42, .55, .27), (.08, .48, .47), (.030, .30, .56), (.015, .13, .38), (.004, .020, .06)])
wv = np.clip(V + .055 * perlin(u * 40, V * 3, 12, px=40) + .05 * (fib - .5), 0, 1); col = np.stack([np.interp(wv, kv, kc[:, j]) for j in range(3)]).astype(np.float32)
pdf = (.36 + .64 * V) * (.30 + np.clip(val, 0, 1.5)); n = cnt[IRIS]; c = np.cumsum(pdf.reshape(-1).astype(np.float64)); k = np.searchsorted(c / c[-1], (np.arange(n) + rng.random(n)) / n).clip(0, W * H - 1)
i = 0; A[0, :n] = (k // W + rng.random(n)) / H; A[1, :n] = (k % W + rng.random(n)) / W; A[2, :n] = relief.reshape(-1)[k]
C[:, :n] = lin(col.reshape(3, -1)[:, k] * val.reshape(-1)[k] * .5); S[:n] = pdf.mean() / pdf.reshape(-1)[k] / n; T[:n] = IRIS; i = n
print("iris %.0fs" % (time.time() - t0), flush=True)

# ---- the rest is parameters; the renderer owns the shapes -------------------------------------
n = cnt[SCLERA]; u, v = r2(n); A[0, i:i + n], A[1, i:i + n], A[2, i:i + n] = u * 2 - 1, v * 1.12 - .56, rng.random(n); S[i:i + n] = 2 * 1.12 / n; T[i:i + n] = SCLERA; i += n
n = cnt[UPPER]; u, q = r2(n); x = across(u); on = q < .50; w = np.where(on, q * 2, 1 + np.clip(q * 2 - 1, 0, 1)**1.15)
pw = np.where(on, .50, .50 / 1.15 * np.maximum(w - 1, 1e-4)**(1 / 1.15 - 1)); px = .5 / 6.6 + np.where(np.abs(x) < 2, .5 / 4, 0); A[0, i:i + n], A[1, i:i + n], A[2, i:i + n] = x, w, rng.random(n); S[i:i + n] = 1 / (n * px * pw); T[i:i + n] = UPPER; i += n
n = cnt[LOWER]; u, q = r2(n, 3); x = across(u); w = q**1.35; pw = 1 / 1.35 * np.maximum(w, 1e-4)**(1 / 1.35 - 1); px = .5 / 6.6 + np.where(np.abs(x) < 2, .5 / 4, 0)
A[0, i:i + n], A[1, i:i + n], A[2, i:i + n] = x, w, rng.random(n); S[i:i + n] = 1 / (n * px * pw); T[i:i + n] = LOWER; i += n
for kind, m in ((LASHU, 250), (LASHL, 84)):
    n = cnt[kind]; A[0, i:i + n], A[1, i:i + n], A[2, i:i + n] = np.arange(n) % m, rng.random(n)**.95, rng.random(n) * 2 * np.pi; S[i:i + n] = m / n; T[i:i + n] = kind; i += n
n = cnt[WET]; A[0, i:i + n], A[1, i:i + n], A[2, i:i + n] = rng.uniform(-2.5, 2.5, n), rng.random(n), rng.random(n); S[i:i + n] = 5.0 / n; T[i:i + n] = WET; i += n
n = cnt[CATCH]; r = np.sqrt(rng.random(n)); a = rng.random(n) * 2 * np.pi; A[0, i:i + n], A[1, i:i + n], A[2, i:i + n] = r * np.cos(a), r * np.sin(a), rng.random(n); S[i:i + n] = np.pi / n; T[i:i + n] = CATCH; i += n
# a galaxy at the bottom of the pupil
n = cnt[COSMOS]; r = rng.exponential(.30, n) + .01; arm = rng.integers(0, 2, n) * np.pi; a = arm + np.log(r / .05) / np.tan(np.radians(16)) + rng.normal(0, .30, n) * (1 + .2 / r) * .6; bulge = rng.random(n) < .26; r = np.where(bulge, np.abs(rng.normal(0, .075, n)), r); a = np.where(bulge, rng.random(n) * 2 * np.pi, a)
A[0, i:i + n], A[1, i:i + n], A[2, i:i + n] = r, a, rng.normal(0, .02, n) * np.where(bulge, 2, 1); tx, ty = title(n); S[i:i + n] = np.floor(tx * 4095) * 4096 + np.floor(ty * 4095); C[:, i:i + n] = 255; T[i:i + n] = COSMOS; i += n
n = cnt[DRIFT]; A[0, i:], A[1, i:], A[2, i:] = rng.uniform(-2.6, 2.6, n), rng.uniform(-3, 3, n), rng.random(n); S[i:] = 1 / n; T[i:] = DRIFT; i += n
assert i == N
save("eye_a.f32", A); save("eye_c.u8", C); save("eye_s.f32", S); save("eye_k.u8", T)
print("eye ok %.0fs" % (time.time() - t0))
