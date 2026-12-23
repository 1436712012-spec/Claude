import urllib.request,h5py,io,numpy as np,sys,cv2
from ls import ls
R=np.radians
def fwd(f,lon,lat): # lon/lat deg -> scan angles
    g=f['goes_imager_projection'].attrs; a=g['semi_major_axis'][0]; b=g['semi_minor_axis'][0]; H=g['perspective_point_height'][0]+a; l0=R(g['longitude_of_projection_origin'][0]); e2=1-(b/a)**2
    pc=np.arctan((b/a)**2*np.tan(R(lat))); rc=b/np.sqrt(1-e2*np.cos(pc)**2); sx=H-rc*np.cos(pc)*np.cos(R(lon)-l0); sy=-rc*np.cos(pc)*np.sin(R(lon)-l0); sz=rc*np.sin(pc)
    return np.arcsin(-sy/np.sqrt(sx*sx+sy*sy+sz*sz)),np.arctan(sz/sx)
def get(day,h,mi,band,lon,lat,half_km,n):
    """equirect-ish local (azimuthal) crop, n x n, +-half_km around lon/lat"""
    ks=ls(f"ABI-L1b-RadF/{day//1000}/{day%1000:03d}/{h:02d}/OR_ABI-L1b-RadF-M6C{band:02d}"); k=[k for k,_ in ks if int(k.split('_s')[1][9:11])//10==mi//10][0]
    b=urllib.request.urlopen("https://noaa-goes16.s3.amazonaws.com/"+k,timeout=200).read(); f=h5py.File(io.BytesIO(b))
    yy,xx=np.meshgrid(np.linspace(half_km,-half_km,n),np.linspace(-half_km,half_km,n),indexing='ij')
    r=np.hypot(xx,yy)/6371.; az=np.arctan2(xx,yy); la=np.arcsin(np.sin(R(lat))*np.cos(r)+np.cos(R(lat))*np.sin(r)*np.cos(az)); lo=R(lon)+np.arctan2(np.sin(az)*np.sin(r)*np.cos(R(lat)),np.cos(r)-np.sin(R(lat))*np.sin(la))
    X,Y=fwd(f,np.degrees(lo),np.degrees(la)); ax,ay=f['x'].attrs,f['y'].attrs
    c=(X-ax['add_offset'][0])/ax['scale_factor'][0]; q=(Y-ay['add_offset'][0])/ay['scale_factor'][0]
    c0,c1,r0,r1=int(c.min())-4,int(c.max())+5,int(q.min())-4,int(q.max())+5; D=f['Rad']; raw=D[r0:r1,c0:c1].view(np.uint16).astype(np.float32); fill=int(D.attrs['_FillValue'][0]) & 0xffff; bad=raw==np.float32(fill)
    v=raw*D.attrs['scale_factor'][0]+D.attrs['add_offset'][0]; v[bad]=np.nan
    if band>6:
        fk1,fk2,b1,b2=[float(f[z][()]) for z in ('planck_fk1','planck_fk2','planck_bc1','planck_bc2')]; v=(fk2/np.log(fk1/np.maximum(v,1e-3)+1)-b1)/b2
    else: v=v*float(f['kappa0'][()])
    v=np.nan_to_num(v,nan=float(np.nanmin(v))).astype(np.float32)
    return cv2.remap(v,(c-c0).astype(np.float32),(q-r0).astype(np.float32),cv2.INTER_CUBIC),k
