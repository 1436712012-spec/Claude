"""Measure a mix that nobody has listened to yet: loudness over time, tonal balance, stereo width, sync with the picture, loop seam."""
import subprocess, sys, re
import numpy as np
from scipy.signal import butter, sosfilt, stft

fn = sys.argv[1]; SR = 48000
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", fn, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True).stdout
x = np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(np.float64); T = x.shape[1] / SR
log = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", fn, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
summ = log[log.rfind("Summary"):]; print("length %.3f s |" % T, "I %s LUFS | LRA %s LU | true peak %s dBTP" % tuple(re.search(p, summ).group(1) for p in (r"I:\s+(-?[\d.]+)", r"LRA:\s+(-?[\d.]+)", r"Peak:\s+(-?[\d.]+)")))
S = [float(v) for v in re.findall(r"S:\s*(-?[\d.]+)", log[:log.rfind("Summary")])]; sec = np.array(S)[9::10][:80]
print("short-term LUFS per 3 s:", " ".join("%d:%.0f" % (i, v) for i, v in list(enumerate(sec, 1))[2::3]))
M = np.array([float(v) for v in re.findall(r"M:\s*(-?[\d.]+)", log[:log.rfind('Summary')])]); print('momentary LUFS around the hush:', ' '.join('%.1f:%.0f' % ((i + 1) / 10, M[i]) for i in range(641, 675, 3)), '| loudest moment %.1f at %.1f s' % (M.max(), (M.argmax() + 1) / 10))
f, t, Z = stft(x, SR, nperseg=8192, noverlap=6144); P = (np.abs(Z) ** 2).mean(0)
bands = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]
def bal(a, b): m = (t >= a) & (t < b); e = np.array([P[(f >= lo) & (f < hi)][:, m].sum(0).mean() for lo, hi in bands]); return 10 * np.log10(e / e.sum())
print("band share dB      " + " ".join("%7s" % ("%d-%d" % b if b[1] < 1000 else "%g-%gk" % (b[0] / 1000, b[1] / 1000)) for b in bands))
for n, a, b in (("whole", 0, T), ("splits", 1, 8), ("cosmos", 9, 22), ("galaxy", 22, 28), ("breach", 34, 38), ("flight", 44, 52), ("blossom", 58, 62), ("eye", 66, 72), ("title", 73, 75.5)): print("  %-16s " % n + " ".join("%7.1f" % v for v in bal(a, b)))
c = [np.corrcoef(x[:, int(a * SR):int((a + 4) * SR)])[0, 1] for a in range(0, int(T) - 4, 4)]; print("L/R correlation: min %.2f mean %.2f" % (min(c), np.mean(c)))
# onsets: rise of energy above 200 Hz in 5 ms steps
h = int(.005 * SR); y = sosfilt(butter(2, 200, "highpass", fs=SR, output="sos"), x.mean(0)); e = np.sqrt(np.add.reduceat(y ** 2, np.arange(0, len(y), h)) / h); le = np.log(e + 1e-3); d = np.maximum(le[4:] - le[:-4], 0)
ev = [1.0, 1.6, 2.2, 2.8, 3.4, 4.0, 4.6, 5.2, 8.6, 22.0, 34.0, 44.0, 53.6, 66.0, 74.0]; out = []
for q in ev: i = int(q * SR / h); a = max(0, i - 24); w = d[a:i + 24]; out.append("%.1f:%+.0fms" % (q, (np.argmax(w) + a + 2 - i) * 5))
print("strongest onset near each picture event:", " ".join(out))
s = np.r_[x[0, -SR:], x[0, :SR]]; r = lambda a, b: 20 * np.log10(np.sqrt((s[a:b] ** 2).mean()) + 1e-9); print("loop seam: last 0.25 s %.1f dB, first 0.25 s %.1f dB, sample step %.4f (typical step %.4f)" % (r(SR - SR // 4, SR), r(SR, SR + SR // 4), abs(s[SR] - s[SR - 1]), np.percentile(np.abs(np.diff(s)), 95)))
