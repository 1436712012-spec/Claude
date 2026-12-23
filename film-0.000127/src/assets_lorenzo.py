"""Hurricane Lorenzo, 26 Sep 2019: stabilise the eye, then flow-interpolate real 10-min GOES-16 frames to film cadence."""
import numpy as np,cv2,glob,os,sys
from concurrent.futures import ProcessPoolExecutor as P
from assets_earth import save,S
D=S+'/data/goes/lor/'; NF=int(os.environ.get('LOR_FRAMES','240')); OUT=2000
fs=sorted(glob.glob(D+'v_*.npy')); ts=[int(f[-8:-6])*60+int(f[-6:-4]) for f in fs]
def rdv(i): return np.load(fs[i]).astype(np.float32)/65535*1.6
def rdi(i): return np.nan_to_num(np.load(fs[i].replace('v_','i_')).astype(np.float32),nan=290)
def track():
    c=[]
    for i in range(len(fs)):
        t=rdi(i); b=cv2.GaussianBlur(t,(0,0),1.6); y,x=np.mgrid[-300:300,-300:300]; ring=cv2.GaussianBlur((t<218).astype(np.float32),(0,0),14); s=np.where((np.hypot(x,y)<45)&(ring>.45),b,0); k=np.argmax(s); yy,xx=np.unravel_index(k,s.shape); w=np.exp(-((x-(xx-300))**2+(y-(yy-300))**2)/(2*6**2))*np.clip(b-225,0,None); c.append(((x*w).sum()/max(w.sum(),1e-6),(y*w).sum()/max(w.sum(),1e-6),s.flat[k]))
    return np.array(c) # px offsets on the 600 grid (2 km)
def pair(a):
    i,off=a; g=lambda k:warpc(k,off[k]); A,B=[cv2.resize(g(k),(1000,1000),interpolation=cv2.INTER_AREA) for k in (i,i+1)]
    q=lambda z:np.clip((z**.6)*235,0,255).astype(np.uint8); d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setFinestScale(1); d.setVariationalRefinementIterations(8); f=d.calc(q(A),q(B),None); b=d.calc(q(B),q(A),None)
    return i,cv2.GaussianBlur(f,(0,0),3).astype(np.float16),cv2.GaussianBlur(b,(0,0),3).astype(np.float16)
def warpc(k,o,ir=False):
    a=rdi(k) if ir else rdv(k); s=1 if ir else 4; M=np.float32([[1,0,-o[0]*s],[0,1,-o[1]*s]]); return cv2.warpAffine(a,M,a.shape[::-1],flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def make(a):
    n,i,t,off,F,B=a; h=OUT; yy,xx=np.mgrid[0:h,0:h].astype(np.float32); s=2400/1000; c0=(2400-h)/2
    fx,fy=[cv2.resize(F[...,k].astype(np.float32),(2400,2400))[int(c0):int(c0)+h,int(c0):int(c0)+h]*s for k in (0,1)]; bx,by=[cv2.resize(B[...,k].astype(np.float32),(2400,2400))[int(c0):int(c0)+h,int(c0):int(c0)+h]*s for k in (0,1)]
    A=cv2.remap(warpc(i,off[i]),xx+c0-t*fx,yy+c0-t*fy,cv2.INTER_LINEAR); C=cv2.remap(warpc(i+1,off[i+1]),xx+c0-(1-t)*bx,yy+c0-(1-t)*by,cv2.INTER_LINEAR); im=A*(1-t)+C*t
    g=np.log(np.clip(im,.02,2)); b1=cv2.GaussianBlur(g,(0,0),5); b2=cv2.GaussianBlur(cv2.resize(g,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA),(0,0),11); b2=cv2.resize(b2,(h,h)); b3=cv2.GaussianBlur(cv2.resize(g,None,fx=.125,fy=.125,interpolation=cv2.INTER_AREA),(0,0),28); b3=cv2.resize(b3,(h,h)); im=np.exp(b3*.92-.10+1.9*(b2-b3)+2.1*(b1-b2)+1.55*(g-b1)) # multi-scale local contrast
    save(f'lor/v{n:04d}.fimg',(np.clip(im/1.3,0,1)**.5*255).astype(np.uint8))
    I=warpc(i,off[i],1)*(1-t)+warpc(i+1,off[i+1],1)*t; z=np.clip((298-cv2.GaussianBlur(I,(0,0),1.0))/6.6,0,16.5); z=z[50:550,50:550]; save(f'lor/h{n:04d}.fimg',(z/16.5*255).astype(np.uint8)); return n
if __name__=='__main__':
    os.makedirs(S+'/assets/lor',exist_ok=True); o=track(); np.set_printoptions(precision=1,suppress=True); good=o[:,2]>262; t=np.array(ts,float); print(len(fs),'frames; eye found in',good.sum())
    w=np.where(good,1.,.02); off=np.stack([np.polyval(np.polyfit(t,o[:,k],6,w=w),t) for k in (0,1)],1); print('residual km',np.abs((o[good,:2]-off[good])*2).mean(0),'max offset km',np.abs(off*2).max(0))
    with P(4) as ex:
        FL={i:(f,b) for i,f,b in ex.map(pair,[(i,off) for i in range(len(fs)-1)])}
        q=np.linspace(0,len(fs)-1.001,NF); jobs=[(n,int(v),float(v-int(v)),off,*FL[int(v)]) for n,v in enumerate(q)]
        for k in ex.map(make,jobs,chunksize=2): pass
    print('done',NF)
