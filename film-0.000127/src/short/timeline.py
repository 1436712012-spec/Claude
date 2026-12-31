#!/usr/bin/env python3
"""The cut of the ninety-second film. As in the long one every picture cue is taken from the recorded voice, but here each shot
also has a clock of its own (rate), because the same event has to happen in half the time.

  timeline.py      reads $FILM_SCRATCH/vo/vo.json, writes edit/cuts.txt (renderer) and edit/timeline.json (sound, words)"""
import json, os
S = os.environ.get('FILM_SCRATCH', '.'); FPS = 24; V = json.load(open(S + '/vo/vo.json')); LIMIT = 90.
cuts, vo, digits, caps, ev, cards = [], {}, [], [], [], []; T = 0.
def say(n, t): vo[n] = round(t, 3)                                                 # t: when the first syllable sounds
def off(n): return vo[n] - V[n]['on']                                              # when its recording starts
def c0(n, k=0): return off(n) + V[n]['clauses'][k]['t0']
def c1(n, k=-1): return off(n) + V[n]['clauses'][k]['t1']
def syl(n, k): return [off(n) + a for a, _ in V[n]['clauses'][k]['syl']]
def then(n, prev, more=0.): say(n, c1(prev) + V[n]['pause'] + more)                # the pause the narrator made, a little longer or shorter
def cut(shot, t1, t0=0., rate=1., dur=None, own={}, **cue):
    """from the running time T to t1. cue: absolute times; own: times of the shot's own clock; t0: where its clock stands at the cut"""
    global T
    a = round(T * FPS); n = round(t1 * FPS) - a; assert n > 0, (shot, T, t1); q = {k: round(t0 + rate * (v - a / FPS), 4) for k, v in cue.items()}; q.update(own)
    if t0: q['t0'] = round(t0, 4)
    if rate != 1: q['rate'] = round(rate, 4)
    q['dur'] = round(dur if dur is not None else t0 + rate * n / FPS, 4); cuts.append(dict(i=len(cuts), shot=shot, start=a, n=n, cue=q)); T = (a + n) / FPS; return a / FPS
def E(t, name, v=0): ev.append((round(t, 4), name, v))
def digit(ch, t): digits.append((ch, round(t, 4)))
def cap(text, a, b): caps.append((text, round(a, 3), round(b, 3)))
def card(n, *parts):
    """what is written while sentence n is heard: how many clauses go on each card, and what is said (Chinese, English)"""
    k = 0
    for m, zh, en in parts: cards.append([zh, en, c0(n, k) - .06, c1(n, k + m - 1)]); k += m
    assert k == len(V[n]['clauses']), n
