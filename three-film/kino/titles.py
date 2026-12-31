"""Everything the film says in writing: questions, the three seconds, step labels, stamps, the recap, the count at the door, the answer sheet.

All times are seconds of film. write() exposes light onto the negative; caption() sets the narration in the lower matte.
"""
import functools
import numpy as np
from PIL import Image, ImageDraw
from . import engine, film
from .cues import CUE, COUNT, STAMP, FREEZES, RECAP, RECAP_END, KNOCKS, RUNG, LAND, ROW, SHUT, SPOKEN, at, ph, story
from .ink import *

LIGHT, X0 = (N + 'NotoSansCJK-Light.ttc', 2), 148


# ------------------------------------------------------------------ the three seconds
def lockup(p, unit, a, lit=(1, 1, 1), flare=0., wipe=(1, 1, 1), col=WHITE, boxes=0, word='', hit=9.):
    """The mark is the character 三: add 秒 and it is a clock, add 天 and it is a chapter. hit: seconds since the answer was stamped."""
    if a <= .002: return
    mark(p, lit, col, a, flare, wipe=wipe); x = X0
    if unit is not None: x = 320 + p.text(unit, 320, MARK[1] + 26, LIGHT, 74, col, a, track=2)
    boxed(p, x + 44, boxes, word, a, hit)


def boxed(p, x, n, word, a, hit, y=MARK[1]):
    for i in range(n):
        X = x + i * 82; b = .55 if hit < 0 else 1.; j = max(0., hit - i * .05); p.frame(X, y - 34, 68, 68, 2.2, AMBER if hit >= 0 else WHITE, a * b)
        if hit < i * .05 or not word: continue
        k = np.exp(-j / .055); z = int(round(54 * (1 + .75 * k))); c = AMBER * (1 + 2.2 * np.exp(-j / .12)); g, q, bl, w = glyphs(word[i], SERIF, z); p.lay(g, X + 34 - w / 2 - q, y + z * .375 - bl, c, a * min(1., j / .03 + .4))


# (first film second, last, unit) and what gets stamped into its boxes
CARDS = [(at('s04a', .35), at('s04a', 3.7), '秒', 2), (at('lift', .25), at('lift', 3.45), '分钟', 2), (at('facade', .3), at('facade', 4.3), '小时', 2), (at('drop', .25), at('drop', 3.15), '天', 2), (at('aisles', .9), at('aisles', 4.8), '周', 3), (at('roof', .8), at('roof', 4.9), '个月', 3)]
STAMPS = [('c1', '秒', '闭嘴', 2.4), ('c2', '分钟', '上锁', 2.3), ('c3', '小时', '关灯', 2.6), ('c4', '天', '存水', 2.2), ('cx', None, '冲水', 2.6), ('c5', '周', '别出门', 1.6), ('c6', '个月', '找到人', 3.4)]


def cards(p, t):
    for a, b, u, n in CARDS:
        if a <= t < b + .4: k = t - a; w = tuple(out(i * .09, i * .09 + .35, k) for i in range(3)); lockup(p, u, smooth(0, .1, k) * (1 - smooth(b, b + .35, t)), wipe=w, boxes=0); x = 320 + width(u, LIGHT, 74, 2) + 44; [boxed(p, x + i * 82, 1, '', smooth(.45 + .12 * i, .7 + .12 * i, k) * (1 - smooth(b, b + .35, t)), -1) for i in range(n)]
    for c, u, word, hold in STAMPS:
        s = STAMP[c]
        if s - .55 <= t < s + hold + .4:
            al = smooth(s - .5, s - .25, t) * (1 - smooth(s + hold, s + hold + .35, t))
            if u is None: p.text('附加题', X0, MARK[1] + 26, LIGHT, 70, WHITE, al, track=4); boxed(p, X0 + width('附加题', LIGHT, 70, 4) + 44, len(word), word, al, t - s)
            else: lockup(p, u, al, boxes=len(word), word=word, hit=t - s)


# ------------------------------------------------------------------ the questions
QUIZ = [dict(c='q1', no='第一题', ask=[(ph('d02'), '你，怎么办？')], opt=('跟着跑', '逆着跑', '都不对'), yes=2, end=at('flow', 1.05), first=.20),
        dict(c='q2', no='第二题', ask=[(ph('e02'), '电梯来了。'), (ph('e02', 1), '坐，还是不坐？')], opt=('坐', '不坐'), yes=1, end=at('lift', 11.6)),
        dict(c='q3', no='第三题', ask=[(ph('f02'), '这盏灯，'), (ph('f02', 1), '留，还是灭？')], opt=('留', '灭'), yes=1, end=at('facade', 11.6)),
        dict(c='q4', no='第四题', ask=[(ph('g02'), '水龙头里还有水。'), (ph('g02', 2), '第一件事，做什么？')], opt=('先喝个够', '全存起来', '省着用'), yes=1, end=at('drop', 11.75)),
        dict(c='qx', no='附加题', ask=[(ph('h01', 0) + .72, '被咬了，'), (ph('h01', 1), '怎么办？')], opt=('认命', '赶紧包起来', '拿水冲'), yes=2, end=at('bite', 6.95)),
        dict(c='q5', no='第五题', ask=[(ph('i04'), '最后一罐午餐肉。'), (ph('i04', 1), '拿，还是不拿？')], opt=('拿', '不拿'), yes=1, end=at('tin', .85)),
        dict(c='q6', no='第六题', ask=[(ph('j03'), '怎么让别人知道，'), (ph('j03', 2), '你还活着？')], opt=('大声喊', '一直亮着灯', '闪三下'), yes=2, end=at('answer', 7.0))]


@functools.lru_cache(None)
def _side(): u = (np.arange(W) + .5) / W; return (1 - .80 * (1 - np.clip((u - .10) / .46, 0, 1) ** 1.0 * 1.0) ** 1.4).astype('f4')[None, :, None]


