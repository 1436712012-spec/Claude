"""Shaders for KINO: materials, light, air, water, glass."""
import numpy as np


def _spec(shape, beta, seed, lo=1., hi=1e9):
    r = np.random.default_rng(seed); f = np.sqrt(sum(np.meshgrid(*[np.fft.fftfreq(n) * n for n in shape], indexing='ij')[i] ** 2 for i in range(len(shape))))
    a = np.where((f >= lo) & (f <= hi), np.maximum(f, 1) ** (-beta / 2 * len(shape) / 2 - .0), 0); x = np.fft.ifftn(np.fft.fftn(r.normal(size=shape)) * a).real
    return x


def _eq(x):
    o = np.argsort(x.ravel()); y = np.empty(x.size); y[o] = np.linspace(0, 1, x.size); return y.reshape(x.shape)


def noise2d(n=512):
    g = lambda x: np.clip(.5 + x / x.std() * .19, 0, 1)
    a = np.stack([g(_spec((n, n), 3.2, 1)), g(_spec((n, n), 2.2, 2, 3)), g(_spec((n, n), .4, 3, 40, 200)), _eq(_spec((n, n), -1.6, 4, 8))], -1)
    return (a * 255 + .5).astype('u1')


def noise3d(n=64):
    x = _spec((n, n, n), 2.3, 5); return (np.clip(.5 + x / x.std() * .21, 0, 1) * 255 + .5).astype('u1')


COMMON = '''
#define PI 3.14159265
uniform mat4 VP; uniform mat4 iV; uniform vec3 eye; uniform vec2 tn; uniform vec2 shf; uniform float time; uniform int sub; uniform int subs; uniform float seed; uniform vec2 res; uniform float far;
uniform sampler2D nz; uniform sampler3D nz3; uniform vec4 PM[16];
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float h1(float n){return fract(sin(n*127.1+311.7)*43758.5453);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float rnd(vec2 fc,float k){return fract(texelFetch(nz,ivec2(fc+vec2(k*37.17+seed*511.,k*91.7+seed*257.))&511,0).a+float(sub)*.61803399);}
vec3 ray(vec2 uv){return mat3(iV)*vec3((uv*2.-1.+shf)*tn,-1.);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 kel(float t){/* cheap blackbody tint 2000..9000K */ float x=clamp((t-2000.)/7000.,0.,1.);return mix(mix(vec3(1.55,.72,.22),vec3(1.15,.97,.72),smoothstep(0.,.45,x)),vec3(.82,1.02,1.32),smoothstep(.45,1.,x));}
'''

QUAD_VS = 'in vec2 p;out vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0,1);}'
EMPTY_FS = 'void main(){}'

STATIC_VS = '''
in vec3 p;in vec3 n;in vec2 uv;in vec3 col;in vec4 mat;uniform mat4 M;
out vec3 wp;out vec3 wn;out vec2 vu;out vec3 vc;flat out vec4 vm;out vec3 op;out vec3 on;
void main(){vec4 w=M*vec4(p,1);wp=w.xyz;wn=mat3(M)*n;vu=uv;vc=col;vm=mat;op=p;on=n;gl_Position=VP*w;}'''
STATIC_VS_Z = 'in vec3 p;uniform mat4 M;void main(){gl_Position=VP*(M*vec4(p,1));}'

