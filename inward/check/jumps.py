"""Draws a stretch of the ring at thumbnail size and names the frames that change far more than their neighbours, before hours go into the real render.   jumps.py 380:460"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + "/.."); import inward as I, numpy as np
a,b=map(int,sys.argv[1].split(":")); L=json.load(open(I.HERE+"/layers.json")); R=I.Ring(L); g=I.GL(L,72,128,0.0); I.patch(g); F=[]; t0=time.time()
for i in range(a,b+1): F.append(np.nan_to_num(np.asarray(I.frame(g,R,(i%1800)/30,1)).astype("f4")))
F=np.array(F); F=np.clip(F/(65535 if F.max()>256 else 1),0,1)*255; d=np.abs(np.diff(F,axis=0)).mean((1,2,3)); m=np.array([np.median(d[max(0,i-6):i+7]) for i in range(len(d))]); r=d/np.maximum(m,.6)
print(sys.argv[1],"%.0fs"%(time.time()-t0),[(round((a+i+1)/30,2),round(float(r[i]),1),round(float(d[i]),1)) for i in np.argsort(-r)[:6]],flush=True)
