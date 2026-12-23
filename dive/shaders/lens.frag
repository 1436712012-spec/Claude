#version 430
// One opening of the shutter, a small part of it: smear along the way things moved, and spread what is out of focus.
in vec2 vUV; uniform sampler2D uC,uA; uniform float uSmear,uAp,uFocus,uSeed,uAsp; uniform int uN; out vec4 oC;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec4 a=texture(uA,vUV); vec2 v=a.zw*uSmear; float coc=min(uAp*abs(1./max(a.x,1e-3)-1./uFocus),.030); vec3 s=vec3(0.); float w=0.; float j=hash(gl_FragCoord.xy+uSeed*17.),r0=6.2832*hash(gl_FragCoord.yx+uSeed*31.+7.); float reach=max(coc,.0008);
  // look a little wider than this point needs, in case something nearer spills over it
  float big=coc; for(int i=0;i<5;i++){ float t=r0+1.2566*float(i); vec4 b=texture(uA,vUV+.014*vec2(cos(t),sin(t)*uAsp)); if(b.x<a.x*.96) big=max(big,min(uAp*abs(1./max(b.x,1e-3)-1./uFocus),.030)); } reach=big;
  for(int i=0;i<uN;i++){ float f=(float(i)+j)/float(uN); float rr=sqrt(f)*reach,t=r0+2.39996*float(i); float m=fract(f*7.31+j)-.5; vec2 o=vec2(cos(t),sin(t)*uAsp)*rr; vec2 u=clamp(vUV+o+v*m,vec2(.0005),vec2(.9995)); vec4 b=texture(uA,u); float cb=min(uAp*abs(1./max(b.x,1e-3)-1./uFocus),.030); float k=(b.x<a.x*.97)?smoothstep(rr*.8,rr*1.05,cb+.0006):smoothstep(rr*.8,rr*1.05,max(coc,.0006)); k=max(k,i==0?1.:0.); vec3 c=texture(uC,u).rgb; k*=1.+.0*dot(c,vec3(.33)); s+=c*k; w+=k; } oC=vec4(s/w,1.); }
