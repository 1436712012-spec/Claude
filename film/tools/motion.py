"""Look for jumps in a clip that is meant to be one continuous take.
For each frame: how badly the average of its two neighbours predicts it, relative to how much the picture is moving anyway.
A cut or a popping element shows up as a spike; fast but smooth motion does not."""
import subprocess, sys
import numpy as np
fn, W, H, fps = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4]); off = float(sys.argv[5]) if len(sys.argv) > 5 else 0
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", fn, "-vf", f"scale={W}:{H}:flags=area,format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout
f = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32); n = len(f); lum = f.mean((1, 2))
d = np.abs(np.diff(f, axis=0)).mean((1, 2)); acc = np.r_[0, np.abs(f[1:-1] - .5 * (f[:-2] + f[2:])).mean((1, 2)), 0]
med = np.array([np.median(d[max(0, i - 9):i + 9]) for i in range(n - 1)]); spike = d / (med + .35); order = np.argsort(-spike)
seen = []; print("frames", n)
for i in order:
    if all(abs(i - j) > 8 for j in seen): seen.append(i); print("  t=%.2f  change %.2f = %.1fx its neighbourhood (bend %.2f)" % (off + (i + 1) / fps, d[i], spike[i], acc[min(i + 1, n - 1)]))
    if len(seen) >= 14: break
print("mean brightness per 4 s:", " ".join("%.0f" % v for v in lum[::int(4 * fps)])); j = np.diff(lum); k = np.argsort(-np.abs(j))[:6]; print("largest brightness steps:", " ".join("t=%.2f:%+.1f" % (off + (i + 1) / fps, j[i]) for i in sorted(k)))
print("loop seam: last frame vs first %.3f (typical frame step %.3f)" % (np.abs(f[-1] - f[0]).mean(), np.median(d)))
