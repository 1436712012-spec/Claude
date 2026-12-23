// ───────────────────────── shaders：GLSL ES 3.00 ─────────────────────────
const GL_HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
const float PI=3.14159265;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h31(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
`;

// 天空：uDawn 0 = 永夜（冷蓝，只有日冕的光），1 = 黎明
const GL_SKY = `
uniform vec3 uCam,uSun,uSunCol; uniform float uT,uTime,uDawn,uCor;
vec3 horizonCol(vec3 d){
  vec2 a=normalize(d.xz+vec2(1e-5)),b=normalize(uSun.xz+vec2(1e-5)); float s=clamp(dot(a,b)*.5+.5,0.,1.);
  vec3 N=mix(vec3(.0075,.0155,.0310),vec3(.050,.098,.150)*(.25+.75*uCor),pow(s,6.));
  vec3 D=mix(vec3(.115,.190,.330),vec3(1.20,.50,.17),pow(s,4.6));
  return mix(N,D,uDawn);
}
vec3 skyBase(vec3 d){
  float y=max(d.y,0.); vec3 h=horizonCol(d); float sd=max(dot(d,uSun),0.);
  vec3 N=mix(h,vec3(.0026,.0060,.0165),1.-exp(-y*6.5))+vec3(.10,.17,.25)*uCor*(pow(sd,14.)*.16+pow(sd,70.)*.30);
  vec3 D=mix(h,vec3(.022,.082,.185),1.-exp(-y*6.4))+uSunCol*(pow(sd,9.)*.016+pow(sd,60.)*.055+pow(sd,900.)*.55);
  return mix(N,D,uDawn);
}
vec3 fogCol(vec3 d){ return skyBase(normalize(vec3(d.x,max(d.y,.015),d.z))); }
`;
// 主灯光束：起点+初始半径 / 方向+扩散 / 颜色+消光距离
const GL_BEAM = `
uniform vec4 uBA[4],uBB[4],uBC[4]; uniform int uNB;
vec3 beamAt(vec3 p,vec3 n,float wrap){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ if(i>=uNB) break; vec3 q=p-uBA[i].xyz; float s=dot(q,uBB[i].xyz); if(s<=0.) continue; float w=uBA[i].w+s*uBB[i].w,r2=max(dot(q,q)-s*s,0.); float e=exp(-r2/(w*w)*1.6)*uBA[i].w*uBA[i].w/(w*w)*exp(-s/uBC[i].w); c+=uBC[i].rgb*e*clamp(dot(n,-uBB[i].xyz)*(1.-wrap)+wrap,0.,1.); } return c; }
`;
// 顶视光照图：成百上千盏灯、爆炸、火光先画进一张俯视图，云层再按位置取光；alpha 是云面起伏
const GL_LM = `
uniform sampler2D uLM; uniform vec3 uLMc;
vec4 lm(vec2 p){ vec2 q=(p-uLMc.xy)/uLMc.z; if(uLMc.z<=0.||max(abs(q.x),abs(q.y))>=1.) return vec4(0.); return textureLod(uLM,q*.5+.5,0.); }
`;

const FSQ_VS = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

// ───── 噪声烘焙 ─────
const NOISE_LIB = `
float gn(vec3 p,float n,float s){ vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); float r=0.;
  for(int k=0;k<8;k++){ vec3 g=vec3(float(k&1),float((k>>1)&1),float(k>>2)); vec3 q=mod(i+g,n); vec3 d=normalize(h33(q+s)*2.-1.+1e-4); vec3 w=mix(1.-u,u,g); r+=dot(d,f-g)*w.x*w.y*w.z; } return r; }
