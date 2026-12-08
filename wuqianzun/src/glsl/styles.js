import { LIB } from './lib.js';

export const QUAD_VS = /* glsl */ `
in vec3 position; out vec2 vUv;
void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;

// bright-pass + downsample
export const BRIGHT_FS = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 oc; uniform sampler2D uG0; uniform vec2 uTexel; uniform float uThr;
void main(){ vec3 c=vec3(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c += min(texture(uG0, vUv+vec2(x,y)*uTexel).rgb, vec3(60.));
  c/=9.; oc = vec4(max(c-uThr,0.),1.); }`;

export const BLUR_FS = /* glsl */ `
precision highp float; in vec2 vUv; out vec4 oc; uniform sampler2D uSrc; uniform vec2 uDir;
void main(){ vec3 c=vec3(0.); float w=0.;
  for(int i=-12;i<=12;i++){ float k=exp(-float(i*i)/50.); c+=texture(uSrc, vUv+uDir*float(i)).rgb*k; w+=k; }
  oc=vec4(c/w,1.); }`;

export const STYLE_FS = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv; out vec4 oc;
${LIB}
uniform sampler2D uG0, uG1, uBloomA, uBloomB;
uniform vec2 uRes; uniform int uStyle; uniform float uTime;
uniform vec3 uCamPos, uCamF, uCamR, uCamU; uniform float uTanH, uAspect;
uniform vec2 uLampUV, uSunUV; uniform float uFocus, uAperture, uDense;

vec3 rayDir(vec2 uv){ vec2 n=uv*2.-1.; return normalize(uCamF + n.x*uTanH*uAspect*uCamR + n.y*uTanH*uCamU); }
vec2 toUV(vec3 q){ vec3 v=q-uCamPos; float z=dot(v,uCamF); return vec2(dot(v,uCamR)/(z*uTanH*uAspect), dot(v,uCamU)/(z*uTanH))*.5+.5; }
vec4 G0(vec2 uv){ return texture(uG0,uv); }
vec4 G1(vec2 uv){ return texture(uG1,uv); }
float matAt(vec2 uv){ return floor(G1(uv).a*256.+.5); }
bool isFig(float m){ return (m>0.5 && m<100.) || m>200.; }
bool isWarm(float m){ float lm=m-floor(m/32.)*32.; return (m<100. && lm>5.5 && lm<6.5) || (m>204.5 && m<205.5); }

vec3 bloom(){ return texture(uBloomA,vUv).rgb*.6 + texture(uBloomB,vUv).rgb*.8; }

// god rays: march the image toward the lamp, accumulating un-occluded sky
vec3 godrays(vec2 uv, vec2 lp, float decay){
  vec2 dlt = (lp-uv)/56.; vec2 s=uv; vec3 acc=vec3(0.); float w=1.;
  for(int i=0;i<56;i++){ s+=dlt; float sky=step(500.,G0(s).a); acc += sky*texture(uBloomA,s).rgb*w; w*=decay; }
  return acc/56.;
}

float edgeAt(vec2 uv, float px){
  vec2 e = px/uRes;
  vec4 c=G0(uv), n=G1(uv);
  float dc = min(c.a,300.);
  float ed=0.;
  for(int i=0;i<4;i++){
    vec2 o = i==0?vec2(e.x,0.):i==1?vec2(-e.x,0.):i==2?vec2(0.,e.y):vec2(0.,-e.y);
    vec4 cc=G0(uv+o), nn=G1(uv+o);
    float dd=min(cc.a,300.);
    ed = max(ed, smoothstep(.03,.09,abs(dd-dc)/min(dd,dc)));
    if(cc.a<500. && c.a<500.) ed = max(ed, smoothstep(.25,.6,1.-dot(nn.xyz*2.-1., n.xyz*2.-1.))*.8);
  }
  return ed;
}

