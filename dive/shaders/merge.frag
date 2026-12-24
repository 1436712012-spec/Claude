#version 430
// Two photographs of one room agree on what is there; then the room's air is added, and the next room is put into the way in.
in vec2 vUV; uniform sampler2D uC0,uA0,uC1,uA1,uInC,uInA; uniform float uMix,uIn,uInScale,uNear,uTime,uAirK; uniform mat4x3 uV; uniform vec2 uLens,uJit; uniform vec4 uFog; uniform int uSkin,uNs; uniform vec3 uSo[8],uSu[8],uSv[8],uSd[8]; uniform vec4 uSc[8]; uniform vec4 uMist; uniform vec3 uHoleC;
uniform vec4 uHole; // centre on the picture, half size
layout(location=0) out vec4 oC; layout(location=1) out vec4 oA;
float h3(vec3 p){ p=fract(p*.3183099+vec3(.71,.113,.419)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1)),f.x),f.y),f.z); }
float ss(float a,float b,float x){ x=clamp((x-a)/(b-a),0.,1.); return x*x*(3.-2.*x); }
vec3 skin(vec2 q,vec3 c){ // what the way in is made of, before one is through it
  if(uSkin==1){ float l=.80+.20*sin(q.y*480.); vec3 m=.75+.25*cos(6.2832*(q.x*200.+vec3(0,.33,.67))); float r=.9+.1*sin(q.y*9.-uTime*7.); return c*l*m*r*1.55+vec3(.02,.03,.035)*(.5+h3(vec3(floor(q*180.),floor(uTime*24.)))); }
  if(uSkin==2){ float r=length(q); return c*(1.-.55*ss(.72,1.,r))+vec3(.5,.62,.7)*pow(ss(.80,1.,r),3.)*.5+vec3(1.)*exp(-dot((q-vec2(-.42,.5))*vec2(4.,7.),(q-vec2(-.42,.5))*vec2(4.,7.)))*.35; }   // glass
  if(uSkin==3){ return c*(.86+.14*ss(1.,.7,max(abs(q.x),abs(q.y)))); }
  return c; }
void main(){
  vec4 c0=texture(uC0,vUV),a0=texture(uA0,vUV),c1=texture(uC1,vUV),a1=texture(uA1,vUV); float w0=(1.-uMix)*a0.y+1e-6,w1=uMix*a1.y; if(a0.x<=0.) w0=0.; if(a1.x<=0.) w1=0.;
  if(w0>0.&&w1>0.&&min(a0.y,a1.y)>.01){ float r=a0.x/a1.x; if(r>1.05) w0*=mix(1.,.01,ss(1.05,1.12,r)); else if(r<.952) w1*=mix(1.,.01,ss(1.05,1.12,1./r)); }
  float s=max(w0+w1,1e-9); vec4 c=(c0*w0+c1*w1)/s; vec4 a=(w0>w1)?a0:a1; a.zw=(a0.zw*w0+a1.zw*w1)/s; float D=(a0.x*w0+a1.x*w1)/s; if(w0+w1<=0.){ c=vec4(uFog.rgb*.2,0.); D=50.; a=vec4(50.,1.,0.,0.); }
  vec2 n=vUV*2.-1.-uJit; vec3 rd=mat3(uV[0],uV[1],uV[2])*vec3(n*uLens,-1.); float len=length(rd); float id=0.;
  if(uIn>0.&&c.a>.002){ vec4 ic=texture(uInC,vUV),ia=texture(uInA,vUV); vec2 q=(n-uHole.xy)/uHole.zw; vec3 k=mix(ic.rgb,skin(q,ic.rgb),1.-uNear); c.rgb=mix(c.rgb,k,c.a); if(c.a>.5){ D=ia.x*uInScale; a.zw=ia.zw; id=1.; } }
  float dh=(id>.5)?min(D,uHole.w>0.?D:D):D; float dist=min(D,300.)*len; vec3 ro=uV[3]; vec3 R=rd/len; float air=0.; vec3 add=vec3(0.);
  float own=(id>.5)?uAirK:1.; float dl=(id>.5)?uHoleC.x*len:dist; dl=min(dl,dist);
  float f=1.-exp(-uFog.w*dl); if(D>1500.&&id<.5) f*=.08; if(uMist.w>0.){ float zz=ro.z+R.z*dl*.5; float m=exp(-max(zz-uMist.x,0.)/uMist.y); f=max(f,1.-exp(-uMist.w*dl*m*(.6+.8*n3((ro+R*dl*.6)*uMist.z+vec3(uTime*.12,0.,0.))))); } c.rgb=mix(c.rgb,uFog.rgb,f*own);
  for(int i=0;i<uNs;i++){ mat3 M=inverse(mat3(uSu[i],uSv[i],uSd[i])); vec3 p=M*(ro-uSo[i]),q=M*R; vec3 iq=1./(q+vec3(1e-7)); vec3 t0=(vec3(-1.25,-1.25,0.)-p)*iq,t1=(vec3(1.25,1.25,1e3)-p)*iq; vec3 lo=min(t0,t1),hi=max(t0,t1); float ta=max(max(lo.x,lo.y),max(lo.z,0.)),tb=min(min(hi.x,hi.y),min(hi.z,dl)); if(tb<=ta) continue; float S=0.; const int K=7; float jj=h3(vec3(gl_FragCoord.xy,float(i))); for(int j=0;j<K;j++){ float t=mix(ta,tb,(float(j)+jj)/float(K)); vec3 z=p+q*t; vec3 w=ro+R*t; S+=ss(1.22,.85,abs(z.x))*ss(1.22,.85,abs(z.y))*exp(-z.z*.10)*(.35+1.3*n3(w*1.3+vec3(uTime*.10,uTime*.05,-uTime*.06))*n3(w*3.1-vec3(0.,uTime*.13,0.))*1.6); } add+=uSc[i].rgb*uSc[i].w*S*(tb-ta)/float(K); }
  c.rgb+=add*own; oC=vec4(c.rgb,id); oA=vec4(D,1.,a.zw); }
