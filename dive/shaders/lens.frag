#version 430
// One opening of the shutter, a small part of it: smear along the way things moved, and spread what is out of focus.
in vec2 vUV; uniform sampler2D uC,uA; uniform float uSmear,uAp,uFocus,uSeed,uAsp; uniform int uN; out vec4 oC;
float hash(vec3 q){ q=fract(q*vec3(.1031,.1030,.0973)); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
void main(){ vec4 a=texture(uA,vUV); vec2 v=a.zw*uSmear,own=v; float big=0.; float coc=min(uAp*abs(1./max(a.x,1e-3)-1./uFocus),.030); vec3 s=vec3(0.); float w=0.; float j=hash(vec3(gl_FragCoord.xy,uSeed*71.3+3.)),r0=6.2832*hash(vec3(gl_FragCoord.yx,uSeed*53.9+411.)),j2=hash(vec3(gl_FragCoord.xy+91.,uSeed*37.7+877.));
  // something nearer may have flown past this point while the shutter was open: then its haste counts, not ours
  float vl=length(v*vec2(uAsp,1.)); if(vl>4e-4){ vec2 d=v/vl; float best=a.x*.93; const float D[7]=float[7](.0012,.0024,.0038,.0058,.0095,.017,.030); for(int i=0;i<14;i++){ float g=D[i/2]*((i&1)==0?1.:-1.)*(.8+.4*j2); vec4 b=texture(uA,clamp(vUV+d*g,vec2(.0005),vec2(.9995))); float bl=length(b.zw*uSmear*vec2(uAsp,1.)); if(b.x<best&&bl*.95>abs(g)){ best=b.x; v=b.zw*uSmear; big=min(uAp*abs(1./max(b.x,1e-3)-1./uFocus),.030); } } }
  // look a little wider than this point needs, in case something nearer spills over it
  big=max(big,coc); for(int i=0;i<8;i++){ float t=r0+2.39996*float(i),g=.004+.026*fract(float(i)*.618+j2); vec4 b=texture(uA,clamp(vUV+g*vec2(cos(t),sin(t)*uAsp),vec2(.0005),vec2(.9995))); if(b.x<a.x*.96){ float cb=min(uAp*abs(1./max(b.x,1e-3)-1./uFocus),.030); if(cb>g*.9) big=max(big,cb); } } float reach=max(big,.0003);
  // every ray counts once: it meets something nearer that is wide enough to reach us, or something of our own distance, or else it is simply ours
  for(int i=0;i<uN;i++){ float f=(float(i)+j)/float(uN); float rr=sqrt(f)*reach,t=r0+2.39996*float(i); float um=fract(float(i)*.754878+j2),m=um<.5?sqrt(2.*um)-1.:1.-sqrt(2.*(1.-um));          // a tent as wide as two steps: neighbouring exposures add up to one everywhere
    vec2 o=vec2(cos(t),sin(t)*uAsp)*rr; vec2 u=clamp(vUV+o+v*m,vec2(.0005),vec2(.9995)); vec4 b=texture(uA,u); float cb=min(uAp*abs(1./max(b.x,1e-3)-1./uFocus),.030); vec3 c=texture(uC,u).rgb;
    if(b.x<a.x*.97){ float k=max(smoothstep(rr*.8,rr*1.05,cb+.0004),i==0?.05:0.); s+=c*k; w+=k; }
    else { float k=smoothstep(rr*.8,rr*1.05,max(coc,.0004)); if(k<.999) c=mix(texture(uC,clamp(vUV+own*m,vec2(.0005),vec2(.9995))).rgb,c,k); s+=c; w+=1.; } } oC=vec4(s/max(w,1e-4),1.); }