STATIC_FS = '''
in vec3 wp;in vec3 wn;in vec2 vu;in vec3 vc;flat in vec4 vm;in vec3 op;in vec3 on;uniform vec4 tint;uniform sampler2D decal;
layout(location=0) out vec4 g0;layout(location=1) out vec4 g1;layout(location=2) out vec4 g2;layout(location=3) out float gd;
vec4 tri(vec3 p,vec3 n,float s){n=abs(n);n/=(n.x+n.y+n.z);return texture(nz,p.zy*s)*n.x+texture(nz,p.xz*s)*n.y+texture(nz,p.xy*s)*n.z;}
void bump(inout vec3 n,float h,float k){vec3 dx=dFdx(wp),dy=dFdy(wp);float hx=dFdx(h),hy=dFdy(h);vec3 r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1);vec3 g=sign(det)*(hx*r1+hy*r2);n=normalize(max(abs(det),1e-9)*n-g*k);}

// ---- the city: windows that know when to die
void facade(inout vec3 a,inout float r,inout float m,inout vec3 e){
  vec2 c=floor(vu),f=fract(vu);float bs=vc.x*977.,sec=floor(vc.y*7.99);vec2 fw=fwidth(vu);float lod=clamp(max(fw.x,fw.y)*1.3-.35,0.,1.);
  float h=h3(vec3(c,bs)),hb=h3(vec3(c.yx,bs+7.)),hc=h3(vec3(c,bs+19.)),hf=h3(vec3(floor(c.x*.5),c.y,bs+3.));
  vec2 lo=vec2(.16+.06*step(.6,h1(bs)),.24),hi=vec2(.84,.80);vec2 q=smoothstep(lo-fw,lo+fw,f)*(1.-smoothstep(hi-fw,hi+fw,f));float win=q.x*q.y;
  float mull=smoothstep(.012,.02+fw.x*.6,abs(f.x-.5))*smoothstep(.008,.016+fw.y*.6,abs(f.y-.62));win*=mix(mull,1.,clamp(fw.x*6.,0.,1.));
  a=vec3(.125,.135,.150)*(.6+.8*h1(bs+5.));a*=.75+.5*texture(nz,vec2(vu.x*.05+vc.x,vu.y*.03)).r;a*=1.-.35*smoothstep(.93,1.,f.y);r=.85;float edge=1.-smoothstep(.35,1.1,max(fw.x,fw.y));
  a=mix(a,vec3(.010,.013,.017),win);r=mix(r,.12,win);
  float dens=PM[3].x*(.55+.9*h1(bs+2.));float on=step(h,dens);
  float toff=PM[0][int(min(sec,3.))]+(hb-.5)*.22+h1(bs)*.10;float fl=1.;float dt=time-toff;
  if(dt>-.18&&dt<0.)fl=.25+.75*step(.5,h1(floor(time*48.)+h*91.));if(dt>=0.)on=0.;
  vec3 w=kel(mix(2300.,3700.,hb));if(hc>.78)w=kel(5600.+1800.*hb);float br=mix(.35,1.25,hc*hc)*mix(.7,1.2,hf);
  if(hc<.07){w=vec3(.35,.6,1.25);br*=.55+.45*texture(nz,vec2(time*.9+h*9.,h)).g;}
  float cur=smoothstep(.0,.35,abs(f.x-.5)*1.1-.12+.25*(hc-.5));float grad=mix(1.,.45,smoothstep(.35,.8,f.y));vec3 le=w*br*(grad*mix(.55,1.1,1.-cur)+.06*texture(nz,vu*.7).b);
  e+=le*win*on*fl*PM[3].y;
  // average for sub-pixel windows
  e=mix(e,w*br*.55*on*fl*PM[3].y*.36,lod*.6);
  // phones in the dark
  float ph=step(h3(vec3(c,bs+41.)),PM[1].x);if(ph>0.){float t0=PM[1].y+PM[1].z*pow(h3(vec3(c,bs+43.)),1.6);float t1=PM[2].x+PM[2].y*h1(floor(c.y/5.)+floor(c.x/4.)*3.1+bs*.7)+.25*h3(vec3(c,bs+47.));
    float s=smoothstep(t0,t0+.05,time)*(1.-smoothstep(t1,t1+.04,time));vec2 pp=vec2(.5+.52*(h3(vec3(c,bs+53.))-.5)+.05*sin(time*(1.+h*2.)+h*40.),.46+.05*sin(time*(1.3+hb)+hb*30.));
    vec2 d=(f-pp)*vec2(1.,.95);float px=max(fw.x,fw.y);float rad=max(.035,px*.75);float g=exp(-dot(d,d)/(rad*rad));e+=vec3(.90,.95,1.08)*s*(g*PM[1].w*min(1.,.0016/(rad*rad)+.10)*mix(.03,1.,edge)+win*.05*exp(-dot(d,d)*7.));}
  // answers: three flashes
  float an=step(h3(vec3(c,bs+61.)),PM[4].z);if(an>0.){float t0=PM[4].x+PM[4].y*pow(h3(vec3(c,bs+67.)),PM[4].w);float ps=time-t0;float per=PM[5].x;ps=ps<0.?-1.:mod(ps,per);float s=0.;for(int i=0;i<3;i++){float u=ps-float(i)*.52;s+=smoothstep(0.,.03,u)*(1.-smoothstep(.20,.27,u));}
    vec2 d=f-vec2(.5,.5);float px=max(fw.x,fw.y);float rad=max(.05,px*.8);e+=kel(mix(2500.,3600.,hb))*s*PM[5].y*(exp(-dot(d,d)/(rad*rad))*min(1.,.003/(rad*rad)+.20)*mix(.03,1.,edge)+win*.12);}
}
// ---- still water: the boarded window (three slits) seen in it
vec3 slits(vec3 p,vec3 r){float t=(PM[6].x-p.z)/(abs(r.z)<1e-4?1e-4:r.z);if(t<=0.)return vec3(0);vec2 q=p.xy+r.xy*t;float s=0.;for(int i=7;i<10;i++){vec2 d=abs(q-PM[i].xy)-PM[i].zw;float m=max(d.x,d.y);s+=1.-smoothstep(-.012,.012,m);}return PM[10].rgb*PM[10].w*s;}
vec2 drops(vec2 q){vec2 g=vec2(0);for(int i=11;i<15;i++){if(PM[i].w<=0.)continue;float a=time-PM[i].z;if(a<=0.)continue;vec2 d=q-PM[i].xy;float r=length(d)+1e-4;for(int k=0;k<3;k++){float c=.17+.075*float(k),K=95.-24.*float(k);float x=r-c*a;float env=exp(-x*x/(.0011+.0032*a))*exp(-a*.62)/(1.+r*5.);g+=d/r*env*cos(K*x)*PM[i].w*(1.-.22*float(k));}}return g;}
void main(){
  vec3 n=normalize(wn);if(!gl_FrontFacing)n=-n;vec3 a=vc;float r=vm.y,m=vm.z;vec3 e=vc*vm.w;float ssr=0.;int id=int(vm.x+.5);vec3 on_=normalize(on);
  if(id==0){vec4 t=tri(op,on_,.35);a*=.72+.56*t.r;r=clamp(r+(t.g-.5)*.25,.05,1.);}
  else if(id==1){// wet asphalt
    vec2 q=wp.xz;vec4 n1=texture(nz,q*.071),n2=texture(nz,q*.83),n3=texture(nz,q*.0171+.3);float ag=texture(nz,q*2.3).b;
    a*=(.55+.95*ag)*(.6+.8*n1.r);float crack=smoothstep(.055,.0,abs(texture(nz,q*.045+.5).g-.5))*smoothstep(.5,.62,n3.g);a*=1.-.7*crack;
    float pud=smoothstep(PM[15].x,PM[15].x+.10,n3.r*.55+n1.r*.45);float wet=PM[15].y;
    bump(n,(ag*.0035+n2.r*.004)*(1.-pud*.97),1.);r=mix(.82,mix(.42,.045,pud),wet);a*=mix(1.,.55,wet);ssr=mix(.35,1.,pud)*wet;}
  else if(id==2){// concrete / plaster, water-stained
    vec4 t=tri(op,on_,.23),u=tri(op,on_,1.7);vec4 s=texture(nz,vec2((op.x+op.z)*.55,op.y*.045));float st=smoothstep(.45,.8,s.r);
    a*=(.62+.62*t.r)*(.85+.3*u.b)*(1.-.42*st);float cr=smoothstep(.03,.0,abs(tri(op,on_,.12).g-.5))*smoothstep(.52,.66,t.r);a*=1.-.6*cr;bump(n,(u.r*.004+t.g*.006-cr*.004)*(1.-vm.w),1.);r=clamp(r-.15*st,.1,1.);e=vec3(0);}
  else if(id==3){// timber: vu.x along the grain, vu.y across, vc tinted per plank
    float sd=vm.w*37.;vec2 q=vec2(vu.x*.23+sd,vu.y*1.1+sd*.37);float w=texture(nz,q*vec2(.5,.35)).r;float g=texture(nz,vec2(q.x*.55,q.y*4.+w*.55)).g;float fg=texture(nz,vec2(vu.x*.9+sd,vu.y*17.)).b;
    float ring=.5+.5*sin((vu.y*46.+w*30.+sd*9.));a*=mix(.55,1.25,g)*(.82+.36*fg)*(.84+.22*ring);vec2 kp=vec2(fract(vu.x*.7+sd)-.5,vu.y*7.-(.3+.4*fract(sd*3.1)));float kn=smoothstep(.16,.05,length(kp*vec2(2.2,1.)));a*=1.-.65*kn;bump(n,(g*.6+fg*.4)*.0035,1.);e=vec3(0);}
  else if(id==4){// glazed tiles, vm.w = tile size
    vec2 q=vu/vm.w,c=floor(q),f=fract(q);vec2 fw=fwidth(q);float gr=.018;vec2 ed=smoothstep(vec2(gr)-fw,vec2(gr)+fw,f)*(1.-smoothstep(vec2(1.-gr)-fw,vec2(1.-gr)+fw,f));float t=ed.x*ed.y;float h=h2(c+3.7);
    vec4 u=tri(op,on_,.31),v=tri(op,on_,1.9);a*=mix(.35,(.86+.22*h),t)*(.7+.5*u.r);r=mix(.85,clamp(r+(v.r-.5)*.25+(u.g-.5)*.2,.04,1.),t);n=normalize(n+(vec3(h,h2(c+9.),h2(c+21.))-.5)*.018*t);bump(n,(t)*.0016+v.b*.0004,1.);e=vec3(0);ssr=PM[15].z*t;}
  else if(id==5){facade(a,r,m,e);}
  else if(id==6){e*=.86+.28*texture(nz,vu*.31).r;a=vec3(.02);}
  else if(id==7){vec4 t=tri(op,on_,.8),u=tri(op,on_,.12);float sc=smoothstep(.62,.7,t.g)*smoothstep(.45,.7,u.r);a=mix(a*(.8+.35*u.r),vec3(.10,.055,.03),sc*.7);r=clamp(r+(t.r-.5)*.3+sc*.4,.05,1.);m*=1.-sc;}
  else if(id==8){// polished terrazzo / vinyl
    vec2 q=wp.xz;float s1=texture(nz,q*.9).b,s2=texture(nz,q*2.7+.4).b;vec4 u=texture(nz,q*.13),w=texture(nz,q*.021);a*=(.65+.9*smoothstep(.45,.75,s1))*(.8+.4*s2)*(.65+.6*u.r);float scuff=smoothstep(.5,.75,u.g*.6+w.r*.5);
    r=clamp(mix(.10,.42,scuff)+.10*(s2-.5),.05,1.);ssr=mix(1.,.35,scuff)*PM[15].z;bump(n,u.r*.0012,1.);}
  else if(id==9){// packaged goods: vm.w = row seed
    vec2 q=vu;vec2 c=floor(q),f=fract(q);float h=h2(c+vm.w*13.),k=h2(c.yx+vm.w*5.);vec3 p=.5+.5*cos(6.283*(k+vec3(0.,.33,.67)));p=mix(p,vec3(lum(p)),.55);a=p*(.10+.38*h);float band=step(.30,f.y)*step(f.y,.62);a=mix(a,mix(vec3(.55,.53,.47),p*.25,step(.5,k)),band*.8);
    vec2 fw=fwidth(q);float ed=smoothstep(0.,.07+fw.x,min(f.x,1.-f.x));a*=.35+.65*ed;n=normalize(n+vec3((f.x-.5)*.9*(1.-ed*.4),0,0)*.6);r=.35+.4*h;e=vec3(0);}
  else if(id==10){// earth and leaves
    vec4 t=tri(op,on_,.9),u=tri(op,on_,4.);a*=(.5+t.r)*(.6+.8*u.b);bump(n,u.r*.012,1.);r=.95;}
  else if(id==11){// road paint, worn
    vec2 q=wp.xz;float w=texture(nz,q*.21).r*.5+texture(nz,q*1.3).b*.5;float k=smoothstep(.36,.5,w);float ag=texture(nz,q*2.3).b;a=mix(vec3(.04),a*(.75+.4*ag),k);r=mix(.7,.38,PM[15].y);ssr=.35*PM[15].y;bump(n,ag*.003,1.);}
  else if(id==12){// cloth / blanket
    vec4 t=tri(op,on_,1.1),u=tri(op,on_,9.);a*=(.7+.5*t.r)*(.8+.4*u.b);bump(n,t.r*.012+u.b*.001,1.);r=.95;}
  else if(id==13){// water: vu = local offset from vessel centre, vm.w = seed (0 = tub, listens to real drops)
    vec3 v=normalize(wp-eye);vec2 g;if(vm.w<.001)g=drops(wp.xz)+(texture(nz,wp.xz*.35+time*.009).rg-.5)*.0045;else{float R=length(vu);float ph=vm.w*91.;float tt=time+h1(ph)*7.;float per=5.+3.*h1(ph+3.);float ag=mod(tt,per);g=vu/(R+1e-3)*(exp(-ag*1.6)*cos(R*150.-ag*26.)*.020*step(R,ag*.35+.02)+.0035*sin(R*60.-time*5.+ph))+(texture(nz,wp.xz*.7+ph+time*.01).rg-.5)*.006;}
    n=normalize(vec3(-g.x,1.,-g.y));vec3 q=reflect(v,n);if(q.y<0.)q.y=-q.y;float F=.02+.98*pow(1.-max(dot(-v,n),0.),5.);vec3 rf=refract(v,n,.75);float dep=.06+fract(vm.z)*.4;vec2 bt=wp.xz+rf.xz/max(-rf.y,.2)*dep;float ca=.75+.9*pow(texture(nz,bt*1.3+g*3.+time*.02).g,3.);a*=ca*exp(-dep*vec3(1.6,.55,.45));m=0.;r=.03;if(vm.z>1.){float RR=floor(vm.z)*.001;vec2 cc=wp.xz-vu;vec2 ax=normalize(cc-eye.xz);vec2 lp=vec2(vu.x*ax.y*-1.+vu.y*ax.x,dot(vu,ax))/RR;lp.x*=-1.;lp+=vec2(g.y,-g.x)*2.6;lp=lp*vec2(1.04,.86);vec2 pq=vec2(lp.x,1.565+lp.y);float sg=0.;for(int i=7;i<10;i++){vec2 d=abs(pq-PM[i].xy)-PM[i].zw*vec2(.80,1.15);float mm=max(d.x,d.y);float aw=max(fwidth(lp.y)*.8,.010);sg+=1.-smoothstep(-aw,aw,mm);}e=PM[10].rgb*PM[10].w*sg*(.10+.45*F)+PM[5].rgb*(.4+.6*q.y)*F;}else e=(slits(wp,q)+PM[5].rgb*(.4+.6*q.y))*F;}
  else if(id==14){vec4 t=texture(decal,vu);a=t.rgb*vc;e=t.rgb*vc*vm.w*t.a;r=vm.y;}
  a*=tint.rgb;e*=tint.a;
  g0=vec4(max(a,0.),r);g1=vec4(n,m);g2=vec4(max(e,0.),ssr);gd=dot(wp-eye,-iV[2].xyz);
}'''

