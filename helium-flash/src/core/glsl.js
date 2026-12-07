// Shared GLSL: uniforms, noise, iron thermal palette, a single lighting model.
export const COMMON = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunInt;
uniform vec3 uAmbSky; uniform vec3 uAmbGround;
uniform vec3 uFogColor; uniform float uFogDensity;
uniform float uThermal; uniform float uHeatClock; uniform float uFrostAll;
uniform vec3 uKeyPos; uniform vec3 uKeyColor;
uniform float uAtmos; uniform float uMelt; uniform float uShadow; uniform float uWarm;

float hash11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float hash21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 hash22(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float hash31(vec3 p3){ p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
float fbm3(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*vnoise(p); p=p*2.07+vec2(5.1,1.3); a*=.5; } return s; }

vec3 iron(float h){ h=clamp(h,0.,1.);
  vec3 c=mix(vec3(0.0,0.0,0.05),vec3(0.16,0.0,0.42),smoothstep(0.,.25,h));
  c=mix(c,vec3(0.82,0.06,0.36),smoothstep(.22,.5,h));
  c=mix(c,vec3(1.0,0.48,0.0),smoothstep(.45,.75,h));
  c=mix(c,vec3(1.0,0.95,0.62),smoothstep(.76,1.,h));
  return c; }

vec3 envColor(vec3 R){
  float up = smoothstep(-0.15, 0.6, R.y);
  vec3 night = mix(uAmbGround*0.6, uAmbSky*1.4, up);
  vec3 day = mix(vec3(.30,.34,.38), mix(vec3(.62,.74,.9), vec3(.16,.34,.72), smoothstep(0.,.8,R.y)), up);
  vec3 c = mix(night, day*uSunInt*0.22, uAtmos);
  c += uSunColor*uSunInt*pow(max(dot(R,uSunDir),0.),220.)*6.;
  return c;
}

vec3 shade(vec3 alb, vec3 N, vec3 P, vec3 V, float rough, float spec){
  float ndl = max(dot(N,uSunDir),0.);
  vec3 c = alb*(uSunColor*uSunInt*ndl + mix(uAmbGround,uAmbSky,N.y*.5+.5));
  vec3 L = uKeyPos-P; float d=length(L); L/=max(d,1e-3);
  c += alb*uKeyColor*max(dot(N,L)*.8+.2,0.)/(1.+d*d*.004);
  float rim = pow(1.-max(dot(N,V),0.),3.);
  c += rim*(uSunColor*uSunInt*.25*(0.5+0.5*max(dot(-V,uSunDir),0.)) + uAmbSky*.5);
  vec3 H = normalize(uSunDir+V);
  c += spec*pow(max(dot(N,H),0.), mix(8.,160.,1.-rough))*uSunColor*uSunInt*ndl*2.;
  return c;
}
vec3 fogit(vec3 c, float d){ return mix(c,uFogColor,1.-exp(-d*uFogDensity)); }
vec3 finalize(vec3 c, float heat, float d){
  vec3 th = iron(heat)*1.15;
  th = mix(th, iron(0.03), (1.-exp(-d*0.0025))*0.6);
  return mix(fogit(c,d), th, uThermal);
}
`;
