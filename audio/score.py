"""《万灯长明》总谱。时间单位：拍（144 BPM，一拍 = 10 帧，与剪辑点重合）。
主题的节奏就是片中的灯语：呼叫 ..--.. = ♪♪♩♩♪♪（一小节），回应 .-. = ♪♩♪（两拍）。
前半部只有呼叫，后面两拍空着；万灯亮起之后，回应才第一次响起。天亮后转 D 大调。"""
from dsp import *
P = {}
def part(name, *a, **k): P[name] = Part(name, *a, **k); return P[name]
v1 = part('v1', 21, 48, takes=2, pan=-.45, width=.2, lead=.10); v2 = part('v2', 26, 48, takes=2, pan=-.15, width=.2, lead=.10); va = part('va', 31, 48, takes=2, pan=.18, width=.2, lead=.09); vc = part('vc', 41, 48, takes=2, pan=.40, width=.2, lead=.09); cb = part('cb', 51, 48, takes=1, pan=.25, lead=.10)
t1 = part('t1', 21, 44, takes=2, pan=-.35, width=.3, lead=.05); t2 = part('t2', 31, 44, takes=2, pan=.25, width=.3, lead=.05); t3 = part('t3', 41, 44, takes=1, pan=.3, lead=.05)
hn = part('hn', 17, 60, takes=3, pan=-.30, width=.25, lead=.055); tb = part('tb', 17, 57, takes=2, pan=.28, width=.2, lead=.05); tu = part('tu', 17, 58, takes=1, pan=.12, lead=.03); tp = part('tp', 17, 56, takes=2, pan=.05, width=.2, lead=.02); b2 = part('b2', 18, 61, takes=2, pan=0, width=.5, lead=.08)
ch = part('ch', 17, 52, takes=3, pan=0, width=.7, det=9, lead=.13); oo = part('oo', 17, 53, takes=2, pan=0, width=.6, det=9, lead=.08)
sh = part('sh', 17, 60, takes=1, pan=-.12, lead=.06, vel=3); sc = part('sc', 17, 42, takes=1, pan=.15, lead=.12, vel=3); sv = part('sv', 18, 40, takes=1, pan=-.1, lead=.15, vel=3)
pn = part('pn', 0, 0, takes=1, expr=False, vel=3, late=.006); hp = part('hp', 0, 46, takes=1, pan=-.3, expr=False, late=.004); ce = part('ce', 0, 8, takes=1, pan=.25, expr=False, late=.004); gl = part('gl', 0, 9, takes=1, pan=-.2, expr=False, late=.004); tbell = part('bell', 0, 14, takes=1, pan=.1, expr=False, late=0); bg = part('bg', 17, 92, takes=2, width=.8, det=8)
o1 = part('o1', 41, 48, takes=2, pan=.35, width=.25, det=8, late=.004, lead=.12, gate=(.007, .085, .06)); o2 = part('o2', 31, 48, takes=2, pan=-.05, width=.35, det=8, late=.004, lead=.12, gate=(.007, .075, .05)); o3 = part('o3', 21, 48, takes=2, pan=-.40, width=.25, det=8, late=.004, lead=.14, gate=(.006, .065, .05)); o4 = part('o4', 51, 48, takes=1, pan=.2, det=4, late=.003, lead=.14, gate=(.008, .11, .06))
tm = part('tm', 0, 47, takes=1, pan=.1, expr=False, late=.004); tk = part('tk', 0, 116, takes=3, width=.6, det=14, late=.007, expr=False); oc = part('oc', 128, 48, takes=1, expr=False, late=.003); sn = part('sn', 128, 56, takes=2, width=.5, late=.006, expr=False)
M = [0, .5, 1, 2, 3, 3.5]; Ml = [.5, .5, 1, 1, .5, .5]; R = [0, .5, 1.5]; Rl = [.5, 1, .5]      # 呼叫 / 回应
T1, T2, T3, T4 = 'D4:.5 D4:.5 A4:1 G4:1 F4:.5 E4:.5', 'F4:1.5 E4:.5 D4:1 A3:1', 'D4:.5 D4:.5 Bb4:1 A4:1 G4:.5 F4:.5', 'E4:2 A4:2'
def aug(s, k): return ' '.join(f"{a.split(':')[0]}:{float(a.split(':')[1]) * k}" for a in s.split())
CH = {'Dm': 'D F A', 'Bb': 'Bb D F', 'F': 'F A C', 'C': 'C E G', 'Gm': 'G Bb D', 'A': 'A C# E', 'As': 'A D E', 'D': 'D F# A', 'G': 'G B D', 'Bm': 'B D F#', 'Em': 'E G B', 'D5': 'D A', 'FA': 'A C F'}
def voic(name, lo, k, first=None):  # 从 lo 往上排 k 个和弦音
    pcs = [nn(x + '0') % 12 for x in CH[name].split()]; o = []; m = nn(lo)
    while len(o) < k:
        if m % 12 in pcs: o.append(m)
        m += 1
    return o
