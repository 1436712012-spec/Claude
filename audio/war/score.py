"""《永不过时》总谱。144 BPM，一拍 = 10 帧，176 拍 = 44 小节，与剪辑点重合。
主旋律只有一条：开场由芯片音源吹出来；俯冲落地，换成吉他、铜管与合唱。
“影子”一段旧音源悄悄垫在新音色底下；网吧里它从小喇叭回来；片名处全队齐奏，落在 D 大调。"""
from band import *
P = {}
def part(name, *a, **k): P[name] = Part(name, *a, **k); return P[name]
v1 = part('v1', 21, 48, takes=2, pan=-.45, width=.2, lead=.10); v2 = part('v2', 26, 48, takes=2, pan=-.15, width=.2, lead=.10); va = part('va', 31, 48, takes=2, pan=.18, width=.2, lead=.09); vc = part('vc', 41, 48, takes=2, pan=.40, width=.2, lead=.09); cb = part('cb', 51, 48, takes=1, pan=.25, lead=.10)
t2 = part('t2', 31, 44, takes=2, pan=.1, width=.5, lead=.05)
hn = part('hn', 17, 60, takes=3, pan=-.30, width=.25, lead=.055); tb = part('tb', 17, 57, takes=2, pan=.28, width=.2, lead=.05); tu = part('tu', 17, 58, takes=1, pan=.12, lead=.03); tp = part('tp', 17, 56, takes=2, pan=.05, width=.2, lead=.02)
ch = part('ch', 17, 52, takes=3, pan=0, width=.7, det=9, lead=.13); oo = part('oo', 17, 53, takes=2, pan=0, width=.6, det=9, lead=.08)
pn = part('pn', 0, 0, takes=1, expr=False, vel=3, late=.006); gl = part('gl', 0, 9, takes=1, pan=-.2, expr=False, late=.004); sc = part('sc', 17, 42, takes=1, pan=.12, lead=.12, vel=3)
o1 = part('o1', 41, 48, takes=2, pan=.35, width=.25, det=8, late=.004, lead=.12, gate=(.007, .085, .06)); o2 = part('o2', 31, 48, takes=2, pan=-.05, width=.35, det=8, late=.004, lead=.12, gate=(.007, .075, .05)); o3 = part('o3', 21, 48, takes=2, pan=-.40, width=.25, det=8, late=.004, lead=.14, gate=(.006, .065, .05))
tk = part('tk', 0, 116, takes=3, width=.6, det=14, late=.007, expr=False); tm = part('tm', 0, 47, takes=1, pan=.1, expr=False, late=.004); sn = part('sn', 128, 56, takes=2, width=.5, late=.006, expr=False); oc = part('oc', 128, 48, takes=1, expr=False, late=.003)
GT, BS, DR, CP, CT, LD, PL = Guitar(), Bass(), Kit(), Chip(), Chip(), Lead(), Lead(voices=3, det=7, cut=6500, wid=.5)
BIG = [v1, v2, va, vc, cb, hn, tb, tu, tp, ch]

# ───── 主旋律（八小节）─────
B = ['D5:.75 D5:.25 A5:1.5 G5:.5 F5:.5 E5:.5', 'F5:1.5 E5:.5 D5:1 C5:1', 'Bb4:.75 C5:.25 D5:1.5 E5:.5 F5:.5 G5:.5', 'E5:1.5 F5:.5 E5:1 C#5:1',
     'D5:.75 D5:.25 A5:1.5 G5:.5 A5:.5 Bb5:.5', 'C6:1.5 Bb5:.5 A5:1 F5:1', 'G5:.75 A5:.25 Bb5:1.5 A5:.5 G5:.5 F5:.5', 'E5:1 F5:.5 E5:.5 C#5:2']
aug = lambda s, k: ' '.join(f"{a.split(':')[0]}:{float(a.split(':')[1]) * k}" for a in s.split())
CH = {'Dm': 'D F A', 'Bb': 'Bb D F', 'F': 'F A C', 'C': 'C E G', 'Gm': 'G Bb D', 'A': 'A C# E', 'D': 'D F# A', 'D5': 'D A', 'Eb': 'Eb G Bb', 'As': 'A D E', 'G': 'G B D', 'E5': 'Eb Bb'}
def voic(name, lo, k):
    pcs = [nn(x + '0') % 12 for x in CH[name].split()]; o = []; m = nn(lo)
    while len(o) < k: (m % 12 in pcs) and o.append(m); m += 1
    return o
