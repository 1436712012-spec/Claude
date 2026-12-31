// Grows a human iris (dark amber-brown) fibre by fibre in polar space: theta x radius.
// Output iris.fimg (f16): R G B albedo, height. u=0 pupil margin, u=1 limbus.
#include "film.h"
using namespace film;
static const int W=8192,H=1100; static std::vector<float> C(size_t(W)*H*3),Z(size_t(W)*H);
struct Crypt{float t,u,wt,wu,a;}; static std::vector<Crypt> Q;
static float rOf(float u){return .36f+.64f*u;}
static float warp(float t,float u){ float d=0; for(auto&c:Q){ float dt=t-c.t; dt-=std::floor(dt+.5f); float x=dt/c.wt,y=(u-c.u)/c.wu; float e=x*x+y*y*1.3f; if(e<9) d+=c.a*x*c.wt*std::exp(-e*.9f)*2.2f; } return d; }
static float cryptMask(float t,float u){ float m=0; for(auto&c:Q){ float dt=t-c.t; dt-=std::floor(dt+.5f); float x=std::fabs(dt/c.wt),y=std::fabs((u-c.u)/c.wu); float e=x*1.25f+y*y*.9f+x*x*.3f; m=std::max(m,1-sstep(.38f,.80f,e)); } return m; }
static void strand(Rng&r,float t0,float ua,float ub,float w,V3 col,float z0,float amp,float alpha,float wob){
  uint32_t s=uint32_t(r.next()); int ya=std::max(0,int(ua*H)),yb=std::min(H-1,int(ub*H)); float tone=r.f(.72f,1.28f);
  for(int y=ya;y<=yb;y++){ float u=(y+.5f)/H,q=(u-ua)/(ub-ua); float t=t0+wob*(.030f*snoise1(u*2.3f,s)+.011f*snoise1(u*6.1f,s+9)+.0035f*snoise1(u*17.f,s+5)); t+=warp(t,u);
    float env=sstep(0,.05f,q)*(1-sstep(.82f,1.f,q)); float ww=w*(.75f+.5f*(snoise1(u*9,s+2)*.5f+.5f))*(.55f+.45f*env)/rOf(u); float hw=ww*W; float cx=t*W; int x0=int(std::floor(cx-hw)),x1=int(std::ceil(cx+hw)); float bead=.86f+.28f*(snoise1(u*60,s+7)*.5f+.5f);
    for(int x=x0;x<=x1;x++){ float d=(x-cx)/hw; float p=1-d*d; if(p<=0)continue; p=std::sqrt(p); int xx=((x%W)+W)%W; size_t i=size_t(y)*W+xx; float a=clamp01(p*1.6f)*alpha*env; V3 c=col*(tone*bead*(.50f+.62f*p)); C[i*3]=mix(C[i*3],c.x,a);C[i*3+1]=mix(C[i*3+1],c.y,a);C[i*3+2]=mix(C[i*3+2],c.z,a); float z=z0+amp*p; Z[i]=mix(Z[i],std::max(Z[i]*.6f+z*.4f,z),a); } } }
