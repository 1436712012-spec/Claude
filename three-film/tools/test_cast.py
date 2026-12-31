import sys, time, numpy as np
from PIL import Image
sys.path.insert(0, '.')
from kino.engine import *; from kino.human import cast, CAST; from kino.mocap import Actor, clip; from kino.build import *
K=Kino(1600,760); m=Mesh(); m.ground(-40,40,-60,30,(2,2),0,(.5,.5,.52),(0,.8,0,0)); K.add_set('street',m.done())
names=sys.argv[1].split(','); B={n:cast(n) for n in names}; [K.add_body(n,B[n]) for n in names]
A=[]; k=0
for i,n in enumerate(names):
    for h in (0.,2.2): A.append((n,Actor(B[n],'91_18',t0=3,heading=h,pos=((k-(len(names)*2-1)/2)*.82,0,0),stay=True))); k+=1
def scene(t): return Shot(Cam((0,1.15,6.6),(0,.92,0),38),[Light((4,5,6),(0,1,0),(1,.95,.9),190,40,.5,.3,far=40),Light((-5,3,-5),(0,1,0),(.6,.8,1),120,40,.5,.2,far=40)],amb=((.16,.17,.2),(.08,.07,.06)),chars=[(n,0,a.pose(t)) for n,a in A],props=[('street',None)],ssr=0)
x=K.expose(scene,0.5,K=4); Image.fromarray(preview(x,.6)).save(sys.argv[2])
