"""Render the narration: one take per line, silences opened up exactly where the script asks, then level-matched.
usage: make_vo.py [ids...]   -> $S/vo/<id>.wav (24 kHz) + $S/vo/vo.json (clause, syllable and subtitle-card times)"""
import sys,json,soundfile as sf; from voice import *; from narration import lines
MIX={67:.4,88:.6}; LOW=1.03; SR=24000; O=S+'/vo'; os.makedirs(O,exist_ok=True)
HN={0:'零',1:'一',2:'二',3:'三',4:'四',5:'五',6:'六',7:'七',8:'八',9:'九'}
def hanzi(n): # 0..9999
    if n<10: return HN[n]
    s=''; z=False
    for d,u in((1000,'千'),(100,'百'),(10,'十'),(1,'')):
        q=n//d%10
        if q: s+=('零' if z and s else '')+('' if d==10 and q==1 and not s else HN[q] if not(d>=100 and q==2) else '两')+u; z=False
        else: z=True
    return s
def quiet(x,a,b): # quietest 20 ms inside [a,b] seconds
    w=int(.02*SR); i0=int(a*SR); i1=max(i0+w+1,int(b*SR)); e=np.convolve(x[i0:i1]**2,np.ones(w)/w,'valid'); return i0+int(np.argmin(e))+w//2 if len(e) else (i0+i1)//2
def take(i,sp,text,sub,n=None):
    x,cl=speak(text,MIX,sp,LOW,2); out=[]; cut=0; off=0.; f=int(.008*SR); ramp=np.linspace(0,1,f,dtype=np.float32)
    for k,c in enumerate(cl):
        for q in('t0','t1'): c[q]+=off
        c['syl']=[(a+off,b+off) for a,b in c['syl']]; p=c.pop('pause')
        if c['gap']>0 and k<len(cl)-1:
            m=quiet(x,*p); seg=x[cut:m].copy(); seg[-f:]*=ramp[::-1]; 
            if cut: seg[:f]*=ramp
            out+=[seg,np.zeros(int(c['gap']*SR),np.float32)]; cut=m; off+=int(c['gap']*SR)/SR
    seg=x[cut:].copy(); 
    if cut: seg[:f]*=ramp
    out.append(seg); y=np.concatenate(out)
    act=np.abs(y)>10**(-38/20)*np.abs(y).max(); r=np.sqrt((y[act]**2).mean()); y=y*(10**(-23/20)/r) # speech-active level -23 dBFS
    cards=[]; s=sub.replace('@N@',f'{n:,}' if n else '?').split('/'); g=[k for k,c in enumerate(cl) if c['card']]; assert len(g)==len(s),(i,len(g),len(s))
    for q,a in enumerate(g): b=g[q+1] if q+1<len(g) else len(cl); cards.append((s[q],cl[a]['t0'],cl[b-1]['t1']))
    for c in cl: c.pop('card')
    e=np.sqrt(np.convolve(y**2,np.ones(480)/480,'same')); a=np.where(e>10**(-48/20))[0]; i0=max(0,a[0]-int(.05*SR)); i1=min(len(y),a[-1]+int(.30*SR)); y=y[i0:i1].copy(); y[:240]*=np.linspace(0,1,240); y[-2400:]*=np.linspace(1,0,2400); z=i0/SR # trim to the voice itself
    for c in cl: c['t0']-=z; c['t1']-=z; c['syl']=[(a-z,b-z) for a,b in c['syl']]
    cards=[(q,a-z,b-z) for q,a,b in cards]
    sf.write(f'{O}/{i}.wav',y.astype(np.float32),SR,subtype='FLOAT'); return dict(dur=len(y)/SR,clauses=cl,cards=cards)
if __name__=='__main__':
    h=S+'/data/hits.json'; n=json.load(open(h))['n'] if os.path.exists(h) else None; J=json.load(open(O+'/vo.json')) if os.path.exists(O+'/vo.json') else {}
    want=sys.argv[1:]
    for i,sp,t,s in lines(hanzi(n) if n else '十六'):
        if want and i not in want: continue
        J[i]=take(i,sp,t,s,n); print(i,'%.2f'%J[i]['dur'],flush=True)
    json.dump(J,open(O+'/vo.json.tmp','w'),ensure_ascii=False,indent=1); os.replace(O+'/vo.json.tmp',O+'/vo.json'); print('total',round(sum(v['dur'] for v in J.values()),1))
