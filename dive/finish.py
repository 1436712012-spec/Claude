"""The words, the cut, the sound.   finish.py FILM.mkv SCORE.wav OUT.mp4 --cut A|B|C [--at 1.2,3 for stills]
Few words: at this speed the eye has no time to read. One question at the beginning, one breath in the quiet room."""
import argparse, os, subprocess, sys, importlib.util
import cv2, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import route
_s = importlib.util.spec_from_file_location("first_finish", HERE + "/../inward/finish.py"); F = importlib.util.module_from_spec(_s); _s.loader.exec_module(F); Line, ZH, EN = F.Line, F.ZH, F.EN; W, H, FPS = 1080, 1920, 30
R = route.Route(); N = round(R.dur * FPS); T = {L.id: float(R.t0[i]) for i, L in enumerate(R.L)}
CUTS = {"A": dict(start=16, beats=6, hook=("它捧着这栋房子", "一整夜了", "It has been holding this house all night.")), "B": dict(start=7, beats=4.4, hook=("今晚满座", "没有人在呼吸", "A full house tonight. Nobody is breathing.")), "C": dict(start=1, beats=5, hook=("数一数", "你一共掉了几层", "Count how many rooms you fall through."))}


def script(cut):
    c = CUTS[cut]; a, b, en = c["hook"]; o = []; Y = 300
    Z = .5 * c["beats"] - .30; o += [(Line(a, ZH, 62, .18, Y, 1), -1.2, Z), (Line(b, ZH, 62, .18, Y + 92, 2), .10, Z), (Line(en, EN, 32, .04, Y + 176, 3), .30, Z)]          # the first line is there in the very first frame
    at = lambda k, q: (T[k] - T[c["start"]] + q) % R.dur
    if cut != "C": o += [(Line("数一数，你掉了几层", ZH, 46, .20, Y, 4), at(2, .30) if cut == "A" else at(9, .30), (at(2, 1.9) if cut == "A" else at(9, 1.7)))]
    o += [(Line("嘘", ZH, 92, .0, Y + 40, 5), at(15, .55), at(15, 2.3)), (Line("别吵醒它", ZH, 46, .24, Y + 40, 6), at(15, 2.35), at(15, 4.0))]
    if cut != "A": o += [(Line("它捧着这栋房子，一整夜了", ZH, 44, .16, Y, 7), at(16, .35), at(16, 2.4))]
    return o


def main():
    p = argparse.ArgumentParser(); p.add_argument("film"); p.add_argument("score"); p.add_argument("out"); p.add_argument("--cut", default="A"); p.add_argument("--at"); p.add_argument("--crf", default="16"); p.add_argument("--cover"); a = p.parse_args(); L = script(a.cut); s = T[CUTS[a.cut]["start"]]; f0 = round(s * FPS); size = W * H * 3
    def frames(n0, n1):
        q = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{max(0, n0 - .5) / FPS:.4f}", "-i", a.film, "-frames:v", str(n1 - n0), "-vf", f"scale={W}:{H}:flags=lanczos", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        while len(b := q.stdout.read(size)) == size: yield np.frombuffer(b, "u1").reshape(H, W, 3)
        q.wait()
    def ink(im, t):
        on = [l for l in L if l[1] <= t <= l[2]]
        if not on: return im
        x = im.astype("f4") / 255; [l.draw(x, t, t0, t1) for l, t0, t1 in on]; return (x * 255 + .5).clip(0, 255).astype("u1")
    if a.cover:                                                  # ROOM,SECONDS,LINE  one frame, the name, one line, inside the middle 3:4 that every feed shows
        k, q, line = a.cover.split(",", 2); n = round((T[int(k)] + float(q)) * FPS) % N; x = next(frames(n, n + 1)).astype("f4") / 255; y = 1330; g = np.clip((np.arange(H) - (y - 330)) / 330, 0, 1); x *= (1 - .58 * (g * g * (3 - 2 * g)))[:, None, None]
        for l in (Line("往里", os.environ["TITLE_FONT"], 300, .02, y, 1), Line(line, ZH, 50, .20, y + 215, 2)): l.draw(x, 50, 0, 99)
        x = (x[..., ::-1] * 255 + .5).clip(0, 255).astype("u1"); cv2.imwrite(a.out, x, [cv2.IMWRITE_JPEG_QUALITY, 95]); cv2.imwrite(a.out.replace(".jpg", "_3x4.jpg"), x[240:1680], [cv2.IMWRITE_JPEG_QUALITY, 95]); return
    if a.at: ims = [ink(next(frames((f0 + int(t * FPS)) % N, (f0 + int(t * FPS)) % N + 1)), t) for t in map(float, a.at.split(","))]; cv2.imwrite(a.out, np.hstack(ims)[..., ::-1]); return
    af = f"[1:a]asplit[p][q];[p]atrim=start={s},asetpts=PTS-STARTPTS[x];[q]atrim=end={s},asetpts=PTS-STARTPTS[y];[x][y]concat=n=2:v=0:a=1[a]" if s else "[1:a]anull[a]"; tmp = os.path.join(os.path.dirname(a.out) or ".", ".part_" + os.path.basename(a.out))
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", a.score, "-filter_complex", af + ";[0:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]", "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", a.crf, "-maxrate", "32M", "-bufsize", "48M", "-g", "60", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", tmp], stdin=subprocess.PIPE); n = 0
    for part in ((f0, N), (0, f0)):
        if part[1] > part[0]:
            for im in frames(*part): enc.stdin.write(ink(im, n / FPS).tobytes()); n += 1
    enc.stdin.close(); assert enc.wait() == 0 and n == N, (n, N); os.replace(tmp, a.out); print(a.out, os.path.getsize(a.out) // 10 ** 6, "MB", n, "frames")
if __name__ == "__main__": main()