def root(name, o): return nn(CH[name].split()[0] + str(o))
def bed(prog, parts, v=90, leg=1.0):  # 和声铺底：prog = [(起拍, 和弦)...]；parts = [(声部, 最低音, 声部数)]
    for (b, c), (e, _) in zip(prog, prog[1:]):
        for q, lo, k in parts: q.chord(b, (e - b) * leg, voic(c, lo, k), v)
def low(prog, v=95, oct=1, tuba=True, leg=1.0):
    for (b, c), (e, _) in zip(prog, prog[1:]):
        r = root(c, oct); r = r + 12 if r < 28 else r; cb.note(b, (e - b) * leg, r, v); vc.note(b, (e - b) * leg, r + 12, v)
        if tuba: tu.note(b, (e - b) * leg, r + 12 if r < 33 else r, v); tb.note(b, (e - b) * leg, r + 12, v - 4)
THIRD = {2: 3, 4: 3, 7: 3}  # D、E、G 上是小三度，其余（F、降B、C、A、降E）是大三度，跟着和弦走
def riff(o, b, base, v=90, dens=2, tune=None):  # 八分/十六分固定音型，重音走灯语
    base = nn(base); tune = tune or (0, 0, 7, 5, THIRD.get(base % 12, 4), 2)
    for i in range(4 * dens):
        x = i / dens; k = max(j for j in range(6) if M[j] <= x + 1e-6); on = abs(M[k] - x) < 1e-6; o.note(b + x, 1 / dens * .96, base + tune[k], v if on else v * .70)
def cresc(b, e, a, z, *ps):
    for q in ps: q.dyn((b, a), (e, z))
def taiko(b, v=100, pat=M, acc=(1, .85, 1.12, 1.05, .9, .95), lowp='D2'):
    for x, a in zip(pat, acc): tk.note(b + x, .8, nn(lowp) + (0 if a > 1 else 3), v * a)
def snr(b, e, v0, v1, dens=4):  # 小军鼓群滚奏
    n = int(round((e - b) * dens))
    for i in range(n): sn.note(b + i / dens, .3, (57, 60, 53)[i % 3], v0 + (v1 - v0) * i / max(1, n - 1) + (8 if i % dens == 0 else 0))
SWELL, GONG = [], []   # 吊镲渐强与大锣由 sfx 合成
def cym(b, v=100, k=0): GONG.append((b, v / 127)) if k == 52 else (oc.note(b, 5, 57, v), oc.note(b, 5, 59, v * .82))
def swell(b, e, a=1.0): SWELL.append((b, e, a))
def timp(b, p, v=100, d=1): tm.note(b, d, p, v)
def roll(b, e, p, v0, v1):
    n = int((T(e) - T(b)) * 15)
    for i in range(n): tm.sec(T(b) + i / 15, .15, p, v0 + (v1 - v0) * (i / n) ** 1.3)
ALL = [v1, v2, va, vc, cb, hn, tb, tu, tp, b2, ch, oo]

# ═══ 一、熄灯 0–16 ═══
cb.note(.6, 14.5, 'D2', 80); vc.note(.6, 14.5, 'D2', 74); vc.note(2.4, 12.7, 'A2', 70)
sc.line(2, aug(T1, 2), 84, oct=-1).line(10, 'F3:3 E3:1 D3:1.2', 84); va.note(10, 5.1, 'Bb3', 60); va.note(6, 4, 'A3', 56)
bg.chord(1, 14, ['D5', 'A5'], 60); t1.note(3, 12.1, 'D6', 60)
for q, a in ((cb, 52), (vc, 48), (va, 44), (sc, 82), (bg, 44), (t1, 30)): q.dyn((0, 4), (2.5, a * .7), (9, a), (14.6, a * 1.15), (15.05, a * 1.15), (15.12, 1))