float wl(vec3 p,float n,float s){ vec3 i=floor(p),f=fract(p); float d=1.; for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 g=vec3(float(x),float(y),float(z)); vec3 o=h33(mod(i+g,n)+s); d=min(d,length(g+o-f)); } return d; }
`;
const NOISE2_FS = GL_HEAD + NOISE_LIB + `in vec2 uv; out vec4 o;
float fb(vec2 p,float n,float s){ float a=.5,r=0.; for(int i=0;i<6;i++){ r+=a*gn(vec3(p*n,.5),n,s); n*=2.; a*=.5; } return r; }
float bump(vec2 p,float n,float s){ float d=wl(vec3(p*n,.5),n,s); return sqrt(max(0.,1.-d*d*1.32)); } // 半球形隆起：积云的“花椰菜”轮廓
void main(){ vec2 p=uv; float base=fb(p,4.,3.);
  vec2 w=p+vec2(fb(p,4.,19.),fb(p,4.,41.))*.050;
  float bil=bump(w,8.,0.)*.50+bump(w,17.,5.)*.27+bump(w,37.,9.)*.15+bump(w,79.,12.)*.08; bil=bil*.84+base*.62;
  o=vec4(clamp(bil,0.,1.),fb(p,4.,77.)*.9+.5,fb(p,8.,131.)*.9+.5,h21(gl_FragCoord.xy+.5)); }`;
const NOISE3_FS = GL_HEAD + NOISE_LIB + `in vec2 uv; uniform float uZ; out vec4 o;
void main(){ vec3 p=vec3(uv,uZ);
  float w=(1.-wl(p*5.,5.,1.))*.6+(1.-wl(p*10.,10.,2.))*.27+(1.-wl(p*20.,20.,3.))*.13;
  float g=gn(p*4.,4.,7.)*.55+gn(p*8.,8.,8.)*.28+gn(p*16.,16.,9.)*.17;
  o=vec4(w,g+.5,1.-wl(p*8.,8.,21.),gn(p*6.,6.,31.)*.5+gn(p*12.,12.,32.)*.3+.5); }`;

// ───── 部件姿态：花瓣塔冠、锚翼、旋转透镜、长旗、扇动的翅膀 ─────
const GL_POSE = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM;
layout(location=3) in vec4 iPS; layout(location=4) in vec4 iQ; layout(location=5) in vec4 iS;
uniform vec4 uPose; uniform vec3 uStream; uniform float uTime;
vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void hinge(inout vec3 p,inout vec3 n,float f,vec2 h,float t){ vec2 e=vec2(cos(f),sin(f)),s=vec2(-e.y,e.x); float a=dot(p.xz,e)-h.x,b=p.y-h.y,c=dot(p.xz,s),na=dot(n.xz,e),nc=dot(n.xz,s),C=cos(t),S=sin(t); p.xz=e*(h.x+a*C+b*S)+s*c; p.y=h.y-a*S+b*C; float ny=n.y; n.y=-na*S+ny*C; n.xz=e*(na*C+ny*S)+s*nc; }
void pose(out vec3 w,out vec3 nw,out vec3 pd){
  vec3 p=aP,n=aN; float k=aM.z; pd=vec3(0.);
  if(k>.5&&k<1.5){ float a=uPose.z+iS.z*6.2832,c=cos(a),d=sin(a); mat2 r=mat2(c,d,-d,c); p.xz=r*p.xz; n.xz=r*n.xz; float g=aM.w*1.0471976; pd=rot(iQ,vec3(r*vec2(cos(g),sin(g)),0.).xzy); }
  else if(k>9.5&&k<16.) hinge(p,n,(k-10.)*1.0471976,vec2(3.45,34.7),uPose.x*1.12);
  else if(k>19.5&&k<24.) hinge(p,n,(k-19.5)*1.5707963,vec2(4.0,-27.5),uPose.y*1.72);
  else if(k>49.5){ float sg=k<50.5?1.:-1.,f=aM.x>21.5?7.5+3.*iS.z:(27.+9.*iS.z)/(1.+iPS.w*.16),a=sin(uTime*f+iS.z*41.-abs(p.x)*1.1)*(aM.x>21.5?.55:.92)*(.72+.35*min(abs(p.x),1.))+.16,c=cos(a),s=sin(a)*sg; p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c); n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c); }
  if(aM.x>23.5&&aM.x<24.5){ p.x*=.35+1.3*fract(iS.z*7.31); p.z*=.35+1.4*fract(iS.z*13.73); p.x+=p.z*(fract(iS.z*29.1)-.5)*1.6; }
  w=rot(iQ,p*iPS.w)+iPS.xyz; nw=rot(iQ,n);
  if(k>29.5&&k<32.){ float u=aM.w; vec3 d=normalize(uStream+vec3(0.,-.10,0.)*(1.-abs(normalize(uStream).y))),U=normalize(cross(cross(d,abs(d.y)>.93?vec3(1.,0.,0.):vec3(0.,1.,0.)),d)),S=cross(d,U); float h=iS.z*6.+k,L=30.*iPS.w,wv=sin(u*9.-uTime*7.+h)*u*2.3+sin(u*19.-uTime*12.3+h*2.)*u*.65; w+=d*L*u+U*aN.x*1.55*(1.-.45*u)*iPS.w+S*wv*iPS.w+U*sin(u*5.5-uTime*4.6+h)*u*1.5*iPS.w; nw=normalize(S-d*(cos(u*9.-uTime*7.+h)*u*.69+cos(u*19.-uTime*12.3+h*2.)*u*.41)); }
}`;
const MESH_VS = GL_POSE + `
uniform mat4 uVP,uShM; out vec3 vW,vO,vN,vNo; out vec4 vM; flat out vec4 vS; out vec3 vSh; out vec3 vPd; flat out vec3 vL,vE; flat out float vSc;
void main(){ vec3 w,n,pd; pose(w,n,pd); vO=aP; vNo=aN; vM=aM; vS=iS; vW=w; vN=n; vPd=pd; vSc=iPS.w; vL=rot(iQ,vec3(0.,30.8,0.)*iPS.w)+iPS.xyz; vE=rot(iQ,vec3(0.,-39.,0.)*iPS.w)+iPS.xyz; vec4 s=uShM*vec4(w+n*.10,1.); vSh=s.xyz*.5+.5; gl_Position=uVP*vec4(w,1.); }`;
const MESH_FS = GL_HEAD + GL_SKY + GL_BEAM + GL_LM + `
in vec3 vW,vO,vN,vNo; in vec4 vM; flat in vec4 vS; in vec3 vSh; in vec3 vPd; flat in vec3 vL,vE; flat in float vSc;
uniform sampler2DShadow uShadow; uniform sampler2D uDecal,uN2; uniform sampler3D uN3;
uniform float uShadowOn,uFlashI,uLampR,uThr,uAmb; uniform vec3 uFlashP,uFlashC,uLampP,uLampC; uniform vec4 uPt,uPtC;
layout(location=0) out vec4 o;
float panel(vec2 u,out float tone,out float seam){
  vec2 g=floor(u),s=vec2(1.); float r=h21(g+.5); if(r<.34)s=vec2(2.,1.);else if(r<.58)s=vec2(1.,2.);else if(r<.7)s=vec2(2.);
  vec2 f=fract(u)*s,id=g*5.+floor(f); f=fract(f); tone=h21(id+3.7);
  vec2 e=min(f,1.-f)/s; float d=min(e.x,e.y),w=fwidth(u.x)+fwidth(u.y); seam=smoothstep(.018+w*.6,.004,d)*clamp(1.15-w*2.6,0.,1.); return h21(id+9.1);
}
// 五种灯：0 本舰（琥珀，红白塔），1 盟军蓝，2 苏联红，3 厄普西隆紫，4 焚风青
int fac(float k){ return k<.5?0:int(mod(k-.5,4.))+1; }
vec3 facL(int f){ return f==0?vec3(1.,.56,.19):f==1?vec3(.20,.50,1.10):f==2?vec3(1.10,.17,.07):f==3?vec3(.64,.22,1.12):vec3(.10,.92,.66); }
vec3 facP(int f){ return f==0?vec3(.47,.034,.020):f==1?vec3(.026,.105,.40):f==2?vec3(.50,.020,.012):f==3?vec3(.19,.030,.36):vec3(.014,.26,.225); }
// 日标：每一座灯塔都有自己的花纹，水手远远就能认出它。白或黑打底，压上本家颜色
vec3 daymark(float k,float a,float y){
  int f=fac(k); vec3 R=facP(f),W=f==2||f==3?vec3(.075,.078,.088):vec3(.60,.575,.52); a=a/6.2831853+.5;
  if(k<.5) return mod(floor(y/4.8+100.),2.)<.5?W:R;
  if(k<1.5) return fract(a+y/13.)<.5?W:R;
  if(k<2.5) return mod(floor(a*8.)+floor(y/3.6+100.),2.)<.5?W:R;
  if(k<3.5) return mod(floor(y/7.2+100.),2.)<.5?W:R;
  if(k<4.5) return y>4.8&&y<14.4?R:W;
  if(k<5.5){ vec2 q=abs(fract(vec2(a*6.,y/5.6))-.5); return q.x+q.y<.40?R:W; }
  if(k<6.5) return fract(a*2.+y/19.)<.5?W:R;
  if(k<7.5) return R;
  return mod(floor(y/3.2+100.),2.)<.5?W:R;
}
vec3 envMap(vec3 r,float rough){
  vec3 up=skyBase(normalize(vec3(r.x,max(r.y,.02),r.z))),dn=mix(vec3(.0060,.0105,.0180),vec3(.22,.15,.12),uDawn)+lm(vW.xz).rgb*.10; float sd=max(dot(r,uSun),0.);
  return mix(dn,up,smoothstep(-.18-rough*.3,.10+rough*.3,r.y))+uSunCol*pow(sd,mix(420.,10.,sqrt(rough)))*mix(2.2,.10,sqrt(rough));
}
vec3 gN,gV,gA,gF; float gR,gM,gNV;
vec3 lit(vec3 l,vec3 c){ vec3 h=normalize(l+gV); float nl=max(dot(gN,l),0.); if(nl<=0.) return vec3(0.); float nh=max(dot(gN,h),0.),vh=max(dot(gV,h),0.),a=gR*gR,a2=a*a,dd=nh*nh*(a2-1.)+1.,D=a2/(PI*dd*dd),k=(gR+1.)*(gR+1.)*.125,G=1./((gNV*(1.-k)+k)*(nl*(1.-k)+k)); vec3 F=gF+(1.-gF)*pow(1.-vh,5.); return (gA*(1.-gM)/PI*(1.-F)+min(D*G*.25,24.)*F)*c*nl; }
void main(){
  int m=int(vM.x+.5); float ao=vM.y,dist=length(uCam-vW); vec3 n=normalize(vN),v=normalize(uCam-vW),no=normalize(vNo); if(m!=21&&m!=22&&m!=7&&dot(n,v)<-.25&&m!=5) n=n;
  if((m==21||m==22||m==7)&&dot(n,v)<0.) n=-n;
  vec3 alb=vec3(.4),em=vec3(0.); float ro=.5,me=0.,tr=0.,on=vS.y; float ang=atan(vO.z,vO.x),rr=length(vO.xz),near=clamp(1.3-dist/vSc/190.,0.,1.);
  int fc=m==21?0:fac(vS.x); vec3 amber=facL(fc),warm=fc==0?vec3(1.,.66,.31):mix(amber,vec3(1.),.22); float tx=0.;
  if(m<=2||m==8||m==9){
    vec2 u=rr<1e-3?vO.xz:abs(no.y)>.7?vO.xz:vec2(ang*max(rr,2.6),vO.y); if(m==8) u=vec2(rr,vO.y);
    float t1,s1,t2,s2; float id=panel(u*vec2(.62,.42),t1,s1); float i2=panel(u*vec2(2.3,1.9)+7.3,t2,s2);
    n=normalize(n+((vec3(h11(id*91.),h11(id*47.+3.),h11(id*23.+7.))-.5)*.020+(vec3(h11(i2*91.),h11(i2*47.+3.),h11(i2*23.+7.))-.5)*.022*near));
    float drip=textureLod(uN2,vec2(ang*.55+vS.z,vO.y*.010+rr*.02),0.).g*.6+texture(uN2,vec2(ang*2.3+vS.z,vO.y*.035)).b*.4,grime=texture(uN2,vec2(ang*.9+rr*.1,vO.y*.06)).r;
    if(m==0){
      bool shaft=vM.z<.5&&rr<5.05&&vO.y>-5.2&&vO.y<24.6; alb=shaft?daymark(vS.x,ang,vO.y):vec3(.235,.24,.25);
      if(shaft&&vS.x<.5&&vO.y>0.&&vO.y<19.2){ // 塔身竖排「心灵终结」：两列对开，vS.z 决定朝向
        float ix=floor(vO.y/4.8),q=.5-fract((ang/6.2831853-vS.z)*2.+.5); vec2 c=vec2(q*rr*3.1416/4.0,(vO.y-ix*4.8-2.4)/4.0); if(max(abs(c.x),abs(c.y))<.5){ tx=1.; bool od=mod(ix,2.)>.5; float g=textureLod(uDecal,vec2((c.x+.5+3.-ix)*.25,.5-c.y),clamp(log2(max(fwidth(vO.y)*128.,1.)),0.,7.)).a; alb=mix(alb,od?vec3(.66,.63,.57):vec3(.46,.030,.017),g); } }
      float chip=smoothstep(.60,.72,grime+(t2-.5)*.10)*near; alb=mix(alb,vec3(.12,.115,.11),chip*.55); ro=mix(.42,.62,t2); me=.10+chip*.5;
      alb*=.62+.62*drip; alb*=1.-.10*step(.8,t1);
      // 舷窗：靠近塔基更密，越高越稀
      if(vM.z<.5&&(shaft||(rr>7.&&vO.y<-7.9&&vO.y>-12.6))){ float cn=shaft?26.:88.; vec2 g=vec2(ang/6.2831853*cn,vO.y/1.2),f=fract(g)-.5,id2=floor(g); float h=h21(id2+vS.z*17.),wd=fwidth(g.x)+fwidth(g.y); float slot=smoothstep(.085+wd,.085-wd*.2,abs(f.x))*smoothstep(.20+wd,.20-wd*.2,abs(f.y)); float lit1=step(shaft?.952-.045*step(vO.y,3.):.87,h); slot*=(1.-smoothstep(.5,2.5,wd)*.8); if(tx>.5) lit1*=step(.96,h); if(abs(no.y)<.5){ alb=mix(alb,vec3(.02),slot*step(.5,h)); em+=mix(vec3(1.,.55,.20),vec3(1.,.72,.42),h11(h*77.))*slot*lit1*1.9*min(on+.12,1.); } }
    } else if(m==1){ alb=vec3(.045,.047,.053)*(1.+t2*.9)*(.7+.6*drip); ro=.42+.22*t2; me=.72; }
    else if(m==2){ alb=vec3(.72,.44,.17)*(.45+.75*drip); ro=.26+.22*grime; me=1.; }
    else if(m==9){ alb=vec3(.62,.26,.12)*(.4+.8*drip); ro=.34; me=1.; }
    else { alb=facP(fc)*.9*(.55+.75*drip); ro=.42+.2*t2; me=.22; }
    alb*=1.-s1*.45-s2*.26*near; ro=min(1.,ro+s1*.2);
    if(vS.w>.001){ float q=texture(uN3,vO*.055+vS.z).r*.65+texture(uN3,vO*.17).g*.35,b=smoothstep(.34+vS.w*.30,.20+vS.w*.24,q),k=texture(uN3,vO*1.3+vS.z*3.).r; alb*=1.-b*.86; ro=mix(ro,.92,b); me*=1.-b; em+=vec3(4.6,1.15,.18)*(smoothstep(.72,.88,k)*b*near)*vS.w*(.55+.45*sin(uTime*7.+vO.y*3.+k*40.)); }
  }
  else if(m==3){ // 折射视线去找灯芯的像：每道棱环各有一枚，三种折射率带出一点虹边
    float al=max(dot(normalize(vPd+1e-4),v),0.),fl=pow(al,60.)*7.+pow(al,10.)*.40; if(vM.w<.01&&vO.y<0.) fl=0.; float ed=1.-abs(dot(n,v)); vec3 c=(vL-vW)/vSc,im;
    for(int k=0;k<3;k++){ vec3 r=refract(-v,n,1./(1.47+.035*float(k))); vec3 e=c-r*dot(c,r); e.y*=.62; im[k]=exp(-dot(e,e)*7.5)+.055*exp(-dot(e,e)*.8); }
    alb=vec3(.010,.018,.018); ro=.06; em=on*(amber*(.022+.95*ed*ed*ed*ed)+warm*im*3.4+warm*fl)+vec3(.010,.022,.022)*ed*ed; }
  else if(m==4){ em=(fc==0?vec3(34.,21.,9.):mix(amber,vec3(1.),.25)*30.)*on; alb=vec3(.3,.3,.28); ro=.2; }
  else if(m==5){ em=mix(vec3(9.,3.6,.9),vec3(1.4,.28,.04),smoothstep(.0,1.,abs(dot(n,v))*0.+.35))*vS.y; em=vec3(10.,3.9,.95)*vPt(); alb=vec3(.03); ro=.6; }
  else if(m==6){ em=vec3(1.30,.62,.20)*(.08+min(on,1.))*step(.46,h11(floor(ang*30.)+floor(vO.y*2.)*3.+vS.z*9.)); alb=vec3(.03); }
  else if(m==7){ float u=vM.w; if(u>.84&&abs(vNo.x)<(u-.84)*5.2) discard; alb=(fc==0?vec3(.50,.022,.018):facP(fc)*1.1)*(.75+.35*sin(u*60.)*.2); if(abs(abs(vNo.x)-.80)<.07) alb=vec3(.75,.55,.22); ro=.8; tr=.55; }
  else if(m==20){ // 孤峰
    vec3 w=abs(normalize(vN)); float g=texture(uN2,vW.xz*.013).g*w.y+texture(uN2,vW.zy*.013).g*w.x+texture(uN2,vW.xy*.013).g*w.z; g/=w.x+w.y+w.z; float g2=texture(uN2,vW.xz*.061).b*w.y+texture(uN2,vW.zy*.061).b*w.x+texture(uN2,vW.xy*.061).b*w.z; g2/=w.x+w.y+w.z;
    n=normalize(n+(vec3(texture(uN2,vW.zy*.05).g,texture(uN2,vW.xz*.05).b,texture(uN2,vW.xy*.05).g)-.5)*.9); alb=mix(vec3(.045,.042,.044),vec3(.17,.155,.145),smoothstep(.35,.7,g*.6+g2*.4)); float sn=smoothstep(.52,.72,n.y+(g-.5)*.5); alb=mix(alb,vec3(.72,.74,.78),sn); ro=mix(.85,.6,sn); }
  else if(m==21){ // 夜蛾：vS = (类, 燃烧进度, 种子, —)。炭灰的鳞片、平行于翼缘的波纹、会发光的眼斑
    float b=vS.y,q=h21(floor(vO.xz*11.)+vS.z*31.)*.6+texture(uN2,vO.xz*.11+vS.z).g*.4,u=vM.w,x=abs(vO.x),wing=step(49.5,vM.z); if(b>0.&&q<b*1.15-.12) discard;
    float th=atan(-vO.z,x),vn=abs(fract(th*3.1+.08*sin(u*9.))-.5),vein=smoothstep(.10,.02,.5-vn)*smoothstep(.05,.3,u),hind=step(vO.z,-.02);
    float wv=u+.035*sin(th*17.),band=smoothstep(.035,.0,abs(wv-.80))*.9+smoothstep(.030,.0,abs(wv-.60))*.55+smoothstep(.86,.97,u)*.35;
    alb=mix(vec3(.040,.043,.052),vec3(.115,.112,.125),texture(uN2,vO.xz*.33+vS.z).b*.8); alb=mix(alb,vec3(.30,.29,.29),band*.8); alb*=1.-vein*.55; if(wing<.5) alb=vec3(.10,.095,.10)*(.6+.7*texture(uN2,vO.xz*.9).b);
    vec2 e=vec2(x,vO.z)-(hind>.5?vec2(.66,-.34):vec2(.44,.42)); float er=length(e*vec2(1.,hind>.5?1.15:1.))/(hind>.5?.150:.125),ring=smoothstep(1.,.86,er)-smoothstep(.72,.58,er),pup=smoothstep(.34,.20,er); alb=mix(alb,vec3(.012),wing*smoothstep(1.05,.95,er)); 
    ro=.62; tr=.5; float bl=pow(max(dot(-v,uSun),0.),5.),mem=wing*(1.-vein*.85)*smoothstep(.0,.35,u)*(1.-band*.5)*smoothstep(.95,1.05,er);
    em+=(vec3(.105,.175,.255)*bl*mem*uCor*.60*.72*(1.-.78*vS.x)+wing*vec3(.42,.70,1.05)*(ring*.85+pup*1.2)*.62*(1.-vS.w)*(1.+vS.x*1.1))*(1.-uDawn)*(1.-min(b*3.,1.));
    if(b>0.) em=vec3(9.,2.7,.45)*smoothstep(.26,.0,q-(b*1.15-.12))*1.5+vec3(1.5,.33,.05)*smoothstep(0.,.2,b)*(.4+.6*mem); }
  else if(m==22){ alb=vec3(.80,.78,.74); if(abs(vO.x)>1.0) alb=vec3(.10); ro=.7; tr=.6; }
  else if(m==23){ vec3 q3=vO*.62+vS.z*7.; float e=texture(uN3,q3).r,e2=texture(uN3,q3*2.7).g; n=normalize(n+(vec3(texture(uN3,q3*2.).g,texture(uN3,q3*2.+.37).g,texture(uN3,q3*2.+.71).g)-.5)*.9); alb=vec3(.013,.013,.017)*(.5+e); ro=.22+.4*e2; me=.35; float cr=smoothstep(.013,.0,abs(e-.52+(e2-.5)*.35))*smoothstep(.42,.62,texture(uN3,q3*.35+.2).g); em=vec3(9.,3.6,.9)*cr*vS.y*.6; if(no.y<-.35) em+=mix(vec3(.10,.014,.002),vec3(4.2,1.5,.32),pow(smoothstep(.40,.78,e*.5+e2*.5),2.))*vS.y*.6; }
  else { alb=vec3(.012,.020,.022); ro=.04; vec3 rr3=reflect(-v,n); float gl=pow(max(dot(rr3,uSun),0.),24.)*5.+pow(max(dot(rr3,normalize(vec3(.3,.8,.5))),0.),60.)*4.; em=vec3(1.1,.58,.20)*vS.y+(vec3(.55,.85,1.2)*gl+vec3(.030,.055,.080))*(.35+.65*uCor)+vec3(.10,.17,.24)*pow(1.-abs(dot(n,v)),3.); }
  // ── 光照 ──
  float sh=1.; if(uShadowOn>.5){ vec3 s=vSh; if(all(greaterThan(s,vec3(0.)))&&all(lessThan(s,vec3(1.)))){ float q=0.; vec2 e=vec2(1.)/vec2(textureSize(uShadow,0)); q+=texture(uShadow,vec3(s.xy+e*vec2(-.7,-.7),s.z-.0014)); q+=texture(uShadow,vec3(s.xy+e*vec2(.7,-.7),s.z-.0014)); q+=texture(uShadow,vec3(s.xy+e*vec2(-.7,.7),s.z-.0014)); q+=texture(uShadow,vec3(s.xy+e*vec2(.7,.7),s.z-.0014)); sh=q*.25; } }
  gN=n; gV=v; gA=alb; gR=ro; gM=me; gNV=max(dot(n,v),.02); gF=mix(vec3(.04),alb,me);
  vec3 col=lit(uSun,uSunCol*sh); if(tr>0.) col+=alb*uSunCol*max(-dot(n,uSun),0.)*tr*.45*sh;
  vec3 up=mix(vec3(.0300,.0480,.0760),vec3(.10,.17,.30),uDawn),dn=mix(vec3(.0100,.0170,.0280),vec3(.20,.14,.11),uDawn); vec3 L=lm(vW.xz).rgb;
  vec3 amb=mix(dn+L*.30,up+L*.05,n.y*.5+.5)+horizonCol(n)*.22*(1.-abs(n.y)); col+=amb*alb*(1.-me*.8)*ao*uAmb;
  vec3 r=reflect(-v,n),Fr=gF+(max(vec3(1.-ro),gF)-gF)*pow(1.-gNV,5.); col+=envMap(r,ro)*Fr*ao*(.55+.45*sh)*uAmb;
  if(m<20){ // 灯室与引擎对舰体自身的照明
    vec3 c=vL-vW; float q=dot(c,c)/(vSc*vSc); if(vO.y>25.3&&m!=3&&m!=4) col+=lit(normalize(c),amber*on*95./(1.+q*.55))*(.35+.65*ao)+alb*amber*on*.9/(1.+q*.10)*ao;
    c=vE-vW; q=dot(c,c)/(vSc*vSc); if(vO.y<-3.) col+=lit(normalize(c),vec3(1.,.42,.12)*uThr*70./(1.+q*.05))*ao+alb*vec3(1.,.38,.10)*uThr*.22*exp(-(vO.y+34.)*.16)*ao; }
  { vec3 c=uLampP-vW; float q=dot(c,c); if(q>1.&&uLampR>0.) { vec3 E=uLampC/(1.+q/(uLampR*uLampR)); float self=step(30.,sqrt(q)); if(m==21){ float bk=pow(max(dot(-v,normalize(c)),0.),3.); vec3 E2=uLampC/(1.+q/1500.); col+=lit(normalize(c),E2*.55)+vec3(.20,.082,.020)*E2*(bk+.04)*(vM.z>49.5?1.:0.); } else if(m>=20||q>2500.) { col+=lit(normalize(c),E*3.); if(tr>0.) col+=alb*E*tr*(max(-dot(n,normalize(c)),0.)+.25); } } }
  if(uPt.w>0.){ vec3 c=uPt.xyz-vW; float q=dot(c,c); col+=lit(normalize(c),uPtC.rgb*uPt.w/(uPtC.w+q)); }
  if(uNB>0) { vec3 E=beamAt(vW,n,.18); col+=E*(alb*(1.-me*.6)+gF*.35)*1.3; }
  if(uFlashI>0.){ vec3 c=uFlashP-vW; float q=dot(c,c); col+=uFlashC*uFlashI*(alb+gF*.5)*max(dot(n,normalize(c))*.7+.3,0.)/(1.+q/9000.)*ao; }
  o=vec4(col+em,1.);
}`.replace('vPt()', 'uThr*(.55+.45*sin(uTime*40.+ang*3.)*.3)');
const SHADOW_VS = GL_POSE + `
uniform mat4 uShM; void main(){ vec3 w,n,pd; pose(w,n,pd); gl_Position=uShM*vec4(w,1.); }`;
const SHADOW_FS = `#version 300 es
precision highp float; void main(){}`;

