/* ---------- 10 · GLSL ----------
 * State per cell (all RGBA32F, ping-ponged):
 *   A = f1..f4  (E,N,W,S populations)      B = f5..f8 (NE,NW,SW,SE)
 *   C = (f0, wet flag, ux, uy)             P = (pigment amount in water rgb, stroke dry-coverage)
 *   F = (fixed pigment absorbance rgb, tide-line stain)
 * Paper (RGBA8 at sim res): r fibre density, g surface height, b pinning noise, a blocking.
 */
const GLSL_HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
const GLSL_LBM = `
const ivec2 E[9] = ivec2[9](ivec2(0,0),ivec2(1,0),ivec2(0,1),ivec2(-1,0),ivec2(0,-1),ivec2(1,1),ivec2(-1,1),ivec2(-1,-1),ivec2(1,-1));
const float W[9] = float[9](0.4444444,0.1111111,0.1111111,0.1111111,0.1111111,0.0277778,0.0277778,0.0277778,0.0277778);
const int OPP[9] = int[9](0,3,4,1,2,7,8,5,6);
uniform ivec2 uSize;
bool inside(ivec2 q){ return q.x>=0 && q.y>=0 && q.x<uSize.x && q.y<uSize.y; }
`;
const GLSL_HASH = `
uint pcg(uint v){ uint s = v*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h1(uint v){ return float(pcg(v)) * (1.0/4294967295.0); }
float vn1(float x, uint seed){
  float i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  uint ii = uint(int(i) + 65536);
  return mix(h1(ii*1664525u ^ seed), h1((ii+1u)*1664525u ^ seed), f);
}
`;

/* Fused stream + collide. Pull scheme over post-collision populations, partial bounce-back
 * by paper blocking, dry cells are walls until the wet front "unpins" them. */
