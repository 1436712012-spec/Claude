// Lagrangian parcel tracer driven by hourly ERA5 winds (0.7 deg, 15 pressure levels).
// Each parcel is one possible fate of the air moved by a single wingbeat: resolved wind
// (RK2) plus an AR(1) mesoscale perturbation and boundary-layer vertical mixing.
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>
#include <omp.h>
// dir=+1 follows the air forward in time, dir=-1 asks where it came from
namespace {
constexpr int NX=512, NY=256;
constexpr float DEG=57.29577951f, RE=6371000.f, G=9.81f;
struct Rng{ uint64_t s; inline uint32_t u(){ s^=s<<13; s^=s>>7; s^=s<<17; return uint32_t(s>>32);} 
  inline float f(){ return (u()>>8)*5.9604645e-8f; }
  inline float n(){ float a=f()+1e-7f,b=f(); return std::sqrt(-2.f*std::log(a))*std::cos(6.2831853f*b);} };
inline float wrap(float x){ while(x>=360.f)x-=360.f; while(x<0.f)x+=360.f; return x; }
}
extern "C" {
// uvw: [nt][nl][NX][NY][3], ps/bl: [nt][NX][NY]; lat grid ascending from lat0 with dlat
void advance(const float* uvw,const float* ps,const float* bl,int nt,int nl,const float* plev,
             double lat0,double dlat,double tslab, // hour of first time index
             double t0,double t1,double dt_s,int dir,
             int64_t n,float* lon,float* lat,float* p,float* up,float* vp,const double* tstart,uint64_t* rng){
  const size_t NXY=size_t(NX)*NY;
  #pragma omp parallel for schedule(static,4096)
  for(int64_t i=0;i<n;i++){
    if(dir>0&&tstart[i]>=t1) continue;
    Rng r{rng[i]}; double t=(dir<0||t0>tstart[i])?t0:tstart[i];
    float lo=lon[i],la=lat[i],pp=p[i],ua=up[i],va=vp[i];
    auto samp2=[&](const float* a,double th,float x,float y){
      double ft=th-tslab; int it=int(ft); if(it>nt-2)it=nt-2; if(it<0)it=0; float wt=float(ft-it);
      float fx=wrap(x)*(NX/360.f); int ix=int(fx); float wx=fx-ix; ix&=NX-1; int ix1=(ix+1)&(NX-1);
      float fy=float((y-lat0)/dlat); if(fy<0)fy=0; if(fy>NY-1.001f)fy=NY-1.001f; int iy=int(fy); float wy=fy-iy;
      float o=0; for(int k=0;k<2;k++){ const float* b=a+(it+k)*NXY; float w=k?wt:1-wt;
        o+=w*((1-wx)*((1-wy)*b[ix*NY+iy]+wy*b[ix*NY+iy+1])+wx*((1-wy)*b[ix1*NY+iy]+wy*b[ix1*NY+iy+1])); }
      return o; };
    auto wind=[&](double th,float x,float y,float pr,float* o){
      double ft=th-tslab; int it=int(ft); if(it>nt-2)it=nt-2; if(it<0)it=0; float wt=float(ft-it);
      float fx=wrap(x)*(NX/360.f); int ix=int(fx); float wx=fx-ix; ix&=NX-1; int ix1=(ix+1)&(NX-1);
      float fy=float((y-lat0)/dlat); if(fy<0)fy=0; if(fy>NY-1.001f)fy=NY-1.001f; int iy=int(fy); float wy=fy-iy;
      int il=0; while(il<nl-2 && plev[il+1]<pr) il++;
      float wl=(pr-plev[il])/(plev[il+1]-plev[il]); if(wl<0)wl=0; if(wl>1)wl=1;
      o[0]=o[1]=o[2]=0;
      for(int k=0;k<2;k++)for(int l=0;l<2;l++){ float w=(k?wt:1-wt)*(l?wl:1-wl); const float* b=uvw+((size_t(it+k)*nl+il+l)*NXY)*3;
        const float *A=b+(size_t(ix)*NY+iy)*3,*B=b+(size_t(ix1)*NY+iy)*3; float w0=w*(1-wx)*(1-wy),w1=w*(1-wx)*wy,w2=w*wx*(1-wy),w3=w*wx*wy;
        for(int c=0;c<3;c++) o[c]+=w0*A[c]+w1*A[3+c]+w2*B[c]+w3*B[3+c]; } };
    while((t1-t)*dir>1e-6){
      double dth=dt_s/3600.; if(dth>std::fabs(t1-t)) dth=std::fabs(t1-t); float dt=float(dth*3600.); dth*=dir; const float sd=dir*dt;
      float PS=samp2(ps,t,lo,la), BL=samp2(bl,t,lo,la); if(BL<80)BL=80;
      float rho=pp/(287.f*(pp>30000.f?255.f:220.f)); float ptop=PS-BL*G*1.1f; bool in=pp>ptop;
      float TL=in?1800.f:10800.f, sg=in?1.0f:0.9f; float a=std::exp(-dt/TL),q=sg*std::sqrt(1-a*a); ua=a*ua+q*r.n(); va=a*va+q*r.n();
      float k1[3],k2[3]; wind(t,lo,la,pp,k1);
      float cl=std::cos(la/DEG); if(cl<0.02f)cl=0.02f;
      float hx=lo+0.5f*sd*(k1[0]+ua)/(RE*cl)*DEG, hy=la+0.5f*sd*(k1[1]+va)/RE*DEG, hp=pp+0.5f*sd*k1[2];
      if(hy>89.9f)hy=89.9f; if(hy<-89.9f)hy=-89.9f; wind(t+dth*0.5,hx,hy,hp,k2);
      cl=std::cos(hy/DEG); if(cl<0.02f)cl=0.02f;
      lo=wrap(lo+sd*(k2[0]+ua)/(RE*cl)*DEG); la+=sd*(k2[1]+va)/RE*DEG;
      if(la>90.f){la=180.f-la;lo=wrap(lo+180.f);} if(la<-90.f){la=-180.f-la;lo=wrap(lo+180.f);}
      float Kz=in?60.f:1.0f; pp+=sd*k2[2]-rho*G*std::sqrt(2*Kz*dt)*r.n();
      float cap=PS-300.f; if(pp>cap)pp=2*cap-pp; if(pp<7000.f)pp=14000.f-pp; if(pp>cap)pp=cap;
      t+=dth; }
    lon[i]=lo;lat[i]=la;p[i]=pp;up[i]=ua;vp[i]=va;rng[i]=r.s;
  }
}
}
