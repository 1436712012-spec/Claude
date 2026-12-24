// Pixel-level work that a vector canvas cannot do: noise textures, line boil, grain, bloom, halftone,
// engraving, painterly strokes, CRT. Buffers are RGBA8, straight alpha. Single-threaded on purpose:
// frames are rendered in parallel by separate processes.
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
typedef uint8_t u8; typedef uint32_t u32;
#define CL(x) ((x)<0?0:(x)>255?255:(u8)(x))
static inline float fclampf(float x,float a,float b){return x<a?a:x>b?b:x;}
static inline u32 h32(u32 x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}
static inline float h2(int x,int y,u32 s){return h32((u32)x*374761393U+(u32)y*668265263U+s*2246822519U)*(1.0f/4294967296.0f);}
static inline int wrap(int a,int n){a%=n;return a<0?a+n:a;}
static float vn(float x,float y,int px,int py,u32 s){ // tileable value noise, period px,py; range -1..1
  int i=(int)floorf(x),j=(int)floorf(y);float f=x-i,g=y-j;f=f*f*f*(f*(f*6-15)+10);g=g*g*g*(g*(g*6-15)+10);
  int i0=wrap(i,px),i1=wrap(i+1,px),j0=wrap(j,py),j1=wrap(j+1,py);
  float a=h2(i0,j0,s),b=h2(i1,j0,s),c=h2(i0,j1,s),d=h2(i1,j1,s);
  return ((a+(b-a)*f)+((c+(d-c)*f)-(a+(b-a)*f))*g)*2-1;}
static float fb(float x,float y,int px,int py,int o,float gain,u32 s){float a=1,r=0,n=0;for(int k=0;k<o;k++){r+=a*vn(x,y,px,py,s+k*17);n+=a;a*=gain;x*=2;y*=2;px*=2;py*=2;}return r/n;}

// Tileable fbm as grey (rgb) with contrast; mode 1 writes noise to alpha with rgb = col.
void tex_fbm(u8*o,int w,int h,int cx,int cy,int oct,float gain,u32 seed,float mid,float amp,int mode,u32 col){
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){float v=mid+amp*fb((float)x/w*cx,(float)y/h*cy,cx,cy,oct,gain,seed);u8*p=o+4*(y*w+x);
    if(mode==1){p[0]=col>>16;p[1]=col>>8;p[2]=col;p[3]=CL(v);}else{p[0]=p[1]=p[2]=CL(v);p[3]=255;}}}

// Paper: fibres + pulp clouds + tooth, centred on the given colour.
void tex_paper(u8*o,int w,int h,u32 col,float cloud,float tooth,float fibre,u32 seed){
  float r=col>>16&255,g=col>>8&255,b=col&255;float*f=calloc(w*h,4);
  int n=(int)(w*(float)h/900*fibre);
  for(int k=0;k<n;k++){float x=h2(k,1,seed)*w,y=h2(k,2,seed)*h,a=h2(k,3,seed)*6.283f,c=(h2(k,4,seed)-.5f)*.12f,v=(h2(k,5,seed)-.45f)*9;int L=8+h2(k,6,seed)*34;
    for(int i=0;i<L;i++){f[wrap((int)y,h)*w+wrap((int)x,w)]+=v;x+=cosf(a);y+=sinf(a);a+=c;}}
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){float c=fb((float)x/w*5,(float)y/h*5,5,5,6,.55f,seed)*cloud,t=(h2(x,y,seed+9)-.5f)*tooth+vn((float)x/w*(w/3),(float)y/h*(h/3),w/3,h/3,seed+5)*tooth*.7f,v=c+t+f[y*w+x];
    u8*p=o+4*(y*w+x);p[0]=CL(r+v);p[1]=CL(g+v*1.02f);p[2]=CL(b+v*1.12f);p[3]=255;}
  free(f);}

