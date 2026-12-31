// Light, air and paint: what turns flat shapes into a place. RGBA8 straight alpha unless noted.
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <immintrin.h>
typedef uint8_t u8; typedef uint32_t u32;
#define CL(x) ((x)<0?0:(x)>255?255:(u8)(x))
static inline float cf(float x,float a,float b){return x<a?a:x>b?b:x;}
static inline float ss(float a,float b,float x){float t=cf((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static inline u32 h32(u32 x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}
static inline float h2(int x,int y,u32 s){return h32((u32)x*374761393U+(u32)y*668265263U+s*2246822519U)*(1.0f/4294967296.0f);}
static float vn(float x,float y,u32 s){int i=(int)floorf(x),j=(int)floorf(y);float f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);float a=h2(i,j,s),b=h2(i+1,j,s),c=h2(i,j+1,s),d=h2(i+1,j+1,s);return ((a+(b-a)*f)+((c+(d-c)*f)-(a+(b-a)*f))*g)*2-1;}
static float fb(float x,float y,int o,float gain,u32 s){float a=1,r=0,n=0;for(int k=0;k<o;k++){r+=a*vn(x,y,s+k*17);n+=a;a*=gain;x=x*2.03f+11.3f;y=y*2.03f+4.7f;}return r/n;}
static float wor(float x,float y,u32 s){int i=(int)floorf(x),j=(int)floorf(y);float m=9;for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){float dx=i+a+h2(i+a,j+b,s)-x,dy=j+b+h2(i+a,j+b,s+5)-y,d=dx*dx+dy*dy;if(d<m)m=d;}return 1-cf(sqrtf(m),0,1);}

// Anisotropic Kuwahara filter: flattens detail into strokes that follow the forms, the way a loaded flat brush does.
// q: how decisively one tone wins (4 soft .. 12 hard). Works on premultiplied colour so cut-out layers keep clean edges.
typedef struct{int n;int*dx,*dy;float*w;}Ker;
static void boxblur(float*s,float*t,int w,int h,int r){
  #pragma omp parallel for
  for(int y=0;y<h;y++){float k=1.0f/(2*r+1),v=0;float*a=s+y*w,*o=t+y*w;for(int i=-r;i<=r;i++)v+=a[i<0?0:i>=w?w-1:i];for(int x=0;x<w;x++){o[x]=v*k;v+=a[x+r+1>=w?w-1:x+r+1]-a[x-r<0?0:x-r];}}
  #pragma omp parallel for
  for(int x0=0;x0<w;x0+=64){int x1=x0+64<w?x0+64:w;float v[64]={0},k=1.0f/(2*r+1);for(int i=-r;i<=r;i++){float*a=t+(i<0?0:i>=h?h-1:i)*w;for(int x=x0;x<x1;x++)v[x-x0]+=a[x];}for(int y=0;y<h;y++){float*o=s+y*w,*p=t+(y+r+1>=h?h-1:y+r+1)*w,*m=t+(y-r<0?0:y-r)*w;for(int x=x0;x<x1;x++){o[x]=v[x-x0]*k;v[x-x0]+=p[x]-m[x];}}}}
void paint(u8*b,int w,int h,float r,float q,float aniso){
  size_t N=(size_t)w*h;float*P=aligned_alloc(32,(N*16+31)/32*32),*E=malloc(N*4),*F=malloc(N*4),*G=malloc(N*4),*T=malloc(N*4);
  #pragma omp parallel for
  for(size_t i=0;i<N;i++){float a=b[4*i+3]*(1/255.0f);P[4*i]=b[4*i]*a*(1/255.0f);P[4*i+1]=b[4*i+1]*a*(1/255.0f);P[4*i+2]=b[4*i+2]*a*(1/255.0f);P[4*i+3]=a;}
  #pragma omp parallel for
  for(int y=0;y<h;y++){int u=y?y-1:0,d=y<h-1?y+1:y;for(int x=0;x<w;x++){int l=x?x-1:0,m=x<w-1?x+1:x;float e=0,f=0,g=0;for(int c=0;c<4;c++){
    #define PX(X,Y) P[4*((size_t)(Y)*w+(X))+c]
    float sx=(PX(m,u)+2*PX(m,y)+PX(m,d)-PX(l,u)-2*PX(l,y)-PX(l,d))*.25f,sy=(PX(l,d)+2*PX(x,d)+PX(m,d)-PX(l,u)-2*PX(x,u)-PX(m,u))*.25f;e+=sx*sx;f+=sx*sy;g+=sy*sy;}size_t i=(size_t)y*w+x;E[i]=e;F[i]=f;G[i]=g;}}
  int br=(int)(r*.6f+.5f);if(br<1)br=1;for(int k=0;k<2;k++){boxblur(E,T,w,h,br);boxblur(F,T,w,h,br);boxblur(G,T,w,h,br);}
  enum{NA=24,NB=6};static __thread int dummy;(void)dummy;Ker K[NA][NB];float zeta=2/r,zc=.58f,eta=(zeta+cosf(zc))/(sinf(zc)*sinf(zc));
  for(int ia=0;ia<NA;ia++)for(int ib=0;ib<NB;ib++){float ph=M_PI*ia/NA,A=(float)ib/(NB-1)*aniso,a=r*cf(1+A,.1f,2.6f),bb=r*cf(1/(1+A),.1f,2),c=cosf(ph),s=sinf(ph);int mx=ceilf(sqrtf(a*a*c*c+bb*bb*s*s)),my=ceilf(sqrtf(a*a*s*s+bb*bb*c*c)),cap=(2*mx+1)*(2*my+1);Ker*k=&K[ia][ib];k->n=0;k->dx=malloc(cap*4);k->dy=malloc(cap*4);k->w=aligned_alloc(32,cap*32);
    for(int j=-my;j<=my;j++)for(int i=-mx;i<=mx;i++){float vx=.5f*(c*i+s*j)/a,vy=.5f*(-s*i+c*j)/bb,d=vx*vx+vy*vy;if(d>.25f)continue;float W[8],z,sum=0,xx=zeta-eta*vx*vx,yy=zeta-eta*vy*vy;z=fmaxf(0,vy+xx);W[0]=z*z;z=fmaxf(0,-vx+yy);W[2]=z*z;z=fmaxf(0,-vy+xx);W[4]=z*z;z=fmaxf(0,vx+yy);W[6]=z*z;float ux=.70711f*(vx-vy),uy=.70711f*(vx+vy);xx=zeta-eta*ux*ux;yy=zeta-eta*uy*uy;z=fmaxf(0,uy+xx);W[1]=z*z;z=fmaxf(0,-ux+yy);W[3]=z*z;z=fmaxf(0,-uy+xx);W[5]=z*z;z=fmaxf(0,ux+yy);W[7]=z*z;for(int t=0;t<8;t++)sum+=W[t];if(sum<=0)continue;float g=expf(-3.125f*d)/sum;int n=k->n++;k->dx[n]=i;k->dy[n]=j;for(int t=0;t<8;t++)k->w[8*n+t]=W[t]*g;}}
  #pragma omp parallel for schedule(dynamic,16)
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){size_t i=(size_t)y*w+x;float e=E[i],f=F[i],g=G[i],dd=sqrtf((e-g)*(e-g)+4*f*f),l1=.5f*(e+g+dd),l2=.5f*(e+g-dd),tx=l1-e,ty=-f,ph=(tx*tx+ty*ty)>1e-12f?atan2f(ty,tx):1.5708f,A=cf(l1+l2>1e-7f?(l1-l2)/(l1+l2):0,0,1);if(ph<0)ph+=M_PI;int ia=(int)(ph/M_PI*NA+.5f)%NA,ib=(int)(A*(NB-1)+.5f);Ker*k=&K[ia][ib];
    __m256 R=_mm256_setzero_ps(),Gg=R,B=R,Al=R,Wt=R,S2=R;int n=k->n;for(int t=0;t<n;t++){int X=x+k->dx[t],Y=y+k->dy[t];X=X<0?0:X>=w?w-1:X;Y=Y<0?0:Y>=h?h-1:Y;const float*p=P+4*((size_t)Y*w+X);__m256 wv=_mm256_load_ps(k->w+8*t);R=_mm256_fmadd_ps(wv,_mm256_set1_ps(p[0]),R);Gg=_mm256_fmadd_ps(wv,_mm256_set1_ps(p[1]),Gg);B=_mm256_fmadd_ps(wv,_mm256_set1_ps(p[2]),B);Al=_mm256_fmadd_ps(wv,_mm256_set1_ps(p[3]),Al);Wt=_mm256_add_ps(Wt,wv);S2=_mm256_fmadd_ps(wv,_mm256_set1_ps(p[0]*p[0]+p[1]*p[1]+p[2]*p[2]+p[3]*p[3]),S2);}
    float r_[8],g_[8],b_[8],a_[8],w_[8],s_[8];_mm256_storeu_ps(r_,R);_mm256_storeu_ps(g_,Gg);_mm256_storeu_ps(b_,B);_mm256_storeu_ps(a_,Al);_mm256_storeu_ps(w_,Wt);_mm256_storeu_ps(s_,S2);float o0=0,o1=0,o2=0,o3=0,ow=0;for(int t=0;t<8;t++){if(w_[t]<1e-6f)continue;float iw=1/w_[t],a=r_[t]*iw,c=g_[t]*iw,d=b_[t]*iw,l=a_[t]*iw,v=fabsf(s_[t]*iw-(a*a+c*c+d*d+l*l)),wt=1/(1+powf(3000*v,.5f*q));o0+=a*wt;o1+=c*wt;o2+=d*wt;o3+=l*wt;ow+=wt;}
    u8*o=b+4*i;if(ow<=0||o3<=ow*.004f){*(u32*)o=0;continue;}float ia_=255/o3;o[0]=CL(o0*ia_+.5f);o[1]=CL(o1*ia_+.5f);o[2]=CL(o2*ia_+.5f);o[3]=CL(o3/ow*255+.5f);}
  for(int a=0;a<NA;a++)for(int c=0;c<NB;c++){free(K[a][c].dx);free(K[a][c].dy);free(K[a][c].w);}free(P);free(E);free(F);free(G);free(T);}

