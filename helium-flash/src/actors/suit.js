import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G } from '../core/G.js';
import { COMMON } from '../core/glsl.js';

// ---------------------------------------------------------------------------
// Procedural pressure-suit figure. Parts: 0 fabric 1 visor 2 battery 3 shell/metal 4 boots+gloves 5 chest lamp 6 pack
// Limbs: 1 L leg 2 R leg 3 L arm 4 R arm (rotated in the vertex shader around hip / shoulder pivots)
// ---------------------------------------------------------------------------
export const PIVOT = { lLeg: [0.11, 0.93, 0], rLeg: [-0.11, 0.93, 0], lArm: [0.27, 1.42, 0], rArm: [-0.27, 1.42, 0] };
export const VISOR_CENTER = new THREE.Vector2(0.0, 1.63);

function tag(geo, part, limb) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
  g.setAttribute('aLimb', new THREE.Float32BufferAttribute(new Float32Array(n).fill(limb), 1));
  return g;
}
const M = (geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));
  geo.applyMatrix4(m); return geo;
};

export function buildSuitGeometry(hi = false, withVisor = true) {
  const cs = hi ? [6, 18] : [2, 7], ss = hi ? [36, 24] : [9, 6];
  const parts = [];
  for (const side of [1, -1]) {
    const leg = side > 0 ? 1 : 2, arm = side > 0 ? 3 : 4;
    parts.push(tag(M(new THREE.CapsuleGeometry(0.085, 0.72, cs[0], cs[1]), { p: [0.11 * side, 0.5, 0] }), 0, leg));
    parts.push(tag(M(new THREE.BoxGeometry(0.15, 0.12, 0.27), { p: [0.11 * side, 0.06, 0.03] }), 4, leg));
    parts.push(tag(M(new THREE.CapsuleGeometry(0.062, 0.5, cs[0], cs[1]), { p: [0.285 * side, 1.12, 0], r: [0, 0, 0.07 * side] }), 0, arm));
    parts.push(tag(M(new THREE.SphereGeometry(0.068, ss[0] / 2, ss[1] / 2), { p: [0.31 * side, 0.8, 0.01], s: [0.9, 1.15, 1] }), 4, arm));
    parts.push(tag(M(new THREE.CylinderGeometry(0.07, 0.07, 0.05, cs[1]), { p: [0.3 * side, 0.9, 0.0] }), 3, arm));
  }
  parts.push(tag(M(new THREE.CapsuleGeometry(0.19, 0.38, cs[0], cs[1]), { p: [0, 1.17, 0], s: [1, 1, 0.74] }), 0, 0));
  parts.push(tag(M(new THREE.BoxGeometry(0.37, 0.5, 0.16), { p: [0, 1.2, -0.2] }), 6, 0));
  parts.push(tag(M(new THREE.CylinderGeometry(0.052, 0.052, 0.27, hi ? 20 : 8), { p: [0, 1.16, -0.3] }), 2, 0));
  parts.push(tag(M(new THREE.TorusGeometry(0.06, 0.012, 6, hi ? 20 : 8), { p: [0, 1.29, -0.3], r: [Math.PI / 2, 0, 0] }), 3, 0));
  parts.push(tag(M(new THREE.TorusGeometry(0.06, 0.012, 6, hi ? 20 : 8), { p: [0, 1.03, -0.3], r: [Math.PI / 2, 0, 0] }), 3, 0));
  parts.push(tag(M(new THREE.BoxGeometry(0.06, 0.028, 0.03), { p: [0.085, 1.36, 0.135] }), 5, 0));
  parts.push(tag(M(new THREE.TorusGeometry(0.13, 0.032, 6, hi ? 28 : 10), { p: [0, 1.47, 0], r: [Math.PI / 2, 0, 0] }), 3, 0));
  // helmet shell: back hemisphere-ish so the visor reads as a window
  if (withVisor) parts.push(tag(M(new THREE.SphereGeometry(0.172, ss[0], ss[1]), { p: [0, 1.6, 0] }), 3, 0));
  else {
    // open-faced shell for close-ups: the window matches the visor
    const a = Math.PI / 2 - 0.95, L = 1.9;
    parts.push(tag(M(new THREE.SphereGeometry(0.172, ss[0], ss[1], a + L, Math.PI * 2 - L, 0, Math.PI), { p: [0, 1.6, 0] }), 3, 0));
    parts.push(tag(M(new THREE.SphereGeometry(0.172, 16, 6, a, L, 0, 0.8), { p: [0, 1.6, 0] }), 3, 0));
    parts.push(tag(M(new THREE.SphereGeometry(0.172, 16, 8, a, L, 1.95, Math.PI - 1.95), { p: [0, 1.6, 0] }), 3, 0));
    parts.push(tag(M(new THREE.TorusGeometry(0.15, 0.008, 6, 40, Math.PI * 2), { p: [0, 1.6, 0.07], s: [1.05, 0.8, 1] }), 3, 0));
  }
  if (withVisor) parts.push(tag(M(buildVisorGeo(hi, 0.176)), 1, 0));
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  return g;
}