// Warps a layer by smooth noise. Changing the seed every few frames gives hand-drawn line boil.
void displace(u8*src,u8*dst,int w,int h,float amp,float scale,u32 seed){
  int gw=(int)(w/scale)+3,gh=(int)(h/scale)+3;float*gx=malloc(gw*gh*4),*gy=malloc(gw*gh*4);
  for(int j=0;j<gh;j++)for(int i=0;i<gw;i++){gx[j*gw+i]=(h2(i,j,seed)*2-1)*amp;gy[j*gw+i]=(h2(i,j,seed+77)*2-1)*amp;}
  for(int y=0;y<h;y++){float gyf=y/scale;int j=(int)gyf;float g=gyf-j;g=g*g*(3-2*g);
    for(int x=0;x<w;x++){float gxf=x/scale;int i=(int)gxf;float f=gxf-i;f=f*f*(3-2*f);int q=j*gw+i;
      float dx=(gx[q]*(1-f)+gx[q+1]*f)*(1-g)+(gx[q+gw]*(1-f)+gx[q+gw+1]*f)*g,dy=(gy[q]*(1-f)+gy[q+1]*f)*(1-g)+(gy[q+gw]*(1-f)+gy[q+gw+1]*f)*g;
      float sx=fclampf(x+dx,0,w-1.001f),sy=fclampf(y+dy,0,h-1.001f);int a=(int)sx,b=(int)sy;float u=sx-a,v=sy-b;
      u8*p=src+4*(b*w+a),*r=p+4*w,*d=dst+4*(y*w+x);
      float w0=(1-u)*(1-v)*p[3],w1=u*(1-v)*p[7],w2=(1-u)*v*r[3],w3=u*v*r[7],A=w0+w1+w2+w3;
      if(A<.5f){*(u32*)d=0;continue;}
      for(int c=0;c<3;c++)d[c]=(w0*p[c]+w1*p[4+c]+w2*r[c]+w3*r[4+c])/A+.5f;d[3]=A+.5f;}}
  free(gx);free(gy);}

void grain(u8*b,int w,int h,float amt,u32 seed,float lumaBias){ // film grain, strongest in mid-tones
  static int8_t G[1<<18];static int init=0;if(!init){init=1;for(int i=0;i<1<<18;i++){float a=h2(i,1,5)+h2(i,2,5)+h2(i,3,5)-1.5f;G[i]=(int8_t)fclampf(a*84,-127,127);}}
  for(int y=0;y<h;y++){u32 o=h32(seed*7919u+y);u8*p=b+4*y*w;for(int x=0;x<w;x++,p+=4){float L=(p[0]*2+p[1]*5+p[2])*(1/2040.0f),k=amt*(1-lumaBias+lumaBias*4*L*(1-L))*G[(o+x*3)&((1<<18)-1)]*(1/64.0f);p[0]=CL(p[0]+k);p[1]=CL(p[1]+k);p[2]=CL(p[2]+k);}}}

void vignette(u8*b,int w,int h,float amt,float r0,float r1){
  float cx=w*.5f,cy=h*.5f,m=1/sqrtf(cx*cx+cy*cy);
  for(int y=0;y<h;y++){u8*p=b+4*y*w;float dy=(y-cy)*m;for(int x=0;x<w;x++,p+=4){float dx=(x-cx)*m,r=sqrtf(dx*dx+dy*dy),t=fclampf((r-r0)/(r1-r0),0,1);t=t*t*(3-2*t);float k=1-amt*t;p[0]=p[0]*k;p[1]=p[1]*k;p[2]=p[2]*k;}}}