// Mip chain for the ground: level 0 first, each level half the size (wraps in x).
void mips(u8*t,int w,int h,u8*o){memcpy(o,t,(size_t)w*h*4);u8*s=o;o+=(size_t)w*h*4;while(w>1&&h>1){int W=w/2,H=h/2;for(int y=0;y<H;y++)for(int x=0;x<W;x++)for(int c=0;c<4;c++)o[4*(y*W+x)+c]=(s[4*(2*y*w+2*x)+c]+s[4*(2*y*w+2*x+1)+c]+s[4*((2*y+1)*w+2*x)+c]+s[4*((2*y+1)*w+2*x+1)+c]+2)>>2;s=o;o+=(size_t)W*H*4;w=W;h=H;}}
static void samp(u8*t,int tw,int th,float u,float v,float lod,float*o){int l=(int)lod;u8*s=t;int w=tw,h=th;while(l>0&&w>8&&h>8){s+=(size_t)w*h*4;w/=2;h/=2;u*=.5f;v*=.5f;l--;}u-=.5f;v-=.5f;int i=(int)floorf(u),j=(int)floorf(v);float f=u-i,g=v-j;int i0=((i%w)+w)%w,i1=(i0+1)%w,j0=j<0?0:j>=h?h-1:j,j1=j+1<0?0:j+1>=h?h-1:j+1;u8*a=s+4*((size_t)j0*w+i0),*b=s+4*((size_t)j0*w+i1),*c=s+4*((size_t)j1*w+i0),*d=s+4*((size_t)j1*w+i1);for(int k=0;k<4;k++)o[k]=(a[k]*(1-f)+b[k]*f)*(1-g)+(c[k]*(1-f)+d[k]*f)*g;}
// A ground plane in true perspective. hz: horizon, gy: the walker's ground line (scale 1), all in unzoomed film px.
// tex covers world x (wrapping) and depth: v = v0 at the walker's line, growing toward the horizon downwards in the texture.
void floor3(u8*dst,int w,int h,float S,u8*tex,int tw,int th,float hz,float gy,float ax,float camx,float d0,float tk,float v0,float z,float sgy,float fogk,u32 fog,float smin){
  float fr=fog>>16&255,fg=fog>>8&255,fbv=fog&255;
  #pragma omp parallel for
  for(int y=0;y<h;y++){float yy=gy+((y+.5f)/S-sgy)/z,s=(yy-hz)/(gy-hz);if(s<=smin)continue;float Z=d0*(1/s-1),v=v0+Z*tk,du=tk/(s*z*S),dv=tk*d0/(s*s*(gy-hz)*z*S),m=du>dv*.35f?du:dv*.35f,lod=m>1?log2f(m):0,f=cf(1-expf(-fmaxf(Z,0)*fogk),0,1),cov=cf((s-smin)*(gy-hz)*z*S+.5f,0,1);u8*o=dst+4*(size_t)y*w;int L=(int)lod;float lf=lod-L;
    for(int x=0;x<w;x++,o+=4){float X=camx+((x+.5f)/S-ax)/z/s,c[4],e[4];samp(tex,tw,th,X*tk,v,L,c);if(lf>.02f){samp(tex,tw,th,X*tk,v,L+1,e);for(int k=0;k<4;k++)c[k]+=(e[k]-c[k])*lf;}float a=c[3]/255*cov;o[0]=o[0]+(c[0]+(fr-c[0])*f-o[0])*a;o[1]=o[1]+(c[1]+(fg-c[1])*f-o[1])*a;o[2]=o[2]+(c[2]+(fbv-c[2])*f-o[2])*a;if(o[3]<255)o[3]=CL(o[3]+(255-o[3])*a);}}}

