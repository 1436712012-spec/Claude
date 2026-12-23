"""ERA5 slab loader + ctypes binding for tracer.cpp"""
import ctypes, datetime as D, numpy as np, numcodecs, os, concurrent.futures as cf
S=os.environ.get('FILM_SCRATCH','/tmp/claude-0/s/515785261087/scratchpad')
LEV=[70,100,150,200,250,300,400,500,600,700,775,850,900,950,1000]
NX,NY=512,256; T0=D.datetime(1959,1,1)
hour=lambda *a:(D.datetime(*a)-T0).total_seconds()/3600
date=lambda h:T0+D.timedelta(hours=float(h))
lib=ctypes.CDLL(f'{S}/data/libtracer.so'); F=ctypes.POINTER(ctypes.c_float); Dp=ctypes.POINTER(ctypes.c_double); U=ctypes.POINTER(ctypes.c_uint64)
lib.advance.argtypes=[F,F,F,ctypes.c_int,ctypes.c_int,F]+[ctypes.c_double]*6+[ctypes.c_int,ctypes.c_int64,F,F,F,F,F,Dp,U]
bl=numcodecs.Blosc(); _c={}
def rd(f): return np.frombuffer(bl.decode(open(f,'rb').read()),'<f4')
def chunk(c):
    out=np.empty((48,len(LEV),NX,NY,3),np.float32)
    def one(a):
        i,v,j,L=a; out[:,j,:,:,i]=rd(f'{S}/data/wind/{v}_{c}_{L}.bl').reshape(48,NX,NY)
    with cf.ThreadPoolExecutor(4) as ex: list(ex.map(one,[(i,v,j,L) for i,v in enumerate('uvw') for j,L in enumerate(LEV)]))
    ps=rd(f'{S}/data/wind/surface_pressure_{c}.bl').reshape(48,NX,NY); pb=rd(f'{S}/data/wind/boundary_layer_height_{c}.bl').reshape(48,NX,NY)
    return out,ps,pb
class Wind:
    """streams 48 h slabs, each extended by the first hour of the next one"""
    def __init__(s): s.c=None; s.k={}
    def slab(s,c):
        if s.c!=c:
            for q in list(s.k):
                if q not in (c,c+1): del s.k[q]
            for q in (c,c+1):
                if q not in s.k: s.k[q]=chunk(q)
            s.d=None; s.d=[np.concatenate([x,y[:1]]) for x,y in zip(s.k[c],s.k[c+1])]; s.c=c
        return s.d
def resort(P):
    """spatially coherent ordering -> far fewer cache misses"""
    k=(P['p']/7000).astype(np.int64)*10**9+(P['lon']/2.8).astype(np.int64)*10**6+((P['lat']+90)/1.4).astype(np.int64)*1000
    o=np.argsort(k,kind='stable')
    for q in P: P[q]=P[q][o]
LAT=np.linspace(-90+90/256,90-90/256,256)  # equiangular_conservative cell centres
def ptr(a,t): return a.ctypes.data_as(t)
def run(w,P,t0,t1,dt=1200.,hook=None,every=6.):
    lev=np.array(LEV,np.float32)*100; t=t0; d=1 if t1>t0 else -1; n=0
    while (t1-t)*d>1e-6:
        c=int((t+1e-6*d)//48); uvw,ps,pb=w.slab(c)
        e=min(t1,(c+1)*48.,(np.floor((t+1e-6)/every)+1)*every) if d>0 else max(t1,c*48.,(np.ceil((t-1e-6)/every)-1)*every)
        if n%4==0: resort(P)
        lib.advance(ptr(uvw,F),ptr(ps,F),ptr(pb,F),49,len(LEV),ptr(lev,F),float(LAT[0]),float(LAT[1]-LAT[0]),c*48.,t,e,dt,d,len(P['lon']),ptr(P['lon'],F),ptr(P['lat'],F),ptr(P['p'],F),ptr(P['u'],F),ptr(P['v'],F),ptr(P['t'],Dp),ptr(P['r'],U))
        t=e; n+=1
        if hook: hook(t,P,w)
def seed(n,lon,lat,p,t,spread=0.02,s=1):
    g=np.random.default_rng(s); f=np.float32
    return dict(lon=(lon+spread*g.standard_normal(n)).astype(f),lat=(lat+spread*g.standard_normal(n)).astype(f),p=np.full(n,p,f)+(200*g.random(n)).astype(f),
                u=np.zeros(n,f),v=np.zeros(n,f),t=np.broadcast_to(np.asarray(t,np.float64),(n,)).copy(),r=g.integers(1,2**63,n,dtype=np.uint64))
def gc(lo,la,LO,LA):
    r=np.pi/180; a=np.sin((la-LA)*r/2)**2+np.cos(la*r)*np.cos(LA*r)*np.sin((lo-LO)*r/2)**2; return 6371*2*np.arcsin(np.sqrt(np.clip(a,0,1)))
