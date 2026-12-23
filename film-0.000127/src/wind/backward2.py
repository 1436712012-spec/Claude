# refine: exact places/hours in South Africa whose boundary-layer air later passed over Lusail at 17:44Z 18 Dec
import numpy as np, time
from windlib import *
LUS=(51.4905,25.4209); T=hour(2022,12,18,17)+44/60; N=3_000_000
P=seed(N,*LUS,50000.,T,spread=0.35,s=77); g=np.random.default_rng(5); P['p'][:]=(10000+90000*g.random(N)).astype(np.float32)
import os
CK=S+'/data/back2_ck.npz'; start=T; keep=[]
if os.path.exists(CK):
    z=np.load(CK); P={k:z[k] for k in P}; start=float(z['h']); keep=[z['keep']] if len(z['keep']) else []; print('resume',date(start),flush=True)
w=Wind(); t0=time.time()
def hook(h,P,w):
    if abs(h%96)<1e-6 and h!=start: np.savez(CK+'.tmp.npz',h=h,keep=np.concatenate(keep) if keep else np.zeros((0,4)),**P); os.replace(CK+'.tmp.npz',CK)
    if h>hour(2022,11,14): 
        if abs(h%48)<1e-6: print(date(h),round(time.time()-t0),'s',flush=True)
        return
    m=(P['lon']>16)&(P['lon']<33.5)&(P['lat']>-35)&(P['lat']<-22); i=np.flatnonzero(m); c=int((h+1e-6)//48); ps=w.d[1][min(48,int(h-c*48))]
    PS=ps[(P['lon'][i]/360*512).astype(int)%512,np.clip(((P['lat'][i]+90)/180*256).astype(int),0,255)]; i=i[P['p'][i]>PS-15000]
    keep.append(np.c_[np.full(len(i),h),P['lon'][i],P['lat'][i],P['p'][i]])
run(w,P,start,hour(2022,11,5),hook=hook,every=3.)
np.save(S+'/data/back2.npy',np.concatenate(keep)); print('done',round(time.time()-t0),flush=True)