const FS_FLUID = GLSL_HEAD + GLSL_LBM + `
uniform sampler2D uA, uB, uC, uPaper;
uniform float uTau, uFric, uEvap, uEvapEdge, uTheta, uDryThr, uMaxU;
uniform vec2 uAccel;
uniform vec4 uBlow;   // pos.xy (cells), dir.xy
uniform vec2 uBlowP;  // radius, strength
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void main(){
  ivec2 P = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(uA,P,0), b = texelFetch(uB,P,0), c = texelFetch(uC,P,0);
  vec4 pp = texelFetch(uPaper,P,0);
  float fs[9];
  fs[0]=c.x; fs[1]=a.x; fs[2]=a.y; fs[3]=a.z; fs[4]=a.w; fs[5]=b.x; fs[6]=b.y; fs[7]=b.z; fs[8]=b.w;
  bool wet = c.y > 0.5;
  float f[9]; f[0] = fs[0];
  float nWet = 0.0, nDry = 0.0, push = 0.0;
  for(int i=1;i<9;i++){
    ivec2 Q = P - E[i];
    float fin = 0.0, kq = 1.0; bool qw = false;
    if(inside(Q)){
      vec4 cq = texelFetch(uC,Q,0);
      qw = cq.y > 0.5;
      if(qw){
        vec4 v = i < 5 ? texelFetch(uA,Q,0) : texelFetch(uB,Q,0);
        fin = v[i < 5 ? i-1 : i-5];
        kq = texelFetch(uPaper,Q,0).a;
      }
    }
    if(qw){
      // water reaching P along E[i]: gravity and breath favour fronts that run downhill / downwind
      vec2 ei = vec2(E[i]) * (i < 5 ? 1.0 : 0.7071);
      float bias = 1.0 + 55.0*dot(ei, uAccel) + 14.0*dot(ei, uBlow.zw)*uBlowP.y*exp(-dot(vec2(P)+0.5-uBlow.xy, vec2(P)+0.5-uBlow.xy)/(uBlowP.x*uBlowP.x*4.0));
      nWet += 1.0; push = max(push, fin / W[i] * max(bias, 0.2));
    } else nDry += 1.0;
    if(wet){
      f[i] = qw ? mix(fin, fs[OPP[i]], 0.5*(pp.a + kq)) : fs[OPP[i]];
    } else f[i] = 0.0;
  }
  if(wet){
    float rho = 0.0; vec2 m = vec2(0.0);
    for(int i=0;i<9;i++){ rho += f[i]; m += f[i]*vec2(E[i]); }
    float rho2 = rho - uEvap - uEvapEdge * nDry * 0.125;
    if(rho2 < uDryThr){ oA = vec4(0.0); oB = vec4(0.0); oC = vec4(0.0); return; }
    vec2 u = m / max(rho, 1e-4);
    vec2 d = vec2(P) + 0.5 - uBlow.xy;
    float g = uBlowP.y > 0.0 ? exp(-dot(d,d)/(uBlowP.x*uBlowP.x)) : 0.0;
    u = u*(1.0 - uFric) + uAccel + uBlow.zw * (uBlowP.y * g);
    float um = length(u); if(um > uMaxU) u *= uMaxU/um;
    float sc = rho2 / rho, uu = dot(u,u), it = 1.0/uTau;
    for(int i=0;i<9;i++){
      float eu = dot(vec2(E[i]), u);
      float feq = W[i]*rho2*(1.0 + 3.0*eu + 4.5*eu*eu - 1.5*uu);
      float fi = f[i]*sc;
      f[i] = fi - (fi - feq)*it;
    }
    oA = vec4(f[1],f[2],f[3],f[4]); oB = vec4(f[5],f[6],f[7],f[8]); oC = vec4(f[0], 1.0, u);
  } else {
    vec2 d = vec2(P) + 0.5 - uBlow.xy;
    float g = uBlowP.y > 0.0 ? exp(-dot(d,d)/(uBlowP.x*uBlowP.x*2.0)) : 0.0;
    float th = uTheta * mix(1.3, 0.5, pp.r) * (0.55 + 0.9*pp.b);
    th *= (1.0 - 0.09*max(nWet - 1.0, 0.0)) * (1.0 - 0.35*g);
    bool now = nWet > 0.0 && push > th;
    oA = vec4(0.0); oB = vec4(0.0); oC = vec4(0.0, now ? 1.0 : 0.0, 0.0, 0.0);
  }
}`;

/* Conservative upwind transport of pigment amount on face velocities, settling into fibres,
 * gentle re-dissolving, tide-line stain at the pinned front, full deposit on drying. */
const FS_PIGMENT = GLSL_HEAD + GLSL_LBM + `
uniform sampler2D uCo, uA, uB, uC, uP, uF, uPaper;
uniform float uDep, uLift, uStain;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oF;
void main(){
  ivec2 P = ivec2(gl_FragCoord.xy);
  vec4 cn = texelFetch(uC,P,0), pv = texelFetch(uP,P,0), fv = texelFetch(uF,P,0);
  float wetO = texelFetch(uCo,P,0).y;
  vec3 M = pv.rgb;
  if(cn.y > 0.5){
    vec3 dM = vec3(0.0); float nd = 0.0;
    for(int i=1;i<5;i++){
      ivec2 Q = P + E[i];
      if(inside(Q)){
        vec4 cq = texelFetch(uC,Q,0);
        if(cq.y > 0.5){
          float uf = dot(0.5*(cn.zw + cq.zw), vec2(E[i]));
          dM -= uf > 0.0 ? uf*M : uf*texelFetch(uP,Q,0).rgb;
        } else nd += 1.0;
      } else nd += 1.0;
    }
    M = max(M + dM, 0.0);
    vec4 pp = texelFetch(uPaper,P,0);
    vec4 a = texelFetch(uA,P,0), b = texelFetch(uB,P,0);
    float rho = cn.x + a.x+a.y+a.z+a.w + b.x+b.y+b.z+b.w;
    float g = min(uDep * (0.75 + 0.35*pp.r) * mix(1.3, 0.75, pp.g) / (0.22 + rho), 0.5);
    vec3 dep = M*g;
    M -= dep; fv.rgb += dep;
    vec3 lift = fv.rgb * uLift;
    fv.rgb -= lift; M += lift;
    fv.a = min(fv.a + uStain*nd, 1.0);
  } else {
    if(wetO > 0.5) fv.rgb += M;
    M = vec3(0.0);
  }
  oP = vec4(M, pv.a); oF = fv;
}`;

