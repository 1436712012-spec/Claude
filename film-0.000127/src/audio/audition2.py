import sys,soundfile as sf; from voice import *; from narration import lines; from voicelab import dnsmos,asr,read,cer,pitch
C={'67':({67:1},1),'67d':({67:1},1.05),'88':({88:1},1),'88d':({88:1},1.05),'mix':({67:.4,88:.6},1),'mixd':({67:.4,88:.6},1.05)}
O=S+'/voice/r4'; os.makedirs(O,exist_ok=True); pick=['a1','c3','e3','f2','h6']; L={i:(sp,t) for i,sp,t,_ in lines()}; names=sys.argv[1:] or list(C); rec=asr(1)
for n in names:
    m,lo=C[n]; r=[]
    for i in pick:
        sp,t=L[i]; x,c=speak(t,m,sp,lo,1); sf.write(f'{O}/{n}_{i}.wav',x,24000); txt=''.join(k['text'] for k in c); r.append((*dnsmos(x,24000),cer(txt,read(rec,x,24000)),*pitch(x,24000)))
    r=np.array(r); print(n,'sig %.2f bak %.2f ovrl %.2f cer %.3f f0 %.0f st %.1f'%tuple(r.mean(0)),flush=True)
