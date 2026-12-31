"""Pacific surprise of 1972: monthly ERA5 sea-surface temperature anomalies (against 1961-1990), 128 = 0, 16 counts per degC."""
import urllib.request,numpy as np,numcodecs,datetime as D,cv2; from concurrent.futures import ThreadPoolExecutor as T; from assets_ink import fimg
B="https://storage.googleapis.com/weatherbench2/datasets/era5/1959-2023_01_10-6h-240x121_equiangular_with_poles_conservative.zarr/sea_surface_temperature/"; b=numcodecs.Blosc()
def get(y,m,d=15):
    c=int((D.datetime(y,m,d)-D.datetime(1959,1,1)).total_seconds()//21600)//8
    for k in range(4):
        try: a=np.frombuffer(b.decode(urllib.request.urlopen(B+f'{c}.0.0',timeout=60).read()),'<f4').reshape(8,240,121); return a.mean(0)
        except Exception as e: er=e
    raise er
with T(16) as ex:
    cl={m:np.nanmean(np.stack(list(ex.map(lambda y:get(y,m),range(1961,1991)))),0) for m in range(1,13)}
    an=[np.stack(list(ex.map(lambda q:get(1972+(m-1)//12,(m-1)%12+1,q),(5,15,25)))).mean(0)-cl[(m-1)%12+1] for m in range(1,15)]
for i,a in enumerate(an):
    a=a.T[::-1]; a=np.roll(a,120,1); bad=~np.isfinite(a); v=np.where(bad,0,a).astype(np.float32); w=(~bad).astype(np.float32); k=(0,0); 
    pad=lambda x:np.concatenate([x[:,-8:],x,x[:,:8]],1); V=cv2.GaussianBlur(pad(v),k,1.0); W=cv2.GaussianBlur(pad(w),k,1.0); f=np.where(pad(w)>0,pad(v),V/np.maximum(W,1e-3))*np.clip(W*3,0,1); g=cv2.resize(f,None,fx=6,fy=6,interpolation=cv2.INTER_CUBIC)[3:-3,48:-48]; g=cv2.resize(g,(1440,720)); fimg(f'sst72_{i:02d}.fimg',np.clip(128+16*g,0,255).astype(np.uint8))
    lo=lambda x:int((x+180)*4); la=lambda y:int((90-y)*4); print(1972+i//12,i%12+1,'Nino1+2 %.2f'%g[la(0):la(-10),lo(-90):lo(-80)].mean(),'Nino3.4 %.2f'%g[la(5):la(-5),lo(-170):lo(-120)].mean(),'max %.2f'%g[la(10):la(-20),lo(-180):lo(-75)].max(),flush=True)