/* Brush footprint shared by both injection passes. A segment carries the brush from one pose to
 * the next. Each pose is a tuft lying on the paper: a round belly under the handle and a fine tip
 * trailing at some offset, joined by their tangents into a teardrop. With the tip running behind
 * the belly the stroke is centred (中锋); with the tip out to one side (侧锋) that edge comes out
 * crisp and dark while the dragging belly breaks up into 飞白. Marks that are not brush strokes
 * (drops, veins, pools) have no tip offset and reduce to round capsules. */
const GLSL_BRUSH = GLSL_HASH + `
#define MAXSEG 24
uniform vec4 uSegA[MAXSEG]; uniform vec4 uSegB[MAXSEG]; uniform vec4 uSegC[MAXSEG]; uniform vec4 uSegD[MAXSEG];
uniform int uSegN; uniform vec4 uBox; uniform uint uSeed;
uniform float uTipAmt, uTipConc;
uniform int uMode; uniform sampler2D uMask; uniform vec4 uMaskRect; uniform vec3 uMaskP; uniform float uMaskConc;
float bristle(float s){
  float n = 0.5*vn1(s*6.5 + 11.0, uSeed) + 0.32*vn1(s*17.0 + 3.0, uSeed*7u + 1u) + 0.18*vn1(s*43.0, uSeed*13u + 5u);
  return 0.5 + (n - 0.5)*1.75;             // spread the clumps, so a drying brush thins out instead of cutting off
}
// Round cone from a belly (radius ra, at the origin) to a tip (radius rt, at ba).
// Returns signed distance and the position along the tuft: 0 belly, 1 tip.
vec2 tuft(vec2 p, vec2 ba, float ra, float rt){
  float L = length(ba);
  if(L < 0.05 || ra - rt >= L) return vec2(length(p) - ra, 0.0);
  vec2 u = ba/L, q = vec2(abs(p.x*u.y - p.y*u.x), dot(p, u));
  float b = (ra - rt)/L, a = sqrt(1.0 - b*b), k = dot(q, vec2(-b, a));
  if(k < 0.0) return vec2(length(q) - ra, 0.0);
  if(k > a*L) return vec2(length(q - vec2(0.0, L)) - rt, 1.0);
  return vec2(dot(q, vec2(a, b)) - ra, k/(a*L));
}
vec2 poseAt(vec2 x, vec4 A, vec4 B, vec4 D, float t){
  float r = max(mix(B.x, B.y, t), 0.4);
  return tuft(x - mix(A.xy, A.zw, t), mix(D.xy, D.zw, t), r, max(r*(0.16 + 0.3*max(mix(B.z, B.w, t), 0.0)), 0.4));
}
// x: water target, y: concentration, z: dry deposit, w: how fully the brush's ink replaces what is there
vec4 footprint(vec2 x, vec4 pp){
  vec4 best = vec4(0.0);
  if(uMode == 0){
    for(int k=0;k<MAXSEG;k++){
      if(k >= uSegN) break;
      vec4 A = uSegA[k], B = uSegB[k], C = uSegC[k], D = uSegD[k];
      // the moment this point is nearest the belly, and nearest the tip
      vec2 dB = A.zw - A.xy, T0 = A.xy + D.xy, dT = A.zw + D.zw - T0;
      float LB = dot(dB,dB), LT = dot(dT,dT);
      float tt = LT > 1e-6 ? clamp(dot(x - T0, dT)/LT, 0.0, 1.0) : 1.0;
      float tb = LB > 1e-6 ? clamp(dot(x - A.xy, dB)/LB, 0.0, 1.0) : tt;
      // candidate moments: both ends (the tuft may swell or shrink on the way) and the closest pass
      vec2 h0 = poseAt(x, A, B, D, 0.0), h = poseAt(x, A, B, D, 1.0);
      float t = 1.0, ti = tb;
      if(h0.x < h.x){ h = h0; t = 0.0; }
      for(int i=0;i<4;i++){
        vec2 hi = poseAt(x, A, B, D, ti);
        if(hi.x < h.x){ h = hi; t = ti; }
        float tn = mix(tb, tt, hi.y);
        if(abs(tn - ti) < 0.01) break;
        ti = tn;
      }
      float r = max(mix(B.x, B.y, t), 0.4), dry = mix(B.z, B.w, t);
      if(h.x > 1.0) continue;
      float cov = 1.0 - smoothstep(-1.1, 0.5, h.x);
      vec2 off = x - mix(A.xy, A.zw, t), ax = mix(D.xy, D.zw, t), mv = mix(dB, dT, h.y);
      float al = length(ax), ml = length(mv);
      vec2 u = al > 0.05 ? ax/al : vec2(0.0);
      vec2 m = ml > 0.02 ? mv/ml : (al > 0.05 ? u : vec2(1.0, 0.0));
      float s = (m.x*off.y - m.y*off.x) / r;                     // which hair passes here
      float along = al > 0.05 ? dot(off, u)/max(al, r*0.5) : 0.0;  // belly 0 .. tip 1
      float side = abs(m.x*u.y - m.y*u.x) * smoothstep(0.35, 1.3, al/r);
      dry = clamp(dry + side*mix(0.44, -0.14, smoothstep(-0.35, 0.75, along)), 0.0, 0.96);
      float press = smoothstep(0.0, 0.65, -h.x/r);               // contact pressure, 0 at the rim
      float br = bristle(s) + 0.5*(pp.g - 0.5);
      float need = dry*(1.18 - 0.26*press);
      float hair = smoothstep(need - 0.12, need + 0.02, br);
      float conc = mix(C.z, C.w, t);
      conc = mix(conc, uTipConc, uTipAmt*smoothstep(0.05, 0.95, along));
      float wcov = cov * mix(1.0, hair, min(dry*1.4, 1.0));
      // Hairs further back pass later and lay the last of the ink. A point under the starting pose
      // that nothing passes again already had its ink from the previous segment.
      float lay = wcov * max(smoothstep(0.0, 0.1, t), smoothstep(-1.1, 0.5, h0.x));
      best.y = best.x > 0.0 ? mix(best.y, conc, lay) : conc;
      best.x = max(best.x, mix(C.x, C.y, t)*wcov + 1e-5);
      best.z = max(best.z, cov*hair*dry);
      best.w = max(best.w, lay);
    }
  } else {
    vec2 m = (x - uMaskRect.xy) / uMaskRect.zw;
    if(m.x >= 0.0 && m.y >= 0.0 && m.x <= 1.0 && m.y <= 1.0){
      vec4 mk = texture(uMask, m);
      float on = step(mk.g, uMaskP.x) * step(uMaskP.x - uMaskP.y, mk.g);
      float cov = smoothstep(0.15, 0.7, mk.r) * on;
      float grain = smoothstep(0.25, 0.75, pp.g + 0.25);
      best = vec4(uMaskP.z * cov, uMaskConc, cov * (0.55 + 0.45 * grain), cov);
    }
  }
  return best;
}
bool outBox(vec2 x){ return x.x < uBox.x || x.y < uBox.y || x.x > uBox.z || x.y > uBox.w; }
`;