export function buildVisorGeo(hi, r = 0.18) {
  const g = new THREE.SphereGeometry(r, hi ? 48 : 10, hi ? 32 : 6, Math.PI / 2 - 0.95, 1.9, 0.8, 1.15);
  g.translate(0, 1.6, 0);
  return g;
}

const CRACK = /* glsl */ `
float crackPattern(vec2 q, float seed, float grow){
  if(grow<=0.0) return 0.0;
  float r=length(q); float a=atan(q.y,q.x); float rays=0.0;
  for(int k=0;k<9;k++){ float fk=float(k);
    float ang = fk/9.0*6.2831 + (hash11(seed+fk*1.7)-0.5)*0.6;
    float len = (0.35+0.65*hash11(seed*3.1+fk))*0.2*grow;
    vec2 dir=vec2(cos(ang),sin(ang));
    float t=clamp(dot(q,dir),0.0,len);
    vec2 wob=vec2(-dir.y,dir.x)*sin(t*90.0+fk*3.0)*0.004;
    float d=length(q-(dir*t+wob));
    rays=max(rays, smoothstep(0.0024,0.0,d)*smoothstep(len,len*0.7,t));
  }
  float rings=0.0;
  for(int k=0;k<3;k++){ float fk=float(k); float rr=(0.016+fk*0.021)*grow;
    float segm=step(0.4, hash11(floor(a*4.0+fk*3.0)+seed));
    rings=max(rings, smoothstep(0.0019,0.0,abs(r-rr))*segm);
  }
  float star = smoothstep(0.01,0.0,r)*grow;
  return clamp(max(max(rays,rings*step(0.02,grow)),star),0.0,1.0);
}`;