// ───── 顶视光照图 ─────
const LM_VS = `#version 300 es
precision highp float; layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; uniform vec3 uLMc; out vec2 q; flat out vec4 a,b,c;
void main(){ vec2 k=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.),p; if(iA.w<.5){ q=k*4.; p=iA.xy+k*iA.z*4.; } else { float u=k.y*.5+.5,w=mix(iA.z,iB.w,u); q=vec2(k.x*2.2,u); vec2 d=iB.xy; p=iA.xy+d*iB.z*u+vec2(-d.y,d.x)*k.x*2.2*w; } a=iA; b=iB; c=iC; gl_Position=vec4((p-uLMc.xy)/uLMc.z,0.,1.); }`;
const LM_FS = GL_HEAD + `in vec2 q; flat in vec4 a,b,c; out vec4 o;
void main(){ if(a.w<.5){ float r2=dot(q,q); if(r2>16.) discard; float g=1./(1.+r2*1.7),e=smoothstep(4.,1.5,sqrt(r2)); o=vec4(c.rgb*g*g*e,c.a*exp(-r2)); } else { float w=mix(a.z,b.w,q.y); float g=exp(-q.x*q.x*1.6)*a.z/w*exp(-q.y*2.2)*(1.-q.y)*smoothstep(0.,.03,q.y); o=vec4(c.rgb*g,0.); } }`;