CHAR_COMMON = '''
layout(std430,binding=0) readonly buffer B{vec4 bm[];};layout(std430,binding=1) readonly buffer T{vec4 tn_[];};uniform int base;
mat3x4 skin(vec4 bi,vec4 bw){int o=(base+gl_InstanceID)*93;mat3x4 m=mat3x4(0.);for(int k=0;k<4;k++){int q=o+int(bi[k]+.5)*3;m+=bw[k]*mat3x4(bm[q],bm[q+1],bm[q+2]);}return m;}
'''
CHAR_VS = CHAR_COMMON + '''
in vec3 p;in vec3 n;in vec3 col;in vec3 mat;in vec4 bw;in vec4 bi;out vec3 wp;out vec3 wn;out vec3 vc;out vec3 vm;out vec3 op;flat out float gl;
void main(){mat3x4 m=skin(bi,bw);wp=vec4(p,1)*m;wn=vec4(n,0)*m;vec4 t=tn_[base+gl_InstanceID];vc=col*t.rgb;gl=t.a;vm=mat;op=p+float(gl_InstanceID)*3.7;gl_Position=VP*vec4(wp,1);}'''
CHAR_VS_Z = CHAR_COMMON + '''
in vec3 p;in float hem;in vec4 bw;in vec4 bi;out float vh;out vec3 op;void main(){mat3x4 m=skin(bi,bw);vh=hem;op=p+float(gl_InstanceID)*3.7;gl_Position=VP*vec4(vec4(p,1)*m,1);}'''
_TEAR = 'float tear(vec3 q){return texture(nz3,q*vec3(1.5,.35,1.5)*1.6).r*.62+texture(nz3,q*vec3(5.,1.1,5.)).r*.38;}'
CHAR_FS_Z = 'in float vh;in vec3 op;' + _TEAR + 'void main(){if(vh>.02&&tear(op)<vh*.62+.05)discard;}'
CHAR_FS = '''
in vec3 wp;in vec3 wn;in vec3 vc;in vec3 vm;in vec3 op;flat in float gl;''' + _TEAR + '''
layout(location=0) out vec4 g0;layout(location=1) out vec4 g1;layout(location=2) out vec4 g2;layout(location=3) out float gd;
void main(){if(vm.z>.02&&tear(op)<vm.z*.62+.05)discard;vec3 n=normalize(wn);if(!gl_FrontFacing)n=-n;vec3 a=vc;float r=vm.x;int k=int(vm.y+.5);
  float w=texture(nz3,op*7.).r,f=texture(nz3,op*31.).r;
  if(k==1){a*=(.7+.6*w)*(.8+.4*f);}else if(k==2){a*=.75+.5*w;r=.5+.2*f;}else if(k==4){a*=.6+.8*f;}
  vec3 dx=dFdx(wp),dy=dFdy(wp);float h=(w*.0032+f*.00045)*(k==1?1.:.3);vec3 r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1);n=normalize(max(abs(det),1e-9)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));
  g0=vec4(a,r);g1=vec4(n,k==3?.0:-.01*float(k));g2=vec4(k==3?vec3(gl):vec3(0.),0.);gd=dot(wp-eye,-iV[2].xyz);}'''

