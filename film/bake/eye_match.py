"""Hand every grain its place in the eye. The iris takes the 6.2 million most colourful grains and seats them by hue,
light ones towards the pupil and dark ones towards the rim; all other grains take the shortest road from the tree scene."""
import os, subprocess, time
import numpy as np
from common import HERE, N, match, path, save
exe = os.path.join(HERE, "..", "..", "build", "tongchen"); rng = np.random.default_rng(3); t0 = time.time()
def dump(k, t):
    f = path(f"view{k}.tmp"); subprocess.check_call([exe, "--solo", str(k), "--still", str(t), "--dump", f]); p = np.fromfile(f, np.float32).reshape(3, N); os.remove(f)
    z = np.maximum(p[2], .08); return np.stack([np.clip(p[0] / z, -3, 3), np.clip(p[1] / z, -3, 3), .22 * np.log(np.minimum(z, 60))]).astype(np.float32)
A = np.fromfile(path("eye_a.f32"), np.float32).reshape(3, N); C = np.fromfile(path("eye_c.u8"), np.uint8).reshape(3, N); S = np.fromfile(path("eye_s.f32"), np.float32); T = np.fromfile(path("eye_k.u8"), np.uint8)
r, g, b = (np.fromfile(path(f"id_{c}.u8"), np.uint8).astype(np.float32) / 255 for c in "rgb")
mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b); ch = mx - mn; slots = np.where(T == 0)[0]; ni = len(slots)
take = np.argpartition(-(ch + .02 * rng.random(N)), ni)[:ni]; mask = np.zeros(N, bool); mask[take] = True
m = np.empty(N, np.int64)
c = ch[take] + 1e-6; rr, gg, bb, mm = r[take], g[take], b[take], mx[take]
hue = np.where(mm == rr, ((gg - bb) / c) % 6, np.where(mm == gg, (bb - rr) / c + 2, (rr - gg) / c + 4)) / 6; light = .30 * rr + .59 * gg + .11 * bb
B = 720; hb = np.empty(ni, np.int32); hb[np.argsort(hue + 1e-4 * rng.random(ni), kind="stable")] = (np.arange(ni) * B // ni); th = (A[1, slots] + .30) % 1; tb = np.empty(ni, np.int32); tb[np.argsort(th, kind="stable")] = (np.arange(ni) * B // ni)
m[take[np.lexsort((-light, hb))]] = slots[np.lexsort((A[0, slots], tb))]
P, Q = dump(4, 63.4), dump(5, 65.2)
def pair(src, dst): m[src] = dst[match([p[src] for p in P], [q[dst] for q in Q], iters=16)]
# the moon has to go on shining until the lid covers it, so its grains may only take seats behind the lid
moon = np.isin(np.fromfile(path("tr_k.u8"), np.uint8), (1, 8)) & ~mask; back = np.isin(T, (1, 7, 8)); src = np.where(moon)[0]; hid = rng.permutation(np.where(back)[0]); assert len(src) <= len(hid)
pair(src, np.sort(hid[:len(src)])); rest = (T != 0); rest[hid[:len(src)]] = False
pair(np.where(~mask & ~moon)[0], np.where(rest)[0])
assert np.array_equal(np.sort(m), np.arange(N))                       # every grain has exactly one seat
save("eye_a.f32", A[:, m]); save("eye_c.u8", C[:, m]); save("eye_s.f32", S[m]); save("eye_k.u8", T[m])
print("eye matched %.0fs; least chroma in the iris %.2f" % (time.time() - t0, ch[take].min()))
