// Two things the gallery needs that a canvas cannot do quickly:
// a world repainted stroke by stroke, and a painted sky that flows along its own brushwork.
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
typedef uint8_t u8; typedef uint32_t u32;
static inline float fr(u32*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return (*s>>8)/16777216.f;}
static inline float cl(float v,float a,float b){return v<a?a:v>b?b:v;}
static inline float sm(float a,float b,float x){float t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static inline float h1(int i,u32 s){u32 h=(u32)i*374761393u+s*668265263u;h=(h^(h>>13))*1274126177u;return ((h^(h>>16))>>8)/16777216.f;}
static inline float n1(float x,u32 s){int i=floorf(x);float f=x-i;f=f*f*(3-2*f);return h1(i,s)*(1-f)+h1(i+1,s)*f;}

// n strokes over a w x h map. ord = when a stroke first covers a pixel (0..1), cx,cy = that stroke's middle, hi = its relief.
// dir 1 paints from the right, -1 from the left, 0 out of (px,py). spread mixes the order so there is never a front edge.
typedef struct{float q,x,y,l,w,a;int id;}Dab;
static int cmp(const void*a,const void*b){float d=((Dab*)a)->q-((Dab*)b)->q;return d<0?-1:d>0;}
void brush_map(float*ord,float*ctr,float*hi,int w,int h,int n,float l0,float l1,float w0,float w1,float spread,float swirl,int dir,float px,float py,u32 seed){
  u32 s=seed*2654435761u+77;Dab*d=malloc(n*sizeof(Dab));float R=hypotf(w,h);
  for(int i=0;i<n;i++){float x=-.04f*w+fr(&s)*w*1.08f,y=-.04f*h+fr(&s)*h*1.08f,b=dir==0?hypotf(x-px,y-py)/R:dir>0?1-x/w:x/w;
    float c=n1(x*4.f/w+3,seed)*n1(y*5.f/h+9,seed+1);d[i].q=b*(1-spread)+spread*(.62f*fr(&s)+.38f*(1-c));d[i].x=x;d[i].y=y;d[i].l=l0+fr(&s)*(l1-l0);d[i].w=w0+fr(&s)*(w1-w0);
    d[i].a=-.35f+swirl*(n1(x*3.f/w,seed+5)+n1(y*3.f/h,seed+6)-1)*2.2f+(fr(&s)-.5f)*.5f;d[i].id=i;}
  qsort(d,n,sizeof(Dab),cmp);float lo=d[0].q,up=d[n-1].q;for(int i=0;i<w*h;i++)ord[i]=9;
  for(int k=0;k<n;k++){Dab*p=d+k;float ca=cosf(p->a),sa=sinf(p->a),r=p->l+p->w,q=(p->q-lo)/(up-lo);int x0=cl(p->x-r,0,w-1),x1=cl(p->x+r,0,w-1),y0=cl(p->y-r,0,h-1),y1=cl(p->y+r,0,h-1);float bend=(h1(p->id,3)-.5f)*.5f/p->l;
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float dx=x-p->x,dy=y-p->y,u=dx*ca+dy*sa,v=-dx*sa+dy*ca-bend*u*u,e=fabsf(u)/p->l;if(e>=1)continue;float br=n1(v*1.15f+40,p->id*7+1)*.7f+n1(v*2.6f,p->id*7+2)*.3f,hw=p->w*(1-.55f*e*e*e),f=fabsf(v)/hw,tail=u/p->l;
      if(f>=1||(tail>.45f&&br<(tail-.45f)*1.5f))continue;int o=y*w+x;if(ord[o]<9)continue;ord[o]=q+(.5f+.5f*tail)*.03f;ctr[2*o]=p->x;ctr[2*o+1]=p->y;hi[o]=(br-.5f)*1.2f+(f>.8f?(f-.8f)*2.f:0);}}
  // whatever no stroke touched takes the time of its neighbours
  for(int pass=0;pass<40;pass++){int left=0;for(int y=0;y<h;y++)for(int x=0;x<w;x++){int o=y*w+x;if(ord[o]<9)continue;int b=-1;if(x&&ord[o-1]<9)b=o-1;else if(y&&ord[o-w]<9)b=o-w;else if(x<w-1&&ord[o+1]<9)b=o+1;else if(y<h-1&&ord[o+w]<9)b=o+w;if(b>=0){ord[o]=ord[b];ctr[2*o]=ctr[2*b];ctr[2*o+1]=ctr[2*b+1];hi[o]=0;}else left++;}if(!left)break;}
  free(d);
}
// A becomes B. First loose strokes in B's colours (sampled where the stroke was laid), then finer ones that bring the drawing.
void repaint(u8*A,const u8*B,int W,int H,const float*o1,const float*c1,const float*h1_,const float*o2,const float*h2,int w,int h,float p,float lag,float soft,const u8*him){ // him: his outline, w x h. Inside it the big brush stays away and he only changes clothes
  float kx=(float)w/W,ky=(float)h/H;const int st=W*4;
  #pragma omp parallel for schedule(static)
  for(int y=0;y<H;y++){float v=(y+.5f)*ky-.5f;int j=cl(floorf(v),0,h-2);float fv=cl(v-j,0,1);
    for(int x=0;x<W;x++){float u=(x+.5f)*kx-.5f;int i=cl(floorf(u),0,w-2);float fu=cl(u-i,0,1);int o=j*w+i;
      #define BL(m) ((m[o]*(1-fu)+m[o+1]*fu)*(1-fv)+(m[o+w]*(1-fu)+m[o+w+1]*fu)*fv)
      float a=sm(-soft,soft,p-BL(o1)),b=sm(-soft,soft,p-lag-BL(o2)),z0=cl(BL(him)/255.f*1.6f-.3f,0,1);if(a<=0&&(b<=0||z0<=0))continue;u8*d=A+y*st+x*4;const u8*s=B+y*st+x*4;
      if(z0>0){float m=z0*b;if(z0>=1||a<=0){for(int c=0;c<3;c++)d[c]=cl(d[c]+(s[c]-d[c])*m,0,255);continue;}a*=1-z0;for(int c=0;c<3;c++)d[c]=cl(d[c]+(s[c]-d[c])*m,0,255);}
      if(b>=1){d[0]=s[0];d[1]=s[1];d[2]=s[2];continue;}
      int n=(fv>.5f?o+w:o)+(fu>.5f?1:0);float cx=c1[2*n],cy=c1[2*n+1],along=.55f;int sx=cl((cx+(x*kx-cx)*along)/kx,2,W-3),sy=cl((cy+(y*ky-cy)*along)/ky,2,H-3);const u8*q=B+sy*st+sx*4;float g=1+.2f*BL(h1_),g2=1+.12f*BL(h2)*(1-b);
      for(int c=0;c<3;c++){float under=(q[c]*2+q[c-8]+q[c+8]+q[c-2*st]+q[c+2*st])/6.f*g,top=s[c]*g2,z=under+(top-under)*b;d[c]=cl(d[c]+(z-d[c])*a,0,255);}
    }}
}
// The sky slides along its strokes: two copies half a cycle apart, faded across each other so the loop never shows.
// src sw x sh, dst W x H; dst pixel (x,y) looks at ((x-ox)/k, (y-oy)/k). flow: angle/pi in 0..255, fw x fh over the source. Mirrors sideways.
void flowsky(const u8*src,int sw,int sh,u8*dst,int W,int H,const u8*flow,int fw,int fh,float ox,float oy,float k,float ph,float amp){
  static float*fc=0;static const u8*key=0;
  #pragma omp critical
  if(key!=flow){fc=realloc(fc,sizeof(float)*2*fw*fh);for(int i=0;i<fw*fh;i++){float a=flow[i]*(float)M_PI/255.f,c=cosf(a),s=sinf(a);if(c<0){c=-c;s=-s;}float m=sm(0,.3f,c);fc[2*i]=c*m;fc[2*i+1]=s*m;}
    float*t=malloc(sizeof(float)*2*fw*fh);for(int p=0;p<2;p++){memcpy(t,fc,sizeof(float)*2*fw*fh);for(int y=1;y<fh-1;y++)for(int x=1;x<fw-1;x++)for(int c=0;c<2;c++){int o=2*(y*fw+x)+c;fc[o]=(t[o]*2+t[o-2]+t[o+2]+t[o-2*fw]+t[o+2*fw])/6;}}free(t);key=flow;}
  float p0=ph-floorf(ph),p1=ph+.5f-floorf(ph+.5f),w1=fabsf(2*p0-1),w0=1-w1;
  #pragma omp parallel for schedule(static)
  for(int y=0;y<H;y++){float v=(y+.5f-oy)/k;for(int x=0;x<W;x++){float u=(x+.5f-ox)/k,m=fmodf(u,2.f*sw);if(m<0)m+=2*sw;int fl=0;if(m>=sw){m=2*sw-m-.01f;fl=1;}
    float a=cl(m*fw/sw-.5f,0,fw-1.01f),b=cl(v*fh/sh-.5f,0,fh-1.01f);int i=a,j=b;float f=a-i,g=b-j;const float*q=fc+2*(j*fw+i);float dx=(q[0]*(1-f)+q[2]*f)*(1-g)+(q[2*fw]*(1-f)+q[2*fw+2]*f)*g,dy=(q[1]*(1-f)+q[3]*f)*(1-g)+(q[2*fw+1]*(1-f)+q[2*fw+3]*f)*g;(void)fl;
    float r[3]={0,0,0};for(int n=0;n<2;n++){float z=((n?p1:p0)-.5f)*amp,X=cl(m-dx*z,0,sw-1.01f),Y=cl(v-dy*z,0,sh-1.01f),wt=n?w1:w0;int I=X,J=Y;float F=X-I,G=Y-J;const u8*s=src+4*(J*sw+I);for(int c=0;c<3;c++)r[c]+=wt*((s[c]*(1-F)+s[c+4]*F)*(1-G)+(s[c+4*sw]*(1-F)+s[c+4*sw+4]*F)*G);}
    u8*d=dst+4*(y*W+x);for(int c=0;c<3;c++)d[c]=r[c]+.5f;d[3]=255;}}
}
// how the paint stands up from the canvas: neutral grey plus the light and shade of the strokes, for laying over new figures
void relief(const u8*src,u8*dst,int w,int h,int r,float amt){
  float*g=malloc(sizeof(float)*w*h),*b=malloc(sizeof(float)*w*h);for(int i=0;i<w*h;i++)g[i]=.3f*src[4*i]+.59f*src[4*i+1]+.11f*src[4*i+2];
  for(int y=0;y<h;y++){float s=0;for(int x=-r;x<=r;x++)s+=g[y*w+(int)cl(x,0,w-1)];for(int x=0;x<w;x++){b[y*w+x]=s/(2*r+1);s+=g[y*w+(int)cl(x+r+1,0,w-1)]-g[y*w+(int)cl(x-r,0,w-1)];}}
  for(int x=0;x<w;x++){float s=0;for(int y=-r;y<=r;y++)s+=b[(int)cl(y,0,h-1)*w+x];for(int y=0;y<h;y++){float m=s/(2*r+1);s+=b[(int)cl(y+r+1,0,h-1)*w+x]-b[(int)cl(y-r,0,h-1)*w+x];u8 v=cl(128+(g[y*w+x]-m)*amt,0,255);u8*d=dst+4*(y*w+x);d[0]=d[1]=d[2]=v;d[3]=255;}}
  free(g);free(b);
}
// A painted wave that bows: src (premultiplied not needed, alpha kept) laid at (ox,oy), turned about (px,py) by th at and above h1, not at all below h0.
void bend(const u8*src,int sw,int sh,u8*dst,int W,int H,float ox,float oy,float px,float py,float h0,float h1,float th){
  #pragma omp parallel for schedule(dynamic,16)
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){float X=x+.5f,Y=y+.5f,qx=X,qy=Y;for(int i=0;i<9;i++){float a=th*sm(h0,h1,qy),c=cosf(a),s=sinf(a),dx=X-px,dy=Y-py,nx=px+dx*c+dy*s,ny=py-dx*s+dy*c;qx+=(nx-qx)*.8f;qy+=(ny-qy)*.8f;}
    float u=qx-ox-.5f,v=qy-oy-.5f;u8*d=dst+4*(y*W+x);if(u<0||v<0||u>=sw-1||v>=sh-1){d[0]=d[1]=d[2]=d[3]=0;continue;}int i=u,j=v;float f=u-i,g=v-j,w[4]={(1-f)*(1-g),f*(1-g),(1-f)*g,f*g};const u8*s=src+4*(j*sw+i),*q[4]={s,s+4,s+4*sw,s+4*sw+4};float a=0,r=0,gg=0,b=0;for(int n=0;n<4;n++){float z=w[n]*q[n][3];a+=z;r+=z*q[n][0];gg+=z*q[n][1];b+=z*q[n][2];}
    if(a<.5f){d[0]=d[1]=d[2]=d[3]=0;continue;}d[0]=r/a+.5f;d[1]=gg/a+.5f;d[2]=b/a+.5f;d[3]=a+.5f;}
}
// An oil painter. Lays strokes from the widest brush to the finest, each only where the canvas still differs from the subject;
// strokes run along forms, carry bristle marks and stand up from the canvas so the light catches them. Alpha is kept.
static void blur1(float*a,float*t,int w,int h,int c,float s){ // three box passes, close to a gaussian of sigma s
  int r=(int)(s*.95f+.5f);if(r<1)return;for(int p=0;p<3;p++){
    #pragma omp parallel for schedule(static)
    for(int y=0;y<h;y++)for(int k=0;k<c;k++){float*q=a+(size_t)y*w*c+k,*o=t+(size_t)y*w*c+k;float v=0;for(int x=-r;x<=r;x++)v+=q[(int)cl(x,0,w-1)*c];for(int x=0;x<w;x++){o[x*c]=v/(2*r+1);v+=q[(int)cl(x+r+1,0,w-1)*c]-q[(int)cl(x-r,0,w-1)*c];}}
    #pragma omp parallel for schedule(static)
    for(int b=0;b<w*c;b+=64){int e=b+64<w*c?b+64:w*c;float v[64];for(int i=b;i<e;i++){v[i-b]=0;for(int y=-r;y<=r;y++)v[i-b]+=t[(size_t)cl(y,0,h-1)*w*c+i];}for(int y=0;y<h;y++){float*o=a+(size_t)y*w*c,*p1=t+(size_t)cl(y+r+1,0,h-1)*w*c,*p0=t+(size_t)cl(y-r,0,h-1)*w*c;for(int i=b;i<e;i++){o[i]=v[i-b]/(2*r+1);v[i-b]+=p1[i]-p0[i];}}}}
}
void oil(u8*img,int w,int h,int nl,const float*R,float T,float len,float jit,float relief,float lean,u32 seed){
  size_t n=(size_t)w*h;float*src=malloc(n*12),*ref=malloc(n*12),*cv=malloc(n*12),*tmp=malloc(n*12),*al=malloc(n*4),*ar=malloc(n*4),*H=calloc(n,4),*J=malloc(n*12);u32 s=seed*2654435761u+9;int any=0;
  for(size_t i=0;i<n;i++){al[i]=img[4*i+3]/255.f;if(img[4*i+3]<250)any=1;for(int c=0;c<3;c++)src[3*i+c]=img[4*i+c];}
  for(size_t i=0;i<3*n;i++)cv[i]=-1000;
  for(int L=0;L<nl;L++){float r=R[L];
    for(size_t i=0;i<n;i++)for(int c=0;c<3;c++)ref[3*i+c]=src[3*i+c]*al[i];memcpy(ar,al,n*4);if(r>1.4f){blur1(ref,tmp,w,h,3,r*.42f);if(any)blur1(ar,tmp,w,h,1,r*.42f);}if(any)for(size_t i=0;i<n;i++)if(ar[i]>.02f)for(int c=0;c<3;c++)ref[3*i+c]/=ar[i];else for(int c=0;c<3;c++)ref[3*i+c]=src[3*i+c];
    #pragma omp parallel for schedule(static)
    for(int y=0;y<h;y++)for(int x=0;x<w;x++){size_t o=(size_t)y*w+x;int x0=x?x-1:0,x1=x<w-1?x+1:x,y0=y?y-1:0,y1=y<h-1?y+1:y;float gx=0,gy=0;for(int c=0;c<3;c++){float k=c==1?.6f:.25f;gx+=k*(ref[3*((size_t)y*w+x1)+c]-ref[3*((size_t)y*w+x0)+c]);gy+=k*(ref[3*((size_t)y1*w+x)+c]-ref[3*((size_t)y0*w+x)+c]);}J[3*o]=gx*gx;J[3*o+1]=gx*gy;J[3*o+2]=gy*gy;}
    blur1(J,tmp,w,h,3,r*.9f+1.5f);int st=(int)(r*(L?1.05f:.9f)+.5f);if(st<2)st=2;int gw=w/st+1,gh=h/st+1,m=gw*gh;int*ord=malloc(m*4);for(int i=0;i<m;i++)ord[i]=i;for(int i=m-1;i>0;i--){int j=fr(&s)*(i+1);int t=ord[i];ord[i]=ord[j];ord[j]=t;}
    
    for(int q=0;q<m;q++){int cx=(ord[q]%gw)*st,cy=(ord[q]/gw)*st,bx=-1,by=-1;float be=-1,se=0;int ct=0;for(int y=cy;y<cy+st&&y<h;y+=(st>6?2:1))for(int x=cx;x<cx+st&&x<w;x+=(st>6?2:1)){size_t o=(size_t)y*w+x;if(al[o]<.3f)continue;float e=0;for(int c=0;c<3;c++)e+=fabsf(ref[3*o+c]-cv[3*o+c]);e=e>400?400:e;se+=e;ct++;if(e>be){be=e;bx=x;by=y;}}
      if(!ct||se/ct<T*(L?1.f:0.f))continue;float P[9][2],col[3];size_t o=(size_t)by*w+bx;float jv=1+(fr(&s)-.5f)*jit,jc=(fr(&s)-.5f)*jit*70,jd=(fr(&s)-.5f)*jit*70;for(int c=0;c<3;c++)col[c]=ref[3*o+c]*jv;col[0]+=jc;col[2]-=jc;col[1]+=jd*.5f;
      float px=bx,py=by,a0=lean+(n1(px*.004f,seed)-.5f)*2.4f+(n1(py*.005f,seed+3)-.5f)*1.6f;int np=0,mx=2+(int)(len*(.55f+.8f*fr(&s)));if(mx>8)mx=8;float dxl=0,dyl=0;P[np][0]=px;P[np++][1]=py;
      for(int k=0;k<mx;k++){int ix=cl(px,0,w-1),iy=cl(py,0,h-1);size_t oo=(size_t)iy*w+ix;float a=J[3*oo],b=J[3*oo+1],d=J[3*oo+2],e=sqrtf((a-d)*(a-d)+4*b*b),coh=e/(a+d+30.f),th=.5f*atan2f(2*b,a-d)+1.5707963f,dx=cosf(th),dy=sinf(th),fx=cosf(a0),fy=sinf(a0);if(dx*fx+dy*fy<0){dx=-dx;dy=-dy;}float z=sm(.08f,.4f,coh);dx=fx+(dx-fx)*z;dy=fy+(dy-fy)*z;if(k){if(dx*dxl+dy*dyl<0){dx=-dx;dy=-dy;}dx=dx*.6f+dxl*.4f;dy=dy*.6f+dyl*.4f;}float l=hypotf(dx,dy)+1e-4f;dx/=l;dy/=l;px+=dx*r*1.05f;py+=dy*r*1.05f;if(px<-r||py<-r||px>w+r||py>h+r)break;
        ix=cl(px,0,w-1);iy=cl(py,0,h-1);oo=(size_t)iy*w+ix;float df=0,dc=0;for(int c=0;c<3;c++){df+=fabsf(ref[3*oo+c]-col[c]);dc+=fabsf(ref[3*oo+c]-cv[3*oo+c]);}if(k>0&&df>dc+8&&df>26)break;if(k>0&&df>110)break;dxl=dx;dyl=dy;P[np][0]=px;P[np++][1]=py;}
      if(np<2){P[1][0]=P[0][0]+cosf(a0)*r*.8f;P[1][1]=P[0][1]+sinf(a0)*r*.8f;np=2;}
      float x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,ac[9];ac[0]=0;for(int k=0;k<np;k++){x0=fminf(x0,P[k][0]);x1=fmaxf(x1,P[k][0]);y0=fminf(y0,P[k][1]);y1=fmaxf(y1,P[k][1]);if(k)ac[k]=ac[k-1]+hypotf(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]);}float LN=ac[np-1]+1e-3f,rr=r*(.85f+.35f*fr(&s));int ids=(int)(fr(&s)*99999);int X0=cl(x0-rr-1,0,w-1),X1=cl(x1+rr+1,0,w-1),Y0=cl(y0-rr-1,0,h-1),Y1=cl(y1+rr+1,0,h-1);float bf=r>7?.62f:r>3?.95f:1.4f,ang=fr(&s)*.5f+.5f;
      for(int y=Y0;y<=Y1;y++)for(int x=X0;x<=X1;x++){float bd=1e9,bv=0,bu=0;for(int k=0;k<np-1;k++){float ax=P[k][0],ay=P[k][1],vx=P[k+1][0]-ax,vy=P[k+1][1]-ay,ll=vx*vx+vy*vy+1e-4f,t=((x-ax)*vx+(y-ay)*vy)/ll;t=cl(t,0,1);float ex=x-ax-vx*t,ey=y-ay-vy*t,d=ex*ex+ey*ey;if(d<bd){bd=d;float il=1/sqrtf(ll);bv=(-(x-ax)*vy+(y-ay)*vx)*il;bu=ac[k]+t*(ac[k+1]-ac[k]);if(t<=0||t>=1)bv=(bv<0?-1:1)*sqrtf(d);}}
        float dn=sqrtf(bd)/rr;if(dn>=1)continue;float tl=bu/LN,br=n1(bv*bf+ids,ids+1)*.65f+n1(bv*bf*2.3f+7,ids+2)*.35f,dry=sm(.62f,1.05f,tl)*ang,a=1-sm(.72f,1,dn+.16f*(br-.5f));if(r>2.6f)a*=1-sm(-.12f,.12f,dry-br);if(a<=0)continue;size_t oo=(size_t)y*w+x;float sh=1+(br-.5f)*.15f,hh=.35f+.5f*br+.35f*(dn>.7f?(1-dn)*2.2f:.66f)*(1-tl*.4f);if(cv[3*oo]<-900)a=a>.02f?1:a;for(int c=0;c<3;c++)cv[3*oo+c]+=(col[c]*sh-cv[3*oo+c])*a;H[oo]+=(hh*(.5f+.1f*fminf(r,9))-H[oo])*a;}
    }
    free(ord);}
  #pragma omp parallel for schedule(static)
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){size_t o=(size_t)y*w+x;int xm=x?x-1:0,xp=x<w-1?x+1:x,ym=y?y-1:0,yp=y<h-1?y+1:y;float g=(H[(size_t)y*w+xm]-H[(size_t)y*w+xp])*-.55f+(H[(size_t)ym*w+x]-H[(size_t)yp*w+x])*-.85f,k=1+cl(g*relief,-.3f,.34f);for(int c=0;c<3;c++){float v=cv[3*o+c]<-900?src[3*o+c]:cv[3*o+c];img[4*o+c]=cl(v*k+(k>1.08f?(k-1.08f)*60:0),0,255);}}
  free(src);free(ref);free(cv);free(tmp);free(al);free(ar);free(H);free(J);
}