static void boxh(float*s,float*d,int w,int h,int r){float k=1.0f/(2*r+1);for(int y=0;y<h;y++){float*a=s+y*w,*o=d+y;float v=0;for(int i=-r;i<=r;i++)v+=a[i<0?0:i>=w?w-1:i];for(int x=0;x<w;x++){o[x*h]=v*k;int p=x+r+1,q=x-r;v+=a[p>=w?w-1:p]-a[q<0?0:q];}}}
void bloom(u8*b,int w,int h,float th,float str,int rad){ // soft glow from highlights
  int D=4,W=w/D,H=h/D;float*c=malloc(W*H*4),*t=malloc(W*H*4);
  float*out[3];for(int k=0;k<3;k++){out[k]=malloc(W*H*4);
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){float s=0;for(int j=0;j<D;j+=2)for(int i=0;i<D;i+=2){u8*p=b+4*((y*D+j)*w+x*D+i);float L=(p[0]*2+p[1]*5+p[2])/8.0f;s+=L>th?p[k]*(L-th)/(256-th):0;}c[y*W+x]=s/4;}
    int r=rad/D;if(r<1)r=1;for(int q=0;q<3;q++){boxh(c,t,W,H,r);boxh(t,c,H,W,r);}memcpy(out[k],c,W*H*4);}
  for(int y=0;y<h;y++){float fy=fclampf((y-1.5f)/D,0,H-1.001f);int j=(int)fy;float g=fy-j;for(int x=0;x<w;x++){float fx=fclampf((x-1.5f)/D,0,W-1.001f);int i=(int)fx;float f=fx-i;u8*p=b+4*(y*w+x);
    for(int k=0;k<3;k++){float*o=out[k]+j*W+i;float v=((o[0]*(1-f)+o[1]*f)*(1-g)+(o[W]*(1-f)+o[W+1]*f)*g)*str;p[k]=CL(255-(255-p[k])*(1-fclampf(v/255,0,1)));}}}
  for(int k=0;k<3;k++)free(out[k]);free(c);free(t);}

// Multiplies a layer's colour by a tiling texture, optionally anchored to the world (ox,oy).
void texmul(u8*b,int w,int h,u8*t,int tw,int th,int ox,int oy,float amt){
  for(int y=0;y<h;y++){u8*r=t+4*tw*wrap(y+oy,th),*p=b+4*y*w;for(int x=0;x<w;x++,p+=4){if(!p[3])continue;u8*q=r+4*wrap(x+ox,tw);for(int c=0;c<3;c++){float k=1+(q[c]*(1/128.0f)-1)*amt;p[c]=CL(p[c]*k);}}}}

// Ben-Day dots: darkness of the layer becomes dot size.
void halftone(u8*b,int w,int h,float cell,float ang,u32 ink,float lo,float hi,int alphaOnly){
  float c=cosf(ang),s=sinf(ang);float R=ink>>16&255,G=ink>>8&255,B=ink&255;
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){u8*p=b+4*(y*w+x);if(!p[3])continue;float u=(x*c+y*s)/cell,v=(-x*s+y*c)/cell;float fu=u-floorf(u)-.5f,fv=v-floorf(v)-.5f;
    float L=(p[0]*2+p[1]*5+p[2])/2040.0f,d=fclampf((hi-L)/(hi-lo),0,1),r=sqrtf(d)*.72f,q=fclampf((r-sqrtf(fu*fu+fv*fv))*cell+.5f,0,1);
    p[0]=p[0]+(R-p[0])*q;p[1]=p[1]+(G-p[1])*q;p[2]=p[2]+(B-p[2])*q;}}

// Copperplate look: tone is rebuilt from wavy parallel lines whose weight follows darkness.
void engrave(u8*b,int w,int h,float sp,float ang,float wob,u32 ink,u32 paper,float gamma,u32 seed){
  float c=cosf(ang),s=sinf(ang);float I[3]={ink>>16&255,ink>>8&255,ink&255},P[3]={paper>>16&255,paper>>8&255,paper&255};
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){u8*p=b+4*(y*w+x);if(!p[3])continue;float L=powf((p[0]*2+p[1]*5+p[2])/2040.0f,gamma);
    float n=vn(x*.012f,y*.012f,4096,4096,seed)*wob,u=(-x*s+y*c+n)/sp,f=fabsf(u-floorf(u)-.5f)*2,v=(x*c+y*s-n)/sp,g=fabsf(v-floorf(v)-.5f)*2;
    float d=1-L,a=fclampf((d*1.25f-f)*sp*.6f+.5f,0,1),e=d>.55f?fclampf(((d-.55f)*2.0f-g)*sp*.6f+.5f,0,1):0,q=a>e?a:e;
    for(int k=0;k<3;k++)p[k]=P[k]+(I[k]-P[k])*q;}}

