"""渲染成片：python3 make.py V|H 输出.mp4 [--film show] [--fps 30] [--scale 1] [--audio score.wav] [--from 0] [--to 69.6] [--crf 17]

--film show 是《最长的一夜》，apart 是《六句话，一句是假的》，undo 是《删不掉的灯》。
把时间切成许多小段，4 个进程各自渲染并写成近无损的中间文件，最后拼接、压缩、配上声音。
只改了几秒时不必整片重来：--patch 旧片.mp4 --ranges 31.5-42.9,47-51，只重渲这几段，在关键帧处替换，其余画面和声音原样保留。
"""
import argparse
import importlib
import os
import shutil
import subprocess
import tempfile
import time
from multiprocessing import Pool

import numpy as np

_F = None


def _init(size, fps, film):
    global _F
    _F = importlib.import_module(film).Film(*size, fps=fps)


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


X264 = ["-c:v", "libx264", "-profile:v", "high", "-x264-params", "aq-mode=3:aq-strength=0.9:deblock=-1,-1",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"]


def keyframes(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "packet=pts_time,flags", "-of", "csv=p=0", path], text=True)
    rows = [q.split(",") for q in out.split()]
    return sorted(float(q[0]) for q in rows if "K" in q[1]), len(rows)


def patch(a, size, tmp):
    """只重渲给定的时间段。段的两头扩到旧片的关键帧，旧片其余部分直接复制码流。"""
    keys, total = keyframes(a.patch)
    keys = [int(round(k * a.fps)) for k in keys]
    spans = []
    for r in a.ranges.split(","):
        lo, hi = (int(round(float(q) * a.fps)) for q in r.split("-"))
        lo, hi = max(k for k in keys if k <= lo), min([k for k in keys if k >= hi] or [total])
        if spans and lo <= spans[-1][1]:
            spans[-1][1] = max(hi, spans[-1][1])
        else:
            spans.append([lo, hi])
    cuts = sorted({c for q in spans for c in q} - {0, total})
    subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-i", a.patch, "-an", "-c", "copy", "-f", "segment", "-segment_frames", ",".join(map(str, cuts)),
                           "-reset_timestamps", "1", os.path.join(tmp, "old%02d.mkv")])
    edges = [0] + cuts + [total]
    jobs = [(1000 * j + i, n, min(n + 24, hi), a.fps, size, tmp, False) for j, (lo, hi) in enumerate(spans) for i, n in enumerate(range(lo, hi, 24))]
    print("重渲", [f"{lo / a.fps:.2f}-{hi / a.fps:.2f}s" for lo, hi in spans], sum(hi - lo for lo, hi in spans), "帧", flush=True)
    with Pool(os.cpu_count(), _init, (size, a.fps, a.film)) as p:
        list(p.imap_unordered(_chunk, jobs))
    with open(os.path.join(tmp, "all.txt"), "w") as f:
        for i, (lo, hi) in enumerate(zip(edges, edges[1:])):
            part = f"old{i:02d}.mkv"
            if [lo, hi] in spans:
                j = spans.index([lo, hi])
                with open(os.path.join(tmp, f"new{j}.txt"), "w") as g:
                    g.writelines(f"file '{q[0]:04d}.mkv'\n" for q in jobs if q[0] // 1000 == j)
                part = f"new{j}.mkv"
                subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-i", os.path.join(tmp, f"new{j}.txt"), "-vf", "format=yuv420p",
                                       "-preset", a.preset, "-crf", str(a.crf), "-g", str(a.fps * 2), *X264, os.path.join(tmp, part)])
            f.write(f"file '{part}'\nduration {(hi - lo) / a.fps:.6f}\n")
    mid = os.path.join(tmp, "mid.mp4")   # 先把时间戳取整到帧，再封装
    subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-i", os.path.join(tmp, "all.txt"), "-c", "copy", "-video_track_timescale", str(a.fps), mid])
    subprocess.check_call(["ffmpeg", "-v", "error", "-y", "-i", mid, "-i", a.patch, "-map", "0:v", "-map", "1:a", "-c", "copy",
                           "-video_track_timescale", str(a.fps * 512), "-movflags", "+faststart", a.out])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("orient", choices="VH")
    ap.add_argument("out")
    ap.add_argument("--film", default="show", choices=("show", "apart", "undo"))
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--scale", type=float, default=1.0)
    ap.add_argument("--audio")
    ap.add_argument("--from", dest="t0", type=float, default=0.0)
    ap.add_argument("--to", dest="t1", type=float, default=None)
    ap.add_argument("--crf", type=float, default=17)
    ap.add_argument("--preset", default="slow")
    ap.add_argument("--dump", help="另存逐帧 numpy，供质检")
    ap.add_argument("--patch", help="在这支旧片上只重渲 --ranges 指定的时间段")
    ap.add_argument("--ranges", help="例如 31.5-42.9,47-51")
    a = ap.parse_args()
    import engine
    film = importlib.import_module(a.film)
    engine._lib()
    size = (1080, 1920) if a.orient == "V" else (1920, 1080)
    size = tuple(int(round(q * a.scale / 2)) * 2 for q in size)
    if a.patch:
        s = time.time()
        tmp = tempfile.mkdtemp(prefix="yiye-", dir=os.environ.get("TMPDIR"))
        patch(a, size, tmp)
        shutil.rmtree(tmp)
        print(f"{a.out}：{os.path.getsize(a.out) / 1e6:.1f} MB，共 {time.time() - s:.0f}s")
        return
    f0, f1 = int(round(a.t0 * a.fps)), int(round((film.TOTAL if a.t1 is None else a.t1) * a.fps))
    step = max(8, (f1 - f0) // 28)
    tmp = tempfile.mkdtemp(prefix="yiye-", dir=os.environ.get("TMPDIR"))
    jobs = [(i, n, min(n + step, f1), a.fps, size, tmp, bool(a.dump)) for i, n in enumerate(range(f0, f1, step))]
    s = time.time()
    with Pool(os.cpu_count(), _init, (size, a.fps, a.film)) as p:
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
    cmd += ["-vf", "format=yuv420p", "-preset", a.preset, "-crf", str(a.crf), "-g", str(a.fps * 2), *X264]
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
