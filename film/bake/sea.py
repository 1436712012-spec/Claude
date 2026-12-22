"""Scene 4 grains: ocean, moon, humpback, spray, stars and haze. Types are stored per grain in sea_k.u8."""
import numpy as np
from common import N, save
import moon, whale
from noise2 import fbm
rng = np.random.default_rng(21)

def stars(n, rng):
    """A sparse field of bright stars plus the faint river of the galaxy we just left, leaning across the sky."""
    m = n // 5; d = rng.standard_normal((3, n)); d[1] = np.abs(d[1]) * .9; d[2] = np.abs(d[2]) + .35
    b = 255 * rng.random(n)**70
    k = n - m; a = rng.uniform(-1.1, 1.1, k); w = rng.normal(0, .085, k) * (1 + .5 * np.sin(a * 5)); lump = fbm(a * 7, w * 18, 8, 5, .6) - 0.9 * np.exp(-((w + .02 * np.sin(a * 9)) / .022)**2)
    ax, up = np.array([.52, .80, 0]), np.array([.80, -.52, 0]); c = np.array([-.05, .55, 1.0])
    d[:, m:] = c[:, None] + ax[:, None] * a + up[:, None] * w; b[m:] = np.clip(7.5 * (0.35 + 1.5 * lump), 0, 30) * rng.random(k) * 1.6
    return d / np.linalg.norm(d, axis=0), np.clip(b, 0, 255)
SEA, MOON, BODY, FINL, FINR, SPRAY, STAR, HAZE, HALO = range(9)
n_moon, n_whale, n_spray, n_star, n_haze, n_halo = 2_000_000, 3_000_000, 1_500_000, 260_000, 500_000, 260_000
n_sea = N - n_moon - n_whale - n_spray - n_star - n_haze - n_halo
A = np.zeros((3, N), np.float32); Q = np.full((3, N), 128, np.uint8); C = np.zeros(N, np.uint8); T = np.zeros(N, np.uint8)
i = 0
# ocean: uniform on screen, so the water stays evenly detailed from the lens to the horizon
H = 0.40
ty = 0.0062 * (0.85 / 0.0062) ** 0 + (0.85 - 0.0062) * ((np.arange(n_sea) + rng.random(n_sea)) / n_sea)
wide = rng.random(n_sea) < 0.36
tx = np.where(wide, rng.uniform(-0.80, 0.80, n_sea), rng.uniform(-0.42, 0.42, n_sea))
dens = 0.36 / 1.6 + np.where(np.abs(tx) < 0.42, 0.64 / 0.84, 0)
z = H / ty; x = tx * z
A[0, :n_sea] = x; A[1, :n_sea] = z; A[2, :n_sea] = z**3 / H * (0.85 - 0.0062) / dens / n_sea          # ground area each grain stands for
i += n_sea
# moon
al, ins, _ = moon.face(2048)
r = np.sqrt((np.arange(n_moon) + .5) / n_moon); a = (np.arange(n_moon) * 0.3819660112501051 % 1) * 2 * np.pi      # sunflower lattice: even coverage, no grain noise
mx, my = r * np.cos(a), r * np.sin(a)
A[0, i:i + n_moon] = mx; A[1, i:i + n_moon] = my; A[2, i:i + n_moon] = np.sqrt(np.clip(1 - r * r, 0, 1))
C[i:i + n_moon] = np.clip(al[((my + 1) / 2 * 2047).astype(int), ((mx + 1) / 2 * 2047).astype(int)] / 1.4 * 255, 0, 255); T[i:i + n_moon] = MOON; i += n_moon
# whale
P, Nn, Al, part = whale.build(n_whale)
A[:, i:i + n_whale] = P; Q[:, i:i + n_whale] = np.clip(np.round(Nn * 127 + 128), 0, 255); C[i:i + n_whale] = np.clip(Al / 1.4 * 255, 0, 255); T[i:i + n_whale] = BODY + part; i += n_whale
# spray: launch parameters; the renderer turns them into ballistic arcs
A[0, i:i + n_spray] = rng.random(n_spray); A[1, i:i + n_spray] = rng.random(n_spray); A[2, i:i + n_spray] = rng.random(n_spray); T[i:i + n_spray] = SPRAY; i += n_spray
# stars
d, b = stars(n_star, rng)
A[:, i:i + n_star] = d; C[i:i + n_star] = b; T[i:i + n_star] = STAR; i += n_star
# haze banks near the horizon and the halo around the moon
hz = np.exp(rng.uniform(np.log(5), np.log(46), n_haze)); hx = rng.uniform(-.8, .8, n_haze) * hz; hy = rng.exponential(1, n_haze)
A[0, i:i + n_haze] = hx; A[1, i:i + n_haze] = hy; A[2, i:i + n_haze] = hz; T[i:i + n_haze] = HAZE; i += n_haze
hr = 1 + rng.exponential(0.9, n_halo); ha = rng.uniform(0, 2 * np.pi, n_halo)
A[0, i:] = hr * np.cos(ha); A[1, i:] = hr * np.sin(ha); A[2, i:] = rng.random(n_halo); T[i:] = HALO; i += n_halo
assert i == N
save("sea_a.f32", A); save("sea_n.u8", Q); save("sea_c.u8", C); save("sea_k.u8", T)
print("sea ok; water grains", n_sea)