void crt(u8*s,u8*d,int w,int h,float curve,float scan,float ab,float t){ // tube curvature, scanlines, phosphor, colour fringing
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){float u=(x+.5f)/w*2-1,v=(y+.5f)/h*2-1;float k=1+curve*(v*v),l=1+curve*(u*u);u*=k;v*=l;u8*o=d+4*(y*w+x);o[3]=255;
    if(fabsf(u)>1||fabsf(v)>1){o[0]=o[1]=o[2]=6;continue;}
    float sx=(u+1)*.5f*w,sy=(v+1)*.5f*h;int yy=(int)fclampf(sy,0,h-1);float e=ab*(fabsf(u)+.2f);
    int xr=(int)fclampf(sx+e,0,w-1),xg=(int)fclampf(sx,0,w-1),xb=(int)fclampf(sx-e,0,w-1);
    float L=1-scan*(.5f+.5f*cosf(sy*6.2832f/(h/270.0f))),roll=1+.03f*sinf((sy/h-t*.31f)*6.2832f),ed=fclampf((1-fabsf(u))*24,0,1)*fclampf((1-fabsf(v))*18,0,1);L*=roll*ed;
    o[0]=CL(s[4*(yy*w+xr)]*L*1.08f);o[1]=CL(s[4*(yy*w+xg)+1]*L*1.06f);o[2]=CL(s[4*(yy*w+xb)+2]*L*1.12f);}}

void grade(u8*b,int w,int h,float sat,float con,float bri,float r,float g,float bl){
  for(int i=0;i<w*h;i++){u8*p=b+4*i;float L=(p[0]*2+p[1]*5+p[2])/8.0f;p[0]=CL(((L+(p[0]-L)*sat)-128)*con+128+bri+r);p[1]=CL(((L+(p[1]-L)*sat)-128)*con+128+bri+g);p[2]=CL(((L+(p[2]-L)*sat)-128)*con+128+bri+bl);}}

// Greyscale except banana yellow: the film's one constant colour survives black-and-white eras.
void monochrome(u8*b,int w,int h,float con,float r,float g,float bl,int keepYellow){
  for(int i=0;i<w*h;i++){u8*p=b+4*i;float R=p[0],G=p[1],B=p[2];if(keepYellow){float y=fclampf((fminf(R,G*1.12f)-B-92)/60,0,1)*fclampf((R-150)/50,0,1);float L=((R*2+G*5+B)/8-128)*con+128;p[0]=CL(L*r*(1-y)+R*y);p[1]=CL(L*g*(1-y)+G*y);p[2]=CL(L*bl*(1-y)+B*y);}else{float L=((R*2+G*5+B)/8-128)*con+128;p[0]=CL(L*r);p[1]=CL(L*g);p[2]=CL(L*bl);}}}

void premul(u8*b,int n){for(int i=0;i<n;i++){u8*p=b+4*i;u32 a=p[3];if(a<255){p[0]=p[0]*a/255;p[1]=p[1]*a/255;p[2]=p[2]*a/255;}}}

// Rock, plaster or thick paint: a tileable height field lit from the upper left, tinted between two colours.
void tex_relief(u8*o,int w,int h,int cells,int oct,float gain,u32 seed,u32 lo,u32 hi,float bump,float tone){
  int hc=cells/2>0?cells/2:1;float*H=malloc(w*h*4);for(int y=0;y<h;y++)for(int x=0;x<w;x++){float a=fb((float)x/w*cells,(float)y/h*cells,cells,cells,oct,gain,seed),r=1-fabsf(fb((float)x/w*hc,(float)y/h*hc,hc,hc,4,.5f,seed+99));H[y*w+x]=a*.75f+r*r*.45f;}
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){int d=2;float gx=H[y*w+wrap(x+d,w)]-H[y*w+wrap(x-d,w)],gy=H[wrap(y+d,h)*w+x]-H[wrap(y-d,h)*w+x];float l=(gx+gy*1.2f)*bump*w/1024.0f,t=fclampf(.5f+H[y*w+x]*tone*.5f,0,1);u8*p=o+4*(y*w+x);
    for(int c=0;c<3;c++){int sh=16-8*c;float a=lo>>sh&255,b=hi>>sh&255;p[c]=CL((a+(b-a)*t)*(1+l));}p[3]=255;}
  free(H);}