float paper(vec2 uv){
  vec2 p = uv*uRes;
  float f = fbm(p*.012)*.6 + fbm(p*vec2(.08,.02))*.25 + vnoise(p*.7)*.15;
  return f;
}

// ---------------- 1. memory point cloud ----------------
// world-anchored samples on every surface: a dense scan, each sample a tiny splat
vec3 pointCloud(){
  vec4 g=G0(vUv); vec4 n=G1(vUv);
  vec2 fc = vUv*uRes;
  vec3 acc = vec3(0.);
  if(g.a<500.){
    vec3 P = uCamPos + rayDir(vUv)*g.a;
    vec3 N = n.xyz*2.-1.; vec3 V = normalize(uCamPos-P);
    float m = floor(n.a*256.+.5);
    vec3 base = aces(g.rgb*2.4);
    float inten = pow(luma(base),.7)*1.8 + .22*pow(max(dot(N,V),0.),1.5) + .05;   // scanner return intensity
    vec3 tint = isWarm(m) ? vec3(1.,.5,.18)*2.2 : vec3(.62,.82,1.)*inten;
    if(m>99.5&&m<100.5) tint *= .75;
    float pxm = uRes.y*.5/(g.a*uTanH);          // pixels per metre here
    float lvl = max(floor(log2(max(g.a,.5)/1.2)),0.);
    float fl = fract(log2(max(g.a,.5)/1.2));
    float best=0.; float wsum=0.;
    for(int k=0;k<2;k++){
      float cs = .011*exp2(lvl+float(k));
      vec3 c = floor(P/cs); float b=0.;
      for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
        vec3 cc = c+vec3(x,y,z);
        vec3 lp = (cc+hash33(cc))*cs;
        float on = dot(lp-P,N);
        if(abs(on)>cs*.45) continue;
        vec2 d = (toUV(lp-N*on)-vUv)*uRes;
        float zf = dot(lp-uCamPos,uCamF);
        float coc = abs(1./uFocus-1./zf)*uAperture*uRes.y;
        float r = max(.18*cs*pxm, .75) + coc*.3;
        b = max(b, exp(-dot(d,d)/(r*r))*(.55+.9*hash31(cc+7.))/(1.+coc*.12));
      }
      float lw = k==0 ? 1.-fl : fl;
      best += b*lw;
    }
    acc = tint*best;
  } else {
    float st = luma(g.rgb);
    acc = vec3(.7,.85,1.)*smoothstep(.04,.5,st)*1.3;
  }
  // reconstruction sweep, scanlines, glow
  acc *= 1.+exp(-pow((vUv.y-.58)*30.,2.))*1.2;
  acc += vec3(.35,.6,.9)*.005*(.5+.5*sin(fc.y*1.3));
  acc += bloom()*vec3(.4,.6,.9)*.14;
  return acc;
}

// ---------------- 2. silhouette + volumetric light ----------------
vec3 silhouette(){
  vec4 g=G0(vUv);
  // depth of field (gather, weighted by tap CoC)
  float zc = min(g.a,400.);
  float cocC = clamp(abs(1./uFocus-1./zc)*uAperture*uRes.y, 0., 28.);
  vec3 c = g.rgb; float w=1.;
  if(cocC>.8){
    for(int i=0;i<40;i++){
      float a = float(i)*2.39996; float r = sqrt(float(i)+.5)/sqrt(40.);
      vec2 o = vec2(cos(a),sin(a))*r*cocC/uRes;
      vec4 s = G0(vUv+o);
      float zs = min(s.a,400.);
      float cs = clamp(abs(1./uFocus-1./zs)*uAperture*uRes.y,0.,28.);
      float k = smoothstep(r*cocC-1.,r*cocC+1.,cs+1.);
      c += min(s.rgb,vec3(30.))*k; w+=k;
    }
    c/=w;
  }
  float m = matAt(vUv);
  if(isFig(m) && !isWarm(m)) c *= .55;   // push the bodies toward silhouette
  vec3 r = godrays(vUv, uLampUV, .972);
  c += r*vec3(.85,.92,1.)*2.2;
  vec3 b = bloom();
  c += b*.16 + texture(uBloomB,vUv).rgb*vec3(1.,.5,.35)*.12;   // halation
  // anamorphic streak through the lamp
  float sy = exp(-abs(vUv.y-uLampUV.y)*uRes.y*.18)*exp(-abs(vUv.x-uLampUV.x)*5.);
  c += vec3(.55,.7,1.)*sy*.12;
  c = aces(c*1.6);
  // grade: cold shadows, warm only where something is warm
  float L = luma(c);
  c = mix(vec3(L), c, .78);
  c = max(c-.012,0.)*1.03; c = c*vec3(.93,1.,1.08) + vec3(.002,.004,.008)*(1.-L);
  c = pow(c, vec3(1./1.08));
  float vig = smoothstep(1.25,.35,length((vUv-.5)*vec2(uAspect*.75,1.)));
  c *= mix(.55,1.,vig);
  return c;
}