def freeze(p, t):
    """While the question stands, colour drains, the left goes dark enough to read on - and every second there is less light."""
    q = max([smooth(a, a + .4, t) * (1 - smooth(a + h - .06, a + h + .10, t)) for a, h in FREEZES] + [.9 * smooth(at('tin'), at('tin', .01), t) * (1 - smooth(at('tin', .72), at('tin', .92), t)), .75 * smooth(ph('j03') + .2, ph('j03') + .9, t) * (1 - smooth(COUNT['q6'] + 3, COUNT['q6'] + 4.2, t))])
    if q <= 0: return
    T = min(COUNT.values(), key=lambda c: abs(c + 1.5 - t)); e = 1 - .24 * smooth(T + 1, T + 1.1, t) - .22 * smooth(T + 2, T + 2.1, t); e = e + (1 - e) * smooth(T + 3, T + 3.12, t); L = p.x @ np.array((.2126, .7152, .0722), 'f4'); p.x += (L[..., None] * np.array((.93, 1., 1.08), 'f4') - p.x) * (.42 * q); p.x *= (1 + (_side() - 1) * q) * (1 + (e - 1) * q)


def quiz(p, t):
    for z in QUIZ:
        T, a0, e = COUNT[z['c']], z['ask'][0][0] - .12, z['end']
        if not a0 - .05 <= t < e + .35: continue
        bye = 1 - smooth(e, e + .3, t); n = len(z['opt']); y = [586 - (n - 1 - i) * 70 for i in range(n)]; L = z['ask']; q0 = y[0] - 104 - (len(L) - 1) * 96
        ask = bye * (1 - (1. if z['c'] == 'q5' else .78) * smooth(T + 3.1, T + 3.45, t))
        p.text(z['no'], X0 + 2, q0 - 104, SANSB, 30, AMBER, smooth(a0, a0 + .2, t) * ask, track=9); p.bar(X0 + 2, X0 + 2 + 54 * out(a0 + .1, a0 + .5, t), q0 - 84, 2.4, AMBER, ask)
        for i, (s, line) in enumerate(L): p.text(line, X0 - 4, q0 + i * 96, SERIF, 78, WHITE, smooth(s - .06, s + .10, t) * ask, wipe=out(s - .08, s + .62, t), shade=.6)
        o0 = max(z['ask'][-1][0] + z.get('first', .35), T - 1.75); rv = t - (T + 3)
        for i, (op, Y) in enumerate(zip(z['opt'], y)):
            s = o0 + i * .16; al = smooth(s, s + .22, t) * bye; yes = i == z['yes']; dx = 18 * (1 - out(s, s + .35, t)); c = WHITE * .92; X = X0 + 22 + dx
            if rv >= 0: c = AMBER * (1 + 1.6 * np.exp(-rv / .18)) if yes else WHITE * .8; al *= 1 if yes else 1 - .62 * smooth(0, .3, rv)
            if al <= .002: continue
            if rv >= 0 and yes: k = out(0, .16, rv); p.dot((X, Y - 15), 24 * k, c, al); p.text('ABC'[i], X, Y - 5, SANSB, 27, (.004, .003, .002), al, align='c', shade=0)
            else: p.ring((X, Y - 15), 22, 2.2, c, al); p.text('ABC'[i], X, Y - 5, SANSB, 26, c, al, align='c', shade=0)
            w = p.text(op, X + 46, Y, SANSB if rv >= 0 and yes else SANS, 45, c, al, track=2)
            if rv >= 0 and yes: p.bar(X + 46, X + 46 + w * out(.04, .34, rv), Y + 16, 4., c, al)
            if rv >= 0 and not yes: p.bar(X + 40, X + 40 + (w + 12) * out(.02 + .06 * i, .30 + .06 * i, rv), Y - 16, 3., WHITE, bye * .75)
        if t > T - .55:                                                          # 三秒, 二秒, 一秒: the strokes themselves are the number
            k = t - T; lit = [1 - smooth(1 + i - .03, 1 + i + .12, k) for i in range(3)]; fl = max([np.exp(-(k - i) / .16) for i in range(3) if k >= i] or [0]); al = smooth(-.5, -.15, k) * (1 - smooth(3.02, 3.25, k)) * bye; lockup(p, '秒', al, lit, 1.3 * fl + .35, wipe=[max(0., 1 - smooth(1 + i - .02, 1 + i + .12, k)) for i in range(3)])
            if z['c'] == 'q1': p.text('来不及想，就按暂停', 470, MARK[1] + 11, SANS, 29, DIM * 1.6, al * smooth(-.1, .3, k), track=3)


# ------------------------------------------------------------------ narration
CAP = dict(
    a02='接下来五分钟，我教你[怎么活下去]', b01='停电那天晚上|全城的人做了同一件事', b02='推开窗，喊一声：怎么了？', b03='那是大多数人说的最后一句话', c01='六道题　每道题，你有[三秒]', c02='[答对几题]，你就能[活多久]',
    d01='头三秒|所有人都在尖叫，往同一个方向跑', d03='都不对', d04='跟着跑，会被追上　逆着跑，会被踩倒', d05='[斜着走]，一直走到[边上]', d06='[双手护在胸前]，[闭上嘴]', d07='它们看不清你，但[听得见你]',
    e01='三分钟|离开大街，躲进楼里', e03='[不坐]　它会响，会停|还会把门开在你最不想停的那一层', e04='[走楼梯]　停电、着火、地震停了，都一样', e05='找一扇能反锁的门|[先锁好]，[再拿柜子顶住]',
    f01='三小时|天黑了，整栋楼只有你家还亮着灯', f03='[灭]　木板会漏光，[要用被子]', f04='黑夜里，一根蜡烛，[两公里外]都看得见', f05='[手机静音]，[离窗户远一点]', f06='夜里的一盏灯，就是你的地址',
    g01='三天　没有水，人就到头了', g03='[全存起来]', g04='锅、盆、杯子、浴缸|能装的，[全装满]', g05='一个人，一天，[四升]|至少存够[三天]', g06='还有个地方没人记得|[热水器]，六十升', g07='[先断电]，[再关进水阀]，[最后打开泄水阀]', g08='要喝，先[烧开一分钟]',
    h02='[冲]|[肥皂]加[流动的水]，冲满[十五分钟]', h03='[别包扎]，马上[去打疫苗]', h04='电影里，被咬了就没救', h05='现实里，被猫狗咬了|这一步[真能救命]',
    i01='三周　不吃东西，人能撑三周', i02='所以头三周，要命的不是饿', i03='是这四个字：', i06='先吃[冷藏]，再吃[冷冻]，[罐头]留到最后',
    j01='三个月|这时候你最缺的，不是枪', j02='是人', j04='[闪三下]|[三下]，就是用光喊救命', j05='[停一分钟]，再来[三下]', j06='三声哨子、三堆火，都一样', j07='敲门，也敲[三下]', j08='门里的人，怎么知道来的是人？', j09='它们，不会数数',
    l01='还有最后一题|这一题，不是假如', l02='开头，是我让你关的灯', l03='所以现在|整栋楼，只剩你这块屏幕还亮着', l04='亮了，整整五分钟', l05='而我，一直在出声', l06='你有三秒', l07='三', l08='二', l09='一', m01='有人敲门|数一数')
