#version 430
// The print: a breath of glow, a lens that strains when it is hurried, one film stock for all the rooms.
in vec2 vUV; uniform sampler2D uT,uG; uniform float uRush,uSeed,uFlash,uAsp,uGrain,uFade; uniform vec3 uLift,uGainC; uniform vec2 uRes; out vec4 oC;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 curve(vec3 x){ x=max(x*.82,0.); return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 p=vUV-.5; float r2=dot(p*vec2(uAsp,1.),p*vec2(uAsp,1.))*2.4; vec2 q=p*(1.-uRush*.055*r2+uRush*.012); float ca=(.0010+.0085*uRush)*r2; vec3 c=vec3(0.); vec3 w=vec3(0.); for(int i=0;i<6;i++){ float f=float(i)/5.; vec3 k=max(vec3(1.-abs(f-.0)*2.4,1.-abs(f-.5)*2.4,1.-abs(f-1.)*2.4),0.); c+=texture(uT,.5+q*(1.+ca*(f-.5)*2.)).rgb*k; w+=k; } c/=w;
  // crisp again after the lens, only where nothing moves
  vec2 e=1./uRes; vec3 b=(texture(uT,.5+q+vec2(e.x,0)).rgb+texture(uT,.5+q-vec2(e.x,0)).rgb+texture(uT,.5+q+vec2(0,e.y)).rgb+texture(uT,.5+q-vec2(0,e.y)).rgb)*.25; vec3 sh=c-b; c=max(c+clamp(sh*.45*(1.-uRush),-.12*c,.12*c),0.);
  vec3 g=texture(uG,.5+q).rgb; c=mix(c,g,.055+.05*uRush)+max(g-.8,0.)*vec3(.075,.05,.045); c*=1.+uFlash; c*=1.-.42*smoothstep(.25,1.25,r2); c=c*uGainC; c=curve(c); float l=dot(c,vec3(.25,.65,.10)); c=mix(c,c*c*(3.-2.*c),.18); c=mix(vec3(l),c,1.06); c+=uLift*(1.-l)*(1.-l); c=pow(max(c,0.),vec3(1./2.2)); float n=hash(gl_FragCoord.xy*.5+uSeed*7.13)+hash(gl_FragCoord.xy+uSeed*3.7)-1.; c+=n*uGrain*(.35+.65*(1.-abs(2.*l-1.))); oC=vec4(clamp(c*uFade,0.,1.),1.); }
