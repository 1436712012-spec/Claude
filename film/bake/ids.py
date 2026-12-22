"""Grain identities: which RGB colour each grain is, rolled so the heaviest halo lands at the cube centre."""
import numpy as np
from common import save, path, morton_lattice
peak = np.loadtxt(path("web_peak.txt"))
shift = np.round((peak - 0.5) * 256).astype(int)
for name, l, s in zip("rgb", morton_lattice(), shift):
    save(f"id_{name}.u8", ((l.astype(np.int16) - s) % 256).astype(np.uint8))
print("rolled by", shift)