SPLIT = dict(b01=2, d01=1, e01=1, e03=3, e05=4, f01=1, g04=1, g05=3, g06=2, h02=1, h05=2, j01=1, j04=2, l01=3, l03=2, m01=1)      # the phrase on which the second half begins


def _spoken():
    o = []
    for k, s in CAP.items():
        h = s.split('|'); c = [ph(k)] + ([ph(k, SPLIT[k])] if len(h) > 1 else []); e = ph(k, -1, 1)
        for i, x in enumerate(h): o.append([c[i] - .06, (c[i + 1] - .06) if i + 1 < len(h) else e + .30, x, k])
    o.sort()
    for a, b in zip(o, o[1:]): a[1] = min(a[1], b[0] - .04)
    return o
SAID = _spoken()


@functools.lru_cache(512)
def _line(s, size=43):
    F, G = font(SANS, size), font(SANSB, size); parts, em, cur = [], False, ''
    for c in s:
        if c in '[]': parts.append((cur, em)); cur = ''; em = c == '['
        else: cur += c
    parts = [q for q in parts + [(cur, em)] if q[0]]; tr = 2.; w = sum((G if e else F).getlength(c) + tr for q, e in parts for c in q); im = Image.new('RGBA', (int(w) + 24, size + 34), (0, 0, 0, 0)); d = ImageDraw.Draw(im); x = 12
    for q, e in parts:
        for c in q: d.text((x, size + 6), c, (255, 184, 92, 255) if e else (236, 233, 226, 255), font=G if e else F, anchor='ls'); x += (G if e else F).getlength(c) + tr
    a = np.asarray(im, 'f4'); return a[..., :3], a[..., 3:] / 255


def caption(full, t, cut):
    for a, b, s, k in SAID:
        if a <= t < b:
            v = min(1., (t - a) / .10 + .25, (b - t) / .10 + .1); rgb, al = _line(s); h, w = al.shape[:2]; x, y = (full.shape[1] - w) // 2, 1011 - h // 2 - 3; r = full[y:y + h, x:x + w]; r[:] = (r * (1 - al * v) + rgb * al * v + .5).astype('u1')
    return full


# ------------------------------------------------------------------ words on threads
def sign(p, x, y, ok, k, a, r=13):
    """A tick or a cross, drawn by hand speed k."""
    if a <= .002 or k <= 0: return
    if ok: p.line((x - r, y), (x - r + r * .8 * min(1, k * 2.5), y + r * .8 * min(1, k * 2.5)), 5, AMBER, a); p.line((x - r * .2, y + r * .8), (x - r * .2 + r * 1.5 * out(.4, 1, k), y + r * .8 - r * 1.8 * out(.4, 1, k)), 5, AMBER, a) if k > .4 else None
    else: p.line((x - r, y - r), (x - r + 2 * r * out(0, .5, k), y - r + 2 * r * out(0, .5, k)), 5, RED, a); p.line((x + r, y - r), (x + r - 2 * r * out(.5, 1, k), y - r + 2 * r * out(.5, 1, k)), 5, RED, a) if k > .5 else None


def thread(p, q, to, u, text, no='', mark_=None, a=1., size=42, sub='', fire=9.):
    """A word tied to a thing. q: the thing, to: from there to the word, u: seconds since it appeared, fire: seconds since the thing was done."""
    q, to = np.asarray(q, float), np.asarray(to, float); e = q + to; r = np.sign(to[0]) or 1; w = width(text, SANSB, size, 2) + (58 if no else 0) + (52 if mark_ is not None else 0); g = out(.03, .22, u); d = to / (np.hypot(*to) + 1e-6); hot = 1 + 1.6 * np.exp(-max(fire, 0) / .16) * (fire >= 0)
    p.dot(q, 5 * out(0, .08, u), AMBER * hot, a); p.ring(q, 12 + 26 * out(0, .5, u) * (1 - smooth(.15, .6, u)), 2, AMBER, a * (.9 if u > .6 else .6)); p.line(q + d * 13, q + d * 13 + (e - q - d * 13) * g, 2.2, WHITE, a * .85); p.line(e, e + [r * (w + 6) * out(.16, .42, u), 0], 2.2, WHITE, a * .85) if u > .16 else None
    x = e[0] + 4 if r > 0 else e[0] - w - 4; y = e[1] - 14; b = smooth(.18, .34, u) * a
    if no: p.dot((x + 21, y - 15), 21, AMBER * hot, b); p.text(no, x + 21, y - 5, SANSB, 28, (.004, .003, .002), b, align='c', shade=0); x += 58
    p.text(text, x, y, SANSB, size, WHITE if fire > 8 or fire < 0 else AMBER * hot, b, track=2, wipe=out(.18, .5, u), shade=.88)
    if mark_ is not None: sign(p, x + width(text, SANSB, size, 2) + 34, y - 15, mark_, (u - .45) / .28, b)
    if sub: p.text(sub, x, y + 52, SANS, 28, WHITE * .8, a * smooth(.4, .6, u), shade=.75, track=1)


