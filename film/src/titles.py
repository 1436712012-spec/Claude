"""字幕、数据与片名。字也是灯：每个字被点亮时先过曝、再闪一下、再稳住。
坐标一律按 1920×804 写，k 为输出倍率（4K 原生排版 k=2）。用法：vpy titles.py 输出.png 秒 …（底图取 cache/final，没有就用黑底）"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'engine')]
import json, functools, numpy as np, cv2; from PIL import Image, ImageDraw, ImageFont
F = '/usr/share/fonts/opentype/noto/'; SC = 2; FONT = dict(heavy='NotoSerifCJK-Black.ttc', bold='NotoSerifCJK-Bold.ttc', semi='NotoSerifCJK-SemiBold.ttc', med='NotoSerifCJK-Medium.ttc', reg='NotoSerifCJK-Regular.ttc', light='NotoSerifCJK-Light.ttc', thin='NotoSerifCJK-ExtraLight.ttc', sans='NotoSansCJK-Regular.ttc')
WARM, AMB, COOL = np.array([1., .965, .905], np.float32), np.array([1., .66, .28], np.float32), np.array([.80, .90, 1.], np.float32); W0, H0 = 1920, 804; XL, YB = 104, 712
ss = lambda a, b, x: float(np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1)))
@functools.lru_cache(None)
def face(f, px): return ImageFont.truetype(F + FONT[f], px, index=SC)
@functools.lru_cache(4096)
def glyph(ch, f, px):
    """单字蒙版与各级模糊；原点在基线左端"""
    o = face(f, px); x0, y0, x1, y1 = o.getbbox(ch, anchor='ls'); p = int(px * .9) + 6; w, h = max(x1 - x0, 1) + 2 * p, max(y1 - y0, 1) + 2 * p; im = Image.new('L', (w, h)); ImageDraw.Draw(im).text((p - x0, p - y0), ch, 255, o, anchor='ls'); m = np.asarray(im, np.float32) / 255
    b = lambda s: cv2.GaussianBlur(m, (0, 0), max(s, .3)); return m, .62 * b(px * .055) + .55 * b(px * .22), b(px * .30), x0 - p, y0 - p, o.getlength(ch)
def width(s, f, px, tr): return sum(face(f, px).getlength(c) for c in s) + tr * (len(s) - 1)
def _roi(img, x, y, m):
    H, W = img.shape[:2]; x, y = int(round(x)), int(round(y)); x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + m.shape[1], W), min(y + m.shape[0], H); return (None, None) if x0 >= x1 or y0 >= y1 else ((slice(y0, y1), slice(x0, x1)), (slice(y0 - y, y1 - y), slice(x0 - x, x1 - x)))
def lampcurve(a):
    """点灯：过冲 → 一次掉电 → 稳住"""
    return 0. if a <= 0 else float(np.interp(a, [0, .035, .085, .125, .20, .34, .6], [0, 1.15, .25, .55, 1.10, .94, 1.]))
def put(img, chars, sh=.55):
    """chars: [(字, 字体, 像素, x, y基线, 不透明度, 热度0-1, 颜色)]；先铺暗底，再落字，再加光"""
    for ch, f, px, x, y, a, heat, col in chars:
        if a > .003 and sh > 0: m, g, s, ox, oy, _ = glyph(ch, f, px); r, q = _roi(img, x + ox, y + oy, m); r and img.__setitem__(r, img[r] * (1 - np.clip(s[q][..., None] * 1.7, 0, 1) * sh * min(a, 1)))
    for ch, f, px, x, y, a, heat, col in chars:
        if a <= .003: continue
        m, g, s, ox, oy, _ = glyph(ch, f, px); r, q = _roi(img, x + ox, y + oy, m)
        if r is None: continue
        c = col * (1 - heat) + np.minimum(AMB * 1.25, 1) * heat; mm = (m[q] * min(a, 1))[..., None]; z = img[r]; z = z * (1 - mm) + c * mm; gg = np.clip(g[q][..., None] * (AMB * .55 + col * .45) * a * (.20 + 1.15 * heat), 0, 1); img[r] = 1 - (1 - z) * (1 - gg)
def line(img, x0, y0, x1, y1, a, col=WARM, w=1.):
    """细线（亚像素抗锯齿）"""
    if a <= .003: return
    p = 4; ax, ay = int(min(x0, x1)) - p, int(min(y0, y1)) - p; m = np.zeros((int(abs(y1 - y0)) + 2 * p + 2, int(abs(x1 - x0)) + 2 * p + 2), np.uint8); cv2.line(m, (int((x0 - ax) * 16), int((y0 - ay) * 16)), (int((x1 - ax) * 16), int((y1 - ay) * 16)), 255, max(1, int(round(w))), cv2.LINE_AA, 4); r, q = _roi(img, ax, ay, m); r and img.__setitem__(r, img[r] * (1 - (m[q][..., None] / 255. * a)) + col * (m[q][..., None] / 255. * a))
def arc(img, cx, cy, R, u, a, col=WARM, w=1.):
    if a <= .003 or u <= 0: return
    p = int(R) + 5; m = np.zeros((2 * p, 2 * p), np.uint8); th = -np.pi / 4 + np.linspace(0, 2 * np.pi * u, 90); pts = np.stack([p + R * np.cos(th), p + R * np.sin(th)], -1); cv2.polylines(m, [np.round(pts * 16).astype(np.int32)], False, 255, max(1, int(round(w))), cv2.LINE_AA, 4); r, q = _roi(img, cx - p, cy - p, m); r and img.__setitem__(r, img[r] * (1 - (m[q][..., None] / 255. * a)) + col * (m[q][..., None] / 255. * a))
class T:
    """排一行字：anchor l/c/r；each=逐字点亮的时刻表，缺省则在 sp 秒内从左到右扫过"""
    def __init__(s, txt, f, size, x, y, t0, t1, tr=0., anchor='l', sp=.0, each=None, col=WARM, a=1., mode='sub', out=.30, hard=False, sh=.55, vert=False, pitch=1.18):
        s.__dict__.update({k: v for k, v in locals().items() if k != 's'})
    def draw(s, img, t, k, mul=1.):
        if not (s.t0 <= t < s.t1): return
        px = int(round(s.size * k)); w = width(s.txt, s.f, px, s.tr * k); x = s.x * k - (0 if s.anchor == 'l' else w / 2 if s.anchor == 'c' else w); y = s.y * k; n = max(len(s.txt) - 1, 1); fo = 1. if s.hard else 1 - ss(s.t1 - s.out, s.t1, t); L = []
        for i, c in enumerate(s.txt):
            ti = s.each[i] if s.each else s.t0 + s.sp * i / n; d = t - ti; adv = face(s.f, px).getlength(c)
            if d > 0 and c not in ' 　':
                if s.mode == 'lamp': al, ht = lampcurve(d), float(np.exp(-d / .32))
                else: al, ht = ss(0, .20, d), .55 * float(np.exp(-d / .20))
                L.append((c, s.f, px, x + (0 if not s.vert else (px - adv) / 2), y, al * fo * s.a * mul, min(ht, 1.), s.col))
            if s.vert: y += px * s.pitch
            else: x += adv + s.tr * k
        put(img, L, s.sh)
# ================================================================== 内容
def sub(zh, en, t0, dur, hold=.75, big=False, **kw):
    """双语字幕：中文随旁白逐字点亮，英文跟在后面"""
    a, b = t0 - .06, kw.pop('end', None) or t0 + dur + hold; S, E = (64, 19) if big else (37, 17.5); S *= kw.pop('scale', 1.); x, y = kw.pop('x', W0 / 2), kw.pop('y', 690 if big else 706); an = kw.pop('anchor', 'c'); shd = kw.pop('shade', .72); return [T(zh, 'bold' if big else 'semi', S, x, y, a, b, tr=S * (.34 if big else .10), anchor=an, sp=dur * .62, sh=shd, **kw), T(en, 'reg', E, x + (2 if an == 'l' else 0), y + (40 if big else 32) * (1.12 if an == 'l' else 1), a + .12, b, tr=(3.2 if big else .9), anchor=an, sp=dur * .55, a=.80, sh=shd, **{k: v for k, v in kw.items() if k != 'mode'})]
D = dict(v01=1.52, v02=3.01, v03=3.08, v04=3.97, v05=2.75, v06=2.78, v07=1.98, v08=2.17, v09=3.41, v10=4.59, v11=1.67, v12=2.14, v13=1.51, v14=4.03, v15=1.64, m1=1.13, m2=1.23, m3=1.20, m4=1.46, r1=5.06, e1=1.01, e2=1.99, e3=1.74)
VO = dict(v01=2.6, v02=5.2, v03=9.2, v04=14.2, v05=20.0, v06=29.8, v07=34.2, v08=47.2, v09=51.5, v10=58.8, v11=65.8, v12=69.0, v13=74.5, v14=79.0, v15=85.8, m1=105.3, m2=109.2, m3=113.2, m4=117.3, r1=151.8, e1=158.3, e2=159.8, e3=162.6)
ITEMS = [q for v, zh, en, kw in (
    ('v01', '这是太阳', 'This is the Sun.', {}), ('v02', '从天津四望去　肉眼看不见它', 'From Deneb, you cannot see it with the naked eye.', {}), ('v03', '这束光　在路上走了两千年', 'Its light has been travelling for two thousand years.', dict(end=12.9)),
    ('v04', '它启程那夜　地球上最亮的　是乌巢的一把火', 'On the night it left, the brightest thing on Earth was a granary, burning.', {}), ('v05', '它不知道　后来有过我们', 'That light has no idea we were ever born.', dict(end=23.45)),
    ('v06', '六艘方舟　一百五十万人', 'Six arks. One and a half million people.', {}), ('v07', '每一艘　都以花为名', 'Each ship, named for a flower.', {}), ('v08', '五朵花　再没有回音', 'Five of them never answered.', dict(end=49.9)),
    ('v09', '秋菊号坠落的地方　不认识人类', 'The Chrysanthemum came down on a world that did not know us.', {}), ('v10', '第一个冬天　我们熄了所有的灯　把电留给孩子', 'That first winter, we put out every light, and saved the power for the children.', dict(end=64.4, x=W0 / 2 - 78)),
    ('v11', '只留了一盏', 'Every light but one.', dict(anchor='l', x=XL, y=392, scale=1.35)), ('v12', '怕有人　还在找我们', 'In case someone was still looking.', dict(anchor='l', x=XL, y=392, scale=1.35)), ('v13', '没有人来', 'No one came.', dict(end=77.0, x=1066, y=560)), ('v14', '故乡的灯火　还要再走两千年　才照得到这里', 'The lights of home need another two thousand years to reach this sky.', {}),
    ('v15', '我们不等了', 'We stopped waiting.', dict(big=True, end=88.9, mode='lamp')), ('m1', '一盏灯', 'One lamp.', dict(big=True, end=107., hard=True, mode='lamp')), ('m2', '一座城', 'One city.', dict(big=True, end=111., hard=True, mode='lamp')), ('m3', '一支舰队', 'One fleet.', dict(big=True, end=114.95, mode='lamp')), ('m4', '一个人类', 'One mankind.', dict(big=True, end=120., hard=True, mode='lamp', x=1552, y=420, scale=1.12)),
    ('r1', '不明舰队　这里是地球联合国　请回答', 'Unidentified vessels, this is the United Nations of Earth. Please respond.', dict(col=COOL, end=157.4)), ('e1', '地球', 'Earth.', dict(end=159.6)), ('e2', '等你看见这片灯火的时候——', 'By the time you see our light,', dict(end=162.45)), ('e3', '我们　已经到了', 'we will already be here.', dict(big=True, end=165., hard=True, mode='lamp', shade=1.))) for q in sub(zh, en, VO[v], D[v], **kw)]
def cap(a, zh, en, t0, t1): return [T(a, 'light', 50, XL, YB - 8, t0, t1, tr=2, sp=.35), T(zh, 'med', 21, XL + 2, YB + 25, t0 + .30, t1, tr=3.2, sp=.4, a=.92), T(en, 'sans', 13.5, XL + 2, YB + 49, t0 + .45, t1, tr=2.4, sp=.5, a=.66)]
ITEMS += cap('天津四', '距故乡两千光年', '2,000 LIGHT-YEARS FROM HOME', 50.7, 55.6)
# 七个字 = 旗舰七个喷口；第八声不是喷口，是整支舰队
PX, PY, PS = 1716, 128, 80; ITEMS += [T('待到秋来九月八', 'heavy', PS, PX, PY, 123.9, 130.2, vert=True, pitch=1.19, mode='lamp', sh=.80, out=.35, each=[120 + x for x in (3.98, 4.25, 4.50, 4.75, 5.00, 5.25, 5.55)]), T('Come the eighth of the ninth month, in autumn', 'reg', 15, 1700, 768, 126.3, 130.2, tr=.6, anchor='r', sp=.8, a=0.)]
BL = 356; ITEMS += [T('我花开后', 'heavy', 118, BL, 446, 134.9, 141.97, tr=74, mode='lamp', hard=True, sh=.92, each=[135.0, 136.2, 138.0, 138.6]), T('When my flower has bloomed,', 'reg', 23, BL + 6, 506, 138.9, 141.97, tr=2.2, hard=True, sp=.7, a=.88, sh=.8)]
ITEMS += [T('人类', 'heavy', 104, W0 / 2 - 246, 420, 146.2, 150.95, tr=30, mode='lamp', out=.45, sh=0), T('联邦', 'heavy', 104, W0 / 2 + 15, 420, 147.0, 150.95, tr=30, mode='lamp', out=.45, sh=0), T('COMMONWEALTH OF MAN', 'med', 23.5, W0 / 2, 474, 148.2, 150.95, tr=7.4, anchor='c', sp=.35, out=.45, a=.92, sh=0), T('现役征召  ·  2200.09.08', 'med', 20, W0 / 2, 534, 148.8, 150.95, tr=3.4, anchor='c', sp=.35, out=.45, a=.80, sh=0, col=np.array([1., .80, .50], np.float32))]
ITEMS += [T('〔地球联合国 · 明语呼叫〕', 'sans', 15, W0 / 2, 645, 151.55, 157.3, tr=2, anchor='c', a=.62, sp=.2, col=COOL), T('献给每一盏　还亮着的灯', 'med', 30, W0 / 2, 474, 167.0, 171.6, tr=7, anchor='c', sp=.9, out=.8, sh=0), T('诗　黄巢《不第后赋菊》　　画面、配乐与旁白由 AI 协作生成', 'reg', 18.5, W0 / 2, 596, 167.9, 171.6, tr=1.6, anchor='c', sp=.3, out=.8, a=.72, sh=0),
          T('非官方同人作品，与 Paradox Interactive 无隶属或背书关系　　Unofficial fan film. Stellaris © Paradox Interactive AB.', 'reg', 16, W0 / 2, 630, 167.9, 171.6, tr=.6, anchor='c', sp=.3, out=.8, a=.55, sh=0), T('AI 协作生成影像　AI-ASSISTED', 'sans', 13, W0 - 96, 756, .5, 3.6, tr=1.2, anchor='r', a=.42, sp=.2, sh=0)]
# ================================================================== 看得懂版（finish.py --clear）：画面与声音不动，只补说明字
CLEAR = False; ASH = np.array([.80, .80, .84], np.float32)
def note(zh, en, t0, t1, sh=.80): return [T(zh, 'semi', 28, XL + 1, YB + 32, t0, t1, tr=2.6, sp=.45, a=.97, sh=sh), T(en, 'sans', 14.5, XL + 2, YB + 59, t0 + .15, t1, tr=2, sp=.5, a=.72, sh=sh)]
def cap2(a, zh, en, t0, t1, sh=.80): return [T(a, 'light', 50, XL, YB - 8, t0, t1, tr=2, sp=.35, sh=sh)] + note(zh, en, t0 + .3, t1, sh)
CLEAR_ITEMS = [*cap2('天津四', '两千光年外的另一颗恒星，我们从这里回望', 'DENEB, A STAR 2,000 LIGHT-YEARS FROM HOME', 5.2, 12.7),
    *note('人类派出六艘移民船，去找新的家', 'SIX COLONY SHIPS LEAVE EARTH', 29.5, 36.4),
    *cap2('虫洞', '六艘船在这里失散', 'AN UNSTABLE WORMHOLE SCATTERS THE SHIPS', 38.0, 43.7), *cap2('第一个冬天', '没能熬过去的人，睡在这里', 'THOSE WHO DID NOT SURVIVE THE FIRST WINTER', 72.7, 77.7, .92),
    T('人类联邦舰队　秋菊号的后人', 'semi', 28, W0 / 2, 646, 158.15, 162.42, tr=2, anchor='c', a=.88, sp=.35, col=np.array([1., .84, .58], np.float32), sh=.8)]
def ship_label(img, t, k):
    """坠毁的秋菊号：沿用方舟名册的引线与编号，告诉观众这就是刚才那艘 05"""
    d = t - 51.0; a = ss(0, .15, d) * (1 - ss(57.2, 57.7, t)); x = 1150 - 2.4 * d; y0, y1 = 372, 372 - 118 * ss(0, .3, d); line(img, x * k, y0 * k, x * k, y1 * k, a * .85, w=1.2 * k)
    for s in (T('05', 'light', 34, x + 14, 282, 51.15, 99, a=a, sh=.7), T('秋菊号', 'semi', 29, x + 66, 282, 51.2, 99, tr=4, sp=.2, a=a, sh=.7), T('六艘船里，唯一的幸存者', 'semi', 27, x + 15, 321, 51.5, 99, tr=2.4, sp=.5, a=a * .95, sh=.7), T('CHRYSANTHEMUM · THE ONLY SURVIVOR', 'sans', 14, x + 16, 347, 51.7, 99, tr=1.8, sp=.5, a=a * .72, sh=.7)): s.draw(img, t, k)
@functools.lru_cache(None)
def _cl(): import s24_path as P, s24_galaxy as G, s25_coda as C; return 134 + np.sort(G.BORN), 134 + np.sort(P.KILL) + .17, 151 + np.sort(C.BT)
def tally(t):
    """花与战舰的计数，时刻取自画面模块：(标题, 英文, 注, 数, 亮度, 热度)"""
    if 134 <= t < 141.97: b, d, _ = _cl(); n = 1 + int((b <= t).sum() - (d <= t).sum()); q = d[d <= t]; return '还开着的花', 'FLOWERS STILL OPEN', '每一朵花，是一个星际国家' if n > 1 else '只剩我们这一朵', n, ss(134.1, 134.5, t), .8 * float(np.exp(-(t - q[-1]) / .14)) if len(q) else 0.
    if 160.9 <= t < 165: c = _cl()[2]; n = int((c <= t).sum()); return '跃迁抵达的战舰', 'WARSHIPS ARRIVING', '', n, 1., .8 * float(np.exp(-(t - c[max(n, 1) - 1]) / .14))
KX, KY, KS = W0 / 2, 412, 104
def last3(img, t, k):
    """黑场里把藏起来的后半句说出来：三个字逐个亮起，再像百花一样逐个熄灭"""
    g = KS * 1.62; L = [(c, 'heavy', int(round(KS * k)), (KX + (i - 1) * g - KS / 2) * k, KY * k, lampcurve(t - a) * (1 - ss(b, b + .10, t)), float(max(np.exp(-max(t - a, 0) / .30), ss(b - .10, b, t) * .9)), ASH) for i, (c, a, b) in enumerate((('百', 142.20, 143.98), ('花', 142.46, 144.12), ('杀', 142.72, 144.26)))]; put(img, L, 0)
    for s in (T('我的花一开，别的花都谢了', 'semi', 30, KX, KY + 74, 142.75, 144.42, tr=4, anchor='c', sp=.25, out=.14, a=.90, sh=0), T('every other flower dies.', 'reg', 21, KX, KY + 110, 142.85, 144.42, tr=1.6, anchor='c', sp=.25, out=.14, a=.72, sh=0)): s.draw(img, t, k)
NOTE = '数据区：随画面跳动的数字'
def number(img, s, f, size, x, y, k, a, col=WARM, heat=0., tr=1.):
    px = int(round(size * k)); cell = max(face(f, px).getlength(c) for c in '0123456789'); L = []; x = x * k
    for c in s: w = cell if c.isdigit() else face(f, px).getlength(c); L.append((c, f, px, x + (w - face(f, px).getlength(c)) / 2, y * k, a, heat, col)); x += w + tr * k
    put(img, L); return x / k
def year(t):
    """公元 200 → 2099：先一年一年地走，再一百年一百年地跳"""
    if t < 23.6: return 200
    u = np.clip((t - 23.6) / 5.2, 0, 1); return int(round(200 + 1899 * (.06 * u + .94 * u ** 2.3)))
@functools.lru_cache(None)
def _lm():
    import s06_lamps, s07_snow, s09_lamp; tm = json.load(open(os.path.join(HERE, 'audio', 'timing.json'))); s12, s13 = np.array(tm['s12l']), np.array(tm['s13l']); return s06_lamps.lamps, s07_snow.lamps, s09_lamp.flame, lambda t: float(np.interp(t, np.arange(len(s12)) * .05, s12)), lambda t: float(10 ** np.interp(t, np.arange(len(s13)) * .1, np.log10(s13)))
def counter(t):
    """返回 (亮着的灯, 亮度, 热度)"""
    a, b, fl, c, d = _lm()
    if 44.35 <= t < 50: n = a(t - 44); last = max([x for x in (44.95, 45.55, 46.15, 46.75, 48.55) if x <= t], default=0); return n, ss(44.35, 44.7, t), float(np.exp(-(t - last) / .12)) * .8
    if 58.35 <= t < 65: return b(t - 58), ss(58.35, 58.7, t), 0.
    if 65 <= t < 72.5: return 1, float(np.clip(fl(t - 65), .12, 1)) * (1 - ss(71.9, 72.4, t)), 0.
    if 90 <= t < 95: return int(round(c(t - 90))), 1., .7 * float(max(np.exp(-(t - q) / .30) for q in (90, 91, 92.5, 93, 94) if t >= q))
    if 95 <= t < 105: h = max([np.exp(-(t - q) / .30) for q in (95.55, 96.73, 98.72, 100.54, 102.49) if t >= q], default=0); return int(round(d(t - 95), -8 + 7)) if d(t - 95) > 1e8 else int(d(t - 95)), 1., .75 * float(h)
def ark_labels(img, t, k):
    """六艘方舟：前四艘名册已佚，05 / 06 有名字。引线从各船灯环外沿伸出"""
    import s04_arks as A; from core import Cam; u = t - 29; p, l = A.cam_pose(u); cam = Cam(p, l, fov=A.FOV)
    for i, (j, zh, en) in enumerate(((5, '名册已佚', 'RECORD LOST'), (2, '名册已佚', 'RECORD LOST'), (4, '名册已佚', 'RECORD LOST'), (3, '名册已佚', 'RECORD LOST'), (0, '秋菊', 'CHRYSANTHEMUM'), (1, '风信子', 'HYACINTH'))):
        a0 = 30.2 + .32 * i; d = t - a0
        if d <= 0: continue
        q, z = cam.project(np.array([A.ark_pose(j, u)[0]])); x, y = (float(v) for v in q[0]); z = float(np.ravel(z)[0]); R = 6650. / z; main = i >= 4; a = (1. if main else .62) * ss(0, .15, d) * (1 - ss(36.1, 36.6, t)); g = ss(0, .22, d)
        if j == 0: x -= 236; ya, yb = y + 104, y + 104 + 66 * g; ty = yb - 16
        else: ya, yb = y - R - 6, y - R - 6 - (44 if main else 34) * g; ty = yb + 8
        S, Z, E = (25, 22, 12) if main else (20, 15.5, 10.5); x = min(x, 1806); line(img, x * k, ya * k, x * k, yb * k, a * .8, w=1.1 * k)
        if j == 3: T(zh, 'reg', Z, x - 10, ty, a0 + .05, 99, tr=3, sp=.15, a=a, anchor='r').draw(img, t, k); T(en, 'sans', E, x - 10, ty + 16, a0 + .1, 99, tr=1.6, sp=.2, a=a * .75, anchor='r').draw(img, t, k); T(f'{i + 1:02d}', 'light', S, x - 98, ty, a0, 99, a=a, anchor='r').draw(img, t, k); continue
        T(f'{i + 1:02d}', 'light', S, x + 10, ty, a0, 99, a=a).draw(img, t, k); ox = 48 if main else 40; T(zh, 'semi' if main else 'reg', Z, x + ox, ty, a0 + .05, 99, tr=3, sp=.15, a=a).draw(img, t, k); T(en, 'sans', E, x + ox + 1, ty + (18 if main else 16), a0 + .1, 99, tr=1.6, sp=.2, a=a * .75).draw(img, t, k)
def overlay(img8, t, k=1.):
    """img8: 输出尺寸的 8bit RGB → 加字后的 8bit"""
    act = [s for s in ITEMS + (CLEAR_ITEMS if CLEAR else []) if s.t0 <= t < s.t1]; c = counter(t); tl = tally(t) if CLEAR else None; k3 = CLEAR and 142.1 <= t < 144.45; sl = CLEAR and 51 <= t < 57.8; yr = 13.9 <= t < (36.5 if CLEAR else 29); sun = 6.0 <= t < 12.9; ark = 30.2 <= t < 36.6; dash = 139.8 <= t < 141.97; lamp = 166.3 <= t < 172
    if not (act or c or yr or sun or ark or dash or lamp or tl or k3 or sl): return img8
    img = img8.astype(np.float32) / 255
    if 134.9 <= t < 141.97: yy = (np.arange(img.shape[0]) / k - 430) / 190; img *= (1 - .62 * ss(134.9, 137.2, t) * np.exp(-yy ** 2 / 2))[:, None, None].astype(np.float32)
    if sun:
        a = (1 - ss(12.4, 12.85, t)) * .85; g = ss(6.0, 6.9, t); cx, cy, R = W0 / 2, H0 / 2, 19; arc(img, cx * k, cy * k, R * k, g, a, w=1.2 * k); e = ss(6.7, 7.2, t); c0 = R * .7071; line(img, (cx + c0) * k, (cy - c0) * k, (cx + c0 + 46 * e) * k, (cy - c0 - 46 * e) * k, a * (e > 0), w=1.2 * k); line(img, (cx + c0 + 46) * k, (cy - c0 - 46) * k, (cx + c0 + 46 + 40 * ss(7.1, 7.4, t)) * k, (cy - c0 - 46) * k, a * (t > 7.1), w=1.2 * k)
        for s in (T('太阳', 'semi', 23, cx + c0 + 98, cy - c0 - 44, 7.3, 12.9, tr=4, sp=.15, a=.95, out=.45), T('SOL　视星等 +13.8', 'sans', 13.5, cx + c0 + 99, cy - c0 - 22, 7.45, 12.9, tr=1.4, sp=.4, a=.68, out=.45)): s.draw(img, t, k)
    if yr:
        a = ss(13.9, 14.4, t) * (1 - ss(36.0, 36.4, t)); T('公元', 'med', 21, XL, YB - 8, 13.9, 99, a=a, tr=3, sp=0).draw(img, t, k); number(img, str(year(t)), 'light', 58, XL + 58, YB - 8, k, a, heat=.35 * ss(24, 28.9, t) * (1 - ss(29, 30, t))); b = 1 - ss(23.3, 23.7, t); [s.draw(img, t, k, b) for s in (T('中国 · 乌巢', 'med', 21, XL + 1, YB + 25, 14.2, 99, tr=3.2, sp=.4, a=.92), T('A.D. 200　WUCHAO, CHINA', 'sans', 13.5, XL + 2, YB + 49, 14.4, 99, tr=2.4, sp=.4, a=.66))]
    if ark: ark_labels(img, t, k)
    if sl: ship_label(img, t, k)
    if k3: last3(img, t, k)
    if tl:
        zh, en, nt, n, a, h = tl; T(zh, 'semi', 24, XL + 1, YB - 60, 0, 999, tr=4, a=.92 * a, sp=0, sh=.8).draw(img, 99., k); T(en, 'sans', 13, XL + 24 + 28 * len(zh), YB - 61, 0, 999, tr=2, a=.62 * a, sp=0, sh=.8).draw(img, 99., k); number(img, f'{n:,}', 'light', 58, XL - 3, YB, k, a, heat=min(h, 1.)); nt and T(nt, 'semi', 27, XL + 1, YB + 42, 0, 999, tr=2.6, a=.95 * a, sp=0, sh=.8).draw(img, 99., k)
    if c:
        n, a, h = c; T('亮着的灯', 'med', 19, XL + 1, YB - 62, 0, 999, tr=4, a=.90 * a, sp=0).draw(img, 99., k); T('LAMPS STILL LIT' if t < 90 else 'LAMPS LIT', 'sans', 12, XL + 118, YB - 63, 0, 999, tr=2, a=.60 * a, sp=0).draw(img, 99., k); number(img, f'{n:,}', 'light', 58, XL - 3, YB, k, a, heat=min(h, 1.))
    for s in act: s.draw(img, t, k)
    if dash:                                                                  # 破折号一直往前长，长到一半，黑场
        x0 = BL + 4 * 118 + 3 * 74 + 44; x1 = x0 + (W0 + 40 - x0) * ((t - 139.8) / 2.6) ** 1.15; y = 446 - 43; q = np.zeros(img.shape[:2], np.float32); cv2.rectangle(q, (int(x0 * k), int((y - 3.6) * k)), (int(x1 * k), int((y + 3.6) * k)), 1., -1); r = (slice(int((y - 80) * k), int((y + 80) * k)), slice(int((x0 - 80) * k), min(int((x1 + 80) * k), img.shape[1]))); q = q[r]; s = cv2.GaussianBlur(q, (0, 0), 26 * k); img[r] *= 1 - np.clip(s * 4.2, 0, .82)[..., None]; img[r] = img[r] * (1 - q[..., None]) + WARM * q[..., None]; g = cv2.GaussianBlur(q, (0, 0), 7 * k)[..., None] * AMB * .6; img[r] = 1 - (1 - img[r]) * (1 - np.clip(g, 0, 1))
        hx = int(x1 * k); hy = int(y * k); R = int(70 * k); yy, xx = np.mgrid[hy - R:hy + R, max(hx - R, 0):min(hx + R, img.shape[1])]; d2 = ((xx - hx) ** 2 + (yy - hy) ** 2) / k ** 2; g = (np.exp(-d2 / 30.) + .5 * np.exp(-d2 / 420.))[..., None] * np.array([1., .86, .6], np.float32); xx.size and img.__setitem__((slice(hy - R, hy + R), slice(max(hx - R, 0), min(hx + R, img.shape[1]))), 1 - (1 - img[hy - R:hy + R, max(hx - R, 0):min(hx + R, img.shape[1])]) * (1 - np.clip(g, 0, 1)))
    if lamp:                                                                  # 最后一盏
        a = lampcurve(t - 166.3) * (1 - ss(171.2, 171.7, t)); cx, cy = W0 / 2 * k, 372 * k; R = int(210 * k); yy, xx = np.mgrid[int(cy) - R:int(cy) + R, int(cx) - R:int(cx) + R]; d = np.hypot(xx - cx, yy - cy) / k; g = np.exp(-(d / 2.6) ** 2) * 1.6 + .34 * np.exp(-d / 9.) + .10 * np.exp(-d / 38.) * (1 - ss(150, 210, 0)); g = (g * np.clip((210 - d) / 90, 0, 1))[..., None] * a; r = (slice(int(cy) - R, int(cy) + R), slice(int(cx) - R, int(cx) + R)); img[r] = 1 - (1 - img[r]) * (1 - np.clip(g * np.array([1., .74, .40]), 0, 1))
    return (np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)
def base(t, bg=None):
    import cut; f = int(round(t * 24)); s = [s for s in cut.SHOT.values() if s.t0 <= t < s.t1]; p = bg or (f"{HERE}/../cache/final/{s[0].name}/{f:05d}.png" if s else ''); im = cv2.imread(p) if p and os.path.exists(p) else None; return np.zeros((H0, W0, 3), np.uint8) if im is None else im[..., ::-1].copy()
if __name__ == '__main__':
    k = float(os.environ.get('K', 1))
    for a in sys.argv[2:]:
        t, _, bg = a.partition('@'); im = base(float(t), bg or None); im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC) if k != 1 else im; o = overlay(im, float(t), k); cv2.imwrite(f'{sys.argv[1]}/t_{t}.png', o[..., ::-1])