// ───── 天空 + 体积云海 + 体积光束 ─────
const CLOUD_FS = GL_HEAD + GL_SKY + GL_BEAM + GL_LM + `
in vec2 uv; layout(location=0) out vec4 o;
uniform sampler2D uDepth,uN2; uniform sampler3D uN3; uniform mat4 uInvVP; uniform vec4 uShock[3],uEcl; uniform vec3 uFlashP,uFlashC,uDrift,uBolt; uniform float uFlashI,uSteps,uFrame,uSwirl,uShell,uTop,uHaze,uBoltI;
const float CB=-270.;
float CT;
mat2 R2(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float height(vec2 p,float l){
  vec2 q=p; if(uSwirl>.001){ vec2 c=p-uEcl.xz; float r=length(c); q=R2(uSwirl*(2.6*exp(-r/4200.)+900./(r+900.)))*c+uEcl.xz; } q+=uDrift.xy;
  float h=textureLod(uN2,q*.000215,l).r*.56+textureLod(uN2,q.yx*.00083+.37,l+1.6).r*.29+textureLod(uN2,q*.0033+.11,l+3.2).r*.15;
  float k=smoothstep(.26,.86,h),H=mix(-238.,CT-6.,k*k*(1.42-.42*k)); if(uTop>0.){ float b=textureLod(uN2,q*.000061+.21,0.).r; H+=uTop*smoothstep(.50,.74,b)*(.35+.65*k); } H+=lm(p).a;
  for(int i=0;i<3;i++){ vec4 s=uShock[i]; if(s.w>0.){ float d=length(p-s.xy)-s.z,w=26.+s.z*.12; H+=s.w*(exp(-d*d/(w*w))*46.-smoothstep(w*.4,-w*2.,d)*88.); } }
  return H;
}
vec4 b0,b1,b2,b3; // rgb = 散射光，a = 最近点距离
// 视线与光束轴的最近点，解析求出空气中的散射光
vec4 beamAir(vec4 bA,vec4 bB,vec4 bC,vec3 ro,vec3 rd,float tm){
  vec3 A=bA.xyz,D=bB.xyz,w=ro-A; float b=dot(rd,D),d=dot(rd,w),e=dot(D,w),den=max(1.-b*b,1e-3),t=(b*e-d)/den,s=(e-b*d)/den; if(s<0.){ s=0.; t=-d; } if(t<0.){ t=0.; s=max(e,0.); }
  vec3 P=ro+rd*t; float W=bA.w+s*bB.w,dl=length(P-A-D*s),x=dl/W; if(x>3.) return vec4(0.,0.,0.,1e9); float sn=sqrt(den),ch=W/max(sn,.05),I=(exp(-x*x*1.7)*.78+exp(-x*x*9.)*.55)*smoothstep(3.,2.,x)*bA.w/W/max(sn,.12)*exp(-s/bC.w)*smoothstep(-ch,ch,tm-t);
  float m1=max(-b,1e-3),m2=max(b,1e-3),ph=.22+1.7*m1*m1*m1*m1*m1+.14*m2*m2,nz=textureLod(uN3,P*.0065+vec3(uT*.02,-uT*.006,0.),0.).r*.7+textureLod(uN3,P*.021,0.).g*.5; return vec4(bC.rgb*I*ph*(.30+1.2*nz*nz)*uHaze,t); }
void beams(vec3 ro,vec3 rd,float tm){ b0=b1=b2=b3=vec4(0.,0.,0.,1e9); if(uNB>0) b0=beamAir(uBA[0],uBB[0],uBC[0],ro,rd,tm); if(uNB>1) b1=beamAir(uBA[1],uBB[1],uBC[1],ro,rd,tm); if(uNB>2) b2=beamAir(uBA[2],uBB[2],uBC[2],ro,rd,tm); if(uNB>3) b3=beamAir(uBA[3],uBB[3],uBC[3],ro,rd,tm); }
vec3 takeBeams(float t){ vec3 c=vec3(0.); if(b0.a<t){ c+=b0.rgb; b0=vec4(0.,0.,0.,1e9); } if(b1.a<t){ c+=b1.rgb; b1=vec4(0.,0.,0.,1e9); } if(b2.a<t){ c+=b2.rgb; b2=vec4(0.,0.,0.,1e9); } if(b3.a<t){ c+=b3.rgb; b3=vec4(0.,0.,0.,1e9); } return c; }
vec4 march(vec3 ro,vec3 rd,float tmax,float j){
  vec3 L=vec3(0.); float T=1.; int nx=0; float t=0.; bool sky=false;
  if(ro.y>CT){ if(rd.y>-.0005) sky=true; else t=(CT-ro.y)/rd.y; }
  float far=min(tmax,17000.); if(ro.y<=CT&&rd.y>0.) far=min(far,(CT-ro.y)/rd.y);
  if(!sky&&t<far&&uSteps>.5){
    vec3 fg=fogCol(rd); float cs=dot(rd,uSun),ph=.55+2.6*pow(max(cs,0.),7.)+.22*pow(max(-cs,0.),2.);
    vec3 up=mix(vec3(.0135,.0245,.0440),vec3(.078,.132,.245),uDawn),lo=mix(vec3(.0016,.0032,.0070),vec3(.018,.026,.058),uDawn),sunc=uSunCol*mix(.20,.150,uDawn);
    t+=j*(4.+t*.013); int N=int(uSteps);
    for(int i=0;i<72;i++){
      if(i>=N||t>far||T<.02) break;
      vec3 p=ro+rd*t; float l=clamp(log2(max(t,1.)/900.),0.,5.),h=height(p.xz,l),gap=p.y-h,sf=7.+t*.0045,dt=max(gap*.80/(abs(rd.y)+.32),4.5+t*.0135);
      if(gap<sf*2.2){
        float er=textureLod(uN3,p*.0105+vec3(0.,uT*.004,uT*.006),l*.7).r*.62+textureLod(uN3,p*.036,l).r*.38;
        float d=smoothstep(sf*1.15,-sf*2.2,gap+(er-.52)*-46.*exp(-t/2600.)-3.);
        if(d>.004){
          float e=9.+t*.012; vec3 n=normalize(vec3(h-height(p.xz+vec2(e,0.),l),e*.85,h-height(p.xz+vec2(0.,e),l)));
          vec2 dir=normalize(uSun.xz)*min(1.,length(uSun.xz)*1.2); float s=0.,y=p.y;
          s+=clamp((height(p.xz+dir*28.,l)-(y+uSun.y*28.))/16.,0.,1.2)*.8; s+=clamp((height(p.xz+dir*85.,l+.5)-(y+uSun.y*85.))/30.,0.,1.2); s+=clamp((height(p.xz+dir*220.,l+1.)-(y+uSun.y*220.))/62.,0.,1.2)*.9;
          float hh=clamp((p.y+235.)/225.,0.,1.),vis=exp(-s*2.0)*exp(min(gap,0.)*.018)*clamp(dot(n,uSun)*.75+.42,0.,1.);
          vec3 c=sunc*vis*ph*(1.2-.45*d)+mix(lo,up,hh*hh)*(.35+.65*hh)*(.60+.7*er);
          vec4 m=lm(p.xz); float ml=dot(m.rgb,vec3(1.));
          if(ml>.0008){ vec2 g=vec2(dot(lm(p.xz+vec2(e*2.,0.)).rgb,vec3(1.)),dot(lm(p.xz+vec2(0.,e*2.)).rgb,vec3(1.)))-ml; float gl=length(g); vec2 gd=gl>1e-6?g/gl:vec2(0.); float nd=clamp(n.y*.36+dot(n.xz,gd)*.95*clamp(gl/ml*6.,0.,1.),0.,1.); c+=m.rgb*(nd*(.35+.65*hh)+.10*(1.-d)*er)*exp(min(gap,0.)*.022)*(.55+.9*er); }
          if(uNB>0) c+=beamAt(p,n,.42)*.34*exp(min(gap,0.)*.03)*(.5+er);
          if(uFlashI>0.){ vec3 f=uFlashP-p; c+=uFlashC*uFlashI*(.20+er*.5)*clamp(dot(n,normalize(f))*.6+.4,0.,1.)/(1.+dot(f,f)/2.4e4); }
          if(uBoltI>0.){ vec2 f=uBolt.xy-p.xz; c+=vec3(.35,.60,1.)*uBoltI*(.3+er)/(1.+dot(f,f)/(uBolt.z*uBolt.z))*(1.-hh*.55); }
          c=mix(fg,c,exp(-t/mix(6200.,7200.,uDawn)));
          float a=1.-exp(-d*min(dt,60.)*mix(.085,.030,smoothstep(0.,3000.,t)));
          L+=T*takeBeams(t);
          L+=T*a*c; T*=1.-a; dt=min(dt,5.+t*.016);
        }
      }
      t+=dt;
    }
    if(rd.y<0.&&(tmax>15000.||(-40.-ro.y)/rd.y<far)){ L+=T*takeBeams(1e8); L+=T*fg; T=0.; }
  }
  L+=T*takeBeams(1e8);
  return vec4(L,T);
}
float eclT(vec3 ro,vec3 rd){ if(uEcl.w<=0.||uShell<.5) return 1e9; vec3 oc=uEcl.xyz-ro; float ta=dot(oc,rd),h=dot(oc,oc)-ta*ta,R2=uEcl.w*uEcl.w; return ta>0.&&h<R2?ta-sqrt(R2-h):1e9; }
void main(){
  CT=6.+uTop; vec2 s=uv*2.-1.; float z=textureLod(uDepth,uv,0.).r; vec4 a=uInvVP*vec4(s,z*2.-1.,1.),b=uInvVP*vec4(s,1.,1.); vec3 P=a.xyz/a.w,rd=normalize(b.xyz/b.w-uCam); float tm=z>=1.?1e5:length(P-uCam);
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588238,vec2(.06711056,.00583715))));
  float th=eclT(uCam,rd); beams(uCam,rd,min(tm,th)); o=march(uCam,rd,min(tm,th),j);
}`;