#        cut, from, to, pin (second of the roll, x, y, distance or height), thread, text, number, sign, the moment it is done, small print
TAGS = [('wall', .62, 3.6, dict(t=2.2, x=0, y=0, X=(.40, 1.30, -11.68)), (190, -150), '双手护胸', '', None, None, ''),
        ('eye', .36, 2.5, dict(X=(5.2, 1.5, -2.3)), (-250, 92), '有人喊了一声', '', None, None, ''),
        ('lift', 11.45, 16.3, dict(X=(-.36, 2.42, .30)), (-150, -70), '会响', '', False, None, ''),
        ('lift', 12.38, 16.3, dict(X=(.36, 2.42, .30)), (110, -70), '会停', '', False, None, ''),
        ('lift', 13.15, 16.3, dict(X=(.60, 1.75, .05)), (236, 30), '门会开', '', False, None, ''),
        ('lock', 2.40, 3.67, dict(X=(.4845, 1.160, .060)), (150, -150), '先反锁', '1', None, 2.96, ''),
        ('push', 2.75, 4.67, dict(X=(.52, .72, .36)), (300, -330), '再顶住', '2', None, 3.15, ''),
        ('facade', 11.80, 14.25, dict(t=13., x=1092, y=136, d=18.), (110, -30), '木板　会漏光', '', False, None, ''),
        ('facade', 12.85, 14.25, dict(t=13., x=1092, y=262, d=18.), (110, 40), '被子　不漏光', '', True, None, ''),
        ('inside', 1.76, 4.5, dict(t=2.6, x=936, y=540, d=2.0), (250, 34), '手机静音', '1', None, None, ''),
        ('inside', 2.84, 4.9, dict(t=2.6, x=1080, y=700, d=2.5), (120, -10), '离窗户远一点', '2', None, None, ''),
        ('vessels', .33, 3.2, dict(t=1., x=1044, y=330, up=.22), (60, -110), '锅', '', None, None, ''),
        ('vessels', .74, 3.0, dict(t=1., x=1600, y=250, up=.14), (70, -96), '盆', '', None, None, ''),
        ('vessels', 1.10, 3.0, dict(t=1., x=690, y=430, up=.14), (-60, -84), '杯子', '', None, None, ''),
        ('heater', 2.95, 7.25, dict(X=(-.30, 1.455, -.565)), (110, 268), '先断电', '1', None, 3.55, ''),
        ('heater', 3.85, 7.25, dict(X=(0, 1.450, -.545)), (92, 128), '关进水阀', '2', None, 5.00, ''),
        ('heater', 5.48, 7.25, dict(X=(.335, 1.450, -.535)), (-96, 262), '开泄水阀', '3', None, 6.60, ''),
        ('tub', 4.36, 6.75, dict(t=5.2, x=1452, y=262, d=None), (104, -120), '真凶', '', None, None, '')]


def tags(p, t, cut, c, f, roll, bench):
    for (n, a, b, pin, to, text, no, sg, fire, sub) in TAGS:
        if n != cut or not a <= c < b + .3: continue
        v = bench.view(roll); X = pin['X'] if 'X' in pin else _pins.setdefault((n, text), v.pin(pin['t'], pin['x'], pin['y'], pin.get('d'), pin.get('up'))); thread(p, v.see(f, X), to, c - a, text, no, sg, 1 - smooth(b, b + .25, c), sub=sub, fire=9. if fire is None else c - fire)
_pins = {}


def dashes(p, A, B, k0, k1, w, col, a, step=.030, duty=.58, phase=0.):
    """A dashed road from A to B on the screen, between fractions k0 and k1."""
    A, B = np.asarray(A, float), np.asarray(B, float); i = np.arange(-1, int(1 / step) + 2)
    for u in (i + phase % 1) * step:
        x, y = max(u, k0), min(u + step * duty, k1)
        if y > x: p.line(A + (B - A) * x, A + (B - A) * y, w, col, a)


def arrow(p, A, B, k, w, col, a, phase=0.):
    A, B = np.asarray(A, float), np.asarray(B, float); d = (B - A) / np.hypot(*(B - A)); n = np.array([-d[1], d[0]]); E = A + (B - A) * k; dashes(p, A, B, 0, max(0, k - .015), w, col, a, phase=phase); s = 30 * min(1, k * 4); p.line(E, E - d * s + n * s * .62, w, col, a); p.line(E, E - d * s - n * s * .62, w, col, a)


def flow(p, c, f, v):
    """Seen from above: the two ways that kill, and the one that does not."""
    from shots.s04d_flow import me, FROM, TO, BANK
    g = lambda x, z, y=.1: v.see(f, (x, y, z)); h = me(c); H_ = g(h[0], h[1], 1.4); hot = smooth(6.15, 6.5, c)
    on = smooth(1.30, 1.50, c)                                             # you are marked once the answer card has gone
    if on > 0: k = np.hypot(*(h - FROM)) / np.hypot(*(TO - FROM)); A, B = g(*FROM), g(*TO); dashes(p, A, B, 0, max(k, out(6.2, 7.1, c)), 5, AMBER * (.55 + .8 * hot), .9 * on)
    pulse = (c * 1.1) % 1; p.ring(H_, 34, 3.2, AMBER * 1.2, on); p.ring(H_, 34 + 40 * pulse, 2, AMBER, (1 - pulse) * .6 * on)
    if 1.42 < c < 3.6: thread(p, H_ + [24, -24], (60, -70), c - 1.42, '你', a=1 - smooth(3.3, 3.55, c))
    for a, b, x0, x1, one, two, m in ((1.50, 3.40, -5.4, 4.6, '跟着跑', '会被追上', 2.43), (3.62, 5.75, 5.0, -5.0, '逆着跑', '会被踩倒', 4.60)):
        if a <= c < b + .3:
            al = 1 - smooth(b, b + .25, c); A, B = g(x0, 2.35), g(x1, 2.35); arrow(p, A, B, out(a, a + .8, c), 7, WHITE * .9, al, c * (2.2 if x1 > x0 else 1.2)); left = min(A[0], B[0]); X = left + 60; A = [A[0], min(A[1], B[1]) - 14]; p.text(one, X, A[1] - 26, SANSB, 46, WHITE, al * smooth(a, a + .15, c), track=2, wipe=out(a, a + .35, c), shade=.8)
            if c > m: w = width(one, SANSB, 46, 2); sign(p, X + w + 44, A[1] - 43, False, (c - m) / .22, al, 15); p.text(two, X + w + 84, A[1] - 26, SANSB, 46, RED * 1.1, al * smooth(m, m + .12, c), track=2, wipe=out(m, m + .3, c), shade=.8)
    if c > 6.2:
        q = g(*(FROM + (TO - FROM) * .46)); thread(p, q, (90, 96), c - 6.25, '斜着走', a=1.); 
        if c > 7.7: k = out(7.7, 8.5, c); A = g(-10.5, BANK + .52); B = g(10.5, BANK + .52); M = g(TO[0], BANK + .52); p.line(M + (A - M) * k, M + (B - M) * k, 5, AMBER * 1.2, .9); thread(p, g(TO[0] + 1.3, BANK - .2), (110, 164), c - 7.75, '边上')


