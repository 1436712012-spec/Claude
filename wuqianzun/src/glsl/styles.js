import { LIB } from './lib.js';
import { WORLD_GLSL } from './world.js';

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
${WORLD_GLSL}
uniform sampler2D uG0, uG1, uBloomA, uBloomB;
uniform float uCentre, uGateZ; uniform vec2 uDoorUV;   // the control centre is in the world; its door on screen
uniform vec2 uRes; uniform int uStyle; uniform float uTime;
uniform vec3 uCamPos, uCamF, uCamR, uCamU; uniform float uTanH, uAspect;
uniform vec2 uLampUV, uSunUV; uniform float uFocus, uAperture, uDense;

vec3 rayDir(vec2 uv){ vec2 n=uv*2.-1.; return normalize(uCamF + n.x*uTanH*uAspect*uCamR + n.y*uTanH*uCamU); }
vec2 toUV(vec3 q){ vec3 v=q-uCamPos; float z=dot(v,uCamF); return vec2(dot(v,uCamR)/(z*uTanH*uAspect), dot(v,uCamU)/(z*uTanH))*.5+.5; }
vec4 G0(vec2 uv){ return texture(uG0,uv); }
vec4 G1(vec2 uv){ return texture(uG1,uv); }
// the G-buffer may be rendered below output resolution: ids and depth discontinuities are read at the
// nearest texel (never blended across an edge), smooth surfaces keep the interpolated depth so the
// knife lines computed from it stay crisp at full resolution.
ivec2 gTexel(vec2 uv){ ivec2 s=textureSize(uG1,0); return clamp(ivec2(uv*vec2(s)),ivec2(0),s-1); }
float matAt(vec2 uv){ return floor(texelFetch(uG1, gTexel(uv), 0).a*256.+.5); }
vec4 G0s(vec2 uv){ vec4 g=texture(uG0,uv); float dn=texelFetch(uG0, gTexel(uv), 0).a;
  if(abs(g.a-dn) > .06*dn) g.a = dn; return g; }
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
// white-line woodcut: every gouge is a plane slicing the world, so lines stay put when the camera moves.
float gouge(float u, float width, float breakup){
  float s = abs(fract(u)-.5)*2.;                    // 0 at line centre
  float w = width*(1.-breakup);
  return (1.-smoothstep(w-.12, w+.12, s))*smoothstep(.02,.1,w);   // 1 = carved (paper); zero width = no ghost line
}
// same, but LOD from the true screen-space rate of u: needed at grazing angles (the ground), where
// distance alone under-estimates how tightly the lines pack on screen.
float carveD(float u, float width, float px){
  float du = max(length(vec2(dFdx(u), dFdy(u))), 1e-5);
  float lv = log2(1./(px*du)); float f0 = exp2(floor(lv)); float fr = fract(lv);
  return mix(gouge(u*f0, width, 0.), gouge(u*f0*2., width, 0.), fr);
}
// stripes of a plane family with distance LOD: target ~6 px spacing on screen at any depth
float carve(vec3 P, vec3 axis, float d, float pxm, float width, float breakup, float phase){
  float want = pxm/6.5;                              // lines per metre for ~6.5 px spacing
  float lv = log2(want); float f0 = exp2(floor(lv)); float fr = fract(lv);
  float u = dot(P,axis)+phase;
  return mix(gouge(u*f0, width, breakup), gouge(u*f0*2., width, breakup), fr);
}
// a knife line of fixed world period on a surface seen roughly face-on: width in output pixels
float seam(float u, float period, float pxm, float wpx){
  float dpx = abs(fract(u+.5)-.5)*period*pxm;
  return (1.-smoothstep(wpx*.5-.6, wpx*.5+.6, dpx))*smoothstep(3.,8.,period*pxm);
}
float seamAt(float x, float x0, float pxm, float wpx){ return 1.-smoothstep(wpx*.5-.6, wpx*.5+.6, abs(x-x0)*pxm); }
vec3 woodcut(){
  vec4 g=G0s(vUv); vec4 n=G1(vUv);
  float m = matAt(vUv);
  vec2 fc=vUv*uRes; float sc = uRes.y/804.;
  float grain = fbm(vec2(fc.x*.006, fc.y*.09)/sc);   // wood grain in the solid ink
  vec3 paperC = vec3(.91,.88,.81)*(.94+.08*paper(vUv));
  vec3 ink = vec3(.075,.07,.068)*(.85+.3*grain);
  // paper bites through heavy black where the block was inked unevenly
  float bite = step(.8, vnoise(fc*.3/sc)*.55+grain*.6);
  vec3 spot = vec3(.85,.31,.1);
  float cut = 0.;
  if(g.a>500.){
    vec3 d = rayDir(vUv);
    if(uCentre>.5){
      // the engines' glow over the -z horizon: level knife lines, wide at the horizon, thinning as they climb
      float el = asin(clamp(d.y,-1.,1.)), az = atan(d.x,-d.z);
      float gl = horizonGlow(d);
      cut = carveD(el + .0012*(fbm(vec2(az*40.,el*9.))-.5), clamp(gl*1.15,0.,.95), 6.5)*step(.05,gl);
      // the beams: long vertical strokes; toward the top the knife skips and lifts off
      float tp; float bm = engineBeams(d, tp);
      float skip = step(smoothstep(.35,1.,tp)*.8, vnoise(vec2(az*700., el*45.)));
      cut = max(cut, step(.42,bm)*skip);
    } else {
      vec2 dl = (vUv-uLampUV)*vec2(uAspect,1.); float rl=length(dl)*uRes.y; float al=atan(dl.y,dl.x);
      float reach = uRes.y*.44;
      float rayW = .3*pow(smoothstep(reach,0.,rl),1.4);
      float rays = gouge(al*56./6.2832 + fbm(vec2(al*3.,rl*.004))*.4, rayW, 0.);
      cut = max(step(rl,10.*sc), rays*step(14.*sc,rl));
    }
    cut = max(cut, step(.25,luma(g.rgb)));                                           // stars: nicks
    vec2 ds = (vUv-uSunUV)*vec2(uAspect,1.); float rs=length(ds)*uRes.y;
    cut = max(cut, step(abs(rs-8.*sc),1.3*sc)+step(rs,3.*sc));                         // the Sun-star
    vec3 c = mix(ink*(.96+.04*grain), paperC, cut);
    return mix(c, paperC, bite*.06*(1.-cut));
  }
  vec3 P = uCamPos + rayDir(vUv)*g.a; vec3 N=n.xyz*2.-1.;
  float pxm = uRes.y*.5/(g.a*uTanH);
  // ---- the control centre and the complex: carved by rule, not by light ----
  if(m>139.5 && m<144.5){
    vec3 q = P-vec3(0.,0.,uGateZ);
    N = texelFetch(uG1, gTexel(vUv), 0).xyz*2.-1.;  // never a normal blended across the wall's foot
    float near = 1.-smoothstep(0.,uRes.y*.5,length((vUv-uDoorUV)*vec2(uAspect,1.))*uRes.y);
    if(m<140.5){                                   // concrete: solid ink, courses and staggered joints
      if(N.y>.7) cut = 1.;                         // ledges catch the sky
      else if(abs(N.x)>.7) cut = carve(P,vec3(0.,1.,0.),g.a,pxm,.5,0.,0.);   // the door's jambs, lit from the hall
      else {                                       // precast panels: long seams, joints every 10 m
        float hl = seam(q.y/2.5, 2.5, pxm, (1.1+2.2*near)*sc)*step(.12, vnoise(vec2(q.x*.3, floor(q.y/2.5)*3.1)));
        float vl = seam((q.x+5.)/10., 10., pxm, (1.2+1.6*near)*sc);
        cut = max(hl, vl);
      }
    } else if(m<141.5){                            // steel: the leaves and their rail
      float lx = abs(q.x)-(DOOR_HW-.3);
      if(q.y > LEAF_H+.02) cut = seam(q.y/.27, .27, pxm, 1.2*sc);                 // the rail: banded
      else if(N.z>.5){
        float bd = min(min(lx, LEAF_W-lx), min(q.y, LEAF_H-q.y));
        cut = max(seamAt(bd,.38,pxm,1.6*sc), seamAt(bd,1.25,pxm,1.3*sc));         // frames within the frame
        vec2 bp = vec2(lx-1.55, mod(q.y-1.4, 1.15)-.575);                         // a column of locking bolts
        if(q.y>1. && q.y<LEAF_H-1.) cut = max(cut, seamAt(length(bp),.2,pxm,1.3*sc));
      } else cut = carve(P,vec3(0.,1.,0.),g.a,pxm,.45,0.,0.);                    // the leaf's edge, lit from the hall
    } else if(m<142.5){ cut = 1.; }                // the hall's far wall: bare paper
    else if(m<143.5){                              // blocks of the complex: ink, a few lit windows
      vec2 wv = vec2(dot(P.xz, normalize(vec2(-N.z, N.x)+1e-4)), P.y);
      vec2 wc = floor(wv/vec2(3.2,3.6)), wf = fract(wv/vec2(3.2,3.6));
      cut = step(.93, hash21(wc+floor(P.xz/26.)*7.))*step(abs(wf.x-.5),.16)*step(abs(wf.y-.5),.1)*(abs(N.y)<.5?1.:0.);
    } else {                                       // the dome: fine latitude lines, thinning upward
      cut = carve(P,vec3(0.,1.,0.),g.a,pxm,.18*(1.-N.y*.7),0.,0.);
    }
    float e = edgeAt(vUv,1.3*sc);
    cut *= 1.-step(.4,e);
    vec3 c = mix(ink, paperC, cut);
    return mix(c, paperC, bite*.08*(1.-cut));
  }
  bool ground = m>99.5 && m<101.5;
  float Lr = luma(aces(g.rgb*4.));
  float tone;
  float wob = (fbm3(P*2.3)-.5);
  if(ground){
    tone = clamp(pow(Lr,.8)*1.3,0.,1.);
    bool ice = m>100.5;
    vec3 ax = normalize(vec3(ice ? .04 : .12, 0., 1.));
    float c1 = carveD(dot(P, ax) + wob*(ice ? .3 : .04), tone*.95, ice ? 9. : 7.);       // sea ice: sparser, wind-bent lines
    float dash = step(.35, vnoise(vec2(P.x*1.2, P.z*9.)));
    cut = tone>.08 ? c1 : c1*dash*step(.03,tone);
  } else {
    vec3 Lv = normalize(vec3(-.5,.75,.45));
    tone = smoothstep(.1,.9, .6*sqrt(Lr) + .4*max(dot(N,Lv),0.));
    if(m>200.) tone *= .72;                       // the crowd recedes into the block; heroes keep the light
    // cross-contour rings around the body; a second, steeper family for the mid-tones
    float c1 = carve(P+N*wob*.006, vec3(0.,1.,0.), g.a, pxm, tone*.9, 0., wob*.08);
    float c2 = carve(P, normalize(vec3(.7,.45,.55)), g.a, pxm*.8, clamp(tone*1.3-.35,0.,1.)*.7, 0., .37);
    cut = max(c1, c2*step(.3,tone));
    if(tone<.1) cut = c1*step(.62, vnoise(vec2((P.x+P.z)*4.5, P.y*30.)));   // dark: a few short knife strokes along the lines
    // distant figures are too small to carry lines: carve them as one black mass, keep only lit edges
    float far = smoothstep(42., 22., pxm);
    cut = mix(cut, step(.6,tone)*step(.4,c1), far);
    // walking out of the lit hall: solid black shapes against it
    if(uCentre>.5 && P.z < uGateZ+10.) tone = 0., cut = 0.;
  }
  if(tone>.78) cut = 1.;
  float e = edgeAt(vUv,1.3*sc);
  cut *= 1.-step(.4,e);                         // the key block keeps an inked contour
  cut = max(cut, 0.);
  vec3 c = mix(ink, paperC, cut);
  c = mix(c, paperC, bite*.1*(1.-cut));
  // second block: the warmth. solid where something is warm, halftone where its glow falls
  vec2 mis = vec2(2.5,-2.)*sc/uRes;
  float hot = isWarm(matAt(vUv+mis)) ? 1. : 0.;
  vec3 wb = texture(uBloomA, vUv+mis).rgb;
  float warm = clamp((wb.r-wb.b*1.4)*2.5,0.,1.);
  float dots = step(length(fract(fc/(5.*sc))-.5), sqrt(warm)*.62);
  float sp = max(hot, dots*step(.04,warm));
  c = mix(c, c*spot*1.15, sp*.92);              // printed over: ink stays dark, paper turns orange
  return c;
}

// ---------------- 4. ink wash ----------------
vec3 inkwash(){
  vec2 fc = vUv*uRes;
  vec2 wob = (vec2(fbm(fc*.012), fbm(fc*.012+7.3))-.5)*6./uRes;   // wet-edge bleed
  vec4 g=G0s(vUv+wob); vec4 n=G1(vUv+wob);
  float m = matAt(vUv+wob);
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