def root(name, lo='A1'): m = nn(lo); r = nn(CH[name].split()[0] + '0') % 12; return m + (r - m) % 12
seq = lambda *p: list(zip(p[::2], p[1::2]))
def bed(prog, parts, v=95, leg=1.0):
    for (b, c), (e, _) in zip(prog, prog[1:]): [q.chord(b, (e - b) * leg, voic(c, lo, k), v) for q, lo, k in parts]
def low(prog, v=100, leg=1.0):
    for (b, c), (e, _) in zip(prog, prog[1:]): r = root(c, 'B1'); cb.note(b, (e - b) * leg, r if r >= 28 else r + 12, v); vc.note(b, (e - b) * leg, r + 12, v); tu.note(b, (e - b) * leg, r, v); tb.note(b, (e - b) * leg, r + 12, v)
def pw(prog, v=1.0):  # 长音强力和弦 + 贝斯
    for (b, c), (e, _) in zip(prog, prog[1:]): r = root(c, 'D2'); GT.note(b, e - b, r, False, v); BS.note(b, e - b, r - 12, v)
def bassline(b, pat, tr=0, v=1.0):
    for it in pat.split(): p, d = it.split(':'); d = float(d); (p != '-') and BS.note(b, d * .94, nn(p.rstrip('m')) + tr - 12, v); b += d
def rf(b, pat, tr=0, v=1.0, maj=False):  # maj：平移到大调和弦上时避开小三度与增四度，换成二度和五度
    if maj: pat = pat.replace('F2', 'E2').replace('G2:', 'A2:').replace('Ab2', 'A2')
    GT.riff(b, pat, tr, v); bassline(b, pat, tr, v)
def ost(o, b, e, c, lo, k, order, div=4, v=96, acc=(1, .72, .84, .72)):
    ps = voic(c, lo, k); [o.note(b + i / div, .96 / div, ps[order[i % len(order)]], v * acc[i % len(acc)]) for i in range(int(round((e - b) * div)))]
def snr(b, e, v0, v1, dens=4): n = int(round((e - b) * dens)); [sn.note(b + i / dens, .3, (57, 60, 53)[i % 3], v0 + (v1 - v0) * i / max(1, n - 1) + (9 if i % dens == 0 else 0)) for i in range(n)]
def boom(b, v=120, c=True, p='D2'): tk.note(b, 2, 'D2', v); tm.note(b, 1.5, p, v * .92); c and (oc.note(b, 5, 57, v), DR.hit(b, 'c', v / 127))
def roll(b, e, p, v0, v1): n = int((T(e) - T(b)) * 15); [tm.sec(T(b) + i / 15, .15, p, v0 + (v1 - v0) * (i / n) ** 1.3) for i in range(n)]
def mel(b, bars, parts, v=108):
    for i, s in enumerate(bars): [q.line(b + 4 * i, s, v * k if isinstance(q, Part) else k, oct=o) for q, o, k in parts]
FULL = [(hn, -1, 1), (tp, -1, .95), (v1, 0, 1), (v2, -1, .95), (ch, 0, 1)]
R1 = 'D2m:.5 D2m:.25 D2m:.25 F2:.5 D2m:.25 D2m:.25 G2:.5 D2m:.25 D2m:.25 Ab2:.25 G2:.25 F2:.5'
R2 = 'D2m:.25 D2m:.25 D2m:.25 D2m:.25 D2:.5 F2:.5 D2m:.25 D2m:.25 D2m:.25 D2m:.25 G2:.5 F2:.5'
GAL = 'D2m:.5 D2m:.25 D2m:.25 D2m:.5 D2m:.25 D2m:.25 D2m:.5 D2m:.25 D2m:.25 D2m:.5 D2m:.25 D2m:.25'
MARCH, DRIVE, DBL = {'k': '0 2 2.5', 's': '1 3', 'h': '0 .5 1 1.5 2 2.5 3 3.5'}, {'k': '0 .5 .75 2 2.5 2.75', 's': '1 3', 'h': '0 .5 1 1.5 2 2.5 3 3.5'}, {'k': ' '.join(str(i / 4) for i in range(16)), 's': '1 3', 'o': '0 1 2 3'}

