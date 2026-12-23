import datetime as D, sys, os, concurrent.futures as cf, urllib.request, time
base="https://storage.googleapis.com/weatherbench2/datasets/era5/1959-2023_01_10-full_37-1h-512x256_equiangular_conservative.zarr"
lev=[1,2,3,5,7,10,20,30,50,70,100,125,150,175,200,225,250,300,350,400,450,500,550,600,650,700,750,775,800,825,850,875,900,925,950,975,1000]
want=[70,100,150,200,250,300,400,500,600,700,775,850,900,950,1000]
h=lambda y,m,d,hh=0:int((D.datetime(y,m,d,hh)-D.datetime(1959,1,1)).total_seconds()//3600)
c0,c1=h(2022,10,15)//48, h(2023,1,4)//48
jobs=[]
for c in range(c0,c1+1):
    for v in ('u_component_of_wind','v_component_of_wind','vertical_velocity'):
        for L in want: jobs.append((f"{base}/{v}/{c}.{lev.index(L)}.0.0", f"wind/{v[0] if v[0]!='v' or 'component' in v else 'w'}_{c}_{L}.bl"))
    for v in ('surface_pressure','boundary_layer_height'):
        jobs.append((f"{base}/{v}/{c}.0.0", f"wind/{v}_{c}.bl"))
def get(j):
    u,f=j
    if os.path.exists(f) and os.path.getsize(f)>0: return os.path.getsize(f)
    for k in range(5):
        try:
            b=urllib.request.urlopen(u,timeout=120).read(); open(f+'.p','wb').write(b); os.rename(f+'.p',f); return len(b)
        except Exception as e:
            err=e; time.sleep(1+2*k)
    print('FAIL',u,err,flush=True); return 0
if len(sys.argv)>1: jobs=jobs[:int(sys.argv[1])]
t=time.time(); tot=0
with cf.ThreadPoolExecutor(16) as ex:
    for i,n in enumerate(ex.map(get,jobs)):
        tot+=n
        if (i+1)%100==0: print(i+1,len(jobs),round(tot/1e9,2),'GB',round(tot/1e6/(time.time()-t)),'MB/s',flush=True)
print('done',len(jobs),round(tot/1e9,2),'GB',round(time.time()-t),'s chunks',c0,c1,flush=True)