const COMPOSE_FS = GL_HEAD + GL_SKY + `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uSceneT,uDepth,uCloud,uN2; uniform sampler3D uN3; uniform mat4 uInvVP; uniform vec4 uEcl; uniform vec3 uDrift,uRight,uUp,uLens,uSpin; uniform float uFogK,uStars,uCrk,uShell,uSunR,uMist;
vec3 stars(vec3 d,float k){ vec3 c=vec3(0.); for(int q=0;q<2;q++){ float sc=q==0?62.:118.; vec2 g=vec2(atan(d.z,d.x)*sc,asin(clamp(d.y,-1.,1.))*sc*1.1),i=floor(g),f=fract(g)-.5,h=h22(i+float(q)*37.); float r=length(f-(h-.5)*.7),m=smoothstep(q==0?.085:.11,.0,r)*step(q==0?.80:.70,h21(i+9.+float(q)*5.)); c+=mix(vec3(.65,.80,1.2),vec3(1.2,.95,.75),step(.82,h.y))*m*(q==0?.25+h.x*h.x*1.5:.16); } float b=exp(-pow(dot(d,normalize(vec3(.55,.42,-.72)))*2.6,2.)); c*=.55+b*.9; c+=vec3(.010,.013,.021)*b*(textureLod(uN2,d.xz*.35+d.y*.2,1.).g*1.6); return c*k; }
// 蚀：吞掉太阳的黑球。uCrk 裂纹，uShell 外壳是否还在，uSunR 里面那颗真正的太阳
vec4 eclipse(vec3 ro,vec3 rd,out float th){
  th=1e9; if(uEcl.w<=0.) return vec4(0.,0.,0.,1.); vec3 oc=uEcl.xyz-ro; float ta=dot(oc,rd),R=uEcl.w,D=length(oc); if(ta<0.) return vec4(0.,0.,0.,1.); float q=sqrt(max(dot(oc,oc)-ta*ta,0.))/R; vec3 pl=(rd*ta-oc)/R; float an=atan(dot(pl,uUp),dot(pl,uRight)); vec3 c=vec3(0.); float T=1.;
  if(q<1.&&uShell>.5){ float tt=ta-R*sqrt(1.-q*q); th=tt; vec3 n=(ro+rd*tt-uEcl.xyz)/R; T=0.; float fr=pow(q,14.); float nz=textureLod(uN3,n*.9+uT*.004,0.).r; c=vec3(.0010,.0016,.0026)*(.4+nz)+vec3(.10,.17,.24)*fr*uCor*.35;
    if(uCrk>0.){ vec3 toC=normalize(ro-uEcl.xyz); float dd=acos(clamp(dot(n,toC),-1.,1.))/PI; float g=uCrk*1.25-dd; float a=textureLod(uN3,n*1.15+.31,0.).g,b=textureLod(uN3,n*2.9+.77,0.).g,e=textureLod(uN3,n*6.7+.13,0.).g; float ln=smoothstep(.030*(.4+uCrk),.0,abs(a-.5+(b-.5)*.35))+.55*smoothstep(.028,.0,abs(b-.5+(e-.5)*.3)); float w=smoothstep(0.,.30,g); c+=vec3(26.,13.5,4.6)*ln*w*(.35+uCrk*1.3)+vec3(2.2,.85,.20)*w*uCrk*uCrk*(.35+a); } }
  else { float s=max(q,1.),sm=textureLod(uN2,vec2(an*.95493,log(s)*.10-uTime*.0016),0.).g*.62+textureLod(uN2,vec2(an*2.8648,log(s)*.22-uTime*.0031+.4),0.).b*.38,st=pow(clamp((sm-.30)*1.9,0.,1.),2.2); float k=uShell>.5?1.:0.;
    if(q>=1.){ c+=k*uCor*(vec3(.92,1.02,1.12)*(exp(-(s-1.)*70.)*2.4+pow(s,-9.)*(.22+st*1.5))+vec3(.34,.62,.92)*(pow(s,-3.4)*st*.62+pow(s,-2.1)*.050)); float bd=exp(-pow(abs(atan(sin(an-.85),cos(an-.85)))*7.,2.)); c+=k*uCor*vec3(1.6,1.7,1.8)*bd*exp(-(s-1.)*22.)*3.2; } }
  if(uSunR>0.){ float x=q/uSunR; if(x<1.){ c+=vec3(62.,40.,19.)*(1.-.35*x*x)*(uShell>.5?0.:1.); } c+=(uShell>.5?0.:1.)*(vec3(9.,5.2,2.1)*exp(-max(x-1.,0.)*3.6)+vec3(2.4,1.25,.48)/(1.+x*x*.30)); }
  return vec4(c,T);
}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy); vec4 s=texelFetch(uSceneT,px,0); float z=texelFetch(uDepth,px,0).r,zl=z>=1.?1.:0.;
  // 3×3 高斯上采样：顺手抹掉步进噪点，同时按深度避免越过轮廓渗色
  vec2 cs=vec2(textureSize(uCloud,0)),q=uv*cs-.5; ivec2 b=ivec2(floor(q+.5)); vec2 f=q-vec2(b); vec4 c=vec4(0.); float bw=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 t=clamp(b+ivec2(x,y),ivec2(0),ivec2(cs)-1); vec2 e=vec2(float(x),float(y))-f; float d=textureLod(uDepth,(vec2(t)+.5)/cs,0.).r,w=exp(-dot(e,e)*1.35)*((d>=1.?1.:0.)==zl?1.:.0006); c+=texelFetch(uCloud,t,0)*w; bw+=w; }
  c/=bw; vec4 a=uInvVP*vec4(uv*2.-1.,z>=1.?1.:z*2.-1.,1.); vec3 P=a.xyz/a.w,rd=normalize(P-uCam),bg;
  if(z>=1.){ float th=1e9;
    bg=skyBase(rd); vec4 ec=c.a>.003?eclipse(uCam,rd,th):vec4(0.,0.,0.,1.); float ni=1.-uDawn; if(ni>.01) { vec3 rs=normalize(rd/dot(rd,cross(uUp,uRight))+uLens*.85),st=vec3(0.); int K=dot(uSpin,uSpin)>1e-7?4:1; for(int i=0;i<K;i++) st+=stars(normalize(rs-cross(uSpin,rs)*float(i)/float(K)),1.); bg+=st/float(K)*smoothstep(.02,.30,rd.y)*ni*uStars; } // 星点不吃景深抖动；镜头转动时沿轨迹补连续
    if(rd.y>.004){ float t=(1500.-uCam.y)/rd.y; vec2 p=uCam.xz+rd.xz*t+uDrift.xy; float ci=textureLod(uN2,p*vec2(.000035,.00012)+uT*.0003,1.).g*.6+textureLod(uN2,p*vec2(.00011,.0004),1.).b*.4; ci=smoothstep(.46,.80,ci)*exp(-t/30000.); float sd=max(dot(rd,uSun),0.); bg+=mix(vec3(.030,.052,.080)*(uCor*(pow(sd,3.)*1.5+.12)),horizonCol(rd)*.55+uSunCol*.05*pow(sd,6.),uDawn)*ci*.8; }
    bg=bg*ec.a+ec.rgb; { float hz=exp(-max(uCam.y+rd.y*min(th,17000.)-20.,0.)/(290.*uMist)); bg=mix(bg,fogCol(rd),hz); } bg=c.rgb+bg*c.a; }
  else { float k=exp(-length(P-uCam)*uFogK); bg=mix(fogCol(rd),s.rgb,k)*c.a+c.rgb; }
  o=vec4(max(bg,0.),1.);
  
}`;