LIGHTS = '''
uniform sampler2D t0,t1,t2,td,tl,tv;uniform sampler2DShadow s0,s1,s2,s3;uniform int nL;uniform vec4 lpos[4],ldir[4],lcol[4],lpar[4];uniform mat4 LM[4];uniform int nP;uniform vec4 ppos[16],pcol[16];uniform vec3 amb0,amb1;uniform vec4 ring[4];uniform int nR;uniform float aoK;
uniform vec4 fogd,fogc,fogn;uniform vec3 wind;uniform vec4 sky[6];
float tap(int i,vec3 c){return i==0?texture(s0,c):i==1?texture(s1,c):i==2?texture(s2,c):texture(s3,c);}
bool lproj(int i,vec3 p,out vec3 q){vec4 c=LM[i]*vec4(p,1.);if(c.w<=0.)return false;q=c.xyz/c.w*.5+.5;return all(greaterThan(q,vec3(0.)))&&all(lessThan(q,vec3(1.)));}
// irradiance scale of light i at p (no cosine)
float reach(int i,vec3 p,out vec3 L){if(lpos[i].w>.5){L=-ldir[i].xyz;return 1.;}vec3 d=lpos[i].xyz-p;float r2=dot(d,d);L=d*inversesqrt(r2);float c=dot(-L,ldir[i].xyz);float s=smoothstep(lpar[i].x,lpar[i].y,c);if(lpar[i].w<.5)s*=smoothstep(lpar[i].z,lpar[i].z+1.,p.z);return s*pow(max(r2,.04),-.5*lcol[i].w);}
vec3 skyc(vec3 d){
  float y=d.y;vec3 c=mix(sky[1].rgb,sky[0].rgb,pow(clamp(y,0.,1.),sky[1].w));c+=sky[4].rgb*exp(-max(y,0.)*sky[4].w);
  if(sky[5].z>0.&&y>.005){vec2 q=d.xz/(y+.12)*sky[5].x+time*sky[5].y;float n=texture(nz,q).r*.62+texture(nz,q*2.7+.3).r*.26+texture(nz,q*7.1).g*.12;float cl=smoothstep(sky[5].z,sky[5].z+sky[5].w,n)*smoothstep(.0,.12,y);float th=smoothstep(sky[5].z,sky[5].z+sky[5].w*2.2,texture(nz,q+normalize(sky[2].xz+1e-4)*.012).r*.7+n*.3);
    float mg=pow(max(dot(d,sky[2].xyz),0.),9.);c=mix(c,sky[0].rgb*.55+sky[4].rgb*.35*exp(-y*3.)+sky[3].rgb*(.10+.9*mg)*sky[3].w*(1.1-th),cl*sky[0].w);}
  float md=dot(d,sky[2].xyz);float ds=smoothstep(sky[2].w,sky[2].w+.00006,md);c+=sky[3].rgb*(ds*8.*(.75+.5*texture(nz,d.xy*6.).r)+.30*pow(max(md,0.),900.)+.05*pow(max(md,0.),60.))*step(.0001,sky[3].w);
  return c;}
'''