# ═══ 二、一盏灯 16–50 ═══
low([(22, 'D5'), (28, 'D5')], 90); hn.chord(23.5, 4.5, ['D3', 'A3'], 88); t2.chord(24, 4, ['D4', 'A4'], 80); t1.chord(25, 3, ['D5', 'A5'], 80)
for q in (cb, vc, tu, tb, hn, t1, t2): q.dyn((21.9, 1), (24.5, 26), (27.2, 84), (27.86, 112), (27.92, 20))
roll(25, 27.9, 'D2', 30, 112); swell(24.4, 28, .8)
prog = [(28, 'Dm'), (32, 'Bb'), (36, 'C'), (38, 'Dm'), (42, 'Bb'), (46, 'C'), (48, 'As'), (49, 'A'), (50, '')]
bed(prog, [(tb, 'D3', 3), (b2, 'F3', 3), (va, 'A3', 2)], 96); bed(prog[3:], [(ch, 'D4', 4), (v2, 'F4', 2)], 92); low(prog, 100)
for q, o in ((hn, 0), (v1, 1), (v2, 0)): q.line(28, aug(T1, 2), 104, oct=o)
tp.line(36, 'G4:1 A4:1 D5:4', 100); hn.line(36, 'G4:1 A4:1 D5:4 F5:1.5 E5:.5 D5:1 A4:1 G4:2 A4:2', 104); v1.line(36, 'G5:1 A5:1 D6:4 F6:1.5 E6:.5 D6:1 A5:1 G5:2 A5:2', 100); ch.line(38, 'D5:4 F5:1.5 E5:.5 D5:1 A4:1', 96)
for q in ALL: q.dyn((28, 118), (30, 100), (35, 104), (37.6, 122), (38.1, 127), (40, 108), (45, 92), (48, 62), (49.9, 40))
for b in range(28, 48, 4): [riff(o, b, p, 92 if b < 44 else 74) for o, p in ((o1, root(dict(((28, 'Dm'), (32, 'Bb'), (36, 'C'), (40, 'Dm'), (44, 'Bb')))[b], 2)), (o2, root(dict(((28, 'Dm'), (32, 'Bb'), (36, 'C'), (40, 'Dm'), (44, 'Bb')))[b], 3)))]
for b, v in ((28, 127), (30, 92), (32, 118), (34, 84), (35, 90), (36, 108), (37, 112), (37.5, 118), (38, 127), (39, 127), (42, 110), (46, 90)): tk.note(b, 2, 'D2', v); timp(b, 'D2' if b < 36 or b > 37.6 else 'C2', v * .9)
roll(36, 37.9, 'A2', 50, 110); snr(36, 38, 34, 96); [cym(b, v) for b, v in ((28, 118), (38, 124), (39, 90))]; cym(28, 90, 52); swell(36.2, 38, .7)