const FS_INJECT_FLUID = GLSL_HEAD + GLSL_BRUSH + `
uniform sampler2D uA, uB, uC, uPaper;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void main(){
  ivec2 P = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(uA,P,0), b = texelFetch(uB,P,0), c = texelFetch(uC,P,0);
  vec2 x = vec2(P) + 0.5;
  if(!outBox(x)){
    vec4 fp = footprint(x, texelFetch(uPaper,P,0));
    if(fp.x > 0.004){
      float rho = c.x + a.x+a.y+a.z+a.w + b.x+b.y+b.z+b.w;
      float dr = max(rho, fp.x) - rho;
      c.x += dr*0.4444444; a += dr*0.1111111; b += dr*0.0277778;
      if(fp.x > 0.012) c.y = 1.0;
    }
  }
  oA = a; oB = b; oC = c;
}`;

const FS_INJECT_PIG = GLSL_HEAD + GLSL_BRUSH + `
uniform sampler2D uA, uB, uC, uP, uF, uPaper;
uniform vec3 uPig; uniform float uMix, uDryK;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oF;
void main(){
  ivec2 P = ivec2(gl_FragCoord.xy);
  vec4 pv = texelFetch(uP,P,0), fv = texelFetch(uF,P,0);
  vec2 x = vec2(P) + 0.5;
  if(!outBox(x)){
    vec4 fp = footprint(x, texelFetch(uPaper,P,0));
    if(fp.w > 0.002){
      vec4 a = texelFetch(uA,P,0), b = texelFetch(uB,P,0), c = texelFetch(uC,P,0);
      float rho = c.x + a.x+a.y+a.z+a.w + b.x+b.y+b.z+b.w;
      if(c.y > 0.5) pv.rgb = mix(pv.rgb, uPig * (fp.y * rho), clamp(uMix * fp.w, 0.0, 1.0));
      float dd = fp.z * fp.y * uDryK;
      fv.rgb += uPig * max(dd - pv.a, 0.0);
      pv.a = max(pv.a, dd);
    }
  }
  oP = pv; oF = fv;
}`;