LIGHT_FS = LIGHTS + '''
in vec2 uv;out vec4 o;
float ggx(vec3 n,vec3 v,vec3 l,float r,vec3 h){float a=r*r,a2=max(a*a,1e-4);float nh=max(dot(n,h),0.),nl=max(dot(n,l),0.),nv=max(dot(n,v),1e-3);float d=nh*nh*(a2-1.)+1.;float D=min(a2/(PI*d*d),400.);float k=(r+1.)*(r+1.)/8.;return D/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k));}
void main(){
  float d=texture(td,uv).r;vec3 rd=ray(uv);if(d<=0.){o=vec4(skyc(normalize(rd)),0.);return;}
  vec4 a=texture(t0,uv),nn=texture(t1,uv),ee=texture(t2,uv);vec3 p=eye+rd*d,n=normalize(nn.xyz),v=-normalize(rd);float r=a.w,mt=max(nn.w,0.);int ck=nn.w<0.?int(-nn.w*100.+.5):0;
  vec3 f0=mix(vec3(.04),a.rgb,mt),df=a.rgb*(1.-mt);vec3 c=ee.rgb;vec2 fc=gl_FragCoord.xy;
  for(int i=0;i<nL;i++){vec3 L;float E=reach(i,p,L);if(E<=0.)continue;float nl=dot(n,L);float wrap=ck==2?.25:ck==1?.10:0.;float dif=max((nl+wrap)/(1.+wrap),0.);if(dif<=0.)continue;
    float s=1.;if(lpar[i].w>.5){vec3 q;if(lproj(i,p+n*(.006+.0015*d),q)){q.z-=lpar[i].z*(1.+2.*(1.-max(nl,0.)));float an=rnd(fc,3.)*6.283;vec2 e=vec2(cos(an),sin(an))*1.3/2048.;s=.25*(tap(i,vec3(q.xy+e,q.z))+tap(i,vec3(q.xy-e,q.z))+tap(i,vec3(q.xy+vec2(-e.y,e.x),q.z))+tap(i,vec3(q.xy+vec2(e.y,-e.x),q.z)));}else s=lpos[i].w>.5?1.:0.;}
    if(s<=0.)continue;vec3 h=normalize(L+v);float vh=max(dot(v,h),0.);vec3 F=f0+(1.-f0)*pow(1.-vh,5.);vec3 sp=F*ggx(n,v,L,r,h)*max(nl,0.);
    if(ck==4){float sh=pow(sqrt(max(1.-pow(dot(normalize(vec3(0,1,0)+n*.3),h),2.),0.)),60.);sp+=.10*sh*dif;}if(ck==1)sp+=a.rgb*.25*pow(1.-max(dot(n,v),0.),3.)*dif;
    c+=lcol[i].rgb*E*s*(df*(1.-F)*dif/PI*1.+sp);}
  for(int i=0;i<nP;i++){vec3 q=ppos[i].xyz-p;float r2=dot(q,q);float w=clamp(1.-r2/(ppos[i].w*ppos[i].w),0.,1.);if(w<=0.)continue;vec3 L=q*inversesqrt(r2);float nl=max(dot(n,L),0.);vec3 h=normalize(L+v);c+=pcol[i].rgb*w*w/max(r2,.02)*nl*(df/PI+f0*ggx(n,v,L,max(r,.15),h));}
  float ao=1.;if(aoK>0.){float oc=0.;for(int i=0;i<6;i++){float u=rnd(fc,float(i)*1.7+.5),w=rnd(fc.yx,float(i)*2.3+9.),z=rnd(fc+31.,float(i)*3.1+4.);float ph=u*6.283,ct=sqrt(w);vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),b=cross(n,t);vec3 dir=(t*cos(ph)+b*sin(ph))*sqrt(1.-w)+n*ct;float R=aoK*(.08+z*z);vec3 s=p+n*.01+dir*R;vec4 q=VP*vec4(s,1);vec2 su=q.xy/q.w*.5+.5;float ds=texture(td,su).r;if(ds>0.){float dz=q.w-ds;oc+=step(.012*d*.3+.004,dz)*smoothstep(aoK*2.2,aoK*.6,dz);}}ao=1.-oc/6.;ao*=ao;}
  c+=mix(amb1,amb0,n.y*.5+.5)*(df+f0*.6*(1.-r))*ao;
  for(int i=0;i<nR;i++){float q=length(p.xz-ring[i].xy)-ring[i].z;float w=.10+.05*ring[i].z;float b=exp(-q*q/(w*w*.12))+.35*exp(-max(-q,0.)/w)*step(q,0.)*smoothstep(-w*4.,0.,q);c+=ring[i].w*b*(vec3(1.,.36,.26)*.55+vec3(.5)*exp(-q*q/(w*w*.02)))*(.04+a.rgb)*max(n.y*.8+.2,.12);}
  if(any(isnan(c))||any(isinf(c)))c=vec3(0);o=vec4(clamp(c,0.,64.),1.);
}'''

