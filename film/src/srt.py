"""导出外挂字幕：vpy srt.py 输出目录 → 中文 / English 两份 SRT（时间与片内字幕一致）"""
import sys, titles as TT
def ts(t): ms = int(round(t * 1000)); return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}'
zh, en = [], []; T = TT.ITEMS; n = 2 * len(TT.VO)
for a, b in zip(T[:n:2], T[1:n:2]): zh.append((a.t0, a.t1, a.txt.replace('　', ' '))); en.append((a.t0, a.t1, b.txt))
zh += [(123.98, 130.2, '待到秋来九月八'), (135.0, 141.97, '我花开后——'), (146.2, 150.9, '人类联邦 现役征召 2200.09.08'), (167.0, 171.6, '献给每一盏 还亮着的灯')]; en += [(123.98, 130.2, 'When autumn brings the eighth of the ninth month,'), (135.0, 141.97, 'once my flower has bloomed—'), (146.2, 150.9, 'COMMONWEALTH OF MAN. Enlist now. 2200.09.08'), (167.0, 171.6, 'For every lamp still lit.')]
for nm, L in (('字幕_中文.srt', zh), ('字幕_English.srt', en)): open(f'{sys.argv[1]}/{nm}', 'w', encoding='utf-8').write('\n'.join(f'{i}\n{ts(a)} --> {ts(b)}\n{s}\n' for i, (a, b, s) in enumerate(sorted(L), 1))); print(nm, len(L))
