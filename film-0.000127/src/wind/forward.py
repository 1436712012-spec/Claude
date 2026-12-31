# ten million fates of one wingbeat: 27.0S 30.0E, 2022-11-08 12:00 UTC (14:00 in South Africa) -> Lusail, 2022-12-18 17:44 UTC
import numpy as np, time, os
from windlib import *
SITE=(30.0,-27.0); A=hour(2022,11,8,12); T=hour(2022,12,18,17)+44/60; LUS=(51.4905,25.4209); N=10_000_000
def start(n=N):
    P=seed(n,*SITE,90000.,A,spread=0.004,s=20221108) # wingbeat scale is far below the grid: ~400 m cloud, just above the ground
    P['id']=np.arange(n,dtype=np.int64); return P
if __name__=='__main__':
    CK=S+'/data/fwd_ck.npz'; w=Wind(); w.slab(int(A//48)); d=w.d; i=int(SITE[0]/360*512); j=int((SITE[1]+90)/180*256); ps=float(d[1][int(A%48)][i,j]); print('surface pressure',ps,'pbl',float(d[2][int(A%48)][i,j]),flush=True)
    P=start(); P['p'][:]=ps-600-(400*np.random.default_rng(8).random(N)).astype(np.float32); t=A
    if os.path.exists(CK): z=np.load(CK); P={k:z[k] for k in P}; t=float(z['h']); print('resume',date(t),flush=True)
    t0=time.time()
    def hook(h,P,w):
        if abs(h%96)<1e-6: np.savez(CK+'.tmp.npz',h=h,**P); os.replace(CK+'.tmp.npz',CK)
        if abs(h%24)<1e-6: x=P['lat'][::97]; print(date(h),f'NH {100*(x>0).mean():.2f}%  {time.time()-t0:.0f}s',flush=True)
    run(w,P,t,T,hook=hook,every=6.)
    d=gc(P['lon'],P['lat'],*LUS); k=d<400; np.savez(S+'/data/fwd_end.npz',id=P['id'][k],d=d[k],lon=P['lon'][k],lat=P['lat'][k],p=P['p'][k]); 
    np.savez(S+'/data/fwd_all.npz',lon=P['lon'].astype(np.float32),lat=P['lat'].astype(np.float32),id=P['id'].astype(np.int32))
    for r in (25,40,50,60,75,100,150,200,300): print('within',r,'km:',int((d<r).sum()),flush=True)
    print('done',round(time.time()-t0),flush=True)
