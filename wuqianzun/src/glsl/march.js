import { LIB } from './lib.js';

// Ray-marched world -> G-buffer.  o0 = (lit HDR colour, distance)  o1 = (normal*.5+.5, material/256)
export const MARCH_VS = /* glsl */ `
in vec3 position; out vec2 vUv;
void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;

export const MARCH_FS = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv;
layout(location=0) out vec4 o0;
layout(location=1) out vec4 o1;
${LIB}
uniform vec3 uCamPos, uCamF, uCamR, uCamU; uniform float uTanH, uAspect;
uniform sampler2D uPrims; uniform int uNumFig; uniform vec4 uFigB[4]; uniform vec4 uFigR[4];
uniform vec4 uHead[4];      // head centre (xyz) of each hero
uniform vec4 uHeadF[4];     // head forward (xyz), visor crack amount (w)
uniform vec4 uBatt[4];      // battery world pos, intensity
uniform vec4 uMask[6];      // xz of crowd cells replaced by heroes
uniform vec3 uLampPos, uLampDir, uLampCol; uniform vec3 uSunDir;
uniform float uTime, uColFront, uSkyY;
uniform vec4 uClear;       // xz rectangle (xmin,xmax,zmin,zmax) emptied of crowd: room for a camera inside it
uniform vec4 uScene;
uniform float uGateZ;      // nothing of the crowds exists beyond the gate (z < uGateZ)       // x lining crowd, y condemned column, z statue field, w daylight

// ---------------- crowd figure (cheap, procedural) ----------------
// mirrored evaluation: each side reads its own pose parameters, so one pass covers both limbs
vec2 simpleFig(vec3 p, float seed, float armUp, float ph, float walk){
  float sd = p.x>0.?1.:-1.;
  vec3 m = vec3(abs(p.x), p.y, p.z);
  float sw = sin(ph)*walk*sd;
  // legs
  vec3 h=vec3(.092,.92,0.), a=vec3(.1,.085,sw*.3);
  vec3 k=mix(h,a,.5)+vec3(.005,0.,.035+max(sw,0.)*.07);
  float d = smin(sdRoundCone(m,h,k,.104,.078), sdRoundCone(m,k,a,.074,.062), .03);
  float boots = sdRoundCone(m,a+vec3(0.,-.015,-.025),a+vec3(0.,-.045,.125),.064,.05);
  // torso: hip, waist and chest lobes -> a real waist and a broad chest
  float tor = sdRoundCone(m, vec3(.07,.9,0.), vec3(.06,1.06,0.), .112, .098);
  tor = smin(tor, sdRoundCone(m, vec3(.06,1.06,0.), vec3(.092,1.29,-.008), .098, .128), .06);
  tor = smin(tor, sdRoundCone(m, vec3(.08,1.32,-.01), vec3(.215,1.355,-.015), .11, .086), .05);   // shoulder
  float fab = smin(d, tor, .06);
  // arms (per side)
  vec3 s=vec3(.225,1.345,-.015), e, w;
  float up = sd>0. ? armUp : 0.;
  float pose = fract(seed*7.31);
  if(up>.5){ e=vec3(.31,1.58,.07); w=vec3(.26,1.84,.12); }
  else if(pose<.25 && walk<.01){ e=vec3(.26,1.1,.06); w=vec3(.12,1.14,.21); }            // arms folded / hands held in front
  else { e=vec3(.27,1.08,-.02-sw*.1); w=vec3(.26,.86,.06-sw*.14); }
  float arm = smin(sdRoundCone(m,s,e,.078,.064), sdRoundCone(m,e,w,.064,.053), .025);
  arm = min(arm, sdRoundCone(m, w, w+normalize(w-e)*.1, .05, .043));
  fab = smin(fab, arm, .035);
  fab += .0009*(.5+.5*cos(p.y*100.));   // quilting
  float ring = sdRoundCone(p, vec3(0.,1.43,-.005), vec3(0.,1.465,0.), .118, .11);
  vec3 hc = vec3(0.,1.575,.02);
  float hel = max(length((p-hc)*vec3(1.,.95,1.02))-.134, p.z-hc.z-.104);
  float pack = sdRBox(p-vec3(0.,1.22,-.16), vec3(.13,.17,.055), .03);
  float bat = sdRBox(p-vec3(0.,1.15,-.222), vec3(.048,.066,.018), .01);
  vec2 r = vec2(fab, 201.);
  if(boots<r.x) r=vec2(boots,206.);
  if(ring<r.x) r=vec2(ring,202.);
  if(hel<r.x){ vec3 hd=normalize(p-hc); r=vec2(hel, hd.z>.62?203.:202.); }
  if(pack<r.x) r=vec2(pack,204.);
  if(bat<r.x) r=vec2(bat,205.);
  return r;
}

bool masked(vec2 c){ for(int i=0;i<6;i++){ if(length(c-uMask[i].xy)<.55) return true; } return false; }

// people lining the road (both sides), domain repetition with conservative stepping
vec2 lining(vec3 p){
  float side = p.x>0.?1.:-1.;
  vec2 q = vec2(abs(p.x)-4.4, p.z);
  const float CS=.92;
  // empty beyond the ends of the crowd: step straight to the end plane (cell-boundary steps would crawl)
  float zmin = max(-75.*CS, uGateZ-CS*.5), zmax = 15.*CS;
  float dz = max(q.y-zmax, zmin-q.y);
  if(q.x < -.48) return vec2(max(-q.x-.46, dz), 0.);
  if(dz > 0.) return vec2(dz+.02, 0.);
  vec2 cell = floor(q/CS);
  if(cell.x>12.){ return vec2(max(q.x-13.*CS,.05), 0.); }
  if(cell.x<0.){ return vec2(max(-q.x,.0)+.03, 0.); }
  vec2 ctr = (cell+.5)*CS;
  vec2 b = CS*.5-abs(q-ctr);
  vec2 res = vec2(max(min(b.x,b.y),0.)+.03, 0.);
  float occ = hash21(cell*1.7+side*5.3);
  vec2 wc = vec2(side*(ctr.x+4.4), ctr.y);
  if(occ<.08 || masked(wc) || cell.y<-75. || cell.y>14.) return res;
  if(wc.x>uClear.x && wc.x<uClear.y && wc.y>uClear.z && wc.y<uClear.w) return res;
  if(wc.y<uGateZ) return res;
  vec2 h = hash22(cell+side*37.1);
  vec2 lq = q-ctr-(h-.5)*.26;
  float a = -PI*.5 + (hash21(cell+3.3)-.5)*1.1 + (cell.x>0.?0.:0.);
  vec3 lp = vec3(lq.x, p.y, lq.y);
  vec3 f = vec3(sin(a),0.,cos(a)), rgt = vec3(cos(a),0.,-sin(a));
  vec3 fp = vec3(dot(lp,rgt)*side, lp.y, dot(lp,f));
  float sc = hash21(cell+9.1)<.1 ? .74 : .92+.16*h.x;
  float tl = (hash21(cell+5.7)-.5)*.14; fp.yz = mat2(cos(tl),sin(tl),-sin(tl),cos(tl))*fp.yz;
  float tx = (hash21(cell+8.2)-.5)*.1; fp.xy = mat2(cos(tx),sin(tx),-sin(tx),cos(tx))*fp.xy;
  vec2 fr = simpleFig(fp/sc, h.y, step(.7,hash21(cell+1.9)), 0., 0.);
  fr.x *= sc;
  if(fr.y>204.5 && fr.y<205.5) fr.y = 204.;   // the crowd's warmth is not taken: no orange for them
  return fr.x<res.x ? fr : res;
}

// the condemned column marching toward the sea (+z)
vec2 column(vec3 p){
  vec2 q = vec2(p.x+2.85, p.z-uColFront);
  if(q.x<-.45) return vec2(-q.x-.43,0.);
  if(q.x>5.7+.45) return vec2(q.x-5.7-.43,0.);
  const float CX=.95, CZ=1.6;
  // nobody in front of the front row, behind the tail, or still inside the gate
  float zb = max(-60.*CZ, uGateZ-CZ*.5-uColFront);
  float dz = max(q.y, zb-q.y);
  if(dz > 0.) return vec2(dz+.02, 0.);
  vec2 cell = vec2(floor(q.x/CX), floor(q.y/CZ));
  cell.x = clamp(cell.x,0.,5.);
  vec2 ctr = (cell+.5)*vec2(CX,CZ);
  vec2 b = vec2(CX,CZ)*.5-abs(q-ctr);
  vec2 res = vec2(max(min(b.x,b.y),0.)+.03,0.);
  if(cell.y>-1. || cell.y<-60.) return res;
  vec2 wc = vec2(ctr.x-2.85, ctr.y+uColFront);
  if(masked(wc) || wc.y<uGateZ) return res;
  vec2 h = hash22(cell+71.3);
  vec2 lq = q-ctr-(h-.5)*vec2(.22,.4);
  float a = (h.x-.5)*.25;
  vec3 lp = vec3(lq.x,p.y,lq.y);
  vec3 fp = vec3(dot(lp,vec3(cos(a),0.,-sin(a))), lp.y, dot(lp,vec3(sin(a),0.,cos(a))));
  float sc = .93+.14*h.y;
  vec2 fr = simpleFig(fp/sc, h.x, 0., uTime*5.2+h.y*6.28+cell.y*1.3, .55);
  fr.x*=sc;
  return fr.x<res.x ? fr : res;
}

vec2 heroes(vec3 p){
  vec2 res = vec2(1e5,0.);
  for(int f=0; f<4; f++){
    if(f>=uNumFig) break;
    float db = length(p-uFigB[f].xyz)-uFigB[f].w;
    if(db>.12){ if(db<res.x) res=vec2(db,0.); continue; }
    int s=int(uFigR[f].x), n=int(uFigR[f].y);
    float d=1e5, best=1e5, mat=0.;
    for(int i=0;i<48;i++){
      if(i>=n) break;
      int j=s+i;
      vec4 A=texelFetch(uPrims,ivec2(0,j),0), B=texelFetch(uPrims,ivec2(1,j),0), C=texelFetch(uPrims,ivec2(2,j),0), Q=texelFetch(uPrims,ivec2(3,j),0);
      float di;
      if(C.z<.5){
        di = sdRoundCone(p,A.xyz,B.xyz,A.w,B.w);
        if(Q.x>0.){ vec3 ba=B.xyz-A.xyz; float h=dot(p-A.xyz,ba)/length(ba); di += Q.x*(.5+.5*cos(h*6.2832/Q.y)); }
      } else if(C.z>1.5){   // helmet: sphere cut by a flat visor plane
        vec3 q = p-A.xyz;
        di = max(length(q*vec3(1.,.97,1.))-A.w, dot(q,B.xyz)-B.w);
      } else {
        vec3 lp = qrot(vec4(-Q.xyz,Q.w), p-A.xyz);
        di = sdRBox(lp,B.xyz,B.w);
        if(C.w>0.) di += C.w*(fbm3(lp*16.)-.5);
      }
      if(di<best){best=di; mat=C.y;}
      d = C.x>0. ? smin(d,di,C.x) : min(d,di);
    }
    if(d<res.x) res=vec2(d, mat+float(f)*32.);
  }
  return res;
}

float groundH(vec2 xz){
  float road = 1.-smoothstep(3.2,4.6,abs(xz.x));
  float h = .05*vnoise(xz*.7) + .02*vnoise(xz*2.1+3.);
  h += road*.012*vnoise(vec2(xz.x*9.,xz.y*.6));          // trampled ruts along the road
  return h;
}

vec2 map(vec3 p){
  vec2 r = vec2((p.y-groundH(p.xz))*.85, 100.);
  if(p.y<2.4){
    vec2 c;
    if(uScene.x>.5){ c = lining(p); if(c.x<r.x) r=c; }
    if(uScene.y>.5){ c = column(p); if(c.x<r.x) r=c; }
  } else r.x = min(r.x, p.y-2.35);
  vec2 hh = heroes(p); if(hh.x<r.x) r=hh;
  return r;
}

vec3 calcN(vec3 p, float t){
  float e = .0006+t*.0004;
  vec2 k = vec2(1.,-1.);
  return normalize(k.xyy*map(p+k.xyy*e).x + k.yyx*map(p+k.yyx*e).x + k.yxy*map(p+k.yxy*e).x + k.xxx*map(p+k.xxx*e).x);
}

float shadow(vec3 ro, vec3 rd, float maxt){
  float res=1., t=.02;
  for(int i=0;i<56;i++){
    float h = map(ro+rd*t).x;
    res = min(res, 9.*h/t);
    t += clamp(h,.015,.5);
    if(res<.005 || t>maxt) break;
  }
  return clamp(res,0.,1.);
}
float calcAO(vec3 p, vec3 n){
  float o=0., s=1.;
  for(int i=1;i<=5;i++){ float h=.03*float(i*i); o += (h-map(p+n*h).x)*s; s*=.62; }
  return clamp(1.-1.6*o,0.,1.);
}

// sky: stars, the Sun as just one bright star, warm haze of the shore crowd on the horizon, lamp glare
vec3 sky(vec3 d){
  vec3 c = vec3(.0018,.0028,.0065) + vec3(.004,.007,.016)*pow(1.-max(d.y,0.),6.);
  float band = exp(-pow(dot(d,normalize(vec3(.35,.55,-.76)))*3.,2.));
  c += vec3(.012,.015,.024)*band*smoothstep(.35,.85,fbm(d.xz*7.+d.y*4.));
  vec3 sd = d*420.; vec3 cell=floor(sd); vec3 f=fract(sd)-.5; float hs=hash31(cell);
  vec3 off = hash33(cell+3.1)-.5;
  float st = smoothstep(.12,0.,length(f-off*.55))*(pow(hs,30.)*3.5+step(.988,hs)*.4);
  c += mix(vec3(.75,.85,1.),vec3(1.,.85,.7),hash31(cell+9.))*st;
  float ca = dot(d,uSunDir); float ang = acos(clamp(ca,-1.,1.));
  c += vec3(1.,.97,.9)*(exp(-ang*2200.)*14. + exp(-ang*500.)*.6 + exp(-ang*80.)*.04);
  // the shore: a hundred thousand batteries make the horizon faintly warm
  float hz = exp(-abs(d.y-.01)*38.)*smoothstep(-.2,.6,d.z);
  c += vec3(1.,.42,.12)*hz*.05;
  // flood lamp glare
  vec3 ld = normalize(uLampPos-uCamPos); float la = acos(clamp(dot(d,ld),-1.,1.));
  c += uLampCol*(exp(-la*1400.)*14. + exp(-la*160.)*.5 + exp(-la*18.)*.035);
  return c;
}

void main(){
  vec2 ndc = vUv*2.-1.;
  vec3 rd = normalize(uCamF + ndc.x*uTanH*uAspect*uCamR + ndc.y*uTanH*uCamU);
  vec3 ro = uCamPos;
  float t=.05; vec2 h=vec2(0.); bool hit=false;
  for(int i=0;i<200;i++){
    h = map(ro+rd*t);
    if(abs(h.x)<.0004*t+.0002){ hit=true; break; }
    t += h.x*.92;
    if(t>420.) break;
    if(rd.y>0. && ro.y+rd.y*t>uSkyY) break;              // above everything and still climbing: sky
  }
  if(!hit && rd.y<-.0005){ t = (groundH(vec2(0.))-ro.y)/rd.y; if(t<1500.){ hit=true; h=vec2(0.,100.); } }
  if(!hit){ o0 = vec4(sky(rd), 1000.); o1 = vec4(.5,.5,.5,0.); return; }
  vec3 P = ro+rd*t; vec3 N = calcN(P,t); vec3 V = -rd;
  float m = h.y; float fig = floor(m/32.); float lm = m - fig*32.;
  bool hero = m<100.;
  vec3 alb = vec3(.3); float rough=.8; float spec=.04; vec3 emis=vec3(0.);
  float visor = 0.;
  if(m>=100. && m<101.){ // frosted ground
    float g = fbm(P.xz*3.);
    alb = vec3(.36,.39,.44)*(.75+.5*g);
    vec2 e=vec2(.02,0.);
    float hx = fbm((P.xz+e.xy)*3.), hz = fbm((P.xz+e.yx)*3.);
    N = normalize(N + vec3(g-hx,0.,g-hz)*1.6);
    rough=.7; spec=.05;
  } else if(m>200.){ // crowd
    float id = m-200.;
    float tone = .14+.06*hash31(floor(P*1.3));
    alb = vec3(tone,tone*1.03,tone*1.09);
    if(id>1.5&&id<2.5){ alb=vec3(.34,.35,.37); spec=.12; rough=.35; }
    if(id>2.5&&id<3.5){ alb=vec3(.01); spec=.5; rough=.08; visor=1.; }
    if(id>3.5&&id<4.5){ alb=vec3(.1,.1,.11); }
    if(id>4.5&&id<5.5){ alb=vec3(.05); emis=vec3(1.,.42,.1)*3.2; }
    if(id>5.5){ alb=vec3(.07); }
  } else if(hero){
    if(lm<1.5){ alb=vec3(.4,.41,.43); }                  // suit fabric (lighter, readable)
    else if(lm<2.5){ alb=vec3(.09,.09,.1); }
    else if(lm<3.5){ // helmet shell or visor
      vec3 hc=uHead[int(fig)].xyz; vec3 hf=uHeadF[int(fig)].xyz; vec3 hd=normalize(P-hc);
      vec3 up=vec3(0.,1.,0.); float fy=dot(hd,up)-dot(hf,up)*dot(hd,hf);
      float v = smoothstep(.6,.7,dot(hd,hf));
      visor=v; alb = mix(vec3(.5,.51,.52), vec3(.008), v); spec=mix(.15,.6,v); rough=mix(.3,.05,v);
    }
    else if(lm<5.5){ alb=vec3(.14,.145,.15); rough=.6; }
    else if(lm<6.5){ alb=vec3(.05); emis=vec3(1.,.42,.1)*3.6; }
    else if(lm<7.5){ alb=vec3(.55,.68,.78); spec=.3; rough=.15; }  // ice block
    else { alb=vec3(.5); spec=.3; rough=.3; }
  }
  // ---- lighting ----
  vec3 L = uLampPos-P; float dl=length(L); L/=dl;
  float cone = smoothstep(.86,.97,dot(-L,uLampDir));
  float sh = cone>0.? shadow(P+N*.035, L, 40.) : 0.;
  float dif = max(dot(N,L),0.);
  float ao = calcAO(P,N);
  vec3 col = alb*uLampCol*dif*sh*cone*2.2;
  // rim from the backlight
  float rim = pow(1.-max(dot(N,V),0.),3.)*max(dot(L,-V)+.25,0.);
  float shR = (cone>0. && rim>.004)? shadow(P+N*.06+L*.08, L, 40.) : 0.;
  col += uLampCol*rim*max(sh,shR*.8)*cone*.9*(hero?1.4:1.);
  vec3 H = normalize(L+V);
  col += uLampCol*pow(max(dot(N,H),0.), mix(8.,600.,1.-rough))*spec*sh*cone*6.;
  // ambient: starlight above, faint warm bounce from the crowd's batteries near the road edges
  vec3 amb = mix(vec3(.008,.01,.014), vec3(.02,.03,.055), N.y*.5+.5);
  amb += vec3(.05,.022,.006)*smoothstep(3.6,6.,abs(P.x))*smoothstep(1.8,.3,P.y)*(.6+.4*N.y);
  col += alb*amb*ao;
  // hero batteries as point lights (the warmth the film is about)
  for(int i=0;i<4;i++){
    if(uBatt[i].w<=0.) continue;
    vec3 bl = uBatt[i].xyz-P; float bd=length(bl); bl/=bd;
    col += alb*vec3(1.,.45,.12)*uBatt[i].w*max(dot(N,bl)*.7+.3,0.)/(1.+bd*bd*30.);
  }
  // visor / glossy reflection
  if(visor>0. || spec>.2){
    vec3 R = reflect(-V,N);
    float fr = .04+.96*pow(1.-max(dot(N,V),0.),5.);
    col += sky(R)*mix(.4,1.,fr)*(visor>0.?1.:.35)*spec;
  }
  col += emis;
  // ice held against the lamp: light passes through it
  if(hero && lm>6.5 && lm<7.5){
    float tr = pow(max(dot(rd,L),0.),4.)*cone;
    col += uLampCol*(tr*1.7 + .2*pow(1.-max(dot(N,V),0.),2.)) + vec3(.6,.8,1.)*.04*fbm3(P*30.);
  }
  // frost glitter
  if(m>=100. && m<101.){
    float gl = step(.985,hash31(floor(P*55.)))*pow(max(dot(reflect(-L,N),V),0.),6.)*sh*cone;
    col += uLampCol*gl*1.5;
  }
  // height fog with in-scattering toward the lamp
  float fogAmt = 1.-exp(-t*.0065*exp(-max(P.y,0.)*.15));
  vec3 ldir = normalize(uLampPos-uCamPos);
  float ph = .2+2.4*pow(max(dot(rd,ldir),0.),14.);
  vec3 fogC = vec3(.008,.012,.022) + uLampCol*.009*ph;
  col = mix(col, fogC, fogAmt);
  o0 = vec4(col, t);
  o1 = vec4(N*.5+.5, m/256.);
}`;