// Pigment blown or rubbed on stone: alpha breaks up with the grain of the wall.
void pigment(u8*b,int w,int h,float sc,float amt,float edge,int ox,int oy,u32 seed){
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){u8*p=b+4*(y*w+x);if(!p[3])continue;float X=(x+ox)/sc,Y=(y+oy)/sc;float n=vn(X,Y,1<<20,1<<20,seed)*.55f+vn(X*2.7f,Y*2.7f,1<<20,1<<20,seed+3)*.45f+(h2(x+ox,y+oy,seed+7)-.5f)*.7f;float k=fclampf(1-amt*fclampf(n+.1f,0,1)-edge*(1-p[3]/255.0f),0,1);p[3]=p[3]*k;}}

// Wraps a flat frieze around a turned pot: every row is a circle of radius rad[y], lit from the upper left.
// Rows far from eye level bend like the rims of a real vessel. flat 0..1 fades the lighting out.
void pot(u8*s,int sw,int ox,u8*d,int w,int h,float cx,float r0,float bend,float ye,float flat,float*rad,u32 bg){
  float lx=-.46f,ly=-.42f,lz=.78f,hx=-.26f,hy=-.24f,hz=.935f;int br=bg>>16&255,bgc=bg>>8&255,bb=bg&255;
  #pragma omp parallel for
  for(int y=0;y<h;y++){float R=rad[y],sl=(rad[y+1<h?y+1:h-1]-rad[y>0?y-1:0])*.5f,ny0=sl;
    for(int x=0;x<w;x++){u8*o=d+4*(y*w+x);float sx=(x+.5f-cx)/R,ax=fabsf(sx),cov=fclampf((1-ax)*R+.5f,0,1);
      float gx=(x-w*.42f)/w,gy=(y-h*.4f)/h,g=fclampf(1.25f-1.5f*sqrtf(gx*gx+gy*gy),.25f,1.3f);float b0=br*g,b1=bgc*g,b2=bb*g;
      if(cov<=0){o[0]=CL(b0);o[1]=CL(b1);o[2]=CL(b2);o[3]=255;continue;}
      if(ax>.9995f)sx=sx>0?.9995f:-.9995f;float cz=sqrtf(1-sx*sx),u=cx+asinf(sx)*r0-.5f,v=y+(y-ye)*bend*(1-cz);
      u=fclampf(u+ox,0,sw-1.001f);v=fclampf(v,0,h-1.001f);int a=(int)u,b=(int)v;float fu=u-a,fv=v-b;u8*p=s+4*(b*sw+a),*q=p+4*sw;
      float il=1/sqrtf(1+ny0*ny0),nx=sx*il,ny=-ny0*il,nz=cz*il,df=nx*lx+ny*ly+nz*lz;if(df<0)df=0;float sp=nx*hx+ny*hy+nz*hz;sp=sp>0?powf(sp,38):0;
      float k=(.26f+.92f*df)*(1-flat)+flat,hl=sp*30*(1-flat);
      for(int c=0;c<3;c++){float t=(p[c]*(1-fu)+p[4+c]*fu)*(1-fv)+(q[c]*(1-fu)+q[4+c]*fu)*fv;t=t*k+hl;float bgv=c==0?b0:c==1?b1:b2;o[c]=CL(bgv+(t-bgv)*cov);}o[3]=255;}}}