const FS_RESET_COV = GLSL_HEAD + `
uniform sampler2D uP, uF;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oF;
void main(){ ivec2 P = ivec2(gl_FragCoord.xy); oP = vec4(texelFetch(uP,P,0).rgb, 0.0); oF = texelFetch(uF,P,0); }`;

const FS_SNAP_SAVE = GLSL_HEAD + `
uniform sampler2D uA, uB, uC, uP, uF;
layout(location=0) out vec4 o1; layout(location=1) out vec4 o2;
void main(){
  ivec2 P = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(uA,P,0), b = texelFetch(uB,P,0), c = texelFetch(uC,P,0);
  float rho = c.y > 0.5 ? max(c.x + a.x+a.y+a.z+a.w + b.x+b.y+b.z+b.w, 1e-3) : 0.0;
  o1 = vec4(texelFetch(uP,P,0).rgb, rho); o2 = texelFetch(uF,P,0);
}`;
const FS_SNAP_FLUID = GLSL_HEAD + `
uniform sampler2D uS1;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void main(){
  float r = texelFetch(uS1, ivec2(gl_FragCoord.xy), 0).a;
  oA = vec4(r*0.1111111); oB = vec4(r*0.0277778); oC = vec4(r*0.4444444, r > 0.0 ? 1.0 : 0.0, 0.0, 0.0);
}`;
const FS_SNAP_PIG = GLSL_HEAD + `
uniform sampler2D uS1, uS2;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oF;
void main(){ ivec2 P = ivec2(gl_FragCoord.xy); oP = vec4(texelFetch(uS1,P,0).rgb, 0.0); oF = texelFetch(uS2,P,0); }`;