def sheet(p, a):
    """Darken the left third so that figures can be read."""
    if a > 0: p.x *= 1 + (_side() - 1) * a


def facts(p, t, cut, c, f, roll, bench):
    if cut == 'flow': flow(p, c, f, bench.view(roll))
    elif cut == 'stairs' and c > .85:
        al = 1 - smooth(5.6, 5.95, c); sheet(p, .55 * smooth(.6, 1.1, c) * al); p.text('走楼梯', X0 - 4, 330, SERIF, 92, AMBER * 1.1, al * smooth(.9, 1.0, c), wipe=out(.9, 1.4, c))
        for i, (w, s) in enumerate((('停电', 1.72), ('着火', 2.76), ('地震停了', 3.40))): k = c - s; p.text(w, X0, 432 + i * 72, SANS, 46, WHITE, al * smooth(0, .15, k), track=3, wipe=out(0, .3, k)); sign(p, X0 + 252, 432 + i * 72 - 16, True, (k - .15) / .3, al)
    elif cut == 'facade' and c > 14.3:                                   # how far a candle carries
        v = bench.view(roll); q = v.see(f, (0, 4.6, .2)); k = c - 14.35; p.dot(q, 6 * out(0, .1, k), AMBER * 1.5); [p.ring(q, 1250 * ((k - i * .42) / 2.9) ** .8, 2.6, AMBER * (1 - min(1, (k - i * .42) / 2.9)) ** 1.2, .8) for i in range(5) if 0 < k - i * .42 < 2.9]
        p.text('一根蜡烛，黑夜里能看见', 1186, 452, SANS, 36, WHITE, smooth(.3, .5, k), track=2, wipe=out(.3, .9, k), shade=.8); n = 2.6 * out(1.95, 2.75, k) ** .8; p.text(f'{n:.1f}', 1180, 566, SANSB, 116, AMBER * (1 + .8 * np.exp(-max(0, k - 2.7) / .2) * (k > 2.7)), smooth(1.9, 2.0, k), shade=.8); p.text('公里外', 1180 + width('2.6', SANSB, 116) + 22, 566, SANSB, 50, AMBER, smooth(2.1, 2.3, k), shade=.8)
    elif cut == 'vessels':
        if 4.3 < c < 9.9:                                                # the arithmetic of staying alive
            al = 1 - smooth(9.5, 9.8, c); sheet(p, .75 * smooth(4.3, 4.8, c) * al); X = X0
            for s, w, col, z in ((4.42, '1 人', WHITE, 66), (5.05, '×', WHITE * .6, 50), (5.44, '1 天', WHITE, 66), (6.1, '=', WHITE * .6, 50), (6.39, '4 升', AMBER * 1.1, 92)): k = c - s; p.text(w, X, 560, SANSB, z, col, al * smooth(0, .12, k), rise=14 * (1 - out(0, .2, k)), shade=.7); X += width(w, SANSB, z) + 26
            X = X0
            for s, w, col, z in ((7.2, '4 升', WHITE, 66), (8.12, '×', WHITE * .6, 50), (8.5, '3 天', WHITE, 66), (8.95, '=', WHITE * .6, 50), (9.05, '12 升', AMBER * 1.1, 92)): k = c - s; p.text(w, X, 686, SANSB, z, col, al * smooth(0, .12, k), rise=14 * (1 - out(0, .2, k)), shade=.7); X += width(w, SANSB, z) + 26
    elif cut == 'heater' and c > 8.35:
        k = c - 8.4; s = 60 * np.clip((k - .15) / 1.25, 0, 1); x, y = 1016, 236; p.text('先烧开', x, y - 96, SANS, 38, WHITE, smooth(0, .15, k), track=3, wipe=out(0, .3, k), shade=.7); p.text(f'{int(s) // 60}:{int(s) % 60:02d}', x - 4, y + 10, SANSB, 104, AMBER * (1 + 1.2 * np.exp(-max(0, k - 1.4) / .2) * (k > 1.4)), smooth(.05, .2, k), shade=.7); p.text('海拔 2000 米以上，要 3 分钟', x, y + 62, SANS, 26, WHITE * .85, smooth(.7, .9, k), track=1, shade=.8)
    elif cut == 'bite' and c > 7.0:
        for i, (s, w) in enumerate(((7.05, '肥皂 + 流动水'), (11.17, '别包扎'), (11.85, '去打狂犬疫苗'))):
            k = c - s
            if k > 0: y = 596 + i * 72; b = smooth(0, .15, k); p.dot((1311, y - 15), 21, AMBER * (1 + 1.6 * np.exp(-k / .16)), b); p.text(str(i + 1), 1311, y - 5, SANSB, 28, (.004, .003, .002), b, align='c', shade=0); p.text(w, 1348, y, SANSB, 42, WHITE, b, track=2, wipe=out(0, .4, k), shade=.85)
        k = c - 9.0
        if k > 0: s = 900 * np.clip(k / 1.75, 0, 1); done = k > 1.75; p.text(f'{int(s) // 60:02d}:{int(s) % 60:02d}', 1346, 218, SANSB, 128, AMBER * (1 + 1.4 * np.exp(-max(0, k - 1.75) / .2) * done), smooth(0, .15, k), shade=.7); p.text('冲满', 1352, 92, SANS, 38, WHITE, smooth(0, .2, k), track=3, shade=.7); p.text('分钟', 1352 + width('15:00', SANSB, 128) + 14, 218, SANS, 38, WHITE, smooth(1.6, 1.8, k), shade=.7)
    elif cut == 'black_tin' and c > .2:
        al = 1 - smooth(3.35, 3.7, c); p.text('没有哪罐午餐肉，', X0 + 250, 372, SERIF, 84, WHITE, al * smooth(.25, .4, c), wipe=out(.25, 1.9, c) ** .7); p.text('值得你出门。', X0 + 250, 492, SERIF, 84, AMBER, al * smooth(2.7, 2.85, c), wipe=out(2.72, 3.5, c))
    elif cut == 'table':                                                 # each name lies on the table, just above its own strip of sun
        from shots.s08c_table import ROW, HALF, TH
        v = bench.view(roll)
        for i, (u, w, q) in enumerate(((.62, '冷藏', '停电 4 小时内吃完'), (1.80, '冷冻', '满箱能撑 48 小时'), (3.18, '罐头', '最后再吃'))):
            k = c - u; e = v.see(f, (-HALF[i], .0, ROW[i] - TH - .016)); x = max(e[0], 60.); w_ = p.text(w, x, e[1], SERIF, 52, AMBER * (1 + 1.2 * np.exp(-max(k, 0) / .2)), smooth(0, .12, k), wipe=out(0, .3, k), shade=.7); p.text(q, x + w_ + 20, e[1] - 3, SANSB, 32, WHITE, smooth(.25, .45, k), track=1, wipe=out(.25, .6, k), shade=.8)
    elif cut == 'answer': answer(p, c)
    elif cut == 'door1' and c > 3.0: counted(p, c, (3.10, 3.60, 4.10), '下', smooth(3.0, 3.1, c))


