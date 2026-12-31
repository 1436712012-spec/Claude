"""Ink: typewriter glyph SDF atlas, a page of real Lorenz-63 output, single-stroke handwriting paths, title & subtitle glyphs."""
import numpy as np,sys,struct; from PIL import Image,ImageDraw,ImageFont; from scipy.ndimage import distance_transform_edt as edt
from assets_earth import save,S
F=S+'/fonts/'
def fimg(name,a):
    a=np.asarray(a); a=a[...,None] if a.ndim==2 else a; t={'float32':0,'uint8':1,'uint16':2,'float16':3}[a.dtype.name]
    open(f'{S}/assets/{name}','wb').write(b'FIMG'+struct.pack('<4i',a.shape[1],a.shape[0],a.shape[2],t)+a.tobytes())
def sdf(m,ppu): return ((edt(m)-edt(~m))/ppu).astype(np.float32)
def glyphs(font=F+'CourierPrime-Regular.ttf',chars='0123456789.-',cell=(384,640)):
    W,H=cell; f=ImageFont.truetype(font,int(W/0.6)); out=[]  # advance = .6 em -> cell width = 1 pitch
    for c in chars:
        im=Image.new('L',(W,H),0); d=ImageDraw.Draw(im); d.text((0,H*0.80),c,font=f,fill=255,anchor='ls'); out.append(sdf(np.array(im)>127,W))
    fimg('typeglyph.fimg',np.concatenate(out,1)) # H x (12*W)
def lorenz(x0,n,dt=.01):
    s=np.array([x0,1.,0.]) ; o=[]
    def f(v): return np.array([10*(v[1]-v[0]),v[0]*(28-v[2])-v[1],v[0]*v[1]-8/3*v[2]])
    for i in range(n):
        o.append(s.copy()); k1=f(s);k2=f(s+dt/2*k1);k3=f(s+dt/2*k2);k4=f(s+dt*k3); s=s+dt/6*(k1+2*k2+2*k3+k4)
    return np.array(o)
def page(ppu=112,cols=46,rows=15):
    """printout context. row r=0 is the hero row (left blank from col 0..7); pitch 1 unit, leading 1.72 units"""
    f=ImageFont.truetype(F+'CourierPrime-Regular.ttf',int(ppu/0.6)); W,H=int(cols*ppu),int(rows*1.72*ppu); im=Image.new('L',(W,H),0); d=ImageDraw.Draw(im); tr=lorenz(.506127,4000); g=np.random.default_rng(4)
    for r in range(rows-3):
        v=tr[(r*37)%4000]/np.array([20,28,50]); v2=tr[(r*37+500)%4000]/np.array([20,28,50]); L=[f'{x: .6f}'.replace('-0.','-.').rjust(9) for x in (*v,*v2)]; y=(r+1)*1.72*ppu
        x=0
        for j,s in enumerate(L):
            for c in s:
                if c!=' ' and not (r==rows-4 and j<1): d.text((x+g.normal()*ppu*.012,y+g.normal()*ppu*.014),c,font=f,fill=int(205+50*g.random()),anchor='ls')
                x+=ppu
            x+=ppu*1.
    fimg('page.fimg',np.array(im)); print('page',W,H,'hero row',rows-4)
def hand(lines,name='hand.fimg'):
    """pen trajectories: x,y (units: x-height ~1), pen-down flag, cumulative time"""
    from HersheyFonts import HersheyFonts
    h=HersheyFonts(); h.load_default_font('scripts'); h.normalize_rendering(1.); g=np.random.default_rng(12); P=[]; t=0.; last=None
    for li,(txt,ox,oy,sl) in enumerate(lines):
        st=[np.array(s,float) for s in h.strokes_for_text(txt)]; st=[s for s in st if len(s)]
        for s in st:
            L=np.r_[0,np.cumsum(np.hypot(*np.diff(s,axis=0).T))]; n=max(2,int(L[-1]/.012)); u=np.linspace(0,L[-1],n); q=np.c_[np.interp(u,L,s[:,0]),np.interp(u,L,s[:,1])]
            for _ in range(10): q[1:-1]=.25*q[:-2]+.5*q[1:-1]+.25*q[2:]
            w=np.cumsum(g.normal(size=(n,2)),0)*.0016; w-=np.linspace(0,1,n)[:,None]*w[-1]; q=q+w+g.normal(size=2)*.012; q[:,0]+=q[:,1]*.12; q[:,1]+=.035*np.sin(q[:,0]*.7+li)
            c,s_=np.cos(sl),np.sin(sl); q=np.c_[ox+c*q[:,0]-s_*q[:,1],oy+s_*q[:,0]+c*q[:,1]]
            if last is not None: t+=.05+.045*np.hypot(*(q[0]-last))
            sp=np.hypot(*np.gradient(q,axis=0).T); curv=np.abs(np.gradient(np.unwrap(np.arctan2(*np.gradient(q,axis=0).T[::-1])))); v=5.2/(1+6*np.convolve(curv,np.ones(9)/9,'same')); dt=np.r_[0,(sp[1:]/v[1:])]; tt=t+np.cumsum(dt); P+= [np.c_[q,np.ones(n),tt]]; t=tt[-1]; last=q[-1]; P[-1][0,2]=0
    P=np.concatenate(P).astype(np.float32); P.tofile(f'{S}/assets/{name}'); print(name,P.shape,'secs',t,P[:,:2].min(0),P[:,:2].max(0))
if __name__=='__main__':
    glyphs(); page(); hand([('En Barcelona, a 14 de diciembre',0,0,.02),('del 2000 y en presencia de los',.15,-1.75,.015),('y a pesar de algunas opiniones',.05,-3.5,.02)])
    a=lorenz(.506127,6000,.005); b=lorenz(.506,6000,.005); d=np.linalg.norm(a-b,axis=1); print('first |d|>1 at t=',np.argmax(d>1)*.005,' >10 at',np.argmax(d>10)*.005)
