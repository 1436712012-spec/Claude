// ───────────────────────── war / shaders：地面战场 ─────────────────────────
// 1 单位 = 1 米，y = 0 是地面。单位车头朝 +z
const W_SKY = `
uniform vec3 uCam,uSun,uSunCol,uSkyZ,uSkyH; uniform float uT,uTime;
vec3 skyB(vec3 d){ float y=max(d.y,0.),sd=max(dot(d,uSun),0.); vec3 c=mix(uSkyH,uSkyZ,1.-exp(-y*4.5)); return c+uSunCol*(pow(sd,5.)*.030+pow(sd,26.)*.085+pow(sd,260.)*.22); }
vec3 fogC(vec3 d){ return skyB(normalize(vec3(d.x,max(d.y,.02)*.6,d.z))); }
uniform vec4 uLP[6],uLC[6]; uniform int uNL; uniform vec4 uWave; uniform vec3 uWaveC;
`;
const W_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM;
layout(location=3) in vec4 iPS; layout(location=4) in vec4 iQ; layout(location=5) in vec4 iS;
uniform vec4 uPose; uniform float uTime; uniform mat4 uVP,uShM;
out vec3 vW,vO,vN,vNo,vSh; out vec4 vM; flat out vec4 vS; flat out vec3 vF; flat out float vSc;
vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void ry(inout vec3 p,float a){ float c=cos(a),s=sin(a); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); }
void rx(inout vec3 p,float a,vec2 h){ float c=cos(a),s=sin(a); vec2 q=p.yz-h; p.yz=vec2(q.x*c-q.y*s,q.x*s+q.y*c)+h; }
void main(){ vec3 p=aP,n=aN,f=vec3(0.,0.,1.); float k=aM.z; vO=aP;
  if(k>1.5&&k<2.5) p.z-=uPose.x*.9;
  if(k>.5&&k<2.5){ ry(p,iS.w); ry(n,iS.w); }
  else if(k>2.5&&k<3.5){ float a=uTime*1.3+iS.z*6.28; ry(p,a); ry(n,a); }
  else if(k>4.5&&k<5.5) p.y+=uPose.y*aM.w;
  else if(k>6.5&&k<11.){ float sd=k<7.5||(k>8.5&&k<9.5)?0.:3.14159,ph=uPose.z+iS.z*6.2832+sd,th=sin(ph)*.46,kn=max(0.,cos(ph))*.75; if(k>8.5){ rx(p,-kn,vec2(4.7,.9)); rx(n,-kn,vec2(0.)); } rx(p,th,vec2(9.2,0.)); rx(n,th,vec2(0.)); }
  vec3 w=rot(iQ,p*iPS.w)+iPS.xyz; vN=rot(iQ,n); vNo=aN; vM=aM; vS=iS; vW=w; vSc=iPS.w; vF=rot(iQ,f); vec4 s=uShM*vec4(w+vN*.05,1.); vSh=s.xyz*.5+.5; gl_Position=uVP*vec4(w,1.); }`;
const W_SH_FS = `#version 300 es
precision highp float; void main(){}`;
const W_LIT = `
uniform sampler2DShadow uShadow; uniform float uShadowOn;
float shadow(vec3 s){ if(uShadowOn<.5||any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.)))) return 1.; float q=0.; vec2 e=1.1/vec2(textureSize(uShadow,0)); q+=texture(uShadow,vec3(s.xy+e*vec2(-.7,-.7),s.z-.0009)); q+=texture(uShadow,vec3(s.xy+e*vec2(.7,-.7),s.z-.0009)); q+=texture(uShadow,vec3(s.xy+e*vec2(-.7,.7),s.z-.0009)); q+=texture(uShadow,vec3(s.xy+e*vec2(.7,.7),s.z-.0009)); return q*.25; }
vec3 gN,gV,gA,gF; float gR,gM,gNV;
vec3 lit(vec3 l,vec3 c){ vec3 h=normalize(l+gV); float nl=max(dot(gN,l),0.); if(nl<=0.) return vec3(0.); float nh=max(dot(gN,h),0.),vh=max(dot(gV,h),0.),a=gR*gR,a2=a*a,dd=nh*nh*(a2-1.)+1.,D=a2/(PI*dd*dd),k=(gR+1.)*(gR+1.)*.125,G=1./((gNV*(1.-k)+k)*(nl*(1.-k)+k)); vec3 F=gF+(1.-gF)*pow(1.-vh,5.); return (gA*(1.-gM)/PI*(1.-F)+min(D*G*.25,16.)*F)*c*nl; }
vec3 lights(vec3 P){ vec3 c=vec3(0.); for(int i=0;i<6;i++){ if(i>=uNL) break; vec3 d=uLP[i].xyz-P; float q=dot(d,d); c+=lit(d/sqrt(q),uLC[i].rgb*uLP[i].w/(uLC[i].w+q)); } return c; }
// 五家的灯色与漆色：0 中立琥珀 1 盟军蓝 2 苏联红 3 厄普西隆紫 4 焚风青
vec3 facL(float k){ return k<.5?vec3(1.,.58,.20):k<1.5?vec3(.22,.52,1.15):k<2.5?vec3(1.15,.17,.06):k<3.5?vec3(.72,.22,1.20):vec3(.10,.98,.68); }
vec3 facP(float k){ return k<.5?vec3(.50,.33,.05):k<1.5?vec3(.030,.13,.52):k<2.5?vec3(.58,.022,.014):k<3.5?vec3(.27,.035,.48):vec3(.012,.36,.27); }
vec3 facB(float k){ return k<.5?vec3(.24,.235,.21):k<1.5?vec3(.235,.26,.30):k<2.5?vec3(.155,.150,.118):k<3.5?vec3(.150,.125,.185):vec3(.19,.235,.215); }
`;
const W_FS = GL_HEAD + W_SKY + GL_LM + W_LIT + `
in vec3 vW,vO,vN,vNo,vSh; in vec4 vM; flat in vec4 vS; flat in vec3 vF; flat in float vSc;
uniform sampler2D uN2,uScr; uniform sampler3D uN3; uniform float uAmb,uSnow,uMud,uClip,uFlat; uniform vec4 uPose; uniform vec3 uGlow;
layout(location=0) out vec4 o;
float panel(vec2 u,out float tone,out float seam){ vec2 g=floor(u),s=vec2(1.); float r=h21(g+.5); if(r<.34)s=vec2(2.,1.);else if(r<.58)s=vec2(1.,2.);else if(r<.7)s=vec2(2.); vec2 f=fract(u)*s,id=g*5.+floor(f); f=fract(f); tone=h21(id+3.7); vec2 e=min(f,1.-f)/s; float d=min(e.x,e.y),w=fwidth(u.x)+fwidth(u.y); seam=smoothstep(.016+w*.6,.004,d)*clamp(1.15-w*2.6,0.,1.); return h21(id+9.1); }
void main(){
  if(uClip>.5&&vW.y<.02) discard;
  int m=int(vM.x+.5); float ao=vM.y,on=vS.y,dist=length(uCam-vW),k=vS.x; vec3 n=normalize(vN),v=normalize(uCam-vW),no=normalize(vNo); if(dot(n,v)<0.&&m!=9) n=-n;
  vec3 an=abs(no); vec2 u=an.y>.6?vO.xz:an.x>.6?vO.zy:vO.xy; vec3 alb=vec3(.3),em=vec3(0.); float ro=.5,me=0.; vec3 gl=facL(k);
  vec4 t1=texture(uN2,u*.11+vS.z*3.),t2=texture(uN2,u*.43+vS.z); float grime=t1.g*.6+t2.b*.4,near=clamp(1.4-dist/(vSc*90.),0.,1.);
  if(m<=2||m==7||m==10){
    float a1,s1,a2,s2; float sc=m==7?.22:.55; panel(u*sc+3.,a1,s1); panel(u*sc*3.1+7.3,a2,s2); float drip=texture(uN2,vec2(u.x*.31+vS.z,u.y*.035)).g;
    if(m==0){ alb=facB(k)*(.80+.34*a1); ro=.46+.16*a2; me=.12; }
    else if(m==1){ alb=vec3(.060,.062,.068)*(.8+.7*a2); ro=.36+.2*a2; me=.80; }
    else if(m==2){ alb=facP(k); ro=.36+.1*a2; me=.05; }
    else if(m==7){ alb=vec3(.20,.195,.185)*(.7+.5*a1); ro=.82; }
    else { alb=vec3(.40,.375,.31)*(.93+.1*a1); ro=.42; s1=s2=0.; drip=.5; }
    if(m!=10){ alb*=.60+.75*drip; float chip=smoothstep(.585,.66,grime+(1.-ao)*.02)*near; if(m!=7) { alb=mix(alb,vec3(.20,.195,.19),chip*.7); me=mix(me,.85,chip*.8); ro=mix(ro,.34,chip); } alb*=1.-s1*.55-s2*.22*near; ro=min(1.,ro+s1*.25); }
    if(uMud>0.){ float md=smoothstep(1.7,.1,vO.y+(t1.r-.5)*1.6)*uMud; alb=mix(alb,vec3(.085,.068,.050)*(.6+.8*t2.g),md); ro=mix(ro,.88,md); me*=1.-md; }
    if(uSnow>0.){ float sn=smoothstep(.62,.86,n.y+(t2.g-.5)*.8+(t1.g-.5)*.6)*uSnow*(.4+.6*ao); alb=mix(alb,vec3(.62,.66,.72),sn); ro=mix(ro,.75,sn); me*=1.-sn; }
  }
  else if(m==3){ if(vS.w>5.) gl=mix(gl,vec3(.42,.85,2.1),clamp((on-.6)*1.4,0.,1.)); em=gl*on*(6.+3.*sin(uTime*31.+vS.z*40.)); alb=vec3(.1); }
  else if(m==4){ float fc=max(dot(v,vF),0.); em=vec3(1.,.88,.66)*on*(.30+46.*pow(fc,14.)); alb=vec3(.4); ro=.1; }
  else if(m==5){ em=vec3(5.,.30,.10)*on; alb=vec3(.2,.02,.02); }
  else if(m==6){ vec2 g=floor(u*vec2(1.4,1.1)); float h=h21(g+vS.z*31.); vec2 wf=fract(u*vec2(1.4,1.1)); float mu=smoothstep(.0,.10,wf.x)*smoothstep(1.,.90,wf.x); em=mix(vec3(1.,.46,.15),vec3(1.,.72,.42),fract(h*7.))*step(.66,h)*(.35+.65*fract(h*13.))*mu*on*1.35; alb=vec3(.02); ro=.1; }
  else if(m==8){ float s=vM.w+uPose.w,l=fract(s*4.5); alb=vec3(.055,.052,.050)*(.6+.9*t2.g); alb=mix(alb,vec3(.10,.078,.056),uMud*.65*smoothstep(.35,.6,t2.r)); alb*=.45+.55*smoothstep(.02,.16,abs(l-.5)); ro=.55; me=.55; }
  else if(m==9){ float f=pow(1.-abs(dot(n,v)),2.); em=gl*on*(.9+4.*f+2.5*pow(max(dot(reflect(-v,n),vec3(0.,1.,0.)),0.),6.)); alb=vec3(.05); ro=.04; }
  else if(m==11){ vec2 q=vec2(vO.x/.330+.5,.5-(vO.y-.245)/.248); vec3 c; if(vS.z<.001) c=texture(uScr,q).rgb; else { vec2 b=vec2(h11(vS.z*91.),h11(vS.z*47.))*.5; c=texture(uScr,b+q*.5).rgb; float r=h11(vS.z*17.); c=r<.10?c.brg:r<.22?c.gbr:r<.34?c.rbg:c; c*=.7+.6*h11(vS.z*61.); } em=pow(c,vec3(2.2))*on*(vS.z<.001?2.4:4.6); em*=.88+.12*sin(vO.y*2600.)*step(dist,1.4); alb=vec3(.01); ro=.08; }
  else if(m==12){ alb=vec3(.022,.022,.024)*(.7+.6*t2.g); ro=.62; }
  else if(m==13){ em=vec3(11.,4.4,1.1)*on; alb=vec3(.02); }
  else if(m==14){ alb=vec3(.66,.64,.60)*(.8+.3*t1.g); ro=.40; me=.1; alb*=.55+.45*smoothstep(.0,.05,abs(fract(vO.y*.24)-.5)); }
  float sh=shadow(vSh); gN=n; gV=v; gA=alb; gR=ro; gM=me; gNV=max(dot(n,v),.02); gF=mix(vec3(.04),alb,me);
  vec3 col=lit(uSun,uSunCol*sh); vec4 L=lm(vW.xz); float up=n.y*.5+.5;
  vec3 A=mix(uSkyH*.30+L.rgb*.30*exp(-max(vW.y-3.,0.)*.08),mix(uSkyH,uSkyZ,.6)*1.1,up); col+=A*alb*(1.-me*.75)*ao*uAmb;
  col+=L.rgb*(alb*(1.-me*.6)+gF*.4)*(.25+.75*max(1.-abs(n.y),0.))*exp(-max(vW.y-2.,0.)*.10)*.8*ao;
  vec3 r=reflect(-v,n),Fr=gF+(max(vec3(1.-ro),gF)-gF)*pow(1.-gNV,5.); vec3 env=mix(uSkyH*.16+L.rgb*.35,skyB(normalize(vec3(r.x,max(r.y,.02),r.z))),smoothstep(-.12-ro*.3,.12+ro*.3,r.y)); col+=env*Fr*ao*(.5+.5*sh)*uAmb;
  col+=lights(vW)*(.35+.65*ao);
  if(uWave.w>0.){ float d=length(vW.xz-uWave.xy)-uWave.z; float g=exp(-d*d/(uWave.w*uWave.w)); col+=uWaveC*g*(.25+pow(1.-abs(dot(n,v)),2.)*3.); if(d<0.) col+=uWaveC*exp(d*.05)*pow(1.-abs(dot(n,v)),3.)*.5; }
  col=mix(col,alb*(.55+.75*max(dot(n,normalize(vec3(-.45,.8,-.35))),0.))*mix(.55,1.,sh)*1.25,uFlat);
  o=vec4(col+em+uGlow*pow(1.-gNV,3.),1.); }`;

// ───── 地面：泥、雪、积水。积水处用镜像渲染的画面做反射 ─────
const G_VS = `#version 300 es
precision highp float; uniform mat4 uVP,uShM; uniform vec3 uCam; out vec3 vW,vSh; void main(){ vec2 k=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.); vec3 p=vec3(uCam.x+k.x*9000.,0.,uCam.z+k.y*9000.); vW=p; vec4 s=uShM*vec4(p+vec3(0.,.03,0.),1.); vSh=s.xyz*.5+.5; gl_Position=uVP*vec4(p,1.); }`;
const G_FS = GL_HEAD + W_SKY + GL_LM + W_LIT + `
in vec3 vW,vSh; uniform sampler2D uN2,uRefl; uniform vec2 uRes; uniform float uAmb,uSnow,uWet,uRut,uFlat,uSelA; uniform vec4 uSel; uniform vec3 uGA,uGB; uniform vec4 uGrid; layout(location=0) out vec4 o;
void main(){ vec3 P=vW,d=uCam-P; float dist=length(d); vec3 v=d/dist; vec2 p=P.xz; vec4 a=texture(uN2,p*.0042),b=texture(uN2,p*.031+.3),c=texture(uN2,p*.19+.7),e=texture(uN2,p*.83);
  float h=a.g*.4+b.g*.35+c.g*.25; vec2 g=(b.gb-.5)*.55+(c.gb-.5)*.62+(e.gb-.5)*.40;
  float ru=0.; if(uRut>0.){ float w=p.x+(b.g-.5)*5.+sin(p.y*.013)*9.; float q=abs(fract(w/7.4)-.5)*7.4,tr=smoothstep(.62,.34,abs(q-1.65))*clamp(1.35-dist/170.,0.,1.); float cl=.5+.5*sin(p.y*17.+(c.g-.5)*5.); cl=mix(.5,cl,clamp(1.6-fwidth(p.y)*9.,0.,1.)); ru=tr*uRut*smoothstep(.36,.56,b.b+a.g*.2); g.y+=(cl-.5)*1.1*ru*clamp(1.-dist/160.,0.,1.); }
  float pu=smoothstep(.52-.20*uWet,.44-.20*uWet,h+ru*.03)*step(.001,uWet); float sn=uSnow*smoothstep(.40,.56,h+(b.r-.5)*.3)*(1.-ru*.85);
  vec3 alb=mix(uGA,uGB,smoothstep(.35,.65,b.g*.6+c.b*.4))*(.55+.9*c.g); alb=mix(alb,alb*.42,ru); alb=mix(alb,vec3(.66,.70,.77)*(.82+.3*c.g),sn); float ro=mix(mix(.86,.55,uWet),.72,sn); alb=mix(alb,alb*.28,pu); ro=mix(ro,.05,pu); g*=mix(1.,.05,pu)*mix(1.,.5,sn);
  float fd=1./(1.+dist*.012); vec3 n=normalize(vec3(g.x*fd,1.,g.y*fd)); float sh=shadow(vSh);
  gN=n; gV=v; gA=alb; gR=max(ro,.09); gM=0.; gNV=max(dot(n,v),.02); gF=vec3(mix(.035,.05,pu));
  vec4 L=lm(p); vec3 col=lit(uSun,uSunCol*sh)+alb*(mix(uSkyH,uSkyZ,.5)*uAmb+L.rgb*1.05)+lights(P);
  float wet=max(uWet*.45*(1.-sn),pu); if(wet>.01){ vec3 r=reflect(-v,n); r.y=abs(r.y); vec2 s=gl_FragCoord.xy/uRes+n.xz*vec2(.9,1.6)*mix(.16,.05,pu); float bl=ro*3.2; vec4 q=textureLod(uRefl,s,bl); vec3 en=skyB(normalize(r))*(.4+.6*sh)*(1.-q.a)+q.rgb; float F=gF.x+(max(1.-ro,gF.x)-gF.x)*pow(1.-gNV,5.); col+=en*F*wet*mix(1.,1.7,pu)+q.rgb*.05*wet; }
  if(uWave.w>0.){ float r=length(p-uWave.xy),q=r-uWave.z; col+=uWaveC*(exp(-min(q*q/(uWave.w*uWave.w),60.))*(.7+1.2*c.g)+step(q,0.)*exp(min(q,0.)*.018)*(.05+.35*smoothstep(.10,.0,abs(fract(r*.055-uTime*1.4)-.5)))*.5); }
  col=mix(col,alb*mix(.62,1.05,sh)*1.35,uFlat);
  if(uGrid.w>0.){ vec2 q=abs(fract(p/uGrid.x+.5)-.5)*uGrid.x,w=fwidth(p)*1.1+.02; float l=max(smoothstep(w.x,0.,q.x),smoothstep(w.y,0.,q.y)); col+=vec3(.15,1.3,.35)*l*uGrid.w*smoothstep(uGrid.z,uGrid.z*.6,length(p-vec2(0.,uGrid.y))); }
  if(uSelA>0.){ vec2 lo=min(uSel.xy,uSel.zw),hi=max(uSel.xy,uSel.zw),q=max(lo-p,p-hi); float D=max(q.x,q.y),w=min(max(fwidth(p.x),fwidth(p.y))*1.5+.10,1.6); float l=smoothstep(w,w*.35,abs(D))+.10*exp(-abs(D)/(w*3.)); col+=vec3(.22,3.4,.62)*l*uSelA*exp(-dist/900.); if(D<0.) col+=vec3(.004,.034,.010)*uSelA; }
  o=vec4(col,1.); }`;

// ───── 合成：风暴天空、贴地雾、探照灯光柱 ─────
const W_COMPOSE = GL_HEAD + W_SKY + GL_BEAM + GL_LM + `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uSceneT,uDepth,uN2; uniform sampler3D uN3; uniform mat4 uInvVP; uniform vec4 uFog,uBolt,uVort,uDisc; uniform vec3 uDrift,uUnder,uBoltC; uniform float uCov,uStars;
vec4 beamAir(vec4 bA,vec4 bB,vec4 bC,vec3 ro,vec3 rd,float tm){ vec3 A=bA.xyz,D=bB.xyz,w=ro-A; float b=dot(rd,D),d=dot(rd,w),e=dot(D,w),den=max(1.-b*b,1e-3),t=(b*e-d)/den,s=(e-b*d)/den; if(s<0.){ s=0.; t=-d; } if(t<0.){ t=0.; s=max(e,0.); }
  vec3 P=ro+rd*t; float W=bA.w+s*bB.w,dl=length(P-A-D*s),x=dl/W; if(x>3.) return vec4(0.); float sn=sqrt(den),ch=W/max(sn,.05),I=(exp(-x*x*1.7)*.78+exp(-x*x*9.)*.55)*smoothstep(3.,2.,x)*bA.w/W/max(sn,.12)*exp(-s/bC.w)*smoothstep(-ch,ch,tm-t);
  float m1=max(-b,1e-3),ph=.22+1.7*m1*m1*m1*m1*m1,nz=textureLod(uN3,P*.02+vec3(uT*.02,-uT*.01,0.),0.).r*.7+textureLod(uN3,P*.07,0.).g*.5; return vec4(bC.rgb*I*ph*(.30+1.2*nz*nz),t); }