// Shafts of light: everything brighter than th smears away from the sun, so leaves and people cut the beams.
void rays(u8*b,int w,int h,float sx,float sy,float th,float str,float len,u32 col,float dust,float t){
  int D=4,W=w/D,H=h/D;float*A=calloc(W*H,4),*B=malloc(W*H*4);sx/=D;sy/=D;
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){float s=0;for(int j=1;j<D;j+=2)for(int i=1;i<D;i+=2){u8*p=b+4*((size_t)(y*D+j)*w+x*D+i);float L=p[0]*.35f+p[1]*.5f+p[2]*.15f;s+=cf((L-th)/(255-th),0,1);}A[y*W+x]=s*.25f;}
  float st=len/8;for(int pass=0;pass<3;pass++,st/=6){
    #pragma omp parallel for
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){float dx=(sx-x)*st,dy=(sy-y)*st,X=x,Y=y,v=0,n=0,k=1;for(int i=0;i<8;i++){float px=cf(X,0,W-1.001f),py=cf(Y,0,H-1.001f);int a=(int)px,c=(int)py;float f=px-a,g=py-c,*q=A+c*W+a;v+=k*((q[0]*(1-f)+q[1]*f)*(1-g)+(q[W]*(1-f)+q[W+1]*f)*g);n+=k;k*=.94f;X+=dx;Y+=dy;}B[y*W+x]=v/n;}
    float*T=A;A=B;B=T;}
  float R=col>>16&255,G=col>>8&255,C=col&255;
  #pragma omp parallel for
  for(int y=0;y<h;y++){float fy=cf((y-1.5f)/D,0,H-1.001f);int j=(int)fy;float g=fy-j;for(int x=0;x<w;x++){float fx=cf((x-1.5f)/D,0,W-1.001f);int i=(int)fx;float f=fx-i,*q=A+j*W+i,v=(q[0]*(1-f)+q[1]*f)*(1-g)+(q[W]*(1-f)+q[W+1]*f)*g;if(v<.004f)continue;if(dust>0){float a=atan2f(y-sy*D,x-sx*D);v*=1+dust*fb(a*14+t*.12f,t*.2f,3,.6f,7);}v=cf(v*str,0,1);u8*p=b+4*((size_t)y*w+x);p[0]=CL(p[0]+(255-p[0])*v*R/255);p[1]=CL(p[1]+(255-p[1])*v*G/255);p[2]=CL(p[2]+(255-p[2])*v*C/255);}}
  free(A);free(B);}