# ═══ 一、像素 0–12：老音源吹主旋律；点下鼠标，声音像磁带一样被拉长 ═══
CP.line(0, B[0] + ' F5:1.5 E5:.5 D5:.6', 'p', .95); CP.arp(0, 4, [nn(x) for x in ('D4', 'A4', 'F4', 'A4')], .42).arp(4, 6.6, [nn(x) for x in ('Bb3', 'F4', 'D4', 'F4')], .42)
CP.line(0, 'D3:.5 D3:.5 A2:.5 D3:.5 D3:.5 D3:.5 F3:.5 E3:.5 Bb2:.5 Bb2:.5 F3:.5 Bb2:.5 Bb2:.6', 't', .95); CP.drums(0, 6.6, .75)
cb.note(7, 4.8, 'D2', 90); vc.note(7, 4.8, 'D3', 90); t2.chord(7.5, 4.4, ['D4', 'A4'], 96); hn.chord(9, 2.9, ['D3', 'A3'], 100); ch.chord(9, 2.95, ['D4', 'A4', 'D5'], 100); roll(8.5, 11.8, 'D2', 26, 120); snr(9.5, 11.75, 24, 112, 6)
for q in (cb, vc, t2, hn, ch): q.dyn((6.9, 4), (9, 34), (11.7, 122), (11.82, 1))

# ═══ 二、落地 12–16 ═══
rf(12, R1); mel(12, B[:1], FULL, 116); LD.line(12, B[0], .8); bed(seq(12, 'Dm', 16, ''), [(tb, 'D3', 3), (va, 'D4', 2)], 112); low(seq(12, 'Dm', 16, ''), 114); DR.pat(12, 15, DRIVE); DR.fill(15, 16, .65, 1); boom(12, 127); ost(o1, 12, 16, 'Dm', 'D3', 3, (0, 0, 2, 1)); ost(o3, 12, 16, 'Dm', 'D5', 4, (0, 1, 2, 3, 2, 1))

# ═══ 三、造 16–28：每落一座楼，一记铁砧；通电时整体上行 ═══
rf(16.5, R1.split(' ', 1)[1]); rf(20, R1); rf(24, GAL.rsplit(' ', 6)[0], -4); rf(26, GAL.rsplit(' ', 6)[0], -2)
for b in (17, 18, 19, 20, 21, 22, 23, 23.5, 24, 24.5, 25, 25.5): DR.hit(b, 'a', .85).hit(b, 'k', 1).hit(b, 'b', .8); tk.note(b, 1, 'D2', 112); tb.chord(b, .4, ['D3', 'A3'] if b < 24 else ['Bb2', 'F3'], 118); tu.note(b, .4, 'D2' if b < 24 else 'Bb1', 118); hn.chord(b, .4, ['F3', 'A3', 'D4'] if b < 24 else ['F3', 'Bb3', 'D4'], 112)
DR.pat(16, 26, {'s': '1 3', 'h': '.5 1 1.5 2 2.5 3 3.5'}); DR.fill(26, 28, .5, 1, 's s s s s s s s'); snr(20, 26, 40, 74); snr(26, 28, 74, 122, 6); ost(o1, 16, 24, 'Dm', 'D3', 3, (0, 0, 2, 1)); ost(o1, 24, 26, 'Bb', 'D3', 3, (0, 0, 2, 1)); ost(o1, 26, 28, 'C', 'E3', 3, (0, 0, 2, 1)); ost(o3, 20, 24, 'Dm', 'D5', 4, (0, 1, 2, 3, 2, 1)); ost(o3, 24, 26, 'Bb', 'D5', 4, (0, 1, 2, 3, 2, 1)); ost(o3, 26, 28, 'C', 'E5', 4, (0, 1, 2, 3, 2, 1))
ch.chord(24, 1.95, ['D4', 'F4', 'Bb4'], 104); ch.chord(26, 1.9, ['E4', 'G4', 'C5'], 112); v1.chord(24, 1.95, ['F5', 'Bb5'], 100); v1.chord(26, 1.9, ['G5', 'C6'], 112); LD.line(26, 'C5:.5 E5:.5 G5:.5 C6:.45', .7)

# ═══ 四、爆 28–36：双踩与铜管重音 ═══
for b, tr, c in ((28, 0, 'Dm'), (32, 3, 'F')): rf(b, R2, tr, maj=c == 'F'); [q.chord(b + x, d, voic(c, lo, k), 118) for x, d in ((1, .4), (1.5, .4), (3, .4), (3.5, .4)) for q, lo, k in ((tp, 'A4', 2), (tb, 'D3', 3), (hn, 'F3', 3))]; ost(o2, b, b + 4, c, 'A3', 3, (0, 1, 2, 1)); ost(o1, b, b + 4, c, 'D3', 3, (0, 0, 2, 1))
DR.pat(28, 35, DBL); DR.fill(35, 36, .7, 1); boom(28, 124); boom(32, 100); snr(28, 36, 52, 70); LD.line(28, 'D5:1 F5:.5 D5:.5 A5:1 G5:.5 F5:.5 F5:1 A5:.5 F5:.5 C6:1 A5:.5 G5:.5', .62); v1.line(28, 'D5:1 F5:.5 D5:.5 A5:1 G5:.5 F5:.5 F5:1 A5:.5 F5:.5 C6:1 A5:.5 G5:.5', 104)

