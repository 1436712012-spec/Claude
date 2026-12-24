"""Replay the parcels that mattered. Same seeds, same steps -> identical paths, now written down.
hits.npz : every parcel within 60 km of the stadium at 17:44 UTC, hourly, 8 Nov 2022 -> 3 Jan 2023
plume.u16: 320 000 random parcels every 3 h (lon, lat, pressure) for the picture"""
import json; from forward import *
R_CITY=25.; NV=320_000; T2=hour(2023,1,3,0); T3=hour(2022,12,26,0)
if __name__=='__main__':
    e=np.load(S+'/data/fwd_end.npz'); o=np.argsort(e['d']); near=o[e['d'][o]<60]; ids=e['id'][near]; n=int((e['d']<R_CITY).sum()); print('hits',n,'of',N,'| recorded',len(ids),flush=True)
    vis=np.sort(np.random.default_rng(5).choice(N,NV,replace=False)); w=Wind(); w.slab(int(A//48)); d=w.d; i=int(SITE[0]/360*512); j=int((SITE[1]+90)/180*256); ps=float(d[1][int(A%48)][i,j])
    P=start(); P['p'][:]=ps-600-(400*np.random.default_rng(8).random(N)).astype(np.float32); al=np.concatenate([ids,vis]); P={k:v[al].copy() for k,v in P.items()}; m=len(ids); slot=np.arange(len(al)); lev=np.array(LEV,np.float32)*100
    P['k']=slot; hh=[]; H=[]; f=open(S+'/data/plume.u16.tmp','wb'); steps=0
    def adv(P,w,t,e,c): uvw,s,pb=w.slab(c); lib.advance(ptr(uvw,F),ptr(s,F),ptr(pb,F),49,len(LEV),ptr(lev,F),float(LAT[0]),float(LAT[1]-LAT[0]),c*48.,t,e,1200.,1,len(P['lon']),ptr(P['lon'],F),ptr(P['lat'],F),ptr(P['p'],F),ptr(P['u'],F),ptr(P['v'],F),ptr(P['t'],Dp),ptr(P['r'],U))
    def put(P,t):
        global steps
        if abs((t-A)%3)<1e-6: # picture samples
            q=np.stack([np.round(P['lon'][m:]%360/360*65535),np.round((P['lat'][m:]+90)/180*65535),np.clip(np.round(P['p'][m:]/110000*65535),0,65535)],1).astype(np.uint16); f.write(q.tobytes()); steps+=1
        hh.append(t); H.append(np.stack([P['lon'][:m],P['lat'][:m],P['p'][:m]],1).copy())
    t=A; put(P,t); t0=time.time()
    while T3-t>1e-6: # true state moves in exactly the same 6 h strides as the big run; hourly pictures come from throwaway copies
        c=int((t+1e-6)//48); e=min((c+1)*48.,(np.floor((t+1e-6)/6)+1)*6); e=min(e,T) if t<T-1e-6 else e; h=np.floor(t+1e-6)+1
        while h<e-1e-6:
            if h-t<e-t: Q={k:v[:m].copy() if (h-A)%3 else v.copy() for k,v in P.items()}; adv(Q,w,t,h,c); put(Q,h)
            h+=1
        adv(P,w,t,e,c); t=e
        if abs(t-T)<1e-6:
            dd=gc(P['lon'][:m],P['lat'][:m],*LUS); r=e_d=np.sort(np.load(S+'/data/fwd_end.npz')['d'])[:m]; print('replay error km',float(np.abs(dd-r).max()),flush=True); hh.append(t); H.append(np.stack([P['lon'][:m],P['lat'][:m],P['p'][:m]],1).copy())
        else: put(P,t)
        if abs(t%24)<1e-6: print(date(t),round(time.time()-t0),flush=True)
    f.close(); os.replace(S+'/data/plume.u16.tmp',S+'/data/plume.u16'); P={k:v[:m].copy() for k,v in P.items()}
    while T2-t>1e-6: e=t+1; adv(P,w,t,e,int((t+1e-6)//48)); t=e; hh.append(t); H.append(np.stack([P['lon'],P['lat'],P['p']],1).copy())
    np.savez(S+'/data/hits.npz',h=np.array(hh),x=np.stack(H),d=e_d,ids=ids,n=n); json.dump(dict(n=n,radius_km=R_CITY,of=N,plume_steps=steps,plume_n=NV),open(S+'/data/hits.json','w')); print('done',steps,round(time.time()-t0),flush=True)