VOL_FS = LIGHTS + '''
in vec2 uv;out vec4 o;
float hg(float c,float g){return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5));}
void main(){
  float d=texture(td,uv).r;bool sk=d<=0.;vec3 rd=ray(uv);float ln=length(rd);vec3 r=rd/ln;float D=sk?1e5:d*ln;float M=min(D,fogn.z);const int N=14;float j=rnd(gl_FragCoord.xy,1.);float T=1.;vec3 S=vec3(0);
  for(int i=0;i<N;i++){float a=float(i)/float(N),b=float(i+1)/float(N);a=M*a*sqrt(a);b=M*b*sqrt(b);float t=mix(a,b,j),dt=b-a;vec3 p=eye+r*t;
    float ds=fogd.x*exp(-max(p.y-fogd.w,0.)/fogd.z);if(fogn.x>0.){vec3 q=(p-wind)*fogn.y;float n=texture(nz3,q).r*.65+texture(nz3,q*2.6+wind*.13).r*.35;ds*=max(0.,1.+fogn.x*(n-.5)*4.);}
    vec3 L=fogc.rgb;
    for(int k=0;k<nR;k++){float q=length(p.xz-ring[k].xy)-ring[k].z;float w=.16+.06*ring[k].z;float bb=ring[k].w*exp(-q*q/(w*w*.25))*exp(-max(p.y,0.)/(.35+.05*ring[k].z));ds+=bb*.10;L+=vec3(1.,.42,.32)*bb*.55;}
    for(int k=0;k<nL;k++){vec3 l;float E=reach(k,p,l);if(E<=0.)continue;E=min(E,3.);float s=1.;if(lpar[k].w>.5){vec3 q;s=lproj(k,p,q)?tap(k,vec3(q.xy,q.z-.0004)):(lpos[k].w>.5?1.:0.);}L+=lcol[k].rgb*E*s*hg(dot(r,-l),fogd.y)*ldir[k].w;}
    for(int k=0;k<nP;k++){vec3 q=ppos[k].xyz-p;float r2=dot(q,q);float w=clamp(1.-r2/(ppos[k].w*ppos[k].w),0.,1.);L+=pcol[k].rgb*w*w/max(r2,.05)*.06*step(0.,pcol[k].w);}
    float st=exp(-ds*dt);S+=T*(1.-st)*L;T*=st;}
  float rest=max(D-M,0.);if(sk){rest*=fogc.w;}if(rest>0.){float st=exp(-fogd.x*exp(-max(eye.y+r.y*M-fogd.w,0.)/fogd.z)*min(rest,4000.));S+=T*(1.-st)*fogc.rgb;T*=st;}
  o=vec4(S,T);
}'''

