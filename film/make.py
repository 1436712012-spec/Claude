"""渲染成片：python3 make.py V|H 输出.mp4 [--fps 30] [--scale 1] [--audio score.wav] [--from 0] [--to 69.6] [--crf 17]

把时间切成许多小段，4 个进程各自渲染并写成近无损的中间文件，最后拼接、压缩、配上声音。
"""
import argparse
import os
import shutil
import subprocess
import tempfile
import time
from multiprocessing import Pool

import numpy as np

_F = None


def _init(size, fps):
    global _F
    import show
    _F = show.Film(*size, fps=fps)


def _chunk(a):
    i, f0, f1, fps, size, tmp, dump = a
    out = os.path.join(tmp, f"{i:04d}.mkv")
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{size[0]}x{size[1]}", "-r", str(fps), "-i", "-",
           "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv444p", "-c:v", "libx264", "-preset", "ultrafast", "-qp", "6", "-threads", "1", out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    small = []
    for n in range(f0, f1):
        im = _F.render(n / fps)
        p.stdin.write(im.tobytes())
        if dump:
            small.append(im.copy())
    p.stdin.close()
    if p.wait():
        raise RuntimeError("ffmpeg 失败")
    if dump:
        np.save(os.path.join(tmp, f"{i:04d}.npy"), np.stack(small))
    return i


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("orient", choices="VH")
    ap.add_argument("out")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--scale", type=float, default=1.0)
    ap.add_argument("--audio")
    ap.add_argument("--from", dest="t0", type=float, default=0.0)
    ap.add_argument("--to", dest="t1", type=float, default=None)
    ap.add_argument("--crf", type=float, default=17)
    ap.add_argument("--preset", default="slow")
    ap.add_argument("--dump", help="另存逐帧 numpy，供质检")
    a = ap.parse_args()
    import engine
    import show
    engine._lib()
    size = (1080, 1920) if a.orient == "V" else (1920, 1080)
    size = tuple(int(round(q * a.scale / 2)) * 2 for q in size)
    f0, f1 = int(round(a.t0 * a.fps)), int(round((show.TOTAL if a.t1 is None else a.t1) * a.fps))
    step = max(8, (f1 - f0) // 28)
    tmp = tempfile.mkdtemp(prefix="yiye-", dir=os.environ.get("TMPDIR"))
    jobs = [(i, n, min(n + step, f1), a.fps, size, tmp, bool(a.dump)) for i, n in enumerate(range(f0, f1, step))]
    s = time.time()
    with Pool(os.cpu_count(), _init, (size, a.fps)) as p:
        for k, i in enumerate(p.imap_unordered(_chunk, jobs)):
            e = time.time() - s
            print(f"\r{k + 1}/{len(jobs)} 段，{e:.0f}s，预计共 {e / (k + 1) * len(jobs):.0f}s", end="", flush=True)
    print()
    lst = os.path.join(tmp, "list.txt")
    with open(lst, "w") as f:
        f.writelines(f"file '{i:04d}.mkv'\n" for i in range(len(jobs)))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "concat", "-i", lst]
    if a.audio:
        cmd += ["-ss", str(a.t0), "-i", a.audio]
    cmd += ["-vf", "format=yuv420p", "-c:v", "libx264", "-preset", a.preset, "-crf", str(a.crf), "-profile:v", "high", "-g", str(a.fps * 2),
            "-x264-params", "aq-mode=3:aq-strength=0.9:deblock=-1,-1", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"]
    if a.audio:
        cmd += ["-c:a", "aac", "-b:a", "320k", "-t", f"{(f1 - f0) / a.fps:.4f}"]
    cmd += ["-movflags", "+faststart", a.out]
    subprocess.check_call(cmd)
    if a.dump:
        np.save(a.dump, np.concatenate([np.load(os.path.join(tmp, f"{i:04d}.npy")) for i in range(len(jobs))]))
    shutil.rmtree(tmp)
    print(f"{a.out}：{os.path.getsize(a.out) / 1e6:.1f} MB，{f1 - f0} 帧，共 {time.time() - s:.0f}s")


if __name__ == "__main__":
    main()
