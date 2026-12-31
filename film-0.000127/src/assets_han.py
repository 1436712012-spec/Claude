"""900 straw hats: 30x30 column -> scatter -> 又 -> oracle-bone hand; plus the three drops of 氵 as an SDF."""
import numpy as np; from PIL import Image,ImageDraw,ImageFont; from scipy.ndimage import distance_transform_edt as edt,label,gaussian_filter; from scipy.optimize import linear_sum_assignment; from scipy.spatial import cKDTree
from assets_ink import fimg,S
R=1024; SZ=44.; g=np.random.default_rng(209) # glyph box = SZ metres
f=ImageFont.truetype(S+'/fonts/MaShanZheng-Regular.ttf',int(R*.98)); im=Image.new('L',(R,R),0); ImageDraw.Draw(im).text((R/2,R/2),'汉',font=f,fill=255,anchor='mm'); m=np.array(im)>127
lab,n=label(m); info=[]; 
for k in range(1,n+1):
    y,x=np.nonzero(lab==k); info.append((k,len(x),x.mean(),y.mean(),x.min(),x.max()))
print(info); left=np.isin(lab,[i[0] for i in info if i[2]<R*.36]); right=m&~left
def lloyd(mask,n,it=60):
    y,x=np.nonzero(mask); P=np.c_[x,y].astype(float); c=P[g.choice(len(P),n,replace=False)]
    for _ in range(it):
        _,i=cKDTree(c).query(P); w=np.bincount(i,minlength=n); c=np.c_[np.bincount(i,P[:,0],n),np.bincount(i,P[:,1],n)]/np.maximum(w,1)[:,None]
    return c
to=lambda c:np.c_[(c[:,0]/R-.5)*SZ,(.5-c[:,1]/R)*SZ]
you=to(lloyd(right,900))
# oracle-bone "hand": forearm rising from lower right, three fingers reaching left
h=Image.new('L',(R,R),0); d=ImageDraw.Draw(h)
def stroke(pts,w):
    p=np.array(pts,float)*R; t=np.linspace(0,1,len(p)); T=np.linspace(0,1,400); from scipy.interpolate import CubicSpline; c=CubicSpline(t,p)(T)
    for i,(x,y) in enumerate(c): r=w*R*(1-.25*abs(2*T[i]-1)**3); d.ellipse((x-r,y-r,x+r,y+r),fill=255)
stroke([(.86,.93),(.80,.76),(.72,.60),(.60,.44),(.47,.31),(.40,.14)],.034) # arm + middle finger
stroke([(.665,.52),(.55,.53),(.44,.50),(.35,.42)],.031)
stroke([(.735,.63),(.61,.70),(.48,.70),(.37,.64)],.031)
hm=np.array(h)>127; hand=to(lloyd(hm,900)); 
grid=np.stack(np.meshgrid(np.arange(30),np.arange(30)),-1).reshape(-1,2).astype(float); grid=(grid-14.5)*1.28+g.normal(size=(900,2))*.10; grid[:,1]+=0
def match(a,b): i,j=linear_sum_assignment(((a[:,None]-b[None])**2).sum(-1)); o=np.empty(len(a),int); o[i]=j; return b[o]
# scatter: outward ripple from the first man who moved
c0=grid[np.argmin((grid**2).sum(1))]; v=grid-c0; r=np.hypot(*v.T); a=np.arctan2(v[:,1],v[:,0])+g.normal(size=900)*.35; sc=c0+np.c_[np.cos(a),np.sin(a)]*(r*1.35+4.2+g.random(900)*3.0)[:,None]
y2=match(sc,you); h2=match(y2,hand); D=np.stack([grid,sc,y2,h2],1).astype(np.float32); D.tofile(S+'/assets/hats.bin'); print(D.shape,'nn spacing 又',cKDTree(you).query(you,2)[0][:,1].mean(),'hand',cKDTree(hand).query(hand,2)[0][:,1].mean())
sd=(edt(left)-edt(~left))*SZ/R; k=1; comp,nn=label(left); fimg('water.fimg',np.stack([gaussian_filter(sd,2.0),comp.astype(float)],-1).astype(np.float32)); print('drops',nn,[(np.nonzero(comp==k)[0].mean()/R,np.nonzero(comp==k)[1].mean()/R) for k in range(1,nn+1)])
W=700; pv=Image.new('L',(W*4,W),20); dd=ImageDraw.Draw(pv)
for k in range(4):
    for x,y in D[:,k]: X=W*k+W/2+x/40*W; Y=W/2-y/40*W; q=.42/40*W; dd.ellipse((X-q,Y-q,X+q,Y+q),fill=210)
pv.save(S+'/render/hats.png')
