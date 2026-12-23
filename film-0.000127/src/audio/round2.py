import sys,os; from voicelab import *
k,n=int(sys.argv[1]),int(sys.argv[2]); O=S+'/voice/r2'; os.makedirs(O,exist_ok=True); t=kokoro(1); r=asr(1)
L=['在你按下播放之前，宇宙已经运行了一百三十八亿年。这中间，没有一件事，出过差错。只要错一件，现在坐在这里的，就不是你。','世界总是习惯，把一个人，四舍五入。可未来，是从被舍掉的那一位，开始不同的。']
C=[16,28,22,30,80,88,67,58,92]
for sid in C[k::n]:
    for j,T in enumerate(L):
        a=t.generate(T,sid=sid,speed=0.86); x=np.array(a.samples,np.float32); sf.write(f'{O}/k{sid:03d}_{j}.wav',x,a.sample_rate); p=pitch(x,a.sample_rate); print(f'k{sid:03d}_{j} ovrl {dnsmos(x,a.sample_rate)[2]:.3f} f0 {p[0]:.0f} st {p[1]:.2f} cer {cer(T,read(r,x,a.sample_rate)):.3f} len {len(x)/a.sample_rate:.2f}',flush=True)
