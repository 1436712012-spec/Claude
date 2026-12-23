#include "butterfly.h"
using namespace film;
int main(int c,char**v){ int W=c>1?atoi(v[1]):1024,H=int(W/2.39f+.5f)&~1; float ph=c>2?atof(v[2]):.35f; const char* out=c>3?v[3]:"/tmp/b.ppm"; float yaw=c>4?atof(v[4]):.5f, pit=c>5?atof(v[5]):.9f, dist=c>6?atof(v[6]):3.4f;
  Butterfly B(1.0f); fprintf(stderr,"scales %zu hair %zu\n",B.sc.size(),B.hair.size());
  Frame f(W,H); Splatter S(W,H); Cam cam; cam.w=W;cam.h=H;cam.f=2.4f; V3 dir=norm(V3(std::sin(yaw)*std::cos(pit),-std::cos(yaw)*std::cos(pit),std::sin(pit))); cam.look(dir*dist+V3(0,-.03f,0),V3(0,-.03f,0),0,V3(0,1,0.3f)); cam.focus=dist-.05f; cam.aperture=.018f;
  auto phi=[&](float lag){return ph-lag*1.2f;}; V3 L=norm(V3(-.55f,.75f,.65f)), Lb=norm(V3(.7f,.35f,-.55f)); float px=H*.5f*cam.f/dist;
  for(int side=-1;side<=1;side+=2) for(auto&s:B.sc){ V3 p=Butterfly::pose(s.u,s.v,s.wing,side,phi); float e=.012f; V3 px_=Butterfly::pose(s.u+e,s.v,s.wing,side,phi),py_=Butterfly::pose(s.u,s.v+e,s.wing,side,phi); V3 n=norm(cross(px_-p,py_-p)); if(side<0)n=-n; 
    float sx,sy,k; float z=cam.project(p,sx,sy,k); if(z<0)continue; float r1=(s.rnd&255)/255.f,r2=((s.rnd>>8)&255)/255.f; V3 vd=norm(cam.pos-p); if(dot(n,vd)<0)n=-n; V3 jn=norm(n+(px_-p)*(6.f*(r1-.5f))+(py_-p)*(6.f*(r2-.5f)));
    float nl=std::max(0.f,dot(jn,L)); V3 h=norm(L+vd); float nh=std::max(0.f,dot(jn,h)); float back=std::max(0.f,dot(-n,Lb)); V3 h2=norm(Lb+vd); float nh2=std::max(0.f,std::fabs(dot(jn,h2)));
    V3 col; if(s.kind){ float a=std::acos(clampf(dot(jn,vd),0,1)); V3 c1=srgb(0x23e6c8),c2=srgb(0x1f7dff); V3 b=mix(c1,c2,sstep(.15f,1.0f,a+.25f*(r1-.5f))); col=b*(.10f+1.15f*nl+3.0f*std::pow(nh,18.f))*(.65f+.7f*r2)*(.5f+.5f*s.band); }
    else { col=V3(.010f,.009f,.012f)*(.4f+1.6f*nl)+V3(.75f,.85f,1.f)*(.05f*std::pow(nh,10.f)+.10f*std::pow(nh2,24.f))*(.3f+1.4f*r1*r1); if(s.vein<.0022f) col*=1.7f; }
    float fr=std::pow(1-std::fabs(dot(n,vd)),4.f); col+=V3(.6f,.75f,1.f)*(fr*.05f)*r1; if(s.edge<.004f) col+=V3(.8f,.85f,.9f)*(.05f+.25f*nl)*(r2>.35f);
    float area=.00182f*.00182f*1.35f*k*k*std::max(.08f,std::fabs(dot(n,vd))); S.dot(sx,sy,std::max(.00182f*k*.75f,cam.coc(z)),col*area); }
  for(size_t i=0;i<B.hair.size();i++){ V3 p=B.hair[i]; float sx,sy,k; float z=cam.project(p,sx,sy,k); if(z<0)continue; V3 n=B.hairN[i],vd=norm(cam.pos-p); float nl=std::max(0.f,dot(n,L)),rim=std::pow(1-std::fabs(dot(n,vd)),3.f); V3 col=V3(.035f,.032f,.036f)*(.2f+1.3f*nl)+V3(.5f,.7f,1.f)*(.10f*rim*std::max(0.f,dot(n,Lb)+.4f)); S.dot(sx,sy,std::max(1.0f,cam.coc(z)),col*(.0022f*.0022f*k*k*B.hairR[i]*2.4f)); }
  S.resolve(f); Look K; K.exposure=2.2f; std::vector<float> o; develop(f,K,1,o); writePPM(out,o,W,H); }