/* Coarse wet census: each output texel samples an 8×8 lattice inside its block. */
const FS_WET = GLSL_HEAD + `
uniform sampler2D uC; uniform ivec2 uSize; uniform ivec2 uOut;
out vec4 o;
void main(){
  ivec2 O = ivec2(gl_FragCoord.xy);
  vec2 blk = vec2(uSize) / vec2(uOut);
  float s = 0.0;
  for(int j=0;j<8;j++) for(int i=0;i<8;i++){
    ivec2 Q = ivec2((vec2(O) + (vec2(i,j)+0.5)/8.0) * blk);
    s += texelFetch(uC, min(Q, uSize-1), 0).y;
  }
  o = vec4(s/64.0, 0.0, 0.0, 1.0);
}`;

/* Final composite: Beer–Lambert pigment over lit paper, wet sheen, gold leaf, seal paste. */
const FS_RENDER = GLSL_HEAD + `
uniform sampler2D uA, uB, uC, uP, uF, uPaperD, uAux, uSeal;
uniform vec2 uSim, uDisp; uniform vec3 uLight; uniform vec4 uSealCol; uniform float uSheen;
in vec2 vUv; out vec4 o;
#ifdef MANUAL_BILERP
vec4 S(sampler2D t, vec2 uv){
  vec2 p = uv*uSim - 0.5; vec2 f = fract(p); ivec2 i = ivec2(floor(p));
  ivec2 m = ivec2(uSim) - 1;
  vec4 a = texelFetch(t, clamp(i, ivec2(0), m), 0), b = texelFetch(t, clamp(i+ivec2(1,0), ivec2(0), m), 0);
  vec4 c = texelFetch(t, clamp(i+ivec2(0,1), ivec2(0), m), 0), d = texelFetch(t, clamp(i+ivec2(1,1), ivec2(0), m), 0);
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
#else
vec4 S(sampler2D t, vec2 uv){ return texture(t, uv); }
#endif
float rhoAt(vec2 uv){ vec4 a = S(uA,uv), b = S(uB,uv), c = S(uC,uv); return c.x + dot(a, vec4(1.0)) + dot(b, vec4(1.0)); }
vec3 toLin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 toSrgb(vec3 c){ return pow(max(c, 0.0), vec3(1.0/2.2)); }
void main(){
  vec2 uv = vUv;
  vec4 pd = texture(uPaperD, uv);
  vec4 ax = texture(uAux, uv);
  vec2 dt = 1.0/uDisp, st = 1.0/uSim;
  float ax2 = texture(uAux, uv + vec2(3.7, 5.1)*dt).g;
  vec2 su = uv + (vec2(ax.g, ax2) - 0.5) * st * 2.2;
  vec4 Pv = S(uP, su), Fv = S(uF, su), Cv = S(uC, su);
  float rho = rhoAt(su);
  float wet = smoothstep(0.0, 0.25, Cv.y) * smoothstep(0.0, 0.06, rho);
  float hx = texture(uPaperD, uv + vec2(dt.x,0.0)).a - texture(uPaperD, uv - vec2(dt.x,0.0)).a;
  float hy = texture(uPaperD, uv + vec2(0.0,dt.y)).a - texture(uPaperD, uv - vec2(0.0,dt.y)).a;
  vec3 L = normalize(uLight);
  vec3 n = normalize(vec3(-hx*2.2, -hy*2.2, 1.0));
  float diff = 0.93 + 0.2*dot(n, L) - 0.2*L.z*0.5;
  vec3 paper = toLin(pd.rgb) * diff;
  vec3 ab = (Fv.rgb + Pv.rgb*1.12) * 1.35;
  ab *= 1.0 - 0.45*(ax.g - 0.5);
  ab += vec3(0.35, 0.5, 0.8) * Fv.a * 0.35;
  vec3 col = paper * exp(-ab);
  col *= 1.0 - 0.09*wet;
  // wet sheen: water film normal from the depth field
  if(rho > 0.02){
    float rx = rhoAt(su + vec2(st.x,0.0)) - rhoAt(su - vec2(st.x,0.0));
    float ry = rhoAt(su + vec2(0.0,st.y)) - rhoAt(su - vec2(0.0,st.y));
    vec3 wn = normalize(vec3(-rx*3.0, -ry*3.0, 1.0));
    vec3 H = normalize(L + vec3(0.0,0.0,1.0));
    float sp = pow(max(dot(wn, H), 0.0), 60.0) * smoothstep(0.15, 0.9, rho);
    col += vec3(0.9, 0.92, 1.0) * sp * uSheen * wet;
  }
  // dense dry ink keeps a faint lacquer gleam
  float dense = smoothstep(2.4, 4.5, Fv.g);
  vec3 H2 = normalize(L + vec3(0.0,0.0,1.0));
  col += vec3(0.05) * dense * pow(max(dot(n, H2), 0.0), 18.0);
  // gold leaf flecks: metallic, each flake tilted on its own
  if(ax.r > 0.01){
    vec3 fnrm = normalize(vec3((ax.b - 0.5)*1.4, (ax.a - 0.5)*1.4, 1.0));
    float g = pow(max(dot(fnrm, H2), 0.0), 26.0);
    vec3 gold = toLin(vec3(0.83, 0.66, 0.32)) * (0.55 + 0.35*dot(fnrm, L)) + vec3(1.0, 0.86, 0.55) * g * 1.4;
    float cover = ax.r * (1.0 - clamp(ab.g*0.25, 0.0, 0.85));
    col = mix(col, gold, cover);
  }
  // seal paste sits on top, opaque-ish, picking up paper relief
  float sa = texture(uSeal, uv).r;
  if(sa > 0.0){
    vec3 sc = toLin(uSealCol.rgb) * (0.86 + 0.28*pd.a) * diff;
    // gold paste (uSealCol.a): ground leaf in oil, each grain catching the lamp on its own
    if(uSealCol.a > 0.0){
      vec3 gn = normalize(vec3((ax.g - 0.5)*1.5 - hx*3.0, (ax2 - 0.5)*1.5 - hy*3.0, 1.0));
      sc = sc * (0.62 + 0.42*dot(gn, L)) + vec3(1.0, 0.84, 0.5) * pow(max(dot(gn, H2), 0.0), 24.0) * 0.55 * uSealCol.a;
    }
    col = mix(col, sc, clamp(sa, 0.0, 1.0) * 0.94);
  }
  o = vec4(toSrgb(col), 1.0);
}`;