// ---------------- 3. woodcut print ----------------
vec3 woodcut(){
  vec4 g=G0(vUv); vec4 n=G1(vUv);
  float m = floor(n.a*256.+.5);
  vec2 fc=vUv*uRes;
  vec3 paperC = vec3(.9,.87,.8)*(.94+.08*paper(vUv));
  vec3 ink = vec3(.07,.065,.065)*(.9+.2*fbm(fc*.05));
  vec3 spot = vec3(.84,.3,.1);
  float jit = (fbm(fc*.025)-.5);
  float cut; // 1 = carved away (paper shows)
  if(g.a>500.){
    // night: solid block. The lamp halo is carved as rays, stars as nicks, the Sun-star as a small ring.
    vec2 dl = (vUv-uLampUV)*vec2(uAspect,1.); float rl=length(dl)*uRes.y; float al=atan(dl.y,dl.x);
    float glow = exp(-rl*.012);
    float rays = smoothstep(.55,.9, .5+.5*sin(al*70.+jit*3.)) * smoothstep(1.,0.,rl/(uRes.y*.55));
    cut = max(step(rl,9.), rays*step(.12,glow+.08));
    float st = luma(g.rgb);
    cut = max(cut, step(.25,st));
    vec2 ds = (vUv-uSunUV)*vec2(uAspect,1.); float rs=length(ds)*uRes.y;
    cut = max(cut, step(abs(rs-8.),1.4)+step(rs,3.));
    return mix(ink, paperC, cut);
  }
  vec3 P = uCamPos + rayDir(vUv)*g.a; vec3 N=n.xyz*2.-1.;
  vec3 tm = aces(g.rgb*4.);
  float L = luma(tm);
  bool ground = m>99.5 && m<100.5;
  float u = ground ? P.z*5.5 + sin(P.x*.9+P.z*.2)*.8 + jit*1.5
                   : P.y*30. + N.x*1.5 + jit*2.;
  float stripe = .5+.5*sin(u*6.2832);
  // engraving: line width follows tone
  float w = ground ? clamp((L-.04)*1.6,0.,1.) : clamp((L-.012)*4.,0.,1.);
  cut = step(1.-w, stripe);
  if(L>.55) cut = 1.;
  float e = edgeAt(vUv,1.2);
  if(!ground) cut *= 1.-step(.4,e);           // keep figures' outlines in ink
  else cut = max(cut*(1.-step(.5,e)), 0.);
  vec3 c = mix(ink, paperC, cut);
  if(isWarm(m)) c = spot;
  // the second block: spot colour for warmth, misregistered, as a coarse halftone
  vec3 wb = texture(uBloomA, vUv+vec2(2.,-1.5)/uRes).rgb;
  float warm = clamp((wb.r-wb.b*1.4)*2.5,0.,1.);
  float dots = step(length(fract(fc/4.5)-.5), sqrt(warm)*.6);
  c = mix(c, spot, dots*step(.05,warm));
  return c;
}

