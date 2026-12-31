# Where did the air above Lusail at 17:44 UTC on 18 Dec 2022 come from?
import numpy as np, time
from windlib import *
LUS=(51.4905,25.4209); T=hour(2022,12,18,17)+44/60; N=2_000_000
P=seed(N,*LUS,50000.,T,spread=0.35); g=np.random.default_rng(3); P['p'][:]=(10000+90000*g.random(N)).astype(np.float32)
w=Wind(); t0=time.time(); log=[]
yy,xx=np.meshgrid(np.arange(-34.5,-22,1.0),np.arange(17,33,1.0),indexing='ij')
def hook(h,P,w):
    c=int((h+1e-6)//48); ps=w.d[1][min(48,int(h-c*48))]
    PS=ps[(P['lon']/360*512).astype(int)%512,np.clip(((P['lat']+90)/180*256).astype(int),0,255)]
    low=P['p']>PS-12000
    sa=low&(P['lon']>17)&(P['lon']<33)&(P['lat']>-34.8)&(P['lat']<-22)
    kz=low&(gc(P['lon'],P['lat'],30.2,-29.3)<250)
    log.append((h,sa.sum(),kz.sum(),(P['lat']<0).mean()))
    if abs(h%24)<1e-6: print(date(h).strftime('%m-%d %H'),'SH %.4f'%log[-1][3],'S.Africa PBL',log[-1][1],'KZN PBL',log[-1][2],round(time.time()-t0),'s',flush=True)
run(w,P,T,hour(2022,10,18),hook=hook,every=6.)
np.save(S+'/data/back.npy',np.array(log)); np.savez(S+'/data/back_end.npz',**P)
b=np.array(log); k=np.argsort(-b[:,2])[:10]; print('best KZN release times:'); [print(date(b[i,0]),int(b[i,1]),int(b[i,2])) for i in k]
