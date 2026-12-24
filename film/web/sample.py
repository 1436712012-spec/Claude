"""Picks one grain for each of 64 x 64 x 64 colours, the one that is seen in most scenes, and packs its places in the film into small PNGs.

Every image is 512 x 512, one texel per colour, laid out as an 8 x 8 board of 64 x 64 tiles (blue counts tiles, red runs right, green runs down).
  pN.png   x and y in short sides from the centre, 12 bits each: x = v / 4095 * 2.84 - 1.42, y = v / 4095 * 1.8 - .9
  cN.png   the picture's colour at that place, 7 bits a channel in the high bits; the three low bits hold nearness, 0 far .. 7 near. Black: not seen
  who.png  R: which of the 64 colours in the cell this grain has (2 bits a channel); G: 16 * galaxy role + sea role; B: ...
  who2.png R: mountain role, G: tree role, B: eye role"""
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "shorts"))
from career import N, TIMES, Census, galaxy_role, u8
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(1)
r, g, b = (u8(f"id_{k}.u8")[:] for k in "rgb"); cell = (b >> 2).astype(np.int32) << 12 | (g >> 2).astype(np.int32) << 6 | (r >> 2)
score = rng.random(N).astype(np.float32) * .5
for t in TIMES:
    c = Census(t); s = c.seen[:].astype(bool); x, y = c.x[:], c.y[:]; score += s * (np.abs(y) < .89) * (np.where(np.abs(x) < .5, 1.0, 0) + np.where(np.abs(x) < 1.42, .35, 0))
order = np.lexsort((-score, cell)); first = np.r_[True, np.diff(cell[order]) > 0]; pick = order[first]; assert len(pick) == 1 << 18 and (cell[pick] == np.arange(1 << 18)).all()
k = np.arange(1 << 18); R, G, B = k & 63, k >> 6 & 63, k >> 12; tex = ((B >> 3) * 64 + G) * 512 + (B & 7) * 64 + R
def save(name, planes):
    im = np.zeros((512 * 512, 3), np.uint8)
    for j, p in enumerate(planes): im[tex, j] = p
    Image.fromarray(im.reshape(512, 512, 3)).save(f"{OUT}/{name}.png", optimize=True); print(name, os.path.getsize(f"{OUT}/{name}.png") // 1000, "KB", flush=True)
for n, t in enumerate(TIMES):
    c = Census(t); x, y, z = c.x[pick], c.y[pick], c.z[pick]; ok = c.seen[pick].astype(bool) & (np.abs(x) < 1.42) & (np.abs(y) < .9); u = np.clip((x + 1.42) / 2.84 * 4095 + .5, 0, 4095).astype(int); v = np.clip((y + .9) / 1.8 * 4095 + .5, 0, 4095).astype(int)
    lo, hi = np.percentile(np.log(z[ok]), [2, 98]); near = np.clip(np.round(7 * (hi - np.log(np.maximum(z, 1e-3))) / (hi - lo)), 0, 7).astype(int); q = np.stack([np.maximum(c.c[j][pick] >> 1, 1) for j in range(3)]) * ok
    save(f"p{n}", (u >> 4, (u & 15) << 4 | v >> 8, v & 255)); save(f"c{n}", (q[0] << 1 | (near >> 2 & 1) * ok, q[1] << 1 | (near >> 1 & 1) * ok, q[2] << 1 | (near & 1) * ok)); print(f"   t {t}: {ok.mean():.2f} seen, {(ok & (np.abs(x) < .5)).mean():.2f} on a phone")
save("who", ((r[pick] & 3) << 4 | (g[pick] & 3) << 2 | (b[pick] & 3), galaxy_role(pick) << 4 | u8("sea_k.u8")[pick], u8("eye_k.u8")[pick])); save("who2", (u8("mt_k.u8")[pick], u8("tr_k.u8")[pick], 0 * pick))
np.save(f"{OUT}/../pick.npy", pick)