// ───── 光迹：0 光束 1 尾焰 2 光锥（远处灯塔的光柱） 3 闪电 4 炽核 ─────
const STREAK_VS = `#version 300 es
precision highp float; layout(location=0) in vec3 iA; layout(location=1) in vec3 iB; layout(location=2) in vec4 iC; layout(location=3) in vec4 iP;
uniform mat4 uVP; uniform vec3 uCam,uRight; out vec2 q; out vec2 ql; flat out vec4 c; flat out vec4 pr; out vec3 vW; flat out float mu;
void main(){ vec2 k=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)); vec3 ax=iB-iA; float L=length(ax); ax=L>1e-4?ax/L:vec3(0.,1.,0.); float r=mix(iP.x,iP.y,k.y); vec3 p=mix(iA,iB,k.y),vd=normalize(p-uCam),s=cross(ax,vd); float sl=length(s); s=sl>.02?s/sl:uRight; float cap=iP.z>1.5&&iP.z<2.5?0.:k.y*2.-1.; float mr=max(iP.x,iP.y);
  p+=s*k.x*r; vec3 capAx=normalize(mix(cross(vd,s)*sign(dot(cross(vd,s),ax)+1e-5),ax,clamp(sl*2.,0.,1.))); p+=capAx*cap*r; q=vec2(k.x,k.y); ql=vec2((k.y*(L+iP.x+iP.y)-iP.x)/max(r,1e-3),L/max(r,1e-3)); c=iC; pr=iP; vW=p; mu=dot(ax,normalize(uCam-iA)); gl_Position=uVP*vec4(p,1.); }`;
const STREAK_FS = GL_HEAD + `in vec2 q; in vec2 ql; flat in vec4 c; flat in vec4 pr; in vec3 vW; flat in float mu; uniform float uTime; uniform sampler3D uN3; out vec4 o;
void main(){ float x=q.x,al=q.y; int ty=int(pr.z+.5);
  if(ty==2){ float e=exp(-x*x*4.2)-.015; if(e<=0.) discard; float nz=textureLod(uN3,vW*.006,0.).r; float a=e*pow(1.-al,1.7)*pr.x/mix(pr.x,pr.y,al)*(.45+nz)*(.35+1.6*pow(max(mu,0.),5.)); o=vec4(c.rgb*a,0.); return; }
  float over=max(max(-ql.x,ql.x-ql.y),0.);
  if(ty==3){ float n=0.,f=ql.x*.35,s=pr.w*17.; for(int i=0;i<3;i++){ float k=floor(f),u=fract(f); n+=(mix(h11(k+s+floor(uTime*24.)*7.),h11(k+1.+s+floor(uTime*24.)*7.),u)-.5)*exp2(-float(i)); f*=2.3; } x=(x-n*.85)*4.5; }
  float d=length(vec2(x,over)); if(d>1.&&ty!=3) discard; float g=max(1.-d,0.);
  float a=ty==3?exp(-d*d*5.)+exp(-d*2.2)*.3:pow(g,3.)*.55+pow(g,14.)*1.9;
  if(ty==1){ float nz=textureLod(uN3,vec3(vW.xy*.05,vW.z*.05-uTime*2.)+pr.w,0.).r; a*=pow(1.-al,1.6)*1.4*(.7+.6*nz); } if(ty==4) a=pow(g,1.6)*.8+pow(g,9.)*3.;
  o=vec4(c.rgb*a,a*c.a); }`;