// ------------------------------- body material -------------------------------
function bodyShaders({ hero = false, shadow = false } = {}) {
  const vs = /* glsl */ `
  ${COMMON}
  attribute float aPart; attribute float aLimb;
  #ifdef HERO
    uniform vec4 uArm; uniform float uWalkPhase; uniform float uWalkAmpH; uniform float uHHeat; uniform float uHFrost; uniform float uHBatt; uniform float uHSeed; uniform float uSway; uniform float uBattGone;
  #else
    attribute vec4 aInfo; attribute vec4 aInfo2;
    uniform float uWalkTime; uniform float uWalkRate; uniform float uWalkAmp; uniform float uHeatModel; uniform float uBattGroup;
  #endif
  varying vec3 vN; varying vec3 vP; varying vec3 vL; varying float vPart; varying float vHeat; varying float vFrost; varying float vBatt; varying float vSeed; varying float vCrack;
  vec3 rotX(vec3 v,float a){ float c=cos(a),s=sin(a); return vec3(v.x, c*v.y-s*v.z, s*v.y+c*v.z); }
  vec3 rotZ(vec3 v,float a){ float c=cos(a),s=sin(a); return vec3(c*v.x-s*v.y, s*v.x+c*v.y, v.z); }
  void main(){
    float seed, heat, frost, batt, crack=0.0, phase, amp, sway; vec4 arm;
    #ifdef HERO
      seed=uHSeed; heat=uHHeat; frost=uHFrost; batt=uHBatt; phase=uWalkPhase; amp=uWalkAmpH; arm=uArm; sway=uSway;
    #else
      seed=aInfo.x; phase=aInfo.z + uWalkTime*uWalkRate; amp=aInfo.w*uWalkAmp;
      float alive=aInfo2.w;
      if(uHeatModel>0.5 && alive<0.5){
        float thr=0.06+0.78*(1.0-aInfo.y)+seed*0.14;
        float dead=smoothstep(thr,thr+0.07,uHeatClock);
        heat=mix(0.92,0.08,dead); frost=smoothstep(thr,thr+0.45,uHeatClock);
      } else { heat=0.9; frost=0.0; }
      frost=max(frost, uFrostAll*(1.0-alive));
      batt = alive>0.5 ? 1.0 : uBattGroup*(1.0-smoothstep(aInfo2.x, aInfo2.x+0.35, uTime));
      crack = smoothstep(aInfo2.z, aInfo2.z+0.3, uTime);
      arm = vec4(0.0,0.0,aInfo2.y,0.0);
      sway = heat>0.5 ? 1.0 : 0.0;
    #endif
    vec3 p=position, n=normal;
    #ifdef HERO
      if(uBattGone>0.5 && aPart>1.5 && aPart<2.5) p = vec3(0.0,1.16,-0.27);
    #endif
    if(aLimb>0.5){
      vec3 piv; float ax=0.0, az=0.0;
      if(aLimb<1.5){ piv=vec3(0.11,0.93,0.0); ax= sin(phase)*amp; }
      else if(aLimb<2.5){ piv=vec3(-0.11,0.93,0.0); ax=-sin(phase)*amp; }
      else if(aLimb<3.5){ piv=vec3(0.27,1.42,0.0); ax=-sin(phase)*amp*0.8+arm.x; az=arm.y; }
      else { piv=vec3(-0.27,1.42,0.0); ax= sin(phase)*amp*0.8+arm.z; az=-arm.w; }
      p = piv + rotX(rotZ(p-piv, az), ax); n = rotX(rotZ(n, az), ax);
    }
    p.x += sin(uTime*1.1+seed*40.0)*0.012*sway*smoothstep(0.0,1.6,p.y);
    #ifdef HERO
      vec4 w = modelMatrix*vec4(p,1.0); vN = normalize(mat3(modelMatrix)*n);
    #else
      vec4 w = modelMatrix*instanceMatrix*vec4(p,1.0); vN = normalize(mat3(modelMatrix)*mat3(instanceMatrix)*n);
    #endif
    #ifdef SHADOW
      w.xyz -= uSunDir*(w.y-0.03)/max(uSunDir.y,0.05);
    #endif
    vP=w.xyz; vL=position; vPart=aPart; vHeat=heat; vFrost=frost; vBatt=batt; vSeed=seed; vCrack=crack;
    gl_Position = projectionMatrix*viewMatrix*w;
  }`;
  const fs = shadow ? /* glsl */ `
  ${COMMON}
  varying vec3 vP;
  void main(){ gl_FragColor = vec4(0.0,0.0,0.0, uShadow*(1.0-uThermal)); }` : /* glsl */ `
  ${COMMON}
  ${CRACK}
  uniform vec3 uTint;
  varying vec3 vN; varying vec3 vP; varying vec3 vL; varying float vPart; varying float vHeat; varying float vFrost; varying float vBatt; varying float vSeed; varying float vCrack;
  void main(){
    vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
    vec3 V=normalize(cameraPosition-vP); float dist=length(cameraPosition-vP);
    int part=int(vPart+0.5);
    vec3 alb=uTint; float rough=0.75, spec=0.12; vec3 emis=vec3(0.0);
    float fab = fbm(vL.xy*14.0+vL.z*9.0+vSeed*17.0);
    if(part==0){ alb*=0.75+0.5*fab; float seam=smoothstep(0.46,0.5,abs(fract(vL.y*5.0+0.25)-0.5)); alb*=1.0-seam*0.35; }
    else if(part==2){ alb=vec3(0.08); emis=vec3(1.0,0.42,0.1)*2.6*vBatt*uWarm; spec=0.6; rough=0.2; }
    else if(part==3){ alb=vec3(0.24,0.25,0.27)*(0.85+0.3*fab); spec=0.45; rough=0.35; }
    else if(part==4){ alb=vec3(0.05,0.05,0.055); }
    else if(part==5){ alb=vec3(0.1); emis=vec3(1.0,0.55,0.2)*3.0*vBatt*uWarm; }
    else if(part==6){ alb=vec3(0.1,0.11,0.12)*(0.8+0.4*fab); spec=0.3; rough=0.4; }
    float fr = clamp(vFrost*(0.5+0.75*fbm(vL.xy*22.0+vL.z*13.0+vSeed*5.0)),0.0,1.0);
    vec3 col;
    if(part==1){
      vec3 R=reflect(-V,N); float fres=0.05+0.95*pow(1.0-max(dot(N,V),0.0),5.0);
      col = envColor(R)*(0.3+fres) + vec3(0.01);
      vec2 imp = vec2(hash11(vSeed*7.0)-0.5, hash11(vSeed*9.0)-0.5)*0.08;
      float c = crackPattern(vL.xy-vec2(0.0,1.63)-imp, vSeed*13.0, vCrack);
      col += vec3(0.7,0.8,0.9)*c*(0.25+uSunInt*0.4+length(uKeyColor)*0.02);
      fr = max(fr, c*0.4*vCrack);
      col = mix(col, shade(vec3(0.8,0.86,0.93),N,vP,V,0.3,0.7), fr);
    } else {
      alb = mix(alb, vec3(0.78,0.84,0.92), fr); spec=mix(spec,0.7,fr); rough=mix(rough,0.3,fr);
      col = shade(alb,N,vP,V,rough,spec) + emis;
      float gb=length(vL-vec3(0.0,1.16,-0.32)); col += alb*vec3(1.0,0.42,0.1)*vBatt*uWarm*0.25*exp(-gb*9.0);
      float gc=length(vL-vec3(0.085,1.36,0.15)); col += alb*vec3(1.0,0.55,0.2)*vBatt*uWarm*0.9*exp(-gc*9.0);
    }
    float sp = step(0.982, hash31(floor(vL*240.0)))*fr*smoothstep(45.0, 8.0, dist);
    col += uSunColor*uSunInt*sp*pow(max(dot(reflect(-V,N),uSunDir),0.0),3.0)*1.5;
    float h = vHeat*(part==1?0.97:0.86) + (part==2? vBatt*0.12 : 0.0);
    gl_FragColor = vec4(finalize(col,h,dist),1.0);
  }`;
  return { vs, fs };
}