// ---------------- 4. ink wash ----------------
vec3 inkwash(){
  vec2 fc = vUv*uRes;
  vec2 wob = (vec2(fbm(fc*.012), fbm(fc*.012+7.3))-.5)*6./uRes;   // wet-edge bleed
  vec4 g=G0(vUv+wob); vec4 n=G1(vUv+wob);
  float m = floor(n.a*256.+.5);
  float pp = paper(vUv);
  vec3 paperC = vec3(.93,.91,.86)*(.95+.07*pp);
  vec3 inkC = vec3(.06,.065,.075);
  vec3 seal = vec3(.78,.16,.1);
  float dens = 0.;
  if(g.a<500.){
    float tm = luma(aces(g.rgb*2.6));
    float near = exp(-g.a*.03);
    if(isFig(m)) dens = mix(.1,.84,near)*(1.-tm*.9) * (.82+.3*fbm(fc*vec2(.02,.006)+g.a));
    else { // ground: mostly left as paper (snow), a few dry strokes near the road edge
      float shadowInk = smoothstep(.06,.0,tm)*.22;            // long shadows as pale strokes
      float stroke = smoothstep(.6,.8, fbm(vec2(fc.x*.003, fc.y*.04)));
      dens = (shadowInk + stroke*.1)*near;
    }
  } else {
    dens = smoothstep(.5,1.05,vUv.y)*.16*fbm(fc*vec2(.0025,.006)) + exp(-length((vUv-uLampUV)*vec2(uAspect,1.))*9.)*-.0;
  }
  // pigment pools at the borders of a wash, lighter in the middle of a shape
  if(g.a<500. && isFig(m)){
    float same=0.;
    for(int i=0;i<8;i++){ float a=float(i)*.785; vec2 o=vec2(cos(a),sin(a))*7./uRes; float dd=G0(vUv+wob+o).a; same += step(abs(dd-g.a)/g.a,.06); }
    dens *= mix(1.45,.7,same/8.);
  }
  float e = edgeAt(vUv+wob, 2.);
  float dry = smoothstep(.3,.7, vnoise(fc*vec2(.35,.05)));
  dens = max(dens, e*mix(.55,.95,dry)*(g.a<60.?1.:.5));
  dens *= .85+.3*fbm(fc*.02);
  vec3 c = mix(paperC, inkC, clamp(dens,0.,1.));
  // vermilion: the Sun-star and the batteries
  float sunD = length((vUv-uSunUV)*vec2(uAspect,1.))*uRes.y;
  c = mix(c, seal, smoothstep(9.,6.,sunD)*.9);
  if(isWarm(m)) c = mix(c, seal, .85);
  vec3 wb = texture(uBloomB, vUv).rgb;
  c = mix(c, seal, clamp(dot(wb,vec3(1.,-.2,-.9))*1.2,0.,.45));
  return c;
}

void main(){
  vec3 c;
  if(uStyle==1) c = pow(max(pointCloud(),0.), vec3(1./2.2));
  else if(uStyle==2) c = pow(max(silhouette(),0.), vec3(1./2.2));
  else if(uStyle==3) c = woodcut();
  else if(uStyle==4) c = inkwash();
  else { vec4 n=G1(vUv); vec3 N=n.xyz*2.-1.; float d=G0(vUv).a; c = d>500.? vec3(.1) : vec3(.15+.75*max(dot(N,normalize(vec3(.4,.7,.6))),0.)) * (isWarm(floor(n.a*256.+.5))?vec3(1.,.5,.2):vec3(1.)); }
  if(uStyle==2) c += (hash21(vUv*uRes+fract(uTime)*91.)-.5)*.022*(.4+luma(c));
  oc = vec4(clamp(c,0.,1.),1.);
}`;