// ───── 爆炸：每团火球都是一个小型光线步进体（0 火 1 冷） ─────
const BOOM_VS = `#version 300 es
precision highp float; layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; uniform mat4 uVP; uniform vec3 uCam,uRight,uUp; out vec2 q; flat out vec4 b;
void main(){ vec2 c=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.); q=c*1.15; b=iB; vec3 p=iA.xyz+(uRight*c.x+uUp*c.y)*iA.w*1.15; gl_Position=uVP*vec4(p,1.); }`;
const BOOM_FS = GL_HEAD + `in vec2 q; flat in vec4 b; uniform sampler3D uN3; uniform vec3 uRight,uUp; out vec4 o;
float dens(vec3 p,float a,float R,out float n){ float l=length(p); vec3 s=p*(.30/(.55+a*.55))+b.y*.37; float lo=textureLod(uN3,s*.55+.13,0.).g; n=textureLod(uN3,s+vec3(0.,-a*.12,0.),0.).r*.62+textureLod(uN3,s*2.9+a*.06,0.).r*.38; return smoothstep(.0,.26,(n-.50)*1.9+(lo-.5)*1.5+(R-l)*1.25)*smoothstep(1.03,.82,l); }
void main(){ float a=b.x,r2=dot(q,q); if(r2>1.3) discard; vec3 L=vec3(0.); float T=1.,R=.30+.56*(1.-pow(1.-a,3.2)); int ty=int(b.z+.5);
  float j=h21(gl_FragCoord.xy); vec3 cA=ty==1?vec3(1.0,2.0,3.0):vec3(6.4,2.55,.62),cB=ty==1?vec3(.05,.18,.42):vec3(1.25,.17,.014),lk=normalize(uUp*.8-uRight*.45); vec3 kk=vec3(-.45,.8,.35);
  for(int i=0;i<14;i++){ float z=1.-(float(i)+j)/7.; vec3 p=vec3(q,z); float l=length(p); if(l>1.05||T<.03) continue; float n,m; float d=dens(p,a,R,n); if(d<.01) continue; float sh=dens(p+kk*.16,a,R,m); float cool=a*2.1+l*.55-(1.-a)*.35,heat=clamp((n-.36)*2.6+.95-cool,0.,1.); vec3 c=mix(vec3(.050,.046,.056)*(1.25-sh*.95),cB,smoothstep(.02,.40,heat)); c=mix(c,cA,smoothstep(.42,.95,heat)); float al=1.-exp(-d*1.5*(1.-a*a*.8)); L+=T*al*c; T*=1.-al; }
  float fl=pow(max(1.-a*5.,0.),2.)*exp(-r2*7.)*3.0,fd=smoothstep(1.,.70,a); o=vec4((L+cA*fl)*fd,(1.-T)*fd); }`;

// ───── 光带 ─────
const RIB_VS = `#version 300 es
precision highp float; layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform mat4 uVP; uniform vec3 uCam; out vec4 c; out float e; out float d;
void main(){ c=aC; e=aP.w; d=length(aP.xyz-uCam); gl_Position=uVP*vec4(aP.xyz,1.); }`;
const RIB_FS = GL_HEAD + `in vec4 c; in float e; in float d; uniform float uTime,uFar; out vec4 o; void main(){ float g=1.-abs(e); float a=pow(g,2.)*.5+pow(g,9.)*1.2; a*=c.a*(1.-smoothstep(uFar*.35,uFar,d)); o=vec4(c.rgb*a,0.); }`;

