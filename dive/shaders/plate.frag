#version 430
in vec2 vUV; in vec3 vW; in vec4 vA, vB; in float vD;
uniform sampler2D uTex, uId; uniform float uReal, uTime, uGain, uBack; uniform vec2 uSize; uniform vec4 uLive;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oA;
float h3(vec3 p){ p=fract(p*.3183099+vec3(.71,.113,.419)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1)),f.x),f.y),f.z); }
void main(){
  if(vD<=0.) discard; gl_FragDepth=clamp((log2(vD*(1.+uBack))+9.)/23.,0.,1.);          // a sky is as well ordered as a table
  float id=floor(texture(uId,vUV).r*255.+.5); vec2 uv=vUV; float g=uGain;
  if(id==20.){ vec3 p=vec3(vW.xy*uLive.x,uTime*.9); vec2 e=vec2(n3(p)+.5*n3(p*2.1+3.)-.75,n3(p+vec3(17.,5.,2.))+.5*n3(p*2.3+9.)-.75); uv+=e*uLive.y/(1.+vD*.12); g*=1.+.10*(n3(vec3(vW.xy*uLive.x*3.,uTime*1.7))-.5); }   // water keeps moving
  else if(id==21.){ float s=n3(vec3(vW.xz*.9,uTime*.45)); uv+=vec2(s-.5,.0)*uLive.z/max(vD,.5); }                                                  // cloth and leaves breathe
  else if(id==22.) g*=.86+.28*n3(vec3(vW.xy*3.,uTime*5.));                                                                                           // flames
  vec4 t=texture(uTex,uv); vec2 b=min(vUV,1.-vUV); float f=smoothstep(.0,.03,min(b.x,b.y)); oC=vec4(t.rgb*g,t.a); vec2 a0=vA.xy/vA.w,b0=vB.xy/max(vB.w,1e-4); oA=vec4(vD,max(f,1e-3)*uReal,clamp((b0-a0)*.5,-2.,2.)); }