int main(){ Rng r(20221218);
  for(int k=0;k<46;k++){ float u=r.f()<.72f?r.f(.36f,.56f):r.f(.58f,.80f); Q.push_back({r.f(),u,r.f(.0065f,.017f),r.f(.045f,.105f),r.f(.5f,1.f)}); }
  for(int k=0;k<60;k++) Q.push_back({r.f(),r.f(.10f,.24f),r.f(.002f,.005f),r.f(.02f,.045f),r.f(.3f,.8f)});
  #define S_(n,...) for(int i=0;i<n;i++){__VA_ARGS__;}
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){ size_t i=size_t(y)*W+x; float u=(y+.5f)/H; float n=fbm(V3(std::cos(TAU*x/W)*6*rOf(u),std::sin(TAU*x/W)*6*rOf(u),1.7f),5); V3 b=mix(V3(.050f,.017f,.006f),V3(.150f,.050f,.013f),n); C[i*3]=b.x;C[i*3+1]=b.y;C[i*3+2]=b.z; Z[i]=.1f*n; }
  S_(2600, float t=r.f(); strand(r,t,r.f(0,.5f),r.f(.6f,1.05f),r.f(.00030f,.00085f),V3(.20f,.070f,.018f)*r.f(.6f,1.4f),.10f,.12f,.75f,.26f))
  S_(1900, float t=r.f(); strand(r,t,r.f(.24f,.40f),r.f(.78f,1.10f),r.f(.00045f,.00115f),mix(V3(.34f,.130f,.034f),V3(.50f,.235f,.070f),r.f())*r.f(.7f,1.3f),.24f,.20f,.85f,.24f))
  S_(1700, float t=r.f(); strand(r,t,-.02f,r.f(.24f,.36f),r.f(.00035f,.00080f),mix(V3(.36f,.125f,.028f),V3(.58f,.25f,.065f),r.f())*r.f(.7f,1.3f),.20f,.18f,.85f,.16f))
  // collarette: where the two zones meet the tissue is woven, not sewn: loops of every size on an undulating ridge, crossed by short fibres.
  // (the draws from r keep every other fibre of this eye where it has always been)
  S_(260, r.f(-.3f,.3f); r.f(-1,1); r.f(.0028f,.0056f); r.next(); r.f(); for(int k=0;k<420;k++) r.f(2.6f,3.4f))
  { Rng c(5061270); auto ridge=[](float t){ return .300f+.026f*snoise1(t*5.f,71)+.017f*snoise1(t*16.f,77)+.009f*snoise1(t*47.f,78); };
    auto ink=[&](float cx,float cy,float hw,const V3&col,float al,float z0){ int R=int(std::ceil(hw)); for(int yy=-R;yy<=R;yy++)for(int xx=-R;xx<=R;xx++){ int px=int(std::floor(cx))+xx,Y=int(std::floor(cy))+yy; float dx=px+.5f-cx,dy=Y+.5f-cy,d2=(dx*dx+dy*dy)/(hw*hw); if(d2>1||Y<0||Y>=H)continue; int X=((px%W)+W)%W; size_t j=size_t(Y)*W+X; float p=std::sqrt(1-d2),a=al*p; V3 q=col*(.5f+.6f*p); C[j*3]=mix(C[j*3],q.x,a);C[j*3+1]=mix(C[j*3+1],q.y,a);C[j*3+2]=mix(C[j*3+2],q.z,a); Z[j]=mix(Z[j],z0+.18f*p,a);} };
    for(int i=0;i<620;i++){ float t=c.f(); float ua=ridge(t)-c.f(.02f,.09f); strand(c,t,ua,ua+c.f(.09f,.22f),c.f(.00030f,.00085f),mix(V3(.40f,.150f,.036f),V3(.66f,.34f,.115f),c.f()*c.f())*c.f(.7f,1.25f),.34f,.22f,.80f,.34f); }
    for(int i=0;i<540;i++){ float t=c.f(); if(snoise1(t*7.f,83)<-.42f&&c.f()<.7f) continue; float span=.0011f*std::pow(9.f,c.f()),deep=c.f(.008f,.030f)+5.5f*span*c.f(.4f,1.f),skew=c.f(-.5f,.5f),lift=c.f(-.016f,.018f),a0=c.f(-1.f,-.55f),a1=c.f(.45f,1.f),w0=c.f(1.1f,3.0f),al=c.f(.06f,.19f); bool up=c.f()<.22f; uint32_t sd=uint32_t(c.next()); V3 col=mix(V3(.46f,.195f,.055f),V3(.74f,.42f,.165f),c.f()*c.f())*c.f(.75f,1.15f); int n=int(260+span*30000);
      for(int k=0;k<n;k++){ float q=a0+(a1-a0)*k/(n-1.f); float env=sstep(0.f,.18f,(q-a0)/(a1-a0))*sstep(0.f,.18f,(a1-q)/(a1-a0)); float tt=t+span*(q+skew*(1-q*q)*.6f)+.0010f*snoise1(q*2.1f,sd+3); float uu=ridge(t)+lift+(up?1.f:-1.f)*deep*(1-std::pow(std::fabs(q),1.5f+skew*.6f))+.006f*snoise1(q*3.3f,sd); tt+=warp(tt,uu); ink(tt*W,uu*H,w0*(.80f+.6f*env)*(.85f+.3f*snoise1(q*7,sd+5)),col,al*env*.50f,.38f); } } }
  S_(760, float t=r.f(); float ua=r.f(.27f,.35f); strand(r,t,ua,ua+r.f(.28f,.80f),r.f(.00065f,.00175f),mix(V3(.52f,.225f,.065f),V3(.82f,.49f,.20f),r.f()*r.f())*r.f(.75f,1.25f),.40f,.30f,.90f,.30f))
  S_(240, float t=r.f(); float ua=r.f(.30f,.62f); strand(r,t,ua,ua+r.f(.12f,.34f),r.f(.00055f,.00120f),V3(.88f,.58f,.27f)*r.f(.7f,1.15f),.60f,.26f,.80f,.48f))
  // open the crypts, press contraction furrows, darken limbus and pupillary ruff
  std::vector<float> o(size_t(W)*H*4);
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){ size_t i=size_t(y)*W+x; float u=(y+.5f)/H,t=(x+.5f)/W; float m=cryptMask(t,u)*sstep(.05f,.12f,u); float k=1-.80f*m; float fur=0; static const float F[4]={.585f,.700f,.800f,.885f}; for(int j=0;j<4;j++){ float c=F[j]+.018f*snoise1(t*9,31+j)+.005f*snoise1(t*41,41+j); float g=std::exp(-std::pow((u-c)/.0105f,2.f))*sstep(-.35f,.45f,snoise1(t*5,51+j)); fur+=g; }
    k*=1-.40f*clamp01(fur); float limb=1-.97f*sstep(.70f,.985f,u+.03f*snoise1(t*30,61)); limb*=limb; float ruff=mix(.10f,1.f,sstep(.004f,.040f,u+.012f*snoise1(t*120,63))); float inner=mix(.72f,1.f,sstep(.02f,.26f,u)); k*=limb*ruff*inner; float gr=.90f+.20f*h2(uint32_t(x/2),uint32_t(y/2)); float V=1.f; V3 c(C[i*3],C[i*3+1],C[i*3+2]); float fr=fbm(V3(std::cos(TAU*t)*3*rOf(u),std::sin(TAU*t)*3*rOf(u),9.f),4); c=c*(.62f+.85f*fr); c=mix(c,V3(.10f,.034f,.010f),.55f*sstep(.60f,.74f,fbm(V3(std::cos(TAU*t)*8*rOf(u),std::sin(TAU*t)*8*rOf(u),4.f),3)));
    { float l=lum(c); c=mix(V3(l),c,1.12f); c=vpow(c,1.30f)*V3(1.02f,.90f,.74f)*1.12f; } o[i*4]=c.x*k*gr*V;o[i*4+1]=c.y*k*gr;o[i*4+2]=c.z*k*gr;o[i*4+3]=Z[i]*(1-.9f*m)-.10f*fur*(1-m); }
  FILE*f=fopen((assetDir()+"/iris.fimg").c_str(),"wb"); int32_t q[4]={W,H,4,0}; fwrite("FIMG",1,4,f); fwrite(q,4,4,f); fwrite(o.data(),4,o.size(),f); fclose(f); puts("iris ok"); }
