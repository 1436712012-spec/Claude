import sys, time, numpy as np
from PIL import Image
sys.path.insert(0, '.')
from kino.engine import *; from kino.human import cast, CAST; from kino.mocap import Actor, clip; from kino.build import *
t0=time.time(); K=Kino(); print('ctx+compile', round(time.time()-t0,1))
m=Mesh(); m.ground(-40,40,-60,30,(2,2),0,(.5,.5,.52),(1,.8,0,0)); K.add_set('street',m.done())
names=list(CAST); B={n:cast(n) for n in names}; [K.add_body(n,B[n]) for n in names]
clips=['91_25','91_05','91_09','91_24','104_03','91_16','91_26','91_15','91_05','91_25','91_09','91_16']
A=[]
for i,n in enumerate(names):
    c=clip(clips[i]); seg=c.segments(3,.9) or [0]; A.append((n,Actor(B[n],clips[i],t0=seg[len(seg)//2]*c.dt,heading=0.,pos=(-5.2+i*.95,0,-1.0+(i%3)*.9))))
def scene(t, mode=0):
    if mode==0:
        cam=Cam((0,1.35,7.2),(0,1.0,0),35,focus=7.5,f=2.)
        lights=[Light((-3.0,1.2,-14),(0,.9,8),(1,.82,.60),420,38,.6,.12,far=60),Light((3.2,1.2,-13),(0,.9,8),(1,.82,.60),360,38,.6,.12,far=60)]
        fog=Fog(.055,(.010,.016,.022),.72,6.,0.,.35,.10,(.3,0,.1),45)
        P=[[]]*15+[[.52,1.,0,0]]
        return Shot(cam,lights,fog=fog,amb=((.012,.02,.03),(.004,.005,.007)),chars=[(n,0,a.pose(1+t)) for n,a in A],props=[('street',None)],P=P)
    cam=Cam((0,1.2,8.6),(0,.95,0),40); lights=[Light((5,6,8),(0,1,0),(1,.95,.9),260,40,.5,.4,far=40)]
    return Shot(cam,lights,amb=((.25,.27,.3),(.12,.11,.1)),chars=[(n,0,a.pose(1+t)) for n,a in A],props=[('street',None)],P=[[]]*15+[[.9,0,0,0]],ssr=0)
O='/tmp/claude-0/s/328614251981/scratchpad/render/'
for mode in (1,0):
    t0=time.time(); x=K.expose(lambda t: scene(t,mode),0.5,K=8 if mode==0 else 4); print('mode',mode,'sec',round(time.time()-t0,2),'max',x.max()); Image.fromarray(preview(x,.4)).save(O+f'lineup_{mode}.png')