export function makeBodyMaterial({ hero = false, shadow = false, tint = [0.2, 0.21, 0.23] } = {}) {
  const { vs, fs } = bodyShaders({ hero, shadow });
  const uniforms = {
    ...G,
    uTint: { value: new THREE.Color(...tint) },
    uWalkTime: { value: 0 }, uWalkRate: { value: 0 }, uWalkAmp: { value: 0 }, uHeatModel: { value: 0 }, uBattGroup: { value: 1 },
    uArm: { value: new THREE.Vector4() }, uWalkPhase: { value: 0 }, uWalkAmpH: { value: 0 },
    uHHeat: { value: 0.9 }, uHFrost: { value: 0 }, uHBatt: { value: 1 }, uHSeed: { value: 0.3 }, uSway: { value: 1 }, uBattGone: { value: 0 },
  };
  const defines = {};
  if (hero) defines.HERO = '';
  if (shadow) defines.SHADOW = '';
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, defines });
  if (shadow) {
    Object.assign(mat, {
      transparent: true, depthWrite: false,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
  }
  return mat;
}

// ------------------------------- hero rig -------------------------------
function buildFaceGeo({ beard = false, brow = 0.35, child = false }) {
  const parts = [];
  const P = (geo, part, o) => parts.push(tag(M(geo, o), part, 0));
  P(new THREE.SphereGeometry(1, 40, 30), 10, { p: [0, 1.6, -0.005], s: [0.102, child ? 0.122 : 0.13, 0.112] });
  P(new THREE.SphereGeometry(0.014, 12, 10), 10, { p: [0, 1.598, 0.106], s: [0.8, 1.5, 1] });
  for (const s of [1, -1]) {
    P(new THREE.SphereGeometry(0.0165, 18, 14), 11, { p: [0.034 * s, 1.626, 0.094], s: [1, 0.8, 0.8] });
    P(new THREE.SphereGeometry(0.0082, 14, 12), 12, { p: [0.034 * s, 1.626, 0.106] });
    P(new THREE.BoxGeometry(0.036, 0.0055, 0.008), 13, { p: [0.034 * s, 1.652, 0.104], r: [0, 0, brow * s] });
    P(new THREE.SphereGeometry(0.02, 10, 8), 10, { p: [0.098 * s, 1.6, 0.0], s: [0.4, 1, 0.7] });
  }
  P(new THREE.BoxGeometry(0.036, 0.005, 0.01), 13, { p: [0, 1.553, 0.104] });
  if (beard) P(new THREE.SphereGeometry(1, 20, 14), 14, { p: [0, 1.53, 0.055], s: [0.085, 0.06, 0.065] });
  return mergeGeometries(parts);
}

function faceMaterial(skin) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uSkin: { value: new THREE.Color(...skin) }, uGlow: { value: 1 }, uHHeat: { value: 0.9 }, uFaceFrost: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aPart; varying vec3 vN; varying vec3 vNL; varying vec3 vP; varying float vPart; varying vec3 vL;
      void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vNL=normal; vPart=aPart; vL=position;
        gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform vec3 uSkin; uniform float uGlow; uniform float uHHeat; uniform float uFaceFrost;
      varying vec3 vN; varying vec3 vNL; varying vec3 vP; varying float vPart; varying vec3 vL;
      void main(){
        vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP); float d=length(cameraPosition-vP);
        int part=int(vPart+0.5); vec3 alb=uSkin; float spec=0.15, rough=0.6;
        if(part==11){ alb=vec3(0.62,0.6,0.58); spec=1.2; rough=0.05; }
        else if(part==12){ alb=vec3(0.03,0.025,0.02); spec=2.0; rough=0.02; }
        else if(part==13){ alb=vec3(0.04,0.035,0.03); }
        else if(part==14){ alb=vec3(0.55,0.55,0.56)*(0.7+0.5*vnoise(vL.xy*900.0)); rough=0.9; }
        else { alb*=0.88+0.2*fbm3(vL.xy*70.0+vL.z*40.0); }
        float blue = uFaceFrost; alb = mix(alb, alb*vec3(0.55,0.65,0.85), blue);
        vec3 c = shade(alb,N,vP,V,rough,spec)*0.35;
        float under = pow(max(dot(normalize(vNL), normalize(vec3(0.2,-0.8,0.55))),0.0), 2.5);
        float rimF = pow(1.0-max(dot(N,V),0.0), 2.5);
        c += alb*vec3(1.0,0.45,0.12)*under*uGlow*uWarm*0.9 + alb*uAmbSky*rimF*2.5;
        if(part==12||part==11){ c += vec3(1.0,0.6,0.3)*pow(max(dot(reflect(-V,N),normalize(vec3(0.1,-0.5,0.85))),0.0),60.0)*uGlow*uWarm*1.6 + vec3(0.6,0.7,0.9)*pow(max(dot(reflect(-V,N),normalize(vec3(-0.3,0.6,0.7))),0.0),40.0)*(uAmbSky.b*6.0+uSunInt*0.3); }
        gl_FragColor=vec4(finalize(c, uHHeat, d),1.0);
      }`,
  });
}

function visorMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...G, uCrackGrow: { value: 0 }, uCrackSeed: { value: 3.0 }, uImpact: { value: new THREE.Vector2(0.02, 1.645) },
      uHFrost: { value: 0 }, uFrostIn: { value: 0 }, uEnv: { value: null }, uUseEnv: { value: 0 }, uReflect: { value: 1 }, uHHeat: { value: 0.9 }, uClear: { value: 0.16 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vP; varying vec3 vL;
      void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vL=position; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      ${CRACK}
      uniform float uCrackGrow; uniform float uCrackSeed; uniform vec2 uImpact; uniform float uHFrost; uniform float uFrostIn;
      uniform samplerCube uEnv; uniform float uUseEnv; uniform float uReflect; uniform float uHHeat; uniform float uClear;
      varying vec3 vN; varying vec3 vP; varying vec3 vL;
      void main(){
        vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP); float d=length(cameraPosition-vP);
        vec3 R=reflect(-V,N); float fres=0.05+0.95*pow(1.0-max(dot(N,V),0.0),5.0);
        vec3 refl = uUseEnv>0.5 ? textureCube(uEnv, vec3(-R.x,R.y,R.z)).rgb : envColor(R);
        vec2 q = vL.xy-uImpact;
        float c = crackPattern(q, uCrackSeed, uCrackGrow);
        float fn = fbm(vL.xy*55.0+uCrackSeed);
        float rim = smoothstep(0.08,0.15,length((vL.xy-vec2(0.0,1.6))*vec2(1.0,1.3)));
        float creep = smoothstep(uFrostIn*0.22, uFrostIn*0.22-0.05, length(q)+fn*0.05) * step(0.001,uFrostIn);
        float frost = clamp(max(uHFrost*(0.55+0.7*fn), max(creep, rim*uFrostIn*0.9)*(0.6+0.6*fn)),0.0,1.0);
        vec3 col = refl*(0.22+fres*0.9)*uReflect;
        col += vec3(0.78,0.88,1.0)*c*(0.18+uSunInt*0.5+length(uKeyColor)*0.01);
        vec3 fc = shade(vec3(0.8,0.86,0.93),N,vP,V,0.3,0.7);
        col = mix(col, fc, frost);
        float alpha = clamp(uClear + 0.18 + fres*0.55 + c*0.85 + frost*0.95, 0.0, 1.0);
        col = mix(fogit(col,d), iron(uHHeat*0.9), uThermal);
        gl_FragColor = vec4(col, mix(alpha,1.0,uThermal));
      }`,
    transparent: true,
    depthWrite: false,
  });
}