/* Seal stamping: rotated quad, contact pressure from paper height and a low-frequency wobble. */
const VS_QUAD = `#version 300 es
uniform vec4 uRect; uniform float uRot; uniform float uAspect;
out vec2 vL; out vec2 vUv;
void main(){
  vec2 c[6] = vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
  vec2 l = c[gl_VertexID];
  vL = l;
  vec2 p = l * uRect.zw;
  float cs = cos(uRot), sn = sin(uRot);
  p = vec2(p.x*cs - p.y*sn/uAspect, p.x*sn*uAspect + p.y*cs);
  vec2 uv = uRect.xy + p;
  vUv = uv;
  gl_Position = vec4(uv*2.0 - 1.0, 0.0, 1.0);
}`;
const FS_SEAL = GLSL_HEAD + GLSL_HASH + `
uniform sampler2D uMaskT, uPaperD; uniform uint uSeed; uniform float uInk;
in vec2 vL; in vec2 vUv; out vec4 o;
void main(){
  vec2 m = vL*0.5 + 0.5;
  float a = texture(uMaskT, m).r;
  float h = texture(uPaperD, vUv).a;
  float wob = 0.5*vn1(m.x*3.0 + m.y*1.7, uSeed) + 0.5*vn1(m.y*4.0 - m.x*2.3 + 7.0, uSeed*3u);
  float contact = smoothstep(0.18, 0.62, h*0.75 + wob*0.45 + uInk - 0.15);
  o = vec4(a * contact);
}`;