def counted(p, c, hits, unit, a):
    """The mark, one stroke for every knock or flash: 一下, 二下, 三下."""
    n = sum(c >= h - .02 for h in hits); fl = max([np.exp(-(c - h) / .15) for h in hits if c >= h - .02] or [0]); lockup(p, unit, a, [1. if n > i else .10 for i in range(3)], 1.6 * fl)


def answer(p, c):
    if 7.05 < c < 9.45 or c >= 6.02: pass
    if 6.02 <= c < 9.35 and c > 7.0: counted(p, c, (6.05, 7.30, 8.50), '下', smooth(7.0, 7.25, c) * (1 - smooth(9.0, 9.3, c)))
    elif 9.35 <= c < 15.42: k = np.clip((c - 9.45) / 5.7, 0, 1); al = smooth(9.35, 9.6, c) * (1 - smooth(15.1, 15.4, c)); w = p.text('停', X0, MARK[1] + 26, LIGHT, 74, WHITE, al); s = f'{int(np.ceil(60 * (1 - k)))}'; p.text(s, X0 + w + 22, MARK[1] + 27, SANSB, 80, AMBER, al); p.text('秒', X0 + w + 22 + width('60', SANSB, 80) + 16, MARK[1] + 26, LIGHT, 74, WHITE, al)
    elif 15.42 <= c < 18.6: counted(p, c, (15.55, 16.05, 16.55), '下', smooth(15.42, 15.5, c) * (1 - smooth(18.2, 18.55, c)))
    j = ph('j06') - at('answer'); q = [j, ph('j06', 2) - at('answer')]
    if c > j - .1:
        for i, (s, u) in enumerate(zip(q, ('声哨子', '堆火'))):
            e = q[i + 1] if i + 1 < len(q) else 99.; al = smooth(s - .05, s + .1, c) * (1 - smooth(e - .10, e, c)); k = c - s; lockup(p, u, al, wipe=[out(.10 * n, .10 * n + .22, k) for n in range(3)], flare=.7 * np.exp(-max(k, 0) / .2)) if al > 0 else None


# ------------------------------------------------------------------ in the dark: first words, the ladder, six answers, four knocks
def disc(p, c, r, col, a):
    """A lamp out of focus: flat inside, brighter at the rim, dust on the front element."""
    R = int(r + 6); X, Y = np.meshgrid(np.arange(-R, R + 1.), np.arange(-R, R + 1.)); d = np.hypot(X, Y); g = np.random.default_rng(3); n = sum(np.sin(X * g.uniform(-.09, .09) + Y * g.uniform(-.09, .09) + g.uniform(0, 6)) for _ in range(9)) / 9; m = np.clip((r - d) / 3. + .5, 0, 1) * (.62 + .30 * smooth(.62, .97, d / r) + .10 * n); q = p._box(c[0] - R, c[1] - R, m); p.x[q[0], q[1]] += (m[q[2], q[3]][..., None] * np.asarray(col, 'f4') * a * p.g[q[0], q[1]]).astype('f4')


def glow(p, c, r, col, a): Y, X = np.ogrid[0:p.h, 0:p.w]; p.x += ((np.exp(-(((X - c[0]) ** 2 + (Y - c[1]) ** 2) / r ** 2) ** .55) * a)[..., None] * np.asarray(col, 'f4') * p.g).astype('f4')


OFF, LAMP = 3.12, (1356, 316)
def card(p, c):
    """The viewer's own lamp. Then the switch, and what the eye keeps of it."""
    say = lambda col, a: (p.text('先，', X0 + 60, 446, SERIF, 116, col, a * smooth(.70, .82, c)), p.text('把灯关了吧。', X0 + 60 + width('先，', SERIF, 116) - 26, 446, SERIF, 116, col, a * smooth(1.50, 1.62, c), wipe=out(1.50, 2.5, c)))
    if c < OFF: u = smooth(0, .55, c) * (1 - .045 * (np.sin(c * 47) > .93)) ; disc(p, LAMP, 176, (1., .56, .20), 1.15 * u); disc(p, (1650, 566), 62, (1., .50, .16), .10 * u); glow(p, LAMP, 330, (1., .42, .12), .085 * u); say(WHITE, u)
    else: u = np.exp(-(c - OFF) / .62); disc(p, LAMP, 176, (.05, .42, .50), .16 * u); glow(p, LAMP, 300, (.05, .35, .45), .010 * u); say(np.array((.05, .42, .50)) * .42, u)