# ═══ 五、选 36–48：一拍四倍，连音符也翻倍；千灯齐亮那一下，全队落在降 B ═══
for i, (p, dn) in enumerate((('D', 1), ('F', 2), ('G', 4), ('A', 4), ('C', 8), ('D', 8))):
    b, o = 36 + i, 3 if i < 4 else 4; [PL.note(b + j / dn, .9 / dn, p + str(o + 1), .45 + .07 * i) for j in range(dn)]; CP.note(b, .5, p + str(o + 2), 'p', .5); m = nn(p + str(o)); (v2.note(b, 1, m, 70 + 8 * i), vc.note(b, 1, m - 12, 70 + 8 * i)); i > 1 and hn.note(b, 1, m, 70 + 9 * i); i > 2 and tb.note(b, 1, m - 12, 74 + 9 * i); i > 3 and tp.note(b, 1, m, 100)
    [DR.hit(b + j / min(dn, 4), 'k' if j % 2 == 0 else 't2', .55 + .08 * i) for j in range(min(dn, 4))]; DR.hit(b, 'b', .7 + .06 * i); tk.note(b, 1, 'D2', 74 + 10 * i)
t2.chord(41, 1.95, ['D4', 'A4', 'D5'], 110); t2.dyn((40.9, 20), (42.9, 122), (42.97, 1)); snr(41, 42.9, 40, 118, 6); roll(41, 42.9, 'A1', 40, 118)
pw(seq(43, 'Bb', 46, 'C', 48, ''), .95); boom(43, 127, True, 'Bb1'); bed(seq(43, 'Bb', 46, 'C', 48, ''), [(tb, 'D3', 3), (hn, 'F3', 3), (ch, 'D4', 4), (va, 'D4', 2), (v1, 'F5', 2), (v2, 'Bb4', 2)], 112); low(seq(43, 'Bb', 46, 'C', 48, ''), 112); LD.line(43, 'F5:1.5 E5:.5 D5:1 E5:1 G5:.95', .7); tp.line(43, 'F4:1.5 E4:.5 D4:1 E4:1 G4:.95', 112)
[DR.hit(b, 'b', 1) for b in (44, 45, 46, 47)]; DR.pat(44, 47, {'k': '0 1 2 3', 's': '.5 1.5 2.5', 'h': '0 1 2'}, .85); DR.fill(47, 48, .7, 1); snr(44, 48, 56, 104); ost(o1, 43, 46, 'Bb', 'D3', 3, (0, 0, 2, 1)); ost(o1, 46, 48, 'C', 'E3', 3, (0, 0, 2, 1))

# ═══ 六、冲 48–60：主旋律全奏 ═══
prog = seq(48, 'Dm', 52, 'Bb', 56, 'Gm', 58, 'A', 60, ''); mel(48, B[:3], FULL, 118); LD.line(48, ' '.join(B[:3]), .8); bed(prog, [(tb, 'D3', 3), (va, 'D4', 2), (t2, 'E4', 3)], 110); low(prog, 114)
rf(48, R1); rf(52, R1, -4, maj=True); rf(56, GAL.rsplit(' ', 6)[0], 5); rf(58, GAL.rsplit(' ', 6)[0], -5)
DR.pat(48, 59, DBL); DR.fill(59, 60, .8, 1); [boom(b, v) for b, v in ((48, 127), (52, 112), (56, 112))]; snr(48, 60, 60, 78); [(ost(o2, a, e, c, 'A3', 3, (0, 1, 2, 1)), ost(o3, a, e, c, 'D5', 4, (0, 1, 2, 3, 2, 1))) for (a, c), (e, _) in zip(prog, prog[1:])]
t2.dyn((47.9, 110), (60, 110)); DR.hit(50, 'b', 1); [tk.note(b, 1.5, 'D2', 120) for b in (50, 57, 57.3)]   # 炮声落点