COMP_FS = LIGHTS + '''
in vec2 uv;out vec4 o;
void main(){vec3 c=texture(tl,uv).rgb;if(fogd.x>0.){float d=texture(td,uv).r;d=d<=0.?1e4:d;vec2 px=2./res;vec4 s=vec4(0);float w=0.;for(int i=0;i<9;i++){vec2 q=uv+(vec2(float(i%3),float(i/3))-1.)*px*1.15;float e=texture(td,q).r;e=e<=0.?1e4:e;float k=1./(.004+abs(e-d)/d);s+=texture(tv,q)*k;w+=k;}s/=w;c=c*s.a+s.rgb;}o=vec4(c,1.);}'''

SSR_FS = LIGHTS + '''
in vec2 uv;out vec4 o;uniform float ssrK;
void main(){vec3 c=texture(tl,uv).rgb;float m=texture(t2,uv).a*ssrK;float d=texture(td,uv).r;if(m<.01||d<=0.){o=vec4(c,1.);return;}
  vec3 rd=ray(uv),p=eye+rd*d,v=normalize(rd),n=normalize(texture(t1,uv).xyz);float r=texture(t0,uv).w;vec2 fc=gl_FragCoord.xy;float a=r*r;float u=rnd(fc,5.),w=rnd(fc.yx+7.,8.);float ct=sqrt((1.-u)/(1.+(a*a-1.)*u)),st=sqrt(1.-ct*ct),ph=w*6.283;
  vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),b=cross(n,t);vec3 h=normalize((t*cos(ph)+b*sin(ph))*st+n*ct);vec3 q=reflect(v,h);if(dot(q,n)<.0)q=reflect(v,n);
  float F=.03+.97*pow(1.-max(dot(-v,h),0.),5.);vec3 L=vec3(0);float hit=0.;float s=.03+.02*d;float js=rnd(fc,11.);s*=1.+js*.5;vec2 su=uv;
  for(int i=0;i<34;i++){vec4 g=VP*vec4(p+q*s,1.);if(g.w<.05)break;su=g.xy/g.w*.5+.5;if(su.x<0.||su.x>1.||su.y<0.||su.y>1.)break;float z=texture(td,su).r;float dz=g.w-z;float th=.10+s*.22;if(z>0.&&dz>0.&&dz<th){hit=1.;break;}s*=1.17;}
  if(hit>.5){vec2 e=smoothstep(vec2(0.),vec2(.06),su)*(1.-smoothstep(vec2(.94),vec2(1.),su));L=texture(tl,su).rgb*mix(e.x*e.y,1.,.25);}
  else{vec4 g=VP*vec4(p+q*120.,1.);su=g.xy/g.w*.5+.5;if(g.w>0.&&su.x>0.&&su.x<1.&&su.y>0.&&su.y<1.&&texture(td,su).r<=0.)L=texture(tl,su).rgb;else L=mix(fogc.rgb,skyc(vec3(q.x,abs(q.y),q.z)),exp(-fogd.x*30.));}
  float T=fogd.x>0.?texture(tv,uv).a:1.;o=vec4(c+min(L,vec3(24.))*F*m*T,1.);
}'''