LADDER = ('秒', '分钟', '小时', '天', '周', '个月')
def ladder(p, t):
    """六道题: six rungs. 答对几题，活多久: how high each one takes you."""
    a = ph('c01') + .05; e = at('rule', 5.52)
    if not a <= t < e + .25: return
    al = 1 - smooth(e, e + .2, t)
    for i, u in enumerate(LADDER):
        y = 172 + i * 96; k = t - a - i * .11; h = t - RUNG[i]; hot = np.exp(-max(h, 0) / .22) * (h >= 0); p.text(f'{i + 1} 题', X0, y, SANSB, 34, WHITE * (.42 if h < 0 else .85), al * smooth(0, .12, k), track=1)
        if h >= 0: p.text('三' + u, X0 + 104, y + 6, SERIF, 60, AMBER * (1 + 1.6 * hot), al * smooth(0, .08, h), wipe=out(0, .25, h)); p.bar(X0, X0 + 330 * out(0, .35, h), y + 26, 2., AMBER * .5, al * .6)


# ask again, wait, then stamp: remembering teaches more than reading twice.   cut, second, height of the slit in that shot, unit, answer, when it is said
SLITS = [('wall', 3.15, 366, '秒', '闭嘴', .78), ('lock', 1.72, 390, '分钟', '上锁', .92), ('facade', 9.42, 176, '小时', '关灯', 1.13), ('vessels', 3.0, 440, '天', '存水', .84), ('table', 5.0, 596, '周', '别出门', .84), ('answer', 17.05, 292, '个月', '找到人', .92)]
HS, HOLD, LIFT = 100, 1.55, dict(facade=2.2, answer=1.7, vessels=1.35, wall=1.35)
WINDOW = np.array((.62, .84, 1.)) * 3.2


def rows():
    k = 890 / .92
    for i in range(6): cx, cy, hw, hh = STROKES[i % 3]; yield 960 + cx * k, 82 + i * 124 + 20 * (i > 2), hw * k
ROWS = list(rows())


def recap(p, t, bench):
    now = max([i for i, a in enumerate(RECAP) if t >= a - .04] or [-1]); g = np.clip((t - RECAP_END) / .5, 0, 1) ** 2.4
    for i, (cut, c0, y, unit, word, said) in enumerate(SLITS[:now + 1]):
        k = t - RECAP[i] + .04; xc, yc, hw = ROWS[i]; full = smooth(RECAP_END - .30, RECAP_END - .12, t); b = 1 - .72 * smooth(0, .25, t - RECAP[min(i + 1, 5)] + .04) * (i < now) * (1 - full)
        if g < 1:
            sx, sy, sw, sh = STROKES[i % 3]; X, Y, U, V = xc + (MARK[0] + sx * PX - xc) * g, yc + (MARK[1] + sy * PX - yc) * g, hw + (sw * PX - hw) * g, HS / 2 + (sh * PX - HS / 2) * g; x0, x1 = X - U, X - U + 2 * U * out(0, .30, k)
        if g <= 0:
            x = bench.slit(cut, c0 + min(k, HOLD) + max(k - HOLD, 0) * .12, y, HS) * LIFT.get(cut, 1.); L = x @ np.array((.2126, .7152, .0722), 'f4'); x = x + (L[..., None] - x) * (.75 * (1 - b)); u = np.arange(W); m = np.clip(np.minimum(u + 1 - x0, x1 - u), 0, 1) * (1 - .90 * (1 - smooth(210, 480, u - (xc - hw)))) * (1 - .90 * (1 - smooth(150, 420, xc + hw - u))); q = slice(int(yc - HS / 2), int(yc + HS / 2)); p.x[q] += (x * (m * b)[None, :, None] * p.g[q]).astype('f4'); e = np.exp(-k / .16); p.bar(x0, x1, yc - HS / 2, 1.6, WHITE * (.30 * b + 1.2 * e)); p.bar(x0, x1, yc + HS / 2, 1.6, WHITE * (.30 * b + 1.2 * e)); p.bar(x0, x1, yc, HS, WHITE * .5, smooth(RECAP_END - .13, RECAP_END, t) ** 2)
        elif g < 1: p.bar(X - U, X + U, Y, max(2 * V, 5.), WHITE * .5 + (WINDOW - WHITE * .5) * g)
        if g <= 0:
            z = (1 - smooth(RECAP_END - .12, RECAP_END - .02, t)) * smooth(.05, .2, k); c = WHITE * (.42 + .58 * b); mark(p, (1, 1, 1), c, z, 0, c=(xc - hw + 84, yc), k=.56); p.text(unit, xc - hw + 138, yc + 19, LIGHT, 54, c, z, track=1, shade=.7); n = len(word); boxed(p, xc + hw - 30 - n * 82 + 14, n, word, z * (.45 + .55 * b), t - RECAP[i] - said, y=yc)


def arrive(p, t):
    """Six answers fall into three strokes, and the three strokes turn out to be a real window."""
    if t < LAND: p.x[:] = 0; return
    k = t - LAND; mark(p, (1, 1, 1), WINDOW, 1 - smooth(.25, 1.0, k), 2.2 * np.exp(-k / .20))


BLOOD = np.array((1., .012, .006)) * 1.5
def count(p, c):
    """数一数. Three is a person. Four is not."""
    if c < KNOCKS[0] - .02 or c >= 9.45: return
    C, k = (960, 330), 3.1; j = sum(np.exp(-(c - h) * 10) * np.sin((c - h) * 88) * (7 if h < 7 else 16) for h in KNOCKS if c >= h); four = c - KNOCKS[3]; n = sum(c >= h - .02 for h in KNOCKS[:3]); fl = max(np.exp(-(c - h) / .17) for h in KNOCKS[:3] if c >= h - .02); d = 1 if four < 0 else .16 + .84 * np.exp(-four / .10); mark(p, [float(n > i) for i in range(3)], WHITE, d, 1.2 * fl, c=(C[0], C[1] + j), k=k)
    if four >= -.02: y = C[1] + .955 * PX * k - j * 1.4; w = .80 * PX * k; tilt = .070 + .012 * np.sin(four * 40) * np.exp(-four * 4); v = (1 + 1.8 * np.exp(-max(four, 0) / .14)) * (1 - .35 * (np.sin(four * 61) > .80)); a = np.array((C[0] + 26, y)); q = np.array((np.cos(tilt), -np.sin(tilt))) * w; glow(p, a, 300, BLOOD, .030 * v); p.line(a - q, a + q, 2 * .034 * PX * k, BLOOD * v)