# ═══ 三、零件特写与守灯人 50–70 ═══
for b, r, v in ((50, 'D2', 92), (54, 'F2', 94), (58, 'G1', 84)): riff(o1, b, nn(r) + 12, v); riff(o4, b, nn(r) + 12, v * .9); riff(o2, b, nn(r) + 24, v * .82, 4)
for b, v in ((50, 74), (54, 80), (58, 62)): taiko(b, v)
bed([(50, 'Dm'), (54, 'F'), (58, 'Gm'), (62, 'Bb'), (66, 'Gm'), (68, 'As'), (70, '')], [(va, 'F3', 2), (v2, 'D4', 2), (vc, 'D3', 1)], 84); low([(50, 'Dm'), (54, 'F'), (58, 'Gm'), (62, 'Bb'), (66, 'Gm'), (68, 'As'), (70, '')], 82, tuba=False)
bed([(51.5, 'Dm'), (54, 'F'), (57.9, '')], [(tb, 'D3', 3), (hn, 'A3', 2)], 92); tu.note(51, 2.8, 'D2', 90); tu.note(54, 3.8, 'F2', 90)
for q in (tb, hn, tu): q.dyn((50.4, 30), (51, 76), (51.8, 40), (53.9, 100), (54.4, 60), (57.8, 108), (58.1, 10))
for q in (va, v2, vc, cb): q.dyn((50.2, 54), (57.8, 74), (58.2, 50), (62, 58), (67, 72), (69.8, 46), (69.95, 6))
[hp.sec(T(57.6) + i * .032, 1.6, nn('D4') + [0, 2, 3, 5, 7, 9, 10][i % 7] + 12 * (i // 7), 62 + i) for i in range(22)]; ce.line(58, aug(T1, 1), 84, oct=2); gl.line(58, 'D6:2 G6:2', 50); bg.chord(58, 4, ['D5', 'G5', 'Bb5'], 80); bg.dyn((57.9, 10), (59.5, 66), (62, 20))
sh.line(62, T1, 92).line(66, 'F4:1.5 E4:.5 D4:1 E4:.9', 90); sh.dyn((61.9, 58), (63, 84), (64.5, 92), (66, 84), (67, 78), (69.9, 34)); tbell.note(65, 4, 'A4', 50); pn.chord(62, 3.8, ['Bb2', 'F3'], 52); pn.chord(66, 1.9, ['G2', 'D3'], 50)

# ═══ 四、蚀 70–86 ═══
for b, r, v in ((70, 'D', 118), (74, 'D', 127), (78, 'Eb', 122)):
    for q, ps in ((tb, [r + '2', 'Ab2' if r == 'D' else 'A2', r + '3']), (tu, [r + '2']), (hn, ['Ab3', r + '3', 'A3']), (cb, [r + '2']), (vc, [r + '2', 'Ab2'])): q.chord(b, 3.4, ps, v)
    tk.note(b, 3, 'D2', 127); timp(b, 'D2', 120); cym(b, 96 if b != 74 else 120, 52)
    for q in (tb, tu, hn, cb, vc): q.dyn((b - .02, 127), (b + .7, 112), (b + 3.3, 30), (b + 3.8, 20))
ch.chord(73.5, 8.4, ['D4', 'Eb4', 'A4', 'Bb4'], 92); ch.dyn((73.4, 6), (77.5, 58), (81.8, 112), (81.95, 60)); oo.chord(71, 5, ['D4', 'Eb4'], 90); oo.dyn((71, 4), (74, 70), (76, 20))
t1.chord(77, 5, ['A5', 'Bb5', 'E6', 'F6'], 100); t2.chord(76, 6, ['Eb4', 'A4', 'Bb4'], 96); t3.chord(74.5, 7.5, ['D2', 'Eb2'], 100)
for q in (t1, t2, t3): q.dyn((74, 8), (78, 44), (81.8, 106))
for i in range(8): b = 82 + i * .5; t1.chord(b, .5, [nn('D5') + i, nn('Ab5') + i], 104); t2.chord(b, .5, [nn('D4') + i, nn('Eb4') + i], 104); t3.note(b, .5, nn('D3') + i, 104)
for q in (t1, t2, t3): q.dyn((82, 84), (85.8, 127), (85.95, 30))
for i in range(16): tk.note(82 + i / 4, .4, 'D2' if i % 4 == 0 else 'F2', 50 + i * 4.6)
snr(84, 86, 40, 118); roll(82, 85.9, 'D2', 50, 122); ch.chord(82, 3.9, ['D5', 'Eb5', 'Ab5'], 100); ch.dyn((82, 66), (85.8, 122))

# ═══ 五、交战 86–103.7：呼叫之后的两拍，没有人回答 ═══
for b, r, c, k in ((86, 'D3', 'Dm', 0), (92, 'Bb2', 'Bb', -4), (96, 'D3', 'Dm', 0)):
    hi = b == 96; tune = (0, 0, 7, 5, 3, 2) if r[0] == 'D' else (0, 0, 7, 5, 4, 2); riff(o1, b, r, 112, 4, tune); riff(o4, b, nn(r), 104, 2, tune); riff(o2, b, nn(r) + 12, 104, 4, tune); riff(o3, b, nn(r) + (24 if hi else 12), 100, 4, tune)
    for x, d, s in zip(M, Ml, tune): [q.note(b + x, d * .82, nn(r) + s + o, 116) for q, o in ((tb, 0), (hn, 12 if hi else 0), (b2, 0))]; tu.note(b + x, d * .8, nn(r) + (s if s < 5 else s - 12), 112); tp.note(b + x, d * .7, nn(r) + 12 + s, 112) if hi else 0
    low([(b, c), (b + 4, '')], 104, tuba=False); taiko(b, 118); [tk.note(b + i / 4, .3, 'G2', 54 + 16 * (i % 4 == 0)) for i in range(16)]; [timp(b + x, 'D2' if r[0] == 'D' else 'Bb1', 108) for x in (0, 1, 2, 3)]; cym(b, 112); snr(b, b + 4, 52, 66)
for b, r in ((90, 'Eb2'), (100, 'Eb2')): [q.chord(b, 1.9, ps, 122) for q, ps in ((tb, [r, 'A2', 'Eb3']), (tu, [r]), (cb, [r]), (vc, [r, 'A2']), (hn, ['Eb3', 'A3', 'E3']))]; t1.chord(b, 2, ['Eb5', 'E5', 'Bb5'], 110); t2.chord(b, 2, ['Eb4', 'E4', 'A4'], 110); tk.note(b, 2, 'D2', 127)
t1.chord(102, 1.73, ['E5', 'F5', 'B5', 'C6', 'F6'], 118); t2.chord(102, 1.73, ['Eb4', 'E4', 'A4', 'Bb4'], 118); t3.chord(102, 1.73, ['D2', 'Eb2'], 118); ch.chord(100, 3.7, ['D5', 'Eb5', 'Ab5', 'A5'], 100)
for q in (tb, tu, hn, b2, tp, cb, vc): q.dyn((85.97, 124), (89.9, 118), (90, 127), (91.8, 40), (91.97, 122), (99.9, 124), (100, 127), (101.9, 60), (103.7, 40))
for q in (t1, t2, t3): q.dyn((89.9, 60), (91.8, 118), (92, 10), (99.9, 60), (102, 104), (103.7, 127), (103.74, 1))
ch.dyn((99.9, 30), (103.6, 122), (103.74, 1)); snr(102, 103.7, 50, 112, 6)

# ═══ 六、一根火柴 110–128 ═══
pn.line(112, 'D5:1 D5:1 A5:2 G5:2 F5:1 E5:1', 62, leg=1.6); pn.line(112, 'D5:1 D5:1 A5:2 G5:2 F5:1 E5:1', 40, leg=1.6, oct=-1)
for b, ps, v in ((112, ['D2', 'A2'], 50), (113, ['F3'], 40), (114, ['D3', 'A3'], 42), (116, ['Bb1', 'F2'], 50), (117, ['D3'], 40), (118, ['G1', 'D2'], 50), (118.5, ['Bb2'], 42), (119, ['A1', 'E2'], 52)): pn.chord(b, 2.2, ps, v)
sv.note(114, 5.8, 'A5', 70); v1.chord(116, 3.9, ['D5', 'G5'], 70); va.chord(116, 3.9, ['Bb3', 'D4'], 70); vc.chord(117, 2.9, ['Bb2', 'F3'], 70); ch.chord(117.6, 2.3, ['E4', 'A4', 'D5'], 80); bg.chord(117.8, 2.3, ['A5', 'D6'], 90)
sv.dyn((113.9, 8), (116.5, 50), (119.7, 74), (119.95, 4)); [q.dyn((115.9, 4), (118, 40), (119.7, 98), (119.95, 2)) for q in (v1, va, vc)]; ch.dyn((117.5, 4), (119.7, 88), (119.95, 2)); bg.dyn((117.7, 4), (119.7, 100), (120.2, 8))
t1.note(120.2, 7.8, 'D6', 60); cb.note(120.2, 15.7, 'D2', 60); vc.note(122, 14, 'A2', 60); t1.dyn((120, 6), (122, 24), (127, 34), (131, 40), (135, 60)); cb.dyn((120, 6), (124, 34), (135.5, 60)); vc.dyn((121.9, 4), (130, 40), (135.5, 64))

# ═══ 七、看见了 128–144：第一次有了回应 ═══
t1.chord(128, 8, ['D6', 'A5'], 60); va.chord(130, 6, ['D4', 'F4'], 66); va.dyn((129.9, 4), (135.5, 62)); oo.chord(131, 5, ['A4', 'D5'], 76); oo.dyn((130.9, 4), (135.6, 66))
prog = [(136, 'Bb'), (139, 'C'), (142, 'D'), (144, '')]; bed(prog, [(v1, 'D5', 2), (v2, 'F4', 2), (va, 'D4', 2), (tb, 'D3', 3), (hn, 'F3', 3), (ch, 'D4', 4), (oo, 'D5', 2)], 100); low(prog, 100); v1.line(136, 'D5:1 F5:1 Bb5:1 G5:1 C6:1 E6:1 F#6:2', 104); hn.line(136, 'D4:1.5 F4:1.5 E4:1.5 G4:1.5 A4:2', 104); tp.chord(142, 2, ['F#4', 'A4', 'D5'], 104)
for q in (v1, v2, va, vc, cb, tb, hn, ch, oo, tu, tp): q.dyn((135.8, 34 if q not in (tb, tu, tp) else 14), (139, 66), (141.9, 106), (142.2, 122), (143.3, 118), (143.9, 70))
roll(139.5, 142, 'D2', 30, 112); timp(142, 'D2', 116); tk.note(142, 2, 'D2', 116); cym(142, 108); swell(139.4, 142, .8)

# ═══ 八、起锚 144–176：主题放宽一倍，层层加人 ═══
prog = [(144, 'Dm'), (148, 'Bb'), (152, 'F'), (156, 'Dm'), (160, 'Gm'), (164, 'FA'), (166, 'C'), (168, 'C'), (172, 'A'), (175, '')]
def chordat(b, pr=prog): return [c for x, c in pr if x <= b + 1e-6][-1]
for b in range(144, 175):
    r = root(chordat(b), 2); r = r + 12 if r < nn('D2') else r
    for i in range(4):
        x = (b - 144) % 4 + i / 4; acc = any(abs(x - m) < 1e-6 for m in M); k = (b - 144) / 31; v = (78 + 34 * k) * (1 if acc else .68)
        if i % 2 == 0: o1.note(b + i / 4, .48, r + 12 + (7 if x in (1, 1.5) else 0), v); o4.note(b + i / 4, .48, r, v * .9) if b >= 156 else 0
        if b >= 148: o2.note(b + i / 4, .24, voic(chordat(b), 'A3', 3)[(i + b) % 3], v * .92)
        if b >= 160: o3.note(b + i / 4, .24, voic(chordat(b), 'D5', 4)[[0, 1, 2, 3, 2, 1][(4 * b + i) % 6]], v * .95)
for q, o, s, e in ((oo, 0, 144, 160), (ch, 0, 150, 176), (hn, 0, 152, 176), (v2, 0, 156, 176), (v1, 1, 160, 176), (tp, 0, 164, 176), (sv, 1, 144, 152)):
    b = 144
    for it in (aug(T1, 2) + ' ' + aug(T2, 2) + ' ' + aug(T3, 2) + ' E4:4 A4:3').split():
        p, d = it.split(':'); d = float(d)
        if b >= s - 1e-6 and b < e: q.note(b, d, nn(p) + 12 * o, 100)
        b += d
bed([(150, 'Bb'), (152, 'F'), (156, 'Dm'), (160, 'Gm'), (164, 'FA'), (166, 'C'), (168, 'C'), (172, 'A'), (174.9, '')], [(tb, 'D3', 3), (b2, 'F3', 3), (va, 'D4', 2)], 98); low([(144, 'Dm'), (148, 'Bb'), (152, 'F'), (156, 'Dm'), (160, 'Gm'), (164, 'FA'), (166, 'C'), (172, 'A'), (174.9, '')], 98, tuba=False); [tu.note(b, d, p, 104) for b, d, p in ((156, 4, 'D2'), (160, 4, 'G2'), (164, 2, 'A1'), (166, 6, 'C2'), (172, 2.9, 'A1'))]
oo.dyn((144, 58), (150, 84), (160, 90)); sv.dyn((144, 50), (152, 70)); ch.dyn((144, 20), (149.9, 24), (150.4, 84), (156, 86), (164, 108), (174.7, 127), (174.95, 1))
for q, a in ((hn, 0), (v2, 0), (v1, 0), (va, 0), (tp, 0), (tb, -10), (b2, -14), (tu, 0), (vc, 0), (cb, 0)): q.dyn((144.1, 40 + a), (149.9, 44 + a), (150.3, 78 + a), (156, 82 + a), (162, 104 + a), (166, 108 + a), (172, 118), (174.8, 127), (174.95, 1))
for b, v in ((150, 104), (156, 112), (162, 122), (164, 124), (168, 118)): tk.note(b, 2, 'D2', v); timp(b, 'D2', v * .92)
cym(156, 84); cym(164, 110); [taiko(b, v) for b, v in ((152, 60), (156, 84), (160, 92), (164, 104), (168, 110))]; [tk.note(172 + i / 4, .3, 'D2' if i % 4 == 0 else 'F2', 78 + i * 4) for i in range(12)]
snr(160, 164, 26, 52); snr(164, 168, 44, 62); snr(168, 172, 56, 78); snr(172, 175, 74, 122, 6); roll(172, 174.9, 'A1', 66, 122); swell(171.5, 175, 1.0); swell(162.4, 164, .6)

# ═══ 九、冲锋 176–201.5：呼叫一小节，回应一小节 ═══
prog = [(176, 'Dm'), (180, 'Bb'), (184, 'Gm'), (188, 'C'), (190, 'A'), (192, 'Bb'), (196, 'A'), (200, 'D5'), (201.5, '')]
mel = f'{T1} {T2} {T3} {T4} D5:2 C5:1 Bb4:1 A4:1 B4:1 C#5:1 E5:1 D5:1.5'
for q, o, v in ((hn, 0, 116), (tp, 0, 112), (v1, 1, 112), (v2, 1, 108), (ch, 1, 112), (b2, 0, 104)): q.line(176, mel, v, oct=o, leg=.97)
bed(prog, [(tb, 'D3', 3), (va, 'D4', 2), (ch, 'D4', 3)], 108); low(prog, 116)
for b, c in ((180, 'Bb'), (182, 'Bb'), (188, 'C'), (190, 'A')): [q.chord(b + x, d * .8, voic(c, lo, k), 118) for x, d in zip(R, Rl) for q, lo, k in ((tp, 'D5', 2), (tb, 'F3', 3), (hn, 'A3', 3))]; [tk.note(b + x, .6, 'A2', 112) for x in R]; [timp(b + x, 'D2' if c != 'C' else 'C2', 112) for x in R]
for b in range(176, 200):
    c = chordat(b, prog); r = root(c, 2); r = r + 12 if r < nn('D2') else r; quiet = 192 <= b < 196
    for i in range(4):
        x = (b - 176) % 4 + i / 4; acc = any(abs(x - m) < 1e-6 for m in M); v = 118 if acc else 82
        if quiet: v *= .62
        o1.note(b + i / 4, .24, r + 12, v); o2.note(b + i / 4, .24, voic(c, 'A3', 3)[(i + b) % 3], v * .94); o3.note(b + i / 4, .24, voic(c, 'D5', 4)[[0, 1, 2, 3, 2, 1][(4 * b + i) % 6]], v * .94)
        if i % 2 == 0: o4.note(b + i / 4, .48, r, v)
for b in (176, 180, 184, 188): taiko(b, 124); [tk.note(b + i / 4, .3, 'G2', 62 + 18 * (i % 4 == 0)) for i in range(16)]; snr(b, b + 4, 66, 74); [(sn.note(b + x, .5, 55, 120), oc.note(b + x, .6, 38, 112)) for x in (1, 3)]; cym(b, 118); [timp(b + x, root(chordat(b, prog), 2) if root(chordat(b, prog), 2) >= 36 else 38, 112) for x in (0, 2)]
tk.note(192, 3, 'D2', 127); cym(192, 116); timp(192, 'Bb1', 116); [tk.note(196 + i / 4, .3, 'D2' if i % 2 == 0 else 'F2', 70 + i * 3.6) for i in range(16)]; snr(196, 200, 54, 124, 4); roll(196, 199.9, 'A1', 60, 124); [tk.note(200, 2, 'D2', 127), timp(200, 'D2', 124), cym(200, 124), cym(200, 120, 52)]
for q in ALL: q.dyn((175.9, 127), (191.9, 127), (192, 96 if q in (ch, v1, v2, hn, vc, cb) else 24), (195.9, 108 if q in (ch, v1, v2, hn, vc, cb) else 40), (196.1, 104), (199.9, 127), (201.45, 127), (201.52, 1))

# 震音弦乐：从起锚第二句一路托到贯穿，专门把三度唱清楚
bed([(156, 'Dm'), (160, 'Gm'), (164, 'FA'), (166, 'C'), (172, 'A'), (174.9, '')], [(t2, 'E4', 3)], 96); bed(prog, [(t2, 'E4', 3), (t1, 'F5', 2)], 104)
t2.dyn((155.9, 1), (156.2, 56), (164, 88), (174.7, 118), (174.95, 1), (175.95, 1), (176, 116), (191.9, 116), (192, 60), (199.9, 120), (201.45, 120), (201.52, 1)); t1.dyn((175.95, 1), (176, 96), (191.9, 100), (192, 40), (199.9, 112), (201.45, 112), (201.52, 1))

# ═══ 十、天亮 201.5–245：D 大调，速度降到三分之二 ═══
W = lambda x: 210 + 1.5 * x      # 新的一拍 = 15 帧
def wl(q, x, s, v, oct=0): q.line(W(x), aug(s, 1.5), v, oct=oct)
t1.chord(204, 6, ['D6', 'A5', 'F#6'], 90); t2.chord(206, 4, ['D4', 'A4'], 90); ch.chord(206, 4, ['D4', 'F#4', 'A4', 'E5'], 90); t3.chord(206.5, 3.5, ['D2', 'A2'], 96)
for q in (t1, t2, t3, ch): q.dyn((203.9, 3), (206, 22), (208.5, 64), (209.85, 122), (209.93, 40))
roll(207.5, 209.9, 'D2', 24, 118); swell(206.5, 210, 1.0)
D1, D2 = 'D4:.5 D4:.5 A4:1 G4:1 F#4:.5 E4:.5', 'F#4:1.5 E4:.5 D4:1 A3:1'; D3 = 'D4:.5 D4:.5 B4:1 A4:1 G4:.5 F#4:.5'; D4 = 'E4:1 A4:1 D5:6'
for q, o, v in ((hn, 0, 108), (v1, 1, 108), (v2, 1, 100), (ch, 1, 104), (tp, 0, 96)): wl(q, 0, D1, v, o)
for q, o, v in ((sv, 1, 84), (v1, 1, 78), (sh, 0, 80)): wl(q, 4, D2, v, o)
for q, o, v in ((v1, 1, 96), (v2, 0, 90), (hn, 0, 94), (oo, 1, 90)): wl(q, 8, D3, v, o)
for q, o, v in ((v1, 1, 106), (v2, 1, 98), (hn, 0, 106), (ch, 1, 104), (tp, 0, 92)): wl(q, 12, D4, v, o)
wl(pn, 4, D2, 70, 1); wl(pn, 8, D3, 74, 1); wl(ce, 8, D3, 58, 2)
hm = [(0, 'D'), (2, 'G'), (4, 'Bm'), (6, 'A'), (8, 'G'), (10, 'D'), (12, 'Em'), (13, 'A'), (14, 'D'), (17, 'G'), (18.5, 'D'), (22.6, '')]; hb = [(W(x), c) for x, c in hm]
bed(hb, [(va, 'D4', 2), (vc, 'A2', 2), (v2, 'A4', 1), (hn, 'D3', 2)], 90); bed([h for h in hb if h[0] < W(4) or h[0] >= W(12)], [(tb, 'D3', 3), (ch, 'D4', 4), (b2, 'F#3', 2)], 92) if False else None
bed(hb[:2] + [(W(4), '')], [(tb, 'D3', 3), (ch, 'D4', 4), (b2, 'F#3', 3)], 100); bed(hb[6:], [(tb, 'D3', 3), (ch, 'D4', 4)], 92); bed(hb[2:7], [(oo, 'D4', 3)], 84); low(hb[:3], 104); low(hb[2:], 88, tuba=False); [tu.note(b, d, p, 90) for b, d, p in ((W(12), 1.5, 'E2'), (W(13), 1.5, 'A1'), (W(14), 6, 'D2'))]
for x in range(16, 56):  # 竖琴与钢琴的分解和弦，像一盏一盏亮回来的灯
    b = x / 4; bb = W(b); c = chordat(bb, hb); v = voic(c, 'D3', 7); k = [0, 2, 3, 5, 6, 5, 3, 2][x % 8]; hp.note(bb, 1.2, v[k] + 12, 58 + (6 if x % 4 == 0 else 0)); pn.note(bb, .7, v[k], 44) if x % 2 == 0 else 0
for q in (v1, v2, va, vc, cb, hn, tb, tu, tp, b2, ch): q.dyn((210, 124), (W(1.5), 116), (W(3.6), 92), (W(4.1), 46), (W(7), 58), (W(8), 66), (W(11), 88), (W(12), 98), (W(13.8), 112), (W(14), 124), (W(16), 108), (W(18), 76), (W(21), 34), (W(22.8), 1))
sv.dyn((W(4), 60), (W(7.9), 74)); sh.dyn((W(4), 56), (W(7.9), 66)); oo.dyn((W(4), 50), (W(8), 60), (W(12), 88))
for b, v in ((210, 127), (W(14), 122)): tk.note(b, 3, 'D2', v); timp(b, 'D2', v * .92); cym(b, v * .95); cym(b, v * .8, 52)
roll(W(12.6), W(13.95), 'A1', 30, 104); swell(W(12), W(14), .6); timp(W(2), 'G2', 92); timp(W(4), 'B1', 60); tk.note(W(2), 2, 'D2', 92)
tbell.note(W(14), 6, 'D5', 78); tbell.note(W(18.5), 6, 'A4', 58); tbell.note(W(21), 5, 'D4', 56); gl.line(W(14), 'D6:1.5 A6:1.5 F#6:3', 54)

# ═══ 十一、彩蛋 245–261：黑暗里又亮起一盏灯。先是空五度，等到最后一句字幕才放出大三度 ═══
cb.note(245.2, 3.7, 'D2', 70); vc.note(245.6, 3.3, 'A2', 66); oo.chord(246.2, 2.7, ['A4', 'D5'], 78); t1.note(245, 3.9, 'D6', 60); oo.dyn((245.9, 4), (248.8, 70), (248.95, 10)); t1.dyn((244.9, 6), (248.8, 60), (248.95, 4))
low([(249, 'D5'), (258.5, '')], 112); tb.chord(249, 3.8, ['D3', 'A3'], 116); hn.chord(249, 3.9, ['D3', 'A3', 'D4'], 116); b2.chord(249, 3.8, ['A3', 'D4'], 108); tp.chord(249, 1.6, ['D4', 'A4'], 108); ch.chord(249, 4, ['D4', 'A4', 'D5'], 112); v2.chord(249, 4, ['D5', 'A5'], 104); v1.note(249, 4, 'D6', 104); va.chord(249, 4, ['D4', 'A4'], 104)
for i, p in enumerate(('D5', 'A5', 'D6', 'A6')): hp.note(250 + i / 2, 3, p, 88); ce.note(250 + i / 2, 2, p, 70)      # 四道彩光，一家一个音
ch.chord(253, 5.5, ['D4', 'F#4', 'A4', 'D5'], 100); va.chord(253, 5.5, ['F#4', 'A4'], 92); v2.note(253, 5.5, 'A4', 92); v1.note(253, 5.5, 'F#5', 92); hn.chord(253, 5.4, ['D3', 'F#3', 'A3'], 88); pn.chord(253, 5, ['D3', 'A3', 'F#4', 'D5'], 62); tbell.note(253, 6, 'D5', 60); sh.line(254, 'D4:.5 A4:1 D5:3.4', 86); sh.dyn((253.9, 60), (255.5, 84), (258.8, 14))
for q in (v1, v2, va, vc, cb, hn, tb, tu, tp, b2, ch): q.dyn((248.95, 1) if q not in (vc, cb) else (245, 30), (248.97, 124), (250.5, 104), (252.9, 62), (253.1, 72), (256.5, 58), (258.9, 4))
roll(247.4, 248.95, 'D2', 26, 112); swell(247.2, 249, .8); tk.note(249, 3, 'D2', 127); timp(249, 'D2', 122); cym(249, 112); cym(249, 104, 52)
