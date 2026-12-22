"""把画面模块里的灯灭、开花、点火、点灯时刻导出成 timing.json，配乐、音效、字幕共用。用法 vpy audio/timing.py"""
import sys, json, numpy as np; import os; H=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[H+'/..',H+'/../engine']
o={}
import s06_lamps as a; o['s06']={str(k):float(v) for k,v in a.OFF.items()}
import s07_snow as b; o['s08']=[float(x) for x in b.OFF]; o['s08lan']=float(b.LAN)
import s13_city as c; o['s13']=[float(x) for x in c.TB]; o['s13l']=[float(c.lamps(t)) for t in np.arange(0,10.01,.1)]
import s10_field as d; o['s12l']=[float(d.lamps(t,1)) for t in np.arange(0,5.01,.05)]
import s25_coda as e; o['s25t']=[float(x) for x in e.BT]; o['s25z']=[float(x) for x in e.SZ]; o['s25x']=[float(x) for x in e.PX]
import s22_fleet as f; o['s22h']=[float(x) for x in f.HT]; o['s22f']=sorted(float(x) for x in np.ravel(f.FT))
import s14_montage as g; o['s14']=g.BURST; o['s15']=g.T15; o['s19']=[float(x) for x in g.T19]; o['s21']=g.T21
import s24_galaxy as q; _x,_=q.camera(.6).project(q._eq); o['s24b']=[float(v) for v in q.BORN]; o['s24x']=[float(np.clip(v/960-1,-.95,.95)) for v in _x[:,0]]
json.dump(o,open(H+'/timing.json','w')); print({k:(len(v) if hasattr(v,'__len__') else v) for k,v in o.items()}); print(o['s13'],o['s25t'][:12],o['s22f'][::60],o['s12l'][::10])
