import numpy as np, json, urllib.request, time
from windlib import *
# latitude axis sanity check against the dataset itself
z=rd  # noqa
u=urllib.request.urlopen("https://storage.googleapis.com/weatherbench2/datasets/era5/1959-2023_01_10-full_37-1h-512x256_equiangular_conservative.zarr/latitude/0").read()
la=np.frombuffer(bl.decode(u),'<f8'); print('lat axis',la[:3],la[-2:],'mine',LAT[:3]); assert abs(la[0]-LAT[0])<1e-3
REL=(30.2,-29.3); LUS=(51.4905,25.4209); T=hour(2022,12,18,17)+44/60
days=[hour(2022,11,18,10)+24*k for k in range(21)]; N=250_000
P=seed(N*21,*REL,86000.,np.repeat(days,N)); w=Wind(); t=time.time()
print('surface pressure at release',w.slab(int(days[0]//48))[1][10,int(REL[0]/360*512),int((REL[1]+90)/180*256)]/100,'hPa',flush=True)
run(w,P,days[0],T,hook=lambda h,P:print(date(h),round(time.time()-t),'s',flush=True),every=96)
d=gc(P['lon'],P['lat'],*LUS)
for k in range(21):
    s=slice(k*N,(k+1)*N); q=d[s]; nh=(P['lat'][s]>0).mean()
    pr=P['p'][s][q<150]/100
    print(date(days[k]).strftime('%m-%d'),'NH frac %.4f'%nh,'hits<150km',(q<150).sum(),'<75km',(q<75).sum(),'median p',round(float(np.median(pr))) if len(pr) else None)
np.savez(S+'/data/explore.npz',**P)