# ------------------------------------------------------------------ 0   somebody drops a remainder
say('1a', .62); k = [.10 + .150 * i for i in range(8)]; j = [x - .03 for x in syl('1a', 2)[:5]]; feed = min(c0('1a', 1) + .02, j[0] - .62)
then('1b', '1a', .05); a = cut('typing', c0('1b') - .10, t0=.7, feed=feed, **{f'k{i}': x for i, x in enumerate(k)}, **{f'j{i}': x for i, x in enumerate(j)}, end=c0('1b') + 3)
digit('0', k[0]); [E(x, 'key', i) for i, x in enumerate(k)]; E(feed, 'feed'); [E(x, 'key', 10 + i) for i, x in enumerate(j)]; [E(x, 'lost', i) for i, x in enumerate(syl('1a', 2)[-3:])]
cap('1961    0.506127 → 0.506', c0('1a', 2) - .1, T - .15)
then('2a', '1b', .10); end = c0('2a') - .12; fall = c0('1b', 2) + .30; R = 1.75; melt = c0('1b', 0) + .95
a = cut('coffee', end, t0=.55, rate=R, pour=T - .15, melt=melt, dive=fall, end=end + .02); E(a, 'cup'); E(melt, 'melt'); E(fall, 'fall')
# ------------------------------------------------------------------ .   its name
then('2b', '2a', .30); name = c0('2a', 2) - .12; beat = c0('2b', 0) - .10; end = c0('2b', 1) - .10
a = cut('butterfly', end, t0=2.1, rate=1.5, wake=T - 1.6, name=name, rise=name + .55, beat=beat, go=end + 9); digit('.', c0('2a', 2)); E(a, 'wing'); E(name, 'name'); E(beat, 'beat')
then('3a', '2b', .25); end = c0('3a') - .15; a = cut('release', end, t0=.42, rate=(5.5 - .42) / (end - T), dur=5.5); E(a, 'wind_on'); cap('南非    27.0°S  30.0°E    2022-11-08', a + .15, end - .15)
# ------------------------------------------------------------------ 0   a warm sea
then('3b', '3a', .10); U = .48; B = T; beats = lambda q: B + q * U; end = beats(7)      # from here to the dish every cut falls on a beat (125 to the minute)
a = cut('ocean', end, t0=.55, rate=(5.4 - .55) / (end - T), dur=5.5); digit('0', c0('3a', 0) + .10); E(a, 'sea'); cap('1972    海面温度距平  ERA5', a + .30, end - .10)
gone = c0('3b', 0) - .12; a = cut('fish', beats(10), t0=1.0, rate=2.3, gone=gone); E(a, 'fish'); E(gone, 'gone')
hole = T + .24; a = cut('beans', beats(12), t0=1.2, rate=2.5, open=hole, own=dict(spp=10)); E(a, 'beans'); E(hole, 'hole')
then('3c', '3b', .15); a = cut('pivot', beats(17), t0=.25, rate=1.9, wide=T + .75); E(a, 'field')
then('4a', '3c', .40); lift = beats(21); a = cut('pork', beats(24.5), t0=.25, rate=1.2, lift=lift); digit('0', a + .10); E(a, 'pork'); E(lift, 'lift'); cap('2022', a + .30, lift - .1)
# ------------------------------------------------------------------ 0   somebody does not believe a machine
g, l = c0('4a', 0) + .32, syl('4a', 1)[3]; then('4b', '4a', .10); a = cut('glint', c0('4b') - .22, t0=.35, rate=1.25, glint=g, lock=l); E(a, 'satellite'); E(g, 'glint'); E(l, 'lock')
s = syl('4b', 0); m = [s[0] + q * (c1('4b', 0) - s[0]) for q in (.10, .36, .57, .74, .88)]; no = c0('4b', 2) + .02; dark = no + .42; bl = c0('4b', 1) - .05
then('4c', '4b', .35); a = cut('petrov', max(dark + .35, c0('4c') - .45), t0=12.1, dur=22., word=T - 11., blink=bl, no=no, dark=dark, **{f'm{i}': x for i, x in enumerate(m)})
digit('0', a + .06); E(a, 'siren'); [E(x, 'launch', i) for i, x in enumerate(m)]; E(bl, 'blink'); E(no, 'no'); E(dark, 'silence'); cap('1983-09-26  00:15    莫斯科郊外', a + .10, no - .1)
then('5a', '4c', .30); end = c0('5a') - .25; a = cut('dawn', end, t0=.8, rate=(8 - .8) / (end - T), dur=8.); E(a, 'dawn')
# ------------------------------------------------------------------ 1   the fire was never dropped
then('5b', '5a', .20); then('6a', '5b', .45); end = c0('6a') - .30; one = c0('5b') + .30; a = cut('flames', end, t0=.62, rate=1.6, gen=T + .35, one=one, end=end + .2); digit('1', c0('5a') + .05); E(a, 'flames'); E(T, 'flames_end'); E(a + .35, 'gen'); E(one, 'one')
# ------------------------------------------------------------------ 2   a ball that is in and not in
brk = c0('6a', 2) - .12; then('6b', '6a', .45); a = cut('stadium', c0('6b') - .50, t0=.9, rate=1.3, fall=T + .25, **{'break': brk}); digit('2', a + .20); E(a, 'stadium'); E(brk, 'break'); cap('卢赛尔体育场    2022-12-18    第 123 分钟', a + .35, T - .1)
x = T + .22; a = cut('box', c0('6b', 1) - .10, t0=.6, rate=1.7, xray=x, shut=T + 20); E(a, 'box'); E(x, 'xray')
i, o = c0('6b', 2) + .30, c0('6b', 3); then('6c', '6b', .30); a = cut('ghosts', c0('6c') - .10, t0=.42, rate=1.25, **{'in': i, 'out': o}); E(a, 'ghosts'); E(i, 'in'); E(o, 'out')
look = c1('6c') + .04; then('6d', '6c', .55); a = cut('collapse', c0('6d') - .25, t0=.32, look=look); E(a, 'collapse'); E(look, 'look')
then('7a', '6d', .55); ask = syl('6d', 0)[-2]; a = cut('gold', c0('7a') - .30, t0=.9, ask=ask, wing=ask + .55); E(a, 'gold'); E(ask, 'ask'); E(ask + .55, 'wing')
# ------------------------------------------------------------------ one of them missing
less = syl('7a', 1)[2] - .03; just = c0('7a', 2) - .06; you = c0('7a', 3) - .03; then('8a', '7a', .95)
a = cut('montage', c0('8a') - .55, t0=20., all=T, just=just, then=you - .55, you=you, less=less, own=dict(hold=.25, seen=1., m1=1., m2=2., m3=3.)); E(a, 'run20'); E(less, 'less'); E(just, 'just'); E(you, 'you')
# ------------------------------------------------------------------ 7   you
then('8b', '8a', .30); gust, turn = T + .15, c0('8a', 1) + .15; a = cut('window', c0('8b') - .20, rate=1.25, t0=.3, gust=gust, turn=turn, blink=turn + 1.15); digit('7', a + .25); E(a, 'window'); E(gust, 'gust'); E(turn, 'cat')
e = [q - .02 for q in syl('8b', 0)[-3:]]; run = e[2] + .22; flap = c1('8b') + 1.05; R = 2.0; end = flap + 1.0
a = cut('attractor', end, t0=20., rate=R, **{f'd{q}': T - 3 for q in range(5)}, **{f'e{q}': x for q, x in enumerate(e)}, run=run, split=run + .55, many=run + 1.10, flap=flap); E(a, 'number'); [E(x, 'key3', q) for q, x in enumerate(e)]; E(run, 'run'); E(run + .55, 'part'); E(run + 1.10, 'many'); E(flap, 'flap')
B = T; b = [B + .12 + .16 * q for q in range(5)]; n1 = b[4] + .42; say('9a', n1 + .30); then('9b', '9a', .15); n2 = c0('9b') - .30; then('9c', '9b', .15); n7 = c0('9c') - .30; up = c0('9c', 1) - .10
st = {f's{w}{q}': x for w, n in ((1, '9a'), (2, '9b'), (7, '9c')) for q, x in enumerate([y for c in range(2) for y in syl(n, c)])}; LAST = (up + 3.05, LIMIT - 1.25)
a = cut('title', LIMIT, own=dict(plate=1, leg=.36, rises=2.6), **{f'b{q}': x for q, x in enumerate(b)}, n1=n1, n2=n2, n7=n7, up=up, **st); [E(x, 'beat0', q) for q, x in enumerate(b)]; E(n1, 'do'); E(n2, 're'); E(n7, 'ti'); E(up, 'up')
# ------------------------------------------------------------------ words
card('1a', (2, '有个人算天气，图省事', 'A man was computing the weather. To save time,'), (1, '随手舍掉了一点零头', 'he dropped a tiny remainder.'))
card('1b', (2, '等他喝完咖啡，算出来的天气', 'One cup of coffee later, his weather'), (1, '全变了', 'had become another weather.'))
card('2a', (2, '后来，这点零头有了名字', 'That remainder was later given a name:'), (1, '叫蝴蝶', 'the butterfly.'))
card('2b', (2, '那，南非的一只蝴蝶', 'So: one butterfly in South Africa –'), (1, '跟你有关系吗？', 'has it anything to do with you?'))
card('3a', (1, '有一年闹厄尔尼诺', 'One year, El Niño came,'), (1, '秘鲁的海热了几度', 'and the sea off Peru warmed by a few degrees.'))
card('3b', (1, '鱼没了', 'The fish were gone,'), (1, '猪没得吃', 'the pigs had no feed,'), (1, '巴西就种满了大豆', 'so Brazil planted soybeans to the horizon.'))
card('3c', (1, '五十年后', 'Fifty years later'), (1, '喂出了你碗里的红烧肉', 'they fed the braised pork in your bowl.'))
card('4a', (1, '一束阳光', 'A ray of sunlight'), (1, '被卫星认成了核导弹', 'was taken by a satellite for nuclear missiles.'))
card('4b', (1, '值班的人盯着屏幕', 'The man on duty stared at the screen'), (1, '决定……', 'and decided …'), (1, '不信', 'not to believe it.'))
card('4c', (2, '后来的每一个早晨，都藏在这两个字里', 'Every morning since is hidden in those words.'))
card('5a', (2, '四十亿年，你的每一位祖先', 'For four billion years, every one of your ancestors'), (1, '都活到了把火传下去的那一天', 'lived until the day the flame was passed on.'))
card('5b', (1, '一次例外都没有', 'Without a single exception.'))
card('6a', (2, '世界杯决赛，最后一分钟', 'World Cup final. The last minute.'), (1, '单刀', 'One on one.'))
card('6b', (1, '就像薛定谔的猫', 'Like Schrödinger’s cat:'), (1, '在你看见之前', 'until you see it,'), (2, '这个球既进了，也没进', 'the ball is in, and it is not.'))
card('6c', (2, '然后，你看了', 'Then you looked.'))
card('6d', (1, '要是你没看呢？', 'And if you had not?'))
card('7a', (2, '这些事，随便少一件', 'Take away any one of these things,'), (1, '现在坐在这儿的', 'and the one sitting here now'), (1, '就不是你', 'would not be you.'))
card('8a', (2, '所以，别小看你的下一个决定', 'So do not think little of your next decision.'))
card('8b', (2, '再小的零头，都算数', 'Every remainder counts, however small.'))
card('9a', (2, '过去，读懂它', 'The past: understand it.')); card('9b', (2, '现在，做好它', 'The present: do it well.')); card('9c', (2, '未来，抬头看', 'The future: look up.'))
for p, q in zip(cards, cards[1:]): p[3] = round(min(max(p[3] + .30, p[2] + .75), q[2] - .02), 3)    # a card stays a little longer than its words
cards[-1][3] += .5; cards = [(a, b, round(x, 3), round(y, 3)) for a, b, x, y in cards]
# ------------------------------------------------------------------ write
os.makedirs(S + '/edit', exist_ok=True)
with open(S + '/edit/cuts.txt', 'w') as f:
    for c in cuts: f.write(f"{c['i']} {c['shot']} {c['start']} {c['n']} " + ' '.join(f'{k}={v:g}' if isinstance(v, int) else f'{k}={v:.4f}'.rstrip('0').rstrip('.') for k, v in c['cue'].items()) + '\n')
N = sum(c['n'] for c in cuts); ev.sort(); json.dump(dict(fps=FPS, dur=N / FPS, frames=N, cuts=cuts, vo={k: round(off(k), 4) for k in vo}, cards=cards, digits=digits, captions=caps, events=ev, last=LAST), open(S + '/edit/timeline.json', 'w'), ensure_ascii=False, indent=0)
if __name__ == '__main__':
    for c in cuts: print(f"{c['i']:2d} {c['shot']:10s} {c['start'] / FPS:6.2f} {c['n'] / FPS:5.2f} s")
    print(f'{N} frames = {N / FPS:.2f} s; title starts at {B:.2f}; the last word ends at {c1("9c"):.2f}; last line {LAST[0]:.2f} - {LAST[1]:.2f}')
