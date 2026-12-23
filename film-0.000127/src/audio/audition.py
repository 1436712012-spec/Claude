import sys,time,numpy as np; from voicelab import *
k,n=int(sys.argv[1]),int(sys.argv[2]); t=kokoro(1); r=asr(1); T='在你按下播放之前，宇宙已经运行了一百三十八亿年。这中间，没有一件事，出过差错。'
for sid in range(3+k,t.num_speakers,n):
    a=t.generate(T,sid=sid,speed=0.88); x=np.array(a.samples,np.float32); m=dnsmos(x,a.sample_rate); p=pitch(x,a.sample_rate); c=cer(T,read(r,x,a.sample_rate))
    print(f'{sid},{m[0]:.3f},{m[1]:.3f},{m[2]:.3f},{p[0]:.0f},{p[1]:.2f},{c:.3f},{len(x)/a.sample_rate:.2f}',flush=True)