vec3 clouds(vec3 ro,vec3 rd,vec3 bg){ if(rd.y<.006) return bg; const float H=900.; float t=(H-ro.y)/rd.y; vec2 p=ro.xz+rd.xz*t; vec2 w=p; float eye=0.;
  if(uVort.w>0.){ vec2 c=p-uVort.xy; float r=length(c),an=uVort.w*(1.6*exp(-r/uVort.z)+.5*uVort.z/(r+uVort.z))*2.2; float C=cos(an),S=sin(an); w=mat2(C,S,-S,C)*c+uVort.xy; eye=exp(-r*r/(uVort.z*uVort.z*.05))*uVort.w; } w+=uDrift.xy;
  float n=textureLod(uN2,w*.00021,0.).r*.52+textureLod(uN2,w.yx*.00083+.3,0.).r*.30+textureLod(uN2,w*.0036,1.).g*.18; vec2 sd=uSun.xz/max(uSun.y,.18)*130.; float m=textureLod(uN2,(w+sd)*.00021,0.).r*.52+textureLod(uN2,(w+sd).yx*.00083+.3,0.).r*.30+.09;
  float dn=smoothstep(1.-uCov,1.35-uCov,n)*(1.-eye),li=clamp(.42+(n-m)*3.2,0.,1.),fw=pow(max(dot(rd,uSun),0.),4.); vec3 c=mix(uSkyZ*.42+uSkyH*.06,uSkyH*.75+uSunCol*(.030+.12*fw),li*li)*(1.15-.5*dn)+uUnder*(.25+.75*(1.-li));
  if(uBolt.w>0.){ vec2 f=p-uBolt.xy; c+=uBoltC*uBolt.w*exp(-dot(f,f)/(uBolt.z*uBolt.z))*(.35+1.3*li); } if(uVort.w>0.) c+=uBoltC*eye*.5;
  return mix(bg,c,dn*exp(-t/16000.)); }