// Cumulus as a painter sees it: puffs piled on puffs, lit from (lx,ly). circ: n x (x,y,r) in px.
void cumulus(u8*o,int w,int h,float*circ,int n,float cell,float puff,float lx,float ly,u32 lit,u32 mid,u32 sh,u32 seed,float soft){
  float*H=malloc((size_t)w*h*4);
  #pragma omp parallel for
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){float f=0,ds=0;float qx=x+fb(x/cell*.7f,y/cell*.7f,3,.5f,seed+31)*cell*.35f,qy=y+fb(x/cell*.7f+9,y/cell*.7f,3,.5f,seed+47)*cell*.35f;for(int k=0;k<n;k++){float dx=qx-circ[3*k],dy=qy-circ[3*k+1],r=circ[3*k+2],d=(dx*dx+dy*dy)/(r*r);if(d<4){float g=expf(-d*1.9f);ds+=g;f+=g*g;}}
    float base=ds-.33f,d1=wor(qx/cell,qy/cell,seed),d2=wor(qx/cell*2.1f+3,qy/cell*2.1f,seed+3),d3=wor(qx/cell*4.6f,qy/cell*4.6f+7,seed+6),d4=vn(qx/cell*11,qy/cell*11,seed+9)*.5f+.5f;H[(size_t)y*w+x]=base+puff*((d1-.5f)*.62f+(d2-.5f)*.3f+(d3-.5f)*.15f+(d4-.5f)*.05f);}
  float LR=lit>>16&255,LG=lit>>8&255,LB=lit&255,MR=mid>>16&255,MG=mid>>8&255,MB=mid&255,SR=sh>>16&255,SG=sh>>8&255,SB=sh&255,il=1/sqrtf(lx*lx+ly*ly);lx*=il;ly*=il;
  #pragma omp parallel for
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){size_t i=(size_t)y*w+x;u8*p=o+4*i;float v=H[i],a=ss(-soft*.1f,soft,v);if(a<=0){*(u32*)p=0;continue;}int e=2;float gx=(H[(size_t)y*w+(x+e<w?x+e:w-1)]-H[(size_t)y*w+(x-e>0?x-e:0)]),gy=(H[(size_t)(y+e<h?y+e:h-1)*w+x]-H[(size_t)(y-e>0?y-e:0)*w+x]);float occ=0;for(int k=1;k<=10;k++){float d=k*cell*.13f;int X=x+lx*d,Y=y+ly*d;if(X<0||Y<0||X>=w||Y>=h)break;float q=H[(size_t)Y*w+X]-v;if(q>0)occ+=q/(1+k*.25f);}
    float df=-(gx*lx+gy*ly)*cell*.16f,T=cf(.62f+df-occ*.55f-cf(v-.35f,0,1.5f)*.22f,0,1),thin=1-ss(0,.35f,v);T=cf(T+thin*.35f,0,1);float u=ss(0,.5f,T),z=ss(.45f,.95f,T);float r=SR+(MR-SR)*u,g=SG+(MG-SG)*u,b=SB+(MB-SB)*u;p[0]=CL(r+(LR-r)*z);p[1]=CL(g+(LG-g)*z);p[2]=CL(b+(LB-b)*z);p[3]=CL(a*255);}
  free(H);}

