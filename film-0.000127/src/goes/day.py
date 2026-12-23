# storm-centred, solar-zenith-normalised visible + IR sequence of Hurricane Lorenzo, 2019-09-26 09:20-20:00 UTC
from crop import *
from concurrent.futures import ThreadPoolExecutor as T
import os,time
G={(9,30):(-39.09,15.19),(10,10):(-39.42,15.07),(11,0):(-39.55,15.19),(12,0):(-39.74,15.37),(18,30):(-40.61,16.09),(19,40):(-40.64,16.42)}
hs=np.array([a+b/60 for a,b in G]); lo=np.array([v[0] for v in G.values()]); la=np.array([v[1] for v in G.values()])
pl=np.polyfit(hs,lo,2); pa=np.polyfit(hs,la,2) # smooth storm track
def cosz(h,m,lon,lat):
    d=269; dec=np.radians(-23.44*np.cos(2*np.pi*(d+10)/365.25)); B=2*np.pi*(d-81)/364; eot=9.87*np.sin(2*B)-7.53*np.cos(B)-1.5*np.sin(B); H=np.radians(15*(h+m/60+5/60+eot/60-12)+lon); return np.sin(np.radians(lat))*np.sin(dec)+np.cos(np.radians(lat))*np.cos(dec)*np.cos(H)
def job(a):
    h,m=a; t=h+m/60; c=(np.polyval(pl,t),np.polyval(pa,t)); N=2400; K=600
    out=f'lor/v_{h:02d}{m:02d}.npy'
    if os.path.exists(out): return a,'cached'
    try:
        im,k=get(2019269,h,m,2,c[0],c[1],K,N); ir,_=get(2019269,h,m,13,c[0],c[1],K,600)
    except Exception as e: return a,repr(e)[:90]
    yy,xx=np.meshgrid(np.linspace(K,-K,N),np.linspace(-K,K,N),indexing='ij'); cz=cosz(h,m,c[0]+xx/111.2/np.cos(np.radians(c[1])),c[1]+yy/111.2)
    im=im/np.maximum(cz,0.10)
    np.save(out,(np.clip(im/1.6,0,1)*65535).astype(np.uint16)); np.save(f'lor/i_{h:02d}{m:02d}.npy',ir.astype(np.float16)); return a,f'cz {cosz(h,m,*c):.2f} p50 {np.median(im):.2f}'
js=[(h,m) for h in range(9,20) for m in range(0,60,10) if (h,m)>=(9,20)]; t=time.time()
with T(5) as ex:
    for a,r in ex.map(job,js): print(a,r,round(time.time()-t),flush=True)