void main(){ ivec2 px=ivec2(gl_FragCoord.xy); vec4 s=texelFetch(uSceneT,px,0); float z=texelFetch(uDepth,px,0).r; vec4 a=uInvVP*vec4(uv*2.-1.,z>=1.?1.:z*2.-1.,1.); vec3 P=a.xyz/a.w,rd=normalize(P-uCam); bool sky=z>=1.; float t=sky?6000.:length(P-uCam); vec3 c=s.rgb;
  if(sky){ c=skyB(rd); if(uStars>0.&&rd.y>.02){ vec2 g=vec2(atan(rd.z,rd.x)*90.,asin(rd.y)*100.),i=floor(g); float r=length(fract(g)-.5-(h22(i)-.5)*.6); c+=vec3(.7,.85,1.2)*smoothstep(.10,0.,r)*step(.86,h21(i+3.))*uStars; } if(uDisc.w>0.){ float q=acos(clamp(dot(rd,uSun),-1.,1.))/uDisc.w; c+=uDisc.rgb*smoothstep(1.04,.96,q)+uDisc.rgb*.05*exp(-max(q-1.,0.)*1.6); } c=clouds(uCam,rd,c); }
  float yv=abs(rd.y)<1e-3?1e-3:rd.y,od=uFog.x*uFog.y*(exp(-max(uCam.y,0.)/uFog.y)-exp(-max(uCam.y+yv*t,0.)/uFog.y))/yv; vec3 M=uCam+rd*min(t,90.)*.6; float nz=mix(1.,textureLod(uN3,M*.012+vec3(uT*.03,0.,uT*.02),0.).r*1.1+textureLod(uN3,M*.04+uT*.02,0.).g*.9,uFog.z); float f=1.-exp(-max(od,0.)*nz); f=min(f,uFog.w);
  vec3 fc=fogC(rd); if(!sky) fc+=lm(P.xz).rgb*.10; c=mix(c,fc,f);
  for(int i=0;i<4;i++){ if(i>=uNB) break; c+=beamAir(uBA[i],uBB[i],uBC[i],uCam,rd,t).rgb; } o=vec4(max(c,0.),1.); }`;

// ───── 烟与尘：软粒子，受光、会被背后的火光点亮 ─────
const P_VS = `#version 300 es
precision highp float; layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; uniform mat4 uVP; uniform vec3 uCam,uRight,uUp; out vec2 q; flat out vec4 b,c; out vec3 vW;
void main(){ vec2 k=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1)*2.-1.); q=k; b=iB; c=iC; vec3 p=iA.xyz+(uRight*k.x+uUp*k.y)*iA.w; vW=p; gl_Position=uVP*vec4(p,1.); }`;
const P_FS = GL_HEAD + W_SKY + GL_LM + `
in vec2 q; flat in vec4 b,c; in vec3 vW; uniform sampler2D uDepth; uniform sampler3D uN3; uniform mat4 uInvVP; uniform vec3 uRight,uUp; uniform vec2 uRes; uniform float uAmb; out vec4 o;
void main(){ float r=length(q); if(r>1.) discard; vec2 uv=gl_FragCoord.xy/uRes; float z=textureLod(uDepth,uv,0.).r; vec4 a=uInvVP*vec4(uv*2.-1.,z*2.-1.,1.); float sd=length(a.xyz/a.w-uCam),d=length(vW-uCam); float soft=clamp((sd-d)/(b.w*.45),0.,1.)*clamp((d-1.)/(b.w*.6),0.,1.)*smoothstep(-.1,b.w*.12,vW.y); if(soft<=0.) discard;
  vec3 s=vec3(q*.42,b.y*7.3)+vec3(b.y*3.1,b.y*1.7-b.x*.22,b.x*.10); float n=textureLod(uN3,s,0.).r*.62+textureLod(uN3,s*2.7+.3,0.).r*.38; float n2=textureLod(uN3,s+vec3(-.05,.07,.02),0.).r*.62+.19; float e=smoothstep(1.02,.10,r+(n-.42)*-1.25+.02); float al=e*soft*b.z; if(al<.003) discard;
  vec3 nr=normalize(uRight*q.x+uUp*q.y-normalize(vW-uCam)*.55*sqrt(max(1.-r*r,0.))); float bk=pow(max(dot(normalize(vW-uCam),uSun),0.),6.); float li=clamp(dot(nr,uSun)*.5+.5+(n-n2)*2.2,0.,1.); vec3 col=c.rgb*(mix(uSkyH,uSkyZ,.5)*uAmb*1.1+uSunCol*(li*.10+bk*(1.-al)*.24)+lm(vW.xz).rgb*.55*exp(-max(vW.y,0.)*.06));
  for(int i=0;i<6;i++){ if(i>=uNL) break; vec3 l=uLP[i].xyz-vW; float w=dot(l,l); col+=c.rgb*uLC[i].rgb*uLP[i].w/(uLC[i].w+w)*(.10+.12*max(dot(nr,l/sqrt(w)),0.)); }
  col+=c.a*vec3(5.,1.5,.28)*smoothstep(.45,.85,n)*(1.-r); o=vec4(col*al,al); }`;

// ───── 后期：在原有调色之上，加像素化、显像管与画幅遮幅 ─────
const W_POST = POST_FS.replace('uniform sampler2D uTex,', 'uniform float uPix,uPixK,uPixE,uCrt,uMask,uUiK; uniform sampler2D uUI; uniform sampler2D uTex,').replace('if(uTi>.5)', `
  if(uPixK>0.){ vec2 R=vec2(textureSize(uTex,0)),B=floor(gl_FragCoord.xy/uPix); vec3 q=vec3(0.); for(int y=0;y<3;y++) for(int x=0;x<3;x++) q+=min(textureLod(uTex,(B+(vec2(float(x),float(y))+.5)/3.)*uPix/R,0.).rgb,vec3(6.)); q/=9.; q=aces(q*uPixE); q=pow(max(q,0.),vec3(1./2.2)); float l=dot(q,vec3(.3,.59,.11)); q=max(mix(vec3(l),q,1.38),0.);
    ivec2 bi=ivec2(mod(B,4.)); int bt=(bi.x^bi.y)*2+bi.y; float th=(float(((bt&1)<<2)|((bt&2)>>0)|((bt&4)>>2))+float(bi.x&bi.y)*.5)/8.; float lv=mix(26.,9.,smoothstep(1.5,5.,uPix)); q=floor(q*lv+th)/lv; if(uUiK>0.){ ivec2 us=textureSize(uUI,0); vec4 u=texelFetch(uUI,clamp(ivec2(int(B.x),us.y-1-int(B.y)),ivec2(0),us-1),0); q=mix(q,u.rgb,u.a*uUiK); } c=mix(c,q,uPixK); }
  if(uCrt>0.){ float ln=.5+.5*cos(gl_FragCoord.y/float(textureSize(uTex,0).y)*402.*6.2831853); c*=mix(1.,.80+.32*ln,uCrt); vec2 m=abs(p-.5)*vec2(2.*.5/max(uMask,.01),2.); c*=mix(1.,1.-.55*pow(max(m.x,m.y),6.),uCrt); }
  { float mx=smoothstep(uMask,uMask-.0012,abs(p.x-.5)); c*=mx; }
  if(uTi>.5)`);

// ───── 火球：在原有体积火球上压低过曝、让贴地处柔化进尘土 ─────
const W_BOOM_VS = BOOM_VS.replace('out vec2 q;', 'out vec2 q; out float vY; flat out float vR;').replace('gl_Position=', 'vY=p.y; vR=iA.w; gl_Position=');
const W_BOOM_FS = BOOM_FS.replace('in vec2 q;', 'in vec2 q; in float vY; flat in float vR;').replace('vec3(6.4,2.55,.62)', 'vec3(2.9,.98,.19)').replace('*exp(-r2*7.)*3.0', '*exp(-r2*7.)*1.7').replace('vec3(1.25,.17,.014)', 'vec3(.80,.105,.010)').replace('o=vec4((L+cA*fl)*fd,(1.-T)*fd);', 'fd*=smoothstep(-.05*vR,.42*vR,vY); o=vec4((L+cA*fl)*fd,(1.-T)*fd);');