DOF_FS = '''
in vec2 uv;out vec4 o;uniform sampler2D tl,td;uniform vec4 focus;
float coc(float d){d=d<=0.?far:d;float f=focus.x*1000.;return min(abs(d-focus.x)/d*focus.y*focus.z/max(f-focus.z,1.)*res.x/36.,30.);}
void main(){vec3 c=min(texture(tl,uv).rgb,vec3(60.));if(focus.y<=0.){o=vec4(c,1.);return;}
  float d0=texture(td,uv).r;d0=d0<=0.?far:d0;float c0=coc(d0);float R=c0;float ph=rnd(gl_FragCoord.xy,2.)*6.283;vec2 el=vec2(.68,1.18)/res;
  for(int i=0;i<6;i++){float a=ph+float(i)*1.0472;float rr=i<3?22.:9.;vec2 q=uv+vec2(cos(a),sin(a))*rr*el;float d=texture(td,q).r;d=d<=0.?far:d;if(d<d0)R=max(R,coc(d));}
  if(R<.6){o=vec4(c,1.);return;}
  float w0=1./max(c0*c0,.6);vec3 s=c*w0;float w=w0;const int N=14;
  for(int i=0;i<N;i++){float rr=sqrt((float(i)+rnd(gl_FragCoord.yx,4.))/float(N))*R;float a=ph+float(i)*2.399963;vec2 q=uv+vec2(cos(a),sin(a))*rr*el;float d=texture(td,q).r;d=d<=0.?far:d;float k=coc(d);if(d>d0*1.02)k=min(k,c0);float g=clamp(k-rr+1.,0.,1.)/max(k*k,.6);s+=min(texture(tl,q).rgb,vec3(60.))*g;w+=g;}
  o=vec4(s/w,1.);
}'''

SPR_VS = '''
in vec3 c;in float size;in vec3 ax;in float soft;in vec3 col;in float kind;out vec2 q;out vec4 k;flat out float kd;flat out float sf;out float vd;
void main(){vec2 v=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1))[gl_VertexID];vec3 R=iV[0].xyz,U=iV[1].xyz;vec3 p;
  float dist=max(dot(c-eye,-iV[2].xyz),.05);float mn=dist*tn.x/res.x*1.1;float sz=max(size,mn);float dim=size/sz;dim=dot(ax,ax)>0.?dim:dim*dim;
  if(dot(ax,ax)>0.){vec3 s=normalize(cross(ax,c-eye));p=c+ax*(v.y*.5+.5)+s*v.x*sz;}else p=c+(R*v.x+U*v.y)*sz;
  q=v;k=vec4(col*dim,1);kd=kind;sf=soft;gl_Position=VP*vec4(p,1);vd=dot(p-eye,-iV[2].xyz);}'''
SPR_FS = '''
in vec2 q;in vec4 k;flat in float kd;flat in float sf;in float vd;out vec4 o;uniform sampler2D td;
void main(){float d=texture(td,gl_FragCoord.xy/res).r;d=d<=0.?1e5:d;float z=clamp((d-vd)/max(sf,1e-3)+1.,0.,1.);if(z<=0.||vd<.1)discard;float a;if(kd<.5)a=max(exp(-dot(q,q)*4.)-.0184,0.)*1.0187;else if(kd<1.5)a=exp(-q.x*q.x*4.)*(1.-q.y*q.y);else{float r=length(q);a=smoothstep(1.,.92,r)*(.72+.28*smoothstep(.6,.95,r));}o=vec4(k.rgb*a*z,0.);}'''
