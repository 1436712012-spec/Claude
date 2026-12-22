"""渲染农场：按顺序执行 cache/queue.txt 里的命令（低优先级），可随时追加；中断后重启会跳过已完成的行。"""
import os, subprocess, time, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cache'); Q, D, LG = (os.path.join(R, x) for x in ('queue.txt', 'done.txt', 'farm.log'))
while True:
    q = [x.strip() for x in open(Q)] if os.path.exists(Q) else []; d = set(x.strip() for x in open(D)) if os.path.exists(D) else set(); todo = [x for x in q if x and not x.startswith('#') and x not in d]
    if not todo: time.sleep(5); continue
    if todo[0] == 'END': break
    t = time.time(); open(LG, 'a').write(f'>>> {todo[0]}\n'); r = subprocess.call(['nice', '-n', '15', 'bash', '-c', todo[0]], stdout=open(LG, 'a'), stderr=subprocess.STDOUT, cwd=os.path.dirname(os.path.abspath(__file__)))
    open(LG, 'a').write(f'<<< exit {r} {time.time() - t:.0f}s\n'); open(D, 'a').write(todo[0] + '\n')
    if r: open(os.path.join(R, 'failed.txt'), 'a').write(todo[0] + '\n')