export class Hero {
  constructor({ skin = [0.55, 0.4, 0.32], beard = false, brow = 0.35, child = false, tint = [0.22, 0.23, 0.25], seed = 0.37 } = {}) {
    this.group = new THREE.Group();
    this.scale = child ? 0.78 : 1;
    this.group.scale.setScalar(this.scale);
    this.bodyMat = makeBodyMaterial({ hero: true, tint });
    this.bodyMat.uniforms.uHSeed.value = seed;
    this.bodyMat.side = THREE.DoubleSide;
    this.body = new THREE.Mesh(buildSuitGeometry(true, false), this.bodyMat);
    this.faceMat = faceMaterial(skin);
    this.face = new THREE.Mesh(buildFaceGeo({ beard, brow, child }), this.faceMat);
    this.visorMat = visorMaterial();
    this.visor = new THREE.Mesh(buildVisorGeo(true, 0.177), this.visorMat);
    this.visor.renderOrder = 5;
    this.group.add(this.body, this.face, this.visor);
    this.shadowMat = makeBodyMaterial({ hero: true, shadow: true });
    this.shadow = new THREE.Mesh(buildSuitGeometry(false, true), this.shadowMat);
    this.shadow.renderOrder = 2;
    this.shadow.frustumCulled = false;
    this.arm = new THREE.Vector4();
    for (const m of [this.body, this.face, this.visor]) m.frustumCulled = false;
  }
  addTo(scene) { scene.add(this.group); scene.add(this.shadow); }
  set(o) {
    const u = this.bodyMat.uniforms, su = this.shadowMat.uniforms;
    if (o.pos) this.group.position.copy(o.pos);
    if (o.rotY !== undefined) this.group.rotation.y = o.rotY;
    this.shadow.position.copy(this.group.position); this.shadow.rotation.copy(this.group.rotation); this.shadow.scale.copy(this.group.scale);
    const heat = o.heat ?? 0.9, frost = o.frost ?? 0, batt = o.batt ?? 1;
    for (const uu of [u, su]) {
      uu.uHHeat.value = heat; uu.uHFrost.value = frost; uu.uHBatt.value = batt;
      uu.uWalkPhase.value = o.walkPhase ?? 0; uu.uWalkAmpH.value = o.walkAmp ?? 0;
      uu.uArm.value.set(...(o.arm ?? [0, 0, 0, 0]));
      uu.uSway.value = o.sway ?? (heat > 0.5 ? 1 : 0);
      uu.uBattGone.value = o.battGone ? 1 : 0;
    }
    this.arm.set(...(o.arm ?? [0, 0, 0, 0]));
    this.faceMat.uniforms.uGlow.value = batt;
    this.faceMat.uniforms.uHHeat.value = heat;
    this.faceMat.uniforms.uFaceFrost.value = o.faceFrost ?? frost;
    const vu = this.visorMat.uniforms;
    vu.uCrackGrow.value = o.crack ?? 0; vu.uHFrost.value = o.visorFrost ?? frost; vu.uFrostIn.value = o.frostIn ?? 0;
    vu.uHHeat.value = heat; vu.uReflect.value = o.reflect ?? 1; vu.uClear.value = o.clear ?? 0.16;
    this.visible = o.visible ?? true;
    this.group.visible = this.visible; this.shadow.visible = this.visible && (o.shadow ?? true);
  }
  hide() { this.group.visible = false; this.shadow.visible = false; }
  // world position of a hand (side 1 = left/+x, -1 = right) using the same rotations as the shader
  hand(side) {
    const piv = new THREE.Vector3(0.27 * side, 1.42, 0);
    const hp = new THREE.Vector3(0.31 * side, 0.8, 0.01).sub(piv);
    const ax = side > 0 ? this.arm.x : this.arm.z, az = side > 0 ? this.arm.y : -this.arm.w;
    hp.applyAxisAngle(new THREE.Vector3(0, 0, 1), az).applyAxisAngle(new THREE.Vector3(1, 0, 0), ax).add(piv);
    return this.group.localToWorld(hp);
  }
  head() { return this.group.localToWorld(new THREE.Vector3(0, 1.61, 0.02)); }
}
