"""Pack Earth textures for the renderer (FIMG container)."""
import numpy as np,cv2,struct,os,sys
S=os.environ.get('FILM_SCRATCH','/tmp/claude-0/s/515785261087/scratchpad'); A=S+'/assets'; os.makedirs(A,exist_ok=True)
def save(name,a):
    a=np.ascontiguousarray(a); a=a[...,None] if a.ndim==2 else a; t={'float32':0,'uint8':1,'uint16':2,'float16':3}[a.dtype.name]
    with open(f'{A}/{name}','wb') as f: f.write(b'FIMG'+struct.pack('<4i',a.shape[1],a.shape[0],a.shape[2],t)); f.write(a.tobytes())
if __name__=='__main__':
    E=S+'/data/earth/'; day=cv2.imread(E+'day8k.jpg')[:,:,::-1]; n=cv2.imread(E+'night8k.jpg').astype(np.float32)[:,:,::-1]
    l=np.clip((.4*n[...,0]+.45*n[...,1]+.15*n[...,2]-46)/190,0,1); save('earth_a.fimg',np.dstack([day,(np.sqrt(l)*255).astype(np.uint8)]))
    h=np.load(E+'dem8k.npy').astype(np.float32); H,W=h.shape; land=np.clip(h,0,None); lat=np.radians(90-(np.arange(H)+.5)/H*180)[:,None]; dx=2*np.pi*6371e3/W*np.maximum(np.cos(lat),.08); dy=np.pi*6371e3/H
    sm=cv2.GaussianBlur(land,(0,0),.7); gx=(np.roll(sm,-1,1)-np.roll(sm,1,1))/(2*dx); gy=(np.roll(sm,1,0)-np.roll(sm,-1,0))/(2*dy); k=22.; nx=np.clip(-gx*k,-1,1); ny=np.clip(-gy*k,-1,1)
    lum=day.astype(np.float32); water=((lum[...,2]>lum[...,0]*1.6)&(h<=60)).astype(np.float32); water=np.maximum(water,(h<-3).astype(np.float32)); water=cv2.GaussianBlur(water,(0,0),.8)
    save('earth_b.fimg',np.dstack([128+127*nx,128+127*ny,np.sqrt(land/9000)*255,water*255]).clip(0,255).astype(np.uint8)); print('ok')