# ═══ 七、电 60–68：先抽空，只剩充能；放电一刻砸下半速重拍 ═══
PL.line(61, 'D4:.25 D4:.25 A4:.25 D5:.25 D5:.125 A5:.125 D6:.125 A6:.125', .55); cb.note(60, 2.7, 'D2', 90); roll(61, 62.7, 'D2', 30, 116); snr(61.6, 62.75, 40, 116, 8)
pw(seq(62.8, 'Dm', 65, 'Eb', 66, 'Dm', 67, 'C', 68, '')); boom(62.8, 127); bed(seq(62.8, 'Dm', 65, 'Eb', 66, 'Dm', 67, 'C', 68, ''), [(tb, 'D3', 3), (hn, 'F3', 3), (ch, 'D4', 4), (va, 'D4', 2)], 112); low(seq(62.8, 'Dm', 65, 'Eb', 66, 'Dm', 67, 'C', 68, ''), 114)
[(PL.note(62.8 + i * .32, .16, ('D6', 'A5', 'F6', 'D6', 'Eb6', 'Bb5', 'D6', 'A5')[i % 8], .62), DR.hit(62.8 + i * .32, 'h', 1)) for i in range(16)]; DR.hit(63.5, 'k').hit(64, 's', 1).hit(64.5, 'k').hit(65, 'k').hit(66, 's', 1).hit(66.5, 'k').hit(66.75, 'k'); DR.fill(67, 68, .7, 1); [boom(b, 104) for b in (65, 66)]

# ═══ 八、切 68–74：四座塔接力，四个音；光束一扫，和弦横着铺开 ═══
for i, p in enumerate(('D5', 'A5', 'D6', 'F6')): gl.note(69 + i / 2, 2, p, 104); PL.note(69 + i / 2, 1.6 - i * .4, p, .55); v1.note(69 + i / 2, 1.9 - i * .5, p, 84); DR.hit(69 + i / 2, 'k', .8); [CP.note(69 + i / 2 + j / 8, .1, nn(p) + 12, 'q', .35) for j in range(3)]
prog = seq(71, 'F', 72.5, 'C', 74, ''); pw(prog); bed(prog, [(tb, 'F3', 3), (hn, 'A3', 3), (ch, 'F4', 4), (v1, 'A5', 2), (va, 'C4', 2)], 114); low(prog, 112); boom(71, 122); DR.pat(71, 74, {'k': '0 .5 .75 2 2.5', 's': '1', 'h': '0 .5 1 1.5 2 2.5'}); LD.line(71, 'A5:1 C6:.5 G5:1 E5:.45', .7); snr(71, 74, 60, 110)

# ═══ 九、炸 74–84：飞艇是两拍一步的低音；开舱后通鼓连打 ═══
pw(seq(74, 'D5', 76, 'Eb', 78, 'D5', 79, 'Eb', 80, ''), 1); low(seq(74, 'D5', 76, 'E5', 78, 'D5', 79, 'E5', 80, ''), 122); [(tb.chord(b, d, ps, 124), hn.chord(b, d, [nn(p) + 12 for p in ps], 118), boom(b, 118)) for b, d, ps in ((74, 1.8, ['D2', 'A2', 'D3']), (76, 1.8, ['Eb2', 'Bb2', 'Eb3']), (78, .9, ['D2', 'A2', 'D3']), (79, .9, ['Eb2', 'Bb2', 'Eb3']))]; DR.hit(75, 's').hit(77, 's').hit(78.5, 's', .8).hit(79.5, 's'); ch.chord(76, 3.95, ['D4', 'Eb4', 'A4', 'Bb4'], 100); snr(78, 80, 40, 112, 6)
rf(80, R2); rf(82, 'Eb2:.5 Eb2m:.25 Eb2m:.25 E2:.5 F2:.5'); DR.fill(80, 84, .85, 1, 't1 t1 t2 k t2 t2 t3 k t1 t2 t3 k s s s s'); boom(80, 127); [q.chord(80 + x, .4, ps, 120) for x in (0, 1.5, 2, 3) for q, ps in ((tb, ['D3', 'A3']), (hn, ['F3', 'A3', 'D4']), (tp, ['A4', 'D5']))]; [tu.note(80 + x, .4, 'D2', 120) for x in (0, 1.5, 2, 3)]; ost(o1, 80, 84, 'Dm', 'D3', 3, (0, 0, 2, 1), 4, 110); ost(o2, 80, 84, 'Dm', 'A3', 3, (0, 1, 2, 1), 4, 110)