# ------------------------------------------------------------------ the answer sheet, full frame
SHEET = [('秒', '闭嘴', '别跟着跑，也别逆着人流。斜着走到边上，双手护胸，不喊叫。'),
         ('分钟', '上锁', '走楼梯，不坐电梯。进屋先反锁，再用重物把门顶住。'),
         ('小时', '关灯', '用被子遮窗，一丝光都别漏。手机静音，离窗户远一点。'),
         ('天', '存水', '每人每天 4 升，至少存 3 天。热水器里还有：|断电 → 关进水阀 → 开泄水阀和热水龙头，烧开 1 分钟再喝。'),
         ('周', '别出门', '停电后，冷藏 4 小时内吃完；冷冻满箱约撑 48 小时；罐头最后吃。'),
         ('个月', '找到人', '求救信号三下一组，光、哨子、火堆都行。停 1 分钟，再来三下。'),
         (None, '冲水', '被猫狗咬伤抓伤：肥皂 + 流动水冲 15 分钟，别包扎，尽快打狂犬疫苗。')]


def sheet_(p, c):
    a = 1 - smooth(17.25, 17.55, c)
    if a <= 0: return
    p.text('答对几题，活到哪一行', X0 - 4, 132, SERIF, 62, WHITE, a * smooth(4.95, 5.15, c), wipe=out(4.95, 5.5, c)); p.text('暂停，截图，发给家里人', 1772, 128, SANS, 32, AMBER, a * smooth(8.6, 8.9, c), align='r', track=2); p.bar(X0, X0 + 1624 * out(5.1, 5.8, c), 170, 2., WHITE * .5, a)
    for i, (u, w, s) in enumerate(SHEET):
        k = c + at('end') - ROW[i]; y = 238 + i * 97 + 4 * (i > 5); z = a * smooth(0, .12, k); hot = 1 + 1.6 * np.exp(-max(k, 0) / .2)
        if k <= 0: continue
        if u: mark(p, (1, 1, 1), WHITE, z, 0, c=(X0 + 42, y), k=.52, wipe=[out(.04 * j, .04 * j + .2, k) for j in range(3)]); p.text(u, X0 + 94, y + 19, LIGHT, 52, WHITE, z)
        else: p.text('附加题', X0, y + 18, LIGHT, 50, WHITE, z, track=2)
        p.text(w, X0 + 268, y + 21, SERIF, 58, AMBER * hot, z, wipe=out(.05, .25, k)); L = s.split('|')
        for j, q in enumerate(L): p.text(q, X0 + 492, y + 12 + (j * 42 - 21 if len(L) > 1 else 0), SANS, 35 if len(L) < 2 else 32, WHITE * .92, a * smooth(.1, .3, k), track=.5, shade=0)
        p.bar(X0, X0 + 1624 * out(.1, .6, k), y + 49 + (2 if i == 5 else 0), 1.2, WHITE * .16, a)
    z = a * smooth(8.6, 8.9, c); p.text('被困时，有节奏地敲。能打电话，就打 110 · 119 · 120。', X0, 962, SANS, 32, WHITE * .85, z, track=1); p.text('刚才的敲门声，是四下。别开。', 1772, 962, SANSB, 32, RED, a * smooth(9.6, 9.9, c), align='r', track=1)


def end(p, c):
    """The house lights. What was invented, what was not, one page to keep - and the last question's answer."""
    if c < 4.9: a = 1 - smooth(4.5, 4.75, c); p.text('丧尸是假的。', X0 + 110, 470, SERIF, 92, WHITE, a * smooth(.60, .75, c), wipe=out(.6, 1.3, c)); p.text('停电、台风、地震、踩踏，是真的。', X0 + 110, 616, SERIF, 92, AMBER, a * smooth(2.35, 2.5, c), wipe=out(2.35, 3.7, c))
    sheet_(p, c)
    if c >= 17.6:
        k = c + at('end') - SHUT; u = 1. if k < 0 else np.exp(-k / .16) * .10; x, y = X0 + 110, 560
        for s, w in ((17.70, '现在，'), (18.32, '把屏幕也'), (18.94, '关了吧。')): x += p.text(w, x, y, SERIF, 116, WHITE, u * smooth(s, s + .12, c), wipe=out(s, s + .4, c)) - (24 if w[-1] == '，' else 0)
        p.text('最后一题的答案', X0 + 114, 392, SANSB, 34, AMBER, u * smooth(17.65, 17.85, c), track=9); z = u * smooth(19.3, 19.8, c); p.text('《三》　全片由代码逐帧计算而成', X0 + 114, 918, SANS, 26, DIM * 1.3, z, track=2, shade=0); p.text('人体 MakeHuman (CC0)　动作 mocap.cs.cmu.edu　旁白 Kokoro TTS　字体 思源宋体 / 思源黑体', X0 + 114, 960, SANS, 24, DIM, z, track=1, shade=0)


# ------------------------------------------------------------------ everything
def write(p, t, cut, c, f, roll, bench):
    """t: film seconds, c: seconds into the cut, f: frame on the roll."""
    if cut == 'card': return card(p, c)
    if cut == 'recap': return recap(p, t, bench)
    if cut == 'knock': return count(p, c)
    if cut == 'end': return end(p, c)
    if cut in ('s03', 'rule'):
        s = at('s03'); p.text('假如丧尸爆发，你能活多久？', 962, 716, SANSB, 42, WHITE, smooth(s + 3.30, s + 3.55, t) * (1 - smooth(s + 5.10, s + 5.40, t)), track=12, align='c', wipe=out(s + 3.30, s + 4.2, t)); return ladder(p, t)
    if cut == 'you':
        if t < LAND + 1.05: g = np.clip((t - RECAP_END) / .5, 0, 1); arrive(p, t); recap(p, t, bench) if g < 1 else None
        a = smooth(1.55, 1.8, c) * (1 - smooth(6.3, 6.7, c)); p.text('最后一题', X0 + 2, 150, SANSB, 30, AMBER, a, track=9); p.bar(X0 + 2, X0 + 2 + 54 * out(1.6, 2.1, c), 170, 2.4, AMBER, a); return
    freeze(p, t); facts(p, t, cut, c, f, roll, bench); tags(p, t, cut, c, f, roll, bench); cards(p, t); quiz(p, t)