// ───── 守灯人：剪影 ─────
const SPRITE_VS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec4 uPos; uniform vec3 uSR,uSU; uniform float uAsp; out vec2 q; void main(){ vec2 c=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.); q=c; gl_Position=uVP*vec4(uPos.xyz+(uSR*c.x*uAsp+uSU*c.y)*uPos.w,1.); }`;
const SPRITE_FS = GL_HEAD + `in vec2 q; uniform sampler2D uTex; uniform float uTime,uA,uWind; uniform vec3 uRim,uBody; out vec4 o; void main(){ vec2 u=q*.5+.5; float k=smoothstep(.62,.12,u.y); u.x+=(sin(u.y*11.+uTime*6.)*.010+sin(u.y*23.-uTime*9.)*.005)*k*uWind; vec4 t=texture(uTex,vec2(u.x,1.-u.y)); o=vec4((uBody+uRim*t.r)*t.a*uA,t.a*uA); }`;

// ───── 地球：一片片熄灭、又一片片亮起的灯火 ─────
// uSunD 太阳方向，uMoonD+w 遮住它的黑球；uOff 熄灯前锋，uOn 复明前锋（从 uSeed 出发），单位均为弧度
const GLOBE_FS = GL_HEAD + `in vec2 uv; layout(location=0) out vec4 o; uniform vec3 uCam,uSeed,uSunD,uRight,uUp; uniform vec4 uMoonD; uniform mat4 uInvVP; uniform sampler2D uLand,uCity,uN2; uniform float uOff,uOn,uTime,uSunA,uDay,uLastI;
void main(){ vec4 b=uInvVP*vec4(uv*2.-1.,1.,1.); vec3 rd=normalize(b.xyz/b.w-uCam),ro=uCam; float B=dot(ro,rd),C=dot(ro,ro)-1.,D=B*B-C; vec3 c=vec3(0.);
  vec2 g=vec2(atan(rd.z,rd.x)*90.,asin(rd.y)*100.),i=floor(g),h=h22(i); c+=mix(vec3(.6,.75,1.1),vec3(1.1,.9,.7),h.y)*smoothstep(.10,0.,length(fract(g)-.5-(h-.5)*.6))*step(.84,h21(i+3.))*h.x*1.1;
  // 日面、黑球、日冕
  float as=acos(clamp(dot(rd,uSunD),-1.,1.)),am=acos(clamp(dot(rd,uMoonD.xyz),-1.,1.)),sep=acos(clamp(dot(uSunD,uMoonD.xyz),-1.,1.)); float cov=1.-smoothstep(uMoonD.w*.12,uMoonD.w*1.7,sep); float vis=1.-cov;
  vec3 pl=rd-uMoonD.xyz*dot(rd,uMoonD.xyz); float an=atan(dot(pl,uUp),dot(pl,uRight)),q=am/uMoonD.w; float sm=textureLod(uN2,vec2(an*.95493,log(max(q,1.))*.12-uTime*.002),0.).g*.62+textureLod(uN2,vec2(an*2.8648,log(max(q,1.))*.25+.4),0.).b*.38,st=pow(clamp((sm-.30)*1.9,0.,1.),2.2);
  float sun=smoothstep(uMoonD.w*.93,uMoonD.w*.90,as)*smoothstep(.99,1.01,q); vec3 sc=mix(vec3(1.,.62,.32),vec3(1.,.90,.74),.5); c+=sc*(sun*70.+vis*(exp(-as*26.)*5.+exp(-as*7.)*.55))*uSunA;
  if(q>=1.) c+=cov*uSunA*(vec3(.95,1.03,1.12)*(exp(-(q-1.)*46.)*2.2+pow(q,-7.)*(.25+st*1.6))+vec3(.35,.62,.95)*(pow(q,-3.)*st*.55+pow(q,-1.9)*.05)); else c*=mix(1.,.03,cov);
  float near=sqrt(max(dot(ro,ro)-B*B,0.)),atm=exp(-max(near-1.,0.)*24.)*step(B,0.); vec3 cp=normalize(ro+rd*max(-B,0.)); float dl=dot(cp,uSunD); vec3 ac=mix(vec3(.05,.13,.30),mix(vec3(1.4,.50,.18),vec3(.30,.62,1.3),smoothstep(-.05,.35,dl)),smoothstep(-.42,.10,dl)*vis);
  if(D<0.) c+=ac*atm*(.10+vis*1.5*smoothstep(-.45,.15,dl))*uSunA;
  if(D>0.&&B<0.){ vec3 n=normalize(ro+rd*(-B-sqrt(D))); float lat=asin(n.y),lon=atan(n.x,n.z); vec2 t=vec2(lon/6.2831853+.5,.5-lat/PI); float L=textureLod(uLand,t,0.).r,ci=textureLod(uCity,t,0.).r; float nz=textureLod(uN2,t*vec2(3.,1.5),0.).g,cl=smoothstep(.48,.80,textureLod(uN2,t*vec2(2.,1.)+.3+uTime*.0004,0.).r+(nz-.5)*.5);
    float sd=dot(n,uSunD); vec3 sea=vec3(.0035,.0085,.0190),ld=vec3(.0125,.0165,.0190); float coast=smoothstep(.12,.0,abs(L-.5)-.16); vec3 a=mix(sea,ld,smoothstep(.4,.6,L))+vec3(.010,.022,.034)*coast*.55+vec3(.010,.014,.020)*cl;
    // 晨昏线附近的日光
    float day=smoothstep(-.06,.30,sd)*vis*uDay; vec3 lit=mix(vec3(.020,.055,.13),vec3(.13,.125,.075),smoothstep(.4,.6,L)); lit=mix(lit,vec3(.70),cl*.85); a+=lit*day*mix(vec3(1.7,.72,.30),vec3(1.1),smoothstep(0.,.35,sd))*2.2; vec3 hv=normalize(uSunD-rd); a+=vec3(2.6,1.4,.6)*pow(max(dot(n,hv),0.),70.)*(1.-smoothstep(.4,.6,L))*vis*uDay*smoothstep(-.08,.1,sd);
    // 灯火：按“街区”成片熄灭，熄灭前闪两下
    vec2 cell=floor(t*vec2(520.,260.)); float r0=h21(cell),r1=h21(floor(t*vec2(130.,65.))+9.); float ph=acos(clamp(dot(n,uSunD),-1.,1.))+(r0-.5)*.16+(r1-.5)*.26; float x=uOff-ph; float on=x<0.?1.:x<.05?step(.5,h21(cell+floor(uTime*24.)))*.8:0.; float back=acos(clamp(dot(n,uSeed),-1.,1.))+(r0-.5)*.12+(r1-.5)*.20; float y=uOn-back; if(y>0.&&uOn>.001) on=max(on,y<.05?step(.4,h21(cell+floor(uTime*24.)+3.)):1.+1.6*exp(-(y-.05)*9.)); 
    a+=mix(vec3(2.5,1.20,.38),vec3(2.7,1.75,.85),smoothstep(.25,.8,ci))*ci*on*(1.-day*.85)*(1.-cl*.55)*1.35;
    float hd=acos(clamp(dot(n,uSeed),-1.,1.)); a+=vec3(3.6,2.0,.75)*uLastI*(exp(-hd*hd*5e4)*3.+exp(-hd*110.)*.55); if(uOn>.01) a+=vec3(1.3,.68,.22)*exp(-pow((hd-uOn)/.022,2.))*.20*smoothstep(2.6,.4,uOn);
    float fr=pow(1.-max(dot(n,-rd),0.),3.2); c=a+ac*fr*(.10+vis*1.1*smoothstep(-.35,.2,sd))*uSunA; }
  o=vec4(c,1.); }`;

// ───── 后期 ─────
const DOWN_FS = GL_HEAD + `in vec2 uv; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst; out vec4 o;
vec3 S(vec2 d){ vec3 c=min(textureLod(uTex,uv+d*uPx,0.).rgb,vec3(60.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,3.2,l)/(1.+l*.03); } return c; }
void main(){ vec3 a=S(vec2(0.)),b=S(vec2(-1.))+S(vec2(1.,-1.))+S(vec2(-1.,1.))+S(vec2(1.)),c=S(vec2(-2.,0.))+S(vec2(2.,0.))+S(vec2(0.,-2.))+S(vec2(0.,2.)),d=S(vec2(-2.))+S(vec2(2.,-2.))+S(vec2(-2.,2.))+S(vec2(2.)); o=vec4(a*.125+b*.125+c*.0625+d*.03125,1.); }`;
const UP_FS = GL_HEAD + `in vec2 uv; uniform sampler2D uTex; uniform vec2 uPx; uniform float uK; out vec4 o;
void main(){ vec3 c=textureLod(uTex,uv,0.).rgb*4.; for(int i=0;i<4;i++){ vec2 a=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.); c+=textureLod(uTex,uv+a*uPx,0.).rgb; c+=textureLod(uTex,uv+(i<2?vec2(a.y,0.):vec2(0.,a.y))*uPx,0.).rgb*2.; } o=vec4(c/16.*uK,1.); }`;
const SCALE_FS = GL_HEAD + `in vec2 uv; uniform sampler2D uTex; uniform float uK; out vec4 o; void main(){ o=vec4(textureLod(uTex,uv,0.).rgb*uK,1.); }`;
const SHAFT_FS = GL_HEAD + `in vec2 uv; uniform sampler2D uTex,uDepth; uniform vec2 uC; uniform float uI,uStep,uFirst; out vec4 o;
void main(){ vec3 a=vec3(0.); vec2 d=(uC-uv)*uStep; float s=0.; bool last=uStep>.05; for(int i=0;i<16;i++){ float k=float(i),w=last?pow(.80,k)*step(k,8.5):1.-abs(k-7.5)/8.; vec2 p=uv+d*k; if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.){ vec3 c=min(textureLod(uTex,p,0.).rgb,vec3(6.)); if(uFirst>.5){ float z=textureLod(uDepth,p,0.).r; vec2 eb=min(p,1.-p); c=z>=1.?c*smoothstep(.55,2.0,max(c.r,max(c.g,c.b)))*smoothstep(0.,.16,eb.x)*smoothstep(0.,.10,eb.y):vec3(0.); } a+=c*w; } s+=w; } o=vec4(a/s*uI,1.); }`;
const ACC_FS = GL_HEAD + `in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uTex; uniform float uW; void main(){ o=vec4(min(max(texelFetch(uTex,ivec2(gl_FragCoord.xy),0).rgb,0.),vec3(90.)),1.)*uW; }`;
const POST_FS = GL_HEAD + `in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uTex,uBloom,uShaft,uTitle; uniform float uExp,uVig,uGrain,uCA,uBlur,uFade,uSat,uTime,uAsp,uTi,uBloomK,uGrade,uTear; uniform vec2 uBC; uniform vec3 uFadeC,uTint; uniform vec4 uFl[3];
vec3 aces(vec3 x){ mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(b*x,0.,1.); }
// 变形宽银幕镜头的眩光：横向拉丝、星芒、鬼影
vec3 flare(vec2 p,vec4 f){ vec2 a=vec2(uAsp,1.),d=(p-f.xy)*a; float r=length(d),I=f.z; vec3 c=vec3(0.),W=vec3(1.,.66,.30);
  c+=W*exp(-abs(d.y)*230.)*exp(-abs(d.x)*1.5)*1.1+vec3(.30,.46,.85)*exp(-abs(d.y)*70.)*exp(-abs(d.x)*.95)*.10; float an=atan(d.y,d.x); c+=W*(pow(abs(cos(an*2.+.32)),260.)*.42+pow(abs(cos(an*11.+1.1)),18.)*.05)*exp(-r*7.)*.55; c+=W*(exp(-r*9.)*.55+exp(-r*2.4)*.10);
  float hr=exp(-pow((r-.52)*16.,2.)); c+=vec3(.9,.45,.22)*hr*.030; vec2 ax=(vec2(.5)-f.xy)*a; for(int i=0;i<5;i++){ float k=float(i)*.42+.55; vec2 g=(p-f.xy)*a-ax*k*1.15; float s=.018+.022*h11(float(i)*3.7),q=length(g); c+=mix(vec3(1.,.55,.22),vec3(.25,.60,.75),h11(float(i)*9.1))*(smoothstep(s,s*.86,q)*.030+smoothstep(s*.16,.0,abs(q-s))*.030); } return c*I; }
void main(){ vec2 p=uv; float tt=floor(uTime*24.+.01); if(uTear>.001){ float r=h21(vec2(floor(p.y*150.),tt)); p.x+=(r-.5)*.03*uTear*step(.72,h21(vec2(floor(p.y*22.),tt))); }
  vec2 d=p-uBC; float ca=uCA*.0075; vec3 c;
  if(uBlur>.004){ c=vec3(0.); float j=h21(gl_FragCoord.xy+tt); for(int i=0;i<14;i++){ float k=(float(i)+j)/14.*uBlur*.16; vec2 q=p-d*k; c+=vec3(textureLod(uTex,q-d*ca,0.).r,textureLod(uTex,q,0.).g,textureLod(uTex,q+d*ca,0.).b); } c/=14.; }
  else c=vec3(textureLod(uTex,p-d*ca,0.).r,textureLod(uTex,p,0.).g,textureLod(uTex,p+d*ca,0.).b);
  c+=textureLod(uBloom,p,0.).rgb*uBloomK+textureLod(uShaft,p,0.).rgb; for(int i=0;i<3;i++) if(uFl[i].z>.001) c+=flare(p,uFl[i]);
  float lu=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(lu),c,uSat)*uTint; c=aces(c*uExp*1.18);
  lu=dot(c,vec3(.2126,.7152,.0722)); c*=mix(vec3(1.),mix(vec3(.80,1.02,1.20),vec3(1.035,1.0,.95),smoothstep(.02,.55,lu)),uGrade);
  vec2 e=(uv-.5)*vec2(1.25,1.); c*=1.-uVig*smoothstep(.20,1.05,dot(e,e)*2.1); c=mix(c,uFadeC,uFade); c=pow(max(c,0.),vec3(1./2.2));
  if(uTi>.5){ vec4 t=textureLod(uTitle,vec2(p.x,1.-p.y),0.); c=c*(1.-t.a)+t.rgb; }
  c+=(h21(gl_FragCoord.xy*1.01+tt*1.7)-.5)*uGrain*(1.-.45*dot(c,vec3(.333)))+(h21(gl_FragCoord.xy*.97+tt*3.1+7.)-.5)/255.; o=vec4(clamp(c,0.,1.),1.); }`;
const BLIT_FS = GL_HEAD + `in vec2 uv; uniform sampler2D uTex; out vec4 o; void main(){ o=vec4(textureLod(uTex,uv,0.).rgb,1.); }`;