# ═══ 十、闪 84–88：全体骤停；落地才回来 ═══
boom(85, 118); PL.line(85, 'D6:.125 A5:.125 D5:.125 A4:.125 D6:.125 A5:.125 D5:.125 A4:.125', .6); [gl.note(85 + i / 8, 1.5, p, 92) for i, p in enumerate(('D7', 'A6', 'F6', 'D6'))]; GT.note(85, 1.5, 'D2'); BS.note(85, 1.5, 'D1'); rf(86.75, 'D2:.25 F2:.5 G2:.45', 0); DR.hit(86.75, 'k').hit(87, 's').hit(87.25, 'k').hit(87.5, 's').hit(87.75, 's'); [tb.chord(b, .3, ['D3', 'A3'], 122) for b in (86.75, 87, 87.5)]; [tp.chord(b, .3, ['A4', 'D5'], 118) for b in (86.75, 87, 87.5)]

# ═══ 十一、控 88–96：半音爬行，合唱贴着小二度 ═══
ch.chord(88, 7.9, ['D4', 'Eb4', 'A4', 'Bb4'], 104); oo.chord(88, 7.9, ['D5', 'Eb5'], 100); t2.chord(88, 7.9, ['Ab4', 'A4', 'D5', 'Eb5'], 104); ch.dyn((87.9, 10), (90, 50), (90.2, 108), (93, 76), (95.8, 124), (95.96, 10)); oo.dyn((88, 20), (92, 80), (95.9, 110)); t2.dyn((87.9, 10), (92, 60), (95.8, 122), (95.96, 60))
[GT.note(b, d, p, False, .85) or BS.note(b, d, nn(p) - 12, .95) for b, d, p in ((90, 1.9, 'D2'), (92, .95, 'Eb2'), (93, .95, 'D2'), (94.2, 1.7, 'Ab2'))]; [boom(b, v) for b, v in ((90, 124), (94.2, 122))]; DR.hit(91, 's', .9).hit(92, 'k').hit(93, 's', .9).hit(93.5, 'k'); low(seq(90, 'D5', 92, 'E5', 94, 'D5', 96, ''), 104); LD.line(88, 'D5:1 Eb5:1 D5:.5 Db5:.5 C5:1 Eb5:1 E5:1 F5:1 F#5:.9', .42); DR.fill(95, 96, .6, 1)

# ═══ 十二、倒数 96–100：四家四个音，一拍一声 ═══
for i, (p, c) in enumerate((('D', 'Dm'), ('F', 'F'), ('G', 'Gm'), ('A', 'A'))): CP.note(96 + i, .45, p + '5', 'p', 1).note(96 + i, .45, p + '3', 't', 1); CP.arp(96 + i, 97 + i, voic(c, 'D4', 4), .5, 8); [q.chord(96 + i, .35, voic(c, lo, k), 118) for q, lo, k in ((tb, 'D3', 3), (hn, 'F3', 3), (tp, 'A4', 2), (v1, 'D5', 3))]; tu.note(96 + i, .35, root(c, 'A1'), 118); tk.note(96 + i, 1, 'D2', 104 + 7 * i); DR.hit(96 + i, 'k').hit(96 + i, 'a', .6); GT.note(96 + i, .35, root(c, 'D2')); BS.note(96 + i, .35, root(c, 'D2') - 12)
CP.drums(96, 100, .8); snr(96, 99.9, 30, 124, 6); roll(98, 99.9, 'A1', 50, 124)

