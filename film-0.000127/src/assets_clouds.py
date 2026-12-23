"""Real cloud fields: GridSat-B1 infrared window, 3-hourly, 1980-. Clouds = colder than ERA5 2 m air temperature."""
import urllib.request,re,h5py,io,numpy as np,cv2,sys,os,datetime as D,numcodecs
from concurrent.futures import ThreadPoolExecutor as T
from assets_earth import save,S
_b=numcodecs.Blosc(); _t={}
def t2m(dt):
    i=int((dt-D.datetime(1959,1,1)).total_seconds()//21600); c=i//8
    if c not in _t:
        u=f"https://storage.googleapis.com/weatherbench2/datasets/era5/1959-2023_01_10-6h-240x121_equiangular_with_poles_conservative.zarr/2m_temperature/{c}.0.0"; _t[c]=np.frombuffer(_b.decode(urllib.request.urlopen(u,timeout=60).read()),'<f4').reshape(8,240,121)
    a=_t[c][i%8].T[::-1]; return np.roll(a,120,1) # lat N->S, lon -180..180
def gridsat(dt):
    p=f"data/{dt.year}/GRIDSAT-B1.{dt:%Y.%m.%d.%H}"; x=urllib.request.urlopen(f"https://noaa-cdr-gridsat-b1-pds.s3.amazonaws.com/?list-type=2&prefix={p}",timeout=60).read().decode(); k=re.findall(r"<Key>([^<]+)</Key>",x)[0]
    f=h5py.File(io.BytesIO(urllib.request.urlopen("https://noaa-cdr-gridsat-b1-pds.s3.amazonaws.com/"+k,timeout=120).read())); d=f['irwin_cdr']; a=d[0].astype(np.float32); bad=a==-31999; a=a*.01+200
    if bad.any(): a=cv2.inpaint((np.clip((a-170)/160,0,1)*65535).astype(np.uint16),bad.astype(np.uint8),5,cv2.INPAINT_NS).astype(np.float32)/65535*160+170 if bad.mean()<.12 else np.where(bad,np.nanmedian(a[~bad]),a)
    return a[::-1] # north up, lon -180..180, lat +70..-70
def cloudmap(dt,w=5143,h=2000):
    a=gridsat(dt); t=t2m(dt); H,W=a.shape; la=70-(np.arange(H)+.5)/H*140; lo=(np.arange(W)+.5)/W*360; mx,my=np.meshgrid((lo/1.5).astype(np.float32),((90-la)/1.5).astype(np.float32)); tt=cv2.remap(np.concatenate([t,t[:,:1]],1).astype(np.float32),mx,my,cv2.INTER_LINEAR)
    x=np.clip((tt-a-7)/58,0,1); o=x*x*(3-2*x); o=o**.72
    if (w,h)!=(W,H): o=cv2.resize(o,(w,h),interpolation=cv2.INTER_AREA)
    return (np.clip(o,0,1)*255).astype(np.uint8)
if __name__=='__main__':
    if sys.argv[1]=='one':
        dt=D.datetime.strptime(sys.argv[2],'%Y%m%d%H'); save(sys.argv[3],cloudmap(dt)); print('saved',sys.argv[3])
    else: # range start end stepHours prefix
        a,b=[D.datetime.strptime(s,'%Y%m%d%H') for s in sys.argv[2:4]]; st=int(sys.argv[4]); q=[a+D.timedelta(hours=st*i) for i in range(int((b-a).total_seconds()//3600//st)+1)]
        def j(i):
            n=f'{sys.argv[5]}{i:04d}.fimg'
            if os.path.exists(f'{S}/assets/{n}'): return
            for k in range(3):
                try: save(n,cloudmap(q[i],2572,1000)); return
                except Exception as e: er=e
            print('miss',q[i],er,flush=True)
        with T(4) as ex: list(ex.map(j,range(len(q))))
        print('range done',len(q))