// Film print: one curve per channel, then saturation. lut = 768 bytes.
void tone(u8*b,int w,int h,u8*lut,float sat){
  #pragma omp parallel for
  for(int y=0;y<h;y++){u8*p=b+4*(size_t)y*w;for(int x=0;x<w;x++,p+=4){float r=lut[p[0]],g=lut[256+p[1]],c=lut[512+p[2]],L=r*.3f+g*.55f+c*.15f;p[0]=CL(L+(r-L)*sat);p[1]=CL(L+(g-L)*sat);p[2]=CL(L+(c-L)*sat);}}}

// One world soaks through another. m = growth; the front is ragged like water in paper and carries a breath of light.
void bleed(u8*a,u8*b,int w,int h,float cx,float cy,float r,float feather,float rag,float S,u32 glow,float gk,u32 seed){
  float GR=glow>>16&255,GG=glow>>8&255,GB=glow&255;
  #pragma omp parallel for
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){float X=x/S,Y=y/S,dx=X-cx,dy=(Y-cy)*1.12f,d=sqrtf(dx*dx+dy*dy),q=(r-d)/feather;if(q<-3.2f-rag)continue;float n=fb(X/210,Y/210,5,.55f,seed);q+=n*rag;float m=ss(-.5f,.5f,q),e=expf(-q*q*1.6f)*gk;u8*p=a+4*((size_t)y*w+x),*s=b+4*((size_t)y*w+x);for(int k=0;k<3;k++){float v=p[k]+(s[k]-p[k])*m,G=k==0?GR:k==1?GG:GB;p[k]=CL(v+(255-v)*e*G/255);}p[3]=255;}}

// Wet street: mirrors what stands above yl (px), stretched and shivering, stronger at a glance.
void wet(u8*b,int w,int h,float yl,float squash,float amp,float str,float t,float S,u32 seed){
  int Y0=(int)yl;u8*src=malloc((size_t)w*h*4);memcpy(src,b,(size_t)w*h*4);
  #pragma omp parallel for
  for(int y=Y0<0?0:Y0;y<h;y++){float dep=(y-yl)/S,k=1+dep*.012f;for(int x=0;x<w;x++){float n=vn(x/S/(70*k),dep/(5*k)+t*.9f,seed)+.5f*vn(x/S/(23*k),dep/(2.4f*k)-t*1.4f,seed+4),pud=ss(-.32f,.3f,fb(x/S/260+seed,dep/46,4,.55f,seed+8));float sx=x+n*amp*S*k,sy=yl-(y-yl)*squash+n*amp*S*.7f;float acc[3]={0},wt=0;for(int j=-3;j<=3;j++){float yy=cf(sy+j*(1.4f+dep*.035f)*S*1.6f,0,h-1),g=1-abs(j)*.22f;int i0=(int)cf(sx,0,w-1),j0=(int)yy;u8*q=src+4*((size_t)j0*w+i0);for(int c=0;c<3;c++)acc[c]+=q[c]*g;wt+=g;}u8*p=b+4*((size_t)y*w+x);float a=str*(.35f+.65f*pud);for(int c=0;c<3;c++){float r=acc[c]/wt;p[c]=CL(p[c]*(1-a*.35f)+r*a*(1-p[c]*(.4f/255)));}}}
  free(src);}