# ═══ 十三、灭 100–120：主旋律后半句，一记比一记高；核爆一刻，声音全部被抽走 ═══
prog = seq(100, 'Dm', 104, 'F', 108, 'Gm', 112, 'A', 116, ''); mel(100, B[4:8], FULL, 122); LD.line(100, ' '.join(B[4:8]), .85); bed(prog, [(tb, 'D3', 3), (va, 'D4', 2), (t2, 'E4', 4), (hn, 'A3', 2)], 114); low(prog, 118)
rf(100, R1); rf(104, R1, 3, maj=True); rf(108, R2, 5); rf(112, GAL, 7); DR.pat(100, 115, DBL); DR.fill(115, 116, .8, 1, 's s t1 t3'); [boom(b, 124) for b in (100, 104, 108, 112)]; snr(100, 116, 62, 100); [(ost(o1, a, e, c, 'D3', 3, (0, 0, 2, 1), 4, 108), ost(o2, a, e, c, 'A3', 3, (0, 1, 2, 1), 4, 108), ost(o3, a, e, c, 'D5', 4, (0, 1, 2, 3, 2, 1), 4, 108)) for (a, c), (e, _) in zip(prog, prog[1:])]
ch.chord(116, .9, ['E5', 'A5', 'C#5'], 118); snr(116, 116.9, 80, 124, 8); t2.chord(116, .9, ['A4', 'C#5', 'E5', 'A5'], 118); PL.line(116, 'A4:.125 C#5:.125 E5:.125 A5:.125 C#6:.125 E6:.125 A6:.2', .6)
pw(seq(117, 'D5', 119.6, '')); boom(117, 127); [q.chord(117, 2.5, ps, 127) for q, ps in ((tb, ['D2', 'A2', 'D3']), (hn, ['D3', 'A3', 'D4']), (tp, ['D5', 'A5']), (ch, ['D4', 'A4', 'D5', 'A5']), (v1, ['D6', 'A6']), (va, ['D4', 'A4']))]; tu.note(117, 2.5, 'D2', 127); cb.note(117, 2.5, 'D2', 127); v1.note(118.6, 3.2, 'D7', 70)
t2.dyn((99.9, 60), (100, 112), (116.95, 124), (117, 1))

# ═══ 十四、影子 120–140：新音色唱旧旋律；影子露出来时，老音源在低处跟上 ═══
prog = seq(121, 'Dm', 124, 'Bb', 128, 'Gm', 132, 'Dm', 134, 'F', 136, 'As', 138, 'A', 140, '')
LD.line(121, 'D5:1.2 D5:.3 A5:2.5 G5:1 F5:1 E5:1 F5:3 E5:1 D5:2 C5:2', .36, oct=-1); sc.line(121, 'D4:1.2 D4:.3 A4:2.5 G4:1 F4:1 E4:1 F4:3 E4:1 D4:2 C4:2', 96); bed(prog, [(va, 'D3', 3), (v2, 'A4', 2), (oo, 'D4', 2)], 78); low(seq(121, 'Dm', 124, 'Bb', 128, 'Gm', 132, 'D5', 134, 'F', 136, 'A', 140, ''), 70)
CP.line(132, B[0] + ' E5:1.5 F5:.5 E5:1 C#5:.9', 'p', .62, oct=0); CP.line(132, 'D3:1 A2:1 F3:1 F2:1 A2:1 A3:1 A2:1 A2:.9', 't', .8); [hn.line(132, B[0] + ' E5:1.5 F5:.5 E5:1 C#5:.9', 92, oct=-1), v1.line(132, B[0] + ' E5:1.5 F5:.5 E5:1 C#5:.9', 88)]; pn.line(121, 'D3:3 Bb2:4 G2:4 D3:2 F2:2 A2:2 A2:2', 60, leg=1.4); [tk.note(b, 1.5, 'D2', 58) for b in range(122, 140, 2)]; snr(136, 139.9, 18, 88); roll(138, 139.9, 'A1', 20, 96)
sc.dyn((120.9, 50), (124, 92), (131, 78), (132, 40)); oo.dyn((120.9, 10), (126, 60), (139.8, 100), (139.95, 2))

# ═══ 十五、再来一局 140–156：旋律回到那只小喇叭里，弦乐慢慢托起来 ═══
CT.line(140, B[0] + ' ' + B[1] + ' ' + B[4] + ' E5:1.5 F5:.5 E5:1 C#5:.4', 'p', .95); [CT.arp(b, e, [nn(x) for x in ps], .4) for b, e, ps in ((140, 144, ('D4', 'A4', 'F4', 'A4')), (144, 148, ('Bb3', 'F4', 'D4', 'F4')), (148, 152, ('D4', 'A4', 'F4', 'A4')), (152, 155.4, ('A3', 'E4', 'C#4', 'E4')))]; CT.line(140, 'D3:.5 D3:.5 A2:.5 D3:.5 D3:.5 D3:.5 F3:.5 E3:.5 Bb2:.5 Bb2:.5 F3:.5 Bb2:.5 Bb2:.5 F3:.5 C3:.5 C3:.5 D3:.5 D3:.5 A2:.5 D3:.5 D3:.5 D3:.5 F3:.5 G3:.5 A2:.5 A2:.5 E3:.5 A2:.5 A2:.5 A2:.5 A2:.4', 't', .95); CT.drums(140, 155, .7)
prog = seq(141.5, 'Dm', 144, 'Bb', 148, 'Dm', 150, 'F', 152, 'As', 154, 'A', 155.5, ''); bed(prog, [(va, 'D3', 3), (v2, 'D4', 3), (v1, 'A4', 2), (oo, 'D4', 3)], 84); low(prog, 74); [(pn.chord(b, 3, ps, 58)) for b, ps in ((141, ['D3', 'A3', 'F4']), (144, ['Bb2', 'F3', 'D4']), (148, ['D3', 'A3', 'F4', 'A4']), (150, ['F2', 'C3', 'A3', 'C4']), (152, ['A2', 'E3', 'A3', 'D4']), (154, ['A2', 'E3', 'A3', 'C#4']))]; snr(152, 155.4, 10, 100, 4); roll(153, 155.4, 'A1', 18, 112); hn.chord(152, 3.4, ['A3', 'E4'], 92); ch.chord(152, 3.4, ['A4', 'C#5', 'E5'], 96)

# ═══ 十六、灯海与片名 156–176 ═══
cb.note(156, 3.8, 'D2', 110); vc.note(156, 3.8, 'D3', 106); t2.chord(156, 3.85, ['D4', 'A4', 'D5'], 116); ch.chord(156, 3.85, ['D4', 'A4', 'D5'], 108); hn.line(156, 'D4:.75 D4:.25 A4:2.85', 108); tp.line(158, 'A4:1.85', 104); [tk.note(b, 1, 'D2', v) for b, v in ((156, 112), (157, 74), (158, 92), (159, 100), (159.5, 112))]; roll(157, 159.85, 'D2', 26, 122); snr(158, 159.85, 40, 122, 6); GT.note(156, 3.8, 'D2', False, .45); BS.note(156, 3.8, 'D1', .7)
t2.dyn((155.9, 30), (159.8, 122), (159.9, 1), (160, 112))
prog = seq(160, 'Dm', 164, 'F', 168, 'Gm', 170, 'A', 172, 'D', 175.8, ''); end = 'G5:.75 A5:.25 Bb5:1 C#6:1 E6:1 D6:3.7'
mel(160, [B[4], B[5]], FULL, 124); [q.line(168, end, 122, oct=o) for q, o in ((hn, -1), (tp, -1), (v1, 0), (v2, -1), (ch, -1))]; LD.line(160, B[4] + ' ' + B[5] + ' ' + end, .85); CP.line(160, B[4] + ' ' + B[5] + ' ' + end, 'p', .55); bed(prog, [(tb, 'D3', 3), (va, 'D4', 2), (t2, 'E4', 4), (ch, 'D4', 3)], 116); low(prog, 120)
rf(160, R1); rf(164, R1, 3, maj=True); rf(168, GAL.rsplit(' ', 6)[0], 5); rf(170, GAL.rsplit(' ', 6)[0], 7); pw(seq(172, 'D5', 175.8, '')); DR.pat(160, 171, DBL); DR.fill(171, 172, .8, 1); [boom(b, 127) for b in (160, 164, 168, 172)]; boom(161, 90, False); snr(160, 172, 62, 106); [(ost(o1, a, e, c, 'D3', 3, (0, 0, 2, 1), 4, 108), ost(o2, a, e, c, 'A3', 3, (0, 1, 2, 1), 4, 108), ost(o3, a, e, c, 'D5', 4, (0, 1, 2, 3, 2, 1), 4, 108)) for (a, c), (e, _) in zip(prog[:-1], prog[1:-1])]; gl.line(172, 'D6:.5 F#6:.5 A6:.5 D7:2', 84)

# ───── 乐团力度 ─────
for q in BIG:
    if q in (ch,): continue
    q.dyn((11.95, 122), (47.9, 118), (59.9, 126), (60.1, 70), (62.7, 118), (79.9, 122), (83.9, 122), (95.9, 116), (99.9, 124), (116.9, 127), (117.1, 127), (119.6, 100), (119.75, 1), (120.9, 1), (121.2, 34), (124, 56), (131, 58), (132.2, 78), (139.7, 108), (139.92, 1), (141.4, 1), (142, 26), (148, 50), (152, 72), (155.4, 116), (155.52, 1), (155.95, 60), (159.8, 122), (160, 127), (171.9, 127), (173, 120), (175.2, 86), (175.9, 20))
ch.dyn((11.9, 122), (47.9, 118), (68, 120), (79.9, 118), (99.9, 110), (100, 124), (117, 127), (119.6, 104), (119.75, 1), (151.9, 4), (155.4, 118), (155.52, 1), (155.95, 40), (159.85, 124), (172, 127), (175.2, 80), (175.9, 10))
