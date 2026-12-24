/**
 * The lightbox. Paper sheets ride a conveyor from the night curtain towards the player. Light comes
 * from behind, so far papers are pale and near ones almost black, the way a real paper-cut lamp works.
 *
 * Every sheet has its own hole map. A shot is cut into all sheets along one line of sight, so for a
 * moment you look straight through to the light; then the sheets drift and the shaft breaks up.
 */
import * as THREE from 'three';
import { GLSL_COMMON, Gfx, clamp, hex, target } from './gfx';

export const CAM_Z = 9;
export const VIEW = { w: 16, h: 9 };
/** region of sheet space covered by the art texture (mirrored beyond) */
export const SHEET = { x: -48, y: -16, w: 96, h: 48 };
/** region covered by the hole map */
const HOLES = { x: -32, y: -14, w: 64, h: 32 };
export const CURTAIN_D = 150;
export const CURTAIN = { x: -150, y: -84.375, w: 300, h: 168.75 };

export interface Light { x: number; y: number; z: number; r: number; g: number; b: number; reach: number; }

export interface Palette {
  /** curtain, zenith → horizon */
  zenith: number; horizon: number; glow: number;
  /** paper colours by distance */
  far: number; mid: number; near: number;
  /** cut edges catching the light from behind */
  rim: number;
  /** engraved lines */
  line: number;
  /** coloured film in windows and lanterns */
  glassA: number; glassB: number;
  /** what shines through the holes */
  light: number;
  moon: { x: number; y: number; r: number; color: number; gain?: number };
}

/** normal blending, except that alpha keeps count of how much of the curtain is still visible */
export const OVER: Partial<THREE.ShaderMaterialParameters> = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
export const ADD: Partial<THREE.ShaderMaterialParameters> = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export const SHARED_GLSL = /* glsl */ `
uniform float uTime;
uniform float uPixel; // world units per screen pixel at distance 1
uniform sampler2D tGrain;
uniform vec4 uLightPos[4]; uniform vec3 uLightCol[4];
vec3 grain(vec2 p){ return texture(tGrain, p).rgb; }
`;

const SHEET_VERT = /* glsl */ `
out vec3 vWorld; out vec2 vP;
uniform vec3 uPlace; // x offset, y offset, z
uniform float uFlip; uniform vec2 uHalf, uMid;
void main(){
  vec2 w = uMid + position.xy * uHalf;
  vWorld = vec3(w, uPlace.z); vP = w - uPlace.xy; vP.x *= uFlip;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;

const SHEET_ART = /* glsl */ `
in vec3 vWorld; in vec2 vP;
uniform sampler2D tArt, tHoles;
uniform float uOpen; // the last bit of the ride: the sheet draws back so that it never blocks the view
vec4 artAt(sampler2D t, vec2 p){ return texture(t, (p - vec2(${SHEET.x}., ${SHEET.y}.)) / vec2(${SHEET.w}., ${SHEET.h}.)); }
vec2 holeUv(vec2 p){ return (p - vec2(${HOLES.x}., ${HOLES.y}.)) / vec2(${HOLES.w}., ${HOLES.h}.); }
vec2 holeAt(sampler2D t, vec2 p){ vec2 u = holeUv(p); vec2 h = texture(t, u).rg; return (u.x<0.||u.y<0.||u.x>1.||u.y>1.) ? vec2(9., 99.) : h; }
`;

/** tileable paper: R long fibres, G fine tooth, B broad clouding */
function makeGrain(gfx: Gfx) {
  const t = target(512, 512, { type: THREE.UnsignedByteType, mips: true });
  t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping; t.texture.anisotropy = 4;
  const m = gfx.material(/* glsl */ `
    float tn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      #define H(o) hash21(mod(i+o, n))
      return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x), mix(H(vec2(0,1)),H(vec2(1,1)),f.x), f.y); }
    void main(){
      vec2 p = vUv;
      float fib = 0.;
      for (int i=0;i<7;i++){ float a = float(i)*.9+.3; vec2 q = p; float n = 24.;
        vec2 w = vec2(tn(p*8.+float(i)*3.1,8.), tn(p*8.+float(i)*7.7,8.))-.5;
        q += w*.03; float s = mod(float(i),2.);
        vec2 k = s<.5 ? vec2(6.+float(i)*2., 90.+float(i)*12.) : vec2(90.+float(i)*10., 6.+float(i)*2.);
        float v = tn(q*k + float(i)*17., 512.); fib = max(fib, smoothstep(.82,1.,v)); }
      float fine = tn(p*256.,256.)*.5 + tn(p*128.+9.,128.)*.3 + tn(p*512.,512.)*.2;
      float broad = tn(p*4.,4.)*.5 + tn(p*8.+3.,8.)*.25 + tn(p*16.+5.,16.)*.15 + tn(p*32.+7.,32.)*.1;
      outColor = vec4(fib, fine, broad, 1.);
    }`, {});
  gfx.pass(m, t); m.dispose();
  return t.texture;
}

class Sheet {
  u = 0; z = -100; dist = 109; x = 0; y = 0; flip = 1; seed = 0; art: THREE.Texture | null = null; holes: THREE.WebGLRenderTarget; dirty = false;
  depth: THREE.ShaderMaterial; paint: THREE.ShaderMaterial; depthMesh: THREE.Mesh; paintMesh: THREE.Mesh;
  constructor(gfx: Gfx, shared: Record<string, THREE.IUniform>, size: number) {
    this.holes = target(size, size / 2, { format: THREE.RGFormat });
    const own = { uPlace: { value: new THREE.Vector3() }, uFlip: { value: 1 }, uHalf: { value: new THREE.Vector2(1, 1) }, uCam: { value: new THREE.Vector2() }, uMid: { value: new THREE.Vector2() }, tArt: { value: null }, tHoles: { value: this.holes.texture }, uOpen: { value: 0 }, uDist: { value: 1 } };
    this.depth = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SHEET_VERT, uniforms: { ...shared, ...own }, colorWrite: false, depthWrite: true, depthTest: true, transparent: true, blending: THREE.NoBlending,
      fragmentShader: GLSL_COMMON + SHEET_ART + /* glsl */ `out vec4 o; uniform float uPixel, uDist; void main(){ float d = min(artAt(tArt, vP).r, holeAt(tHoles, vP).r) - uOpen; if (d < uPixel * uDist * .55) discard; o = vec4(1); }` });
    this.paint = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SHEET_VERT, ...OVER, depthTest: true, depthFunc: THREE.LessEqualDepth,
      uniforms: { ...shared, ...own, tFront: { value: null }, tFrontHoles: { value: null }, uFront: { value: new THREE.Vector4(0, 0, 100, 1) }, uFrontOpen: { value: 0 },
        uTone: { value: new THREE.Vector3() }, uCrown: { value: new THREE.Vector3() }, uRim: { value: new THREE.Vector3() }, uLine: { value: new THREE.Vector3() }, uGlassA: { value: new THREE.Vector3() }, uGlassB: { value: new THREE.Vector3() },
        uSeed: { value: 0 }, uSource: { value: new THREE.Vector2() }, uEmber: { value: new THREE.Vector3(1, 0.4, 0.1) }, uRimWidth: { value: 0.1 }, uAir: { value: new THREE.Vector3() }, uHaze: { value: 0 }, uGloom: { value: 0 } },
      fragmentShader: GLSL_COMMON + SHARED_GLSL + SHEET_ART + /* glsl */ `
      out vec4 outColor;
      uniform sampler2D tFront, tFrontHoles; uniform vec4 uFront; uniform float uFrontOpen; uniform vec2 uCam;
      uniform vec3 uTone, uCrown, uRim, uLine, uGlassA, uGlassB, uEmber, uAir; uniform vec2 uSource; uniform float uSeed, uDist, uRimWidth, uHaze, uGloom;
      float frontSdf(vec2 w){ vec2 p = w - uFront.xy; p.x *= uFront.w; return min(artAt(tFront, p).r, holeAt(tFrontHoles, p).r) - uFrontOpen; }
      void main(){
        vec4 art = artAt(tArt, vP); vec2 hole = holeAt(tHoles, vP);
        float d = min(art.r, hole.r) - uOpen;
        // one pixel in world units, known exactly: detail finer than that melts away instead of breaking into blocks
        float px = uPixel * uDist, cover = clamp(d / px + .5, 0., 1.);
        if (cover < .004) discard;
        vec2 n = vec2(dFdx(d), dFdy(d)) / px;                 // points into the paper, screen space
        vec3 g = grain(vP * .11 + uSeed), g2 = grain(vP * .031 - uSeed);
        float tooth = (g.g - .5) * .16 + g.r * .10 + (g2.b - .5) * .30;

        // paper, brighter towards the crown of each shape, brightest close to the light source
        float near = exp(-length((vWorld.xy - uCam) / uDist - uSource) * 3.1);
        vec3 paper = mix(uTone, uCrown, clamp(art.a * art.a * .62 + near * .55, 0., 1.));
        paper *= 1. + tooth;
        // light creeping through where the paper is thin: a soft band just inside every cut
        float w = uRimWidth;
        float band = exp(-max(d, 0.) / (w * 3.2));
        paper += uCrown * band * (.22 + 1.2 * near);
        // contour engraving, parallel to the cuts
        float c = d / (w * 5.5); float ring = abs(fract(c - .5) - .5) * w * 5.5 / px;
        float contour = (1. - smoothstep(.45, 1.35, ring)) * smoothstep(.6, 1.05, c) * exp(-c * .55) * smoothstep(9., 2., px / w * 14.);
        paper += uLine * contour * (.05 + .30 * near);
        paper = mix(paper, uLine * (.34 + 1.2 * near) * (1. - .55 * uHaze) + paper, art.b * (.45 + .3 * g.g));

        // the sheet in front leaves the soft drop shadow that makes layered paper look layered
        vec2 fw = uCam + (vWorld.xy - uCam) * (uFront.z / uDist);
        float fs = frontSdf(fw + vec2(-.012, .03) * uFront.z);
        float drop = exp(min(fs, 0.) / (.026 * uFront.z)) * step(uFront.z, uDist) ;
        paper *= 1. - (.78 - .34 * uHaze) * drop;

        // lanterns, muzzle flashes, explosions
        vec3 lit = vec3(0);
        for (int i=0;i<4;i++){
          vec4 L = uLightPos[i]; if (L.w <= 0.) continue;
          vec3 v = L.xyz - vWorld; float r = length(v); float att = 1. / (1. + r*r / (L.w*L.w)); att *= .25 + .75 * max(0., v.z / r);
          if (i == 0) { float zf = ${CAM_Z}. - uFront.z; if (zf < L.z - .5 && zf > vWorld.z) { float k = (zf - vWorld.z) / (L.z - vWorld.z); float s = frontSdf(mix(vWorld.xy, L.xy, k)); att *= 1. - .85 * smoothstep(-.9, .5, s); } }
          lit += uLightCol[i] * att;
        }
        paper += lit * (uCrown * (1.6 + 9. * uGloom) + .035) * (1. + tooth * 1.6);

        // the thickness of the cut edge: lit on the side of the light, dark on the other
        vec2 toSource = normalize(uSource - (vWorld.xy - uCam) / uDist + 1e-4);
        float edge = 1. - smoothstep(0., w * .55 + px * 1.2, d);
        float solid = smoothstep(-.4, 2.2, textureLod(tArt, (vP - vec2(${SHEET.x}., ${SHEET.y}.)) / vec2(${SHEET.w}., ${SHEET.h}.), 5.).r / w); // are we part of something big?
        edge *= mix(1., .25 + .75 * solid, uHaze);
        float facing = dot(-n, toSource);
        vec3 col = paper;
        col += uRim * edge * (max(0., facing) * (.16 + 1.7 * near) + .012);
        col *= 1. - edge * max(0., -facing) * .5;

        col = mix(col, uAir, uHaze * uHaze * (.34 + .16 * exp(-max(0., vWorld.y / uDist + .08) * 9.)));
        // glass: coloured film with the light right behind it
        float cell = hash21(floor(vP * .7) + uSeed);
        float flick = .86 + .14 * sin(uTime * (1.3 + cell * 2.) + cell * 40.);
        col = mix(col, mix(uGlassA, uGlassB, cell * .7) * flick * (1.1 + .35 * g2.b), art.g);

        // singed rim of a bullet hole
        float hd = hole.r, age = uTime + hole.g;
        if (hd < 2.) { float s = w * 3.; float hot = exp(-age * 2.2);
          col *= 1. - .75 * (1. - smoothstep(0., s, hd)) * smoothstep(0., .3, age);
          col += uEmber * (1. - smoothstep(0., s * (.40 + .7 * hot), hd)) * (.20 + 7. * hot); }
        outColor = vec4(col, cover);
      }` });
    const quad = new THREE.PlaneGeometry(2, 2);
    this.depthMesh = new THREE.Mesh(quad, this.depth); this.paintMesh = new THREE.Mesh(quad, this.paint);
    this.depthMesh.frustumCulled = this.paintMesh.frustumCulled = false;
  }
}

export class Sheets {
  shared: Record<string, THREE.IUniform>;
  sheets: Sheet[] = [];
  sorted: Sheet[] = [];
  curtain: THREE.ShaderMaterial;
  curtainMesh: THREE.Mesh;
  root = new THREE.Group();
  curtainHoles: THREE.WebGLRenderTarget;
  /** conveyor speed: sheets per second */
  speed = 0.55;
  time = 0;
  camX = 0; camY = 0;
  halfW = 0.889; halfH = 0.5; pixels = 720;
  next: () => { art: THREE.Texture; x: number; flip: number; y?: number } | null = () => null;
  private punch: THREE.ShaderMaterial;
  private queue: { target: THREE.WebGLRenderTarget; uv: [number, number]; size: [number, number]; r: number; seed: number; ragged: number }[] = [];
  private mesh: THREE.Mesh; private scene = new THREE.Scene();
  palette!: Palette;
  private tones = { zenith: hex(0), horizon: hex(0), glow: hex(0), far: hex(0), mid: hex(0), near: hex(0), rim: hex(0), line: hex(0), glassA: hex(0), glassB: hex(0), light: hex(0), moon: hex(0) };
  private goal = { ...this.tones };
  private moon = { x: 0, y: 0, r: 1 };
  /** 0 night … 1 dawn: how far the light behind the curtain has come through */
  dawn = 0;
  eclipse = 0;
  /** a lamp held behind the night: whatever plays in front of it becomes a shadow. Place and size in units of the play plane, k = strength */
  lamp = { x: 0, y: 0, r: 3.4, k: 0 };
  /** 0 … 1: without the moon only lamps and shots light the paper */
  gloom = 0;

  constructor(private gfx: Gfx, public count = 10, holeSize = 1024, starSize = 2048) {
    this.shared = { uTime: { value: 0 }, uPixel: { value: 0.0014 }, tGrain: { value: makeGrain(gfx) }, uLightPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLightCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } };
    for (let i = 0; i < count; i++) { const s = new Sheet(gfx, this.shared, holeSize); s.u = (i + 0.5) / count; this.sheets.push(s); }
    this.curtainHoles = target(starSize, Math.round(starSize * 0.5625));
    const g = new THREE.PlaneGeometry(2, 2); this.mesh = new THREE.Mesh(g); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.curtain = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, blending: THREE.NoBlending, depthTest: true, depthWrite: false, vertexShader: SHEET_VERT,
      uniforms: { ...this.shared, uPlace: { value: new THREE.Vector3(0, 0, CAM_Z - CURTAIN_D) }, uFlip: { value: 1 }, uHalf: { value: new THREE.Vector2(1, 1) }, uCam: { value: new THREE.Vector2() }, uMid: { value: new THREE.Vector2() }, tStars: { value: this.curtainHoles.texture },
        uZenith: { value: this.tones.zenith }, uHorizon: { value: this.tones.horizon }, uGlow: { value: this.tones.glow }, uLight: { value: this.tones.light }, uMoon: { value: new THREE.Vector4() }, uMoonCol: { value: this.tones.moon }, uLine: { value: this.tones.line }, uDawn: { value: 0 }, uEclipse: { value: 0 }, tMoon: { value: null }, tSky: { value: null }, uFeast: { value: 0 }, uGloom: { value: 0 }, uScript: { value: 0 }, uLamp: { value: new THREE.Vector4() } },
      fragmentShader: GLSL_COMMON + SHARED_GLSL + /* glsl */ `
      in vec3 vWorld; in vec2 vP; out vec4 outColor; uniform vec4 uLamp;
      uniform sampler2D tStars, tMoon, tSky; uniform vec3 uZenith, uHorizon, uGlow, uLight, uMoonCol, uLine; uniform vec4 uMoon; uniform float uDawn, uEclipse, uFeast, uGloom, uScript;
      void main(){
        vec2 s = vP / ${CURTAIN_D}.;                              // angular position
        vec3 g = grain(s * 1.9), g2 = grain(s * .55 + .3);
        float h = clamp(s.y * 1.65 + .16 + (g2.b - .5) * .10, 0., 1.);
        vec3 col = mix(uHorizon, uZenith, pow(h, .62));
        vec2 m = s - uMoon.xy; float md = length(m) - uMoon.z;
        // broad light behind the curtain
        col += uGlow * (exp(-max(md, 0.) * 7.) * .20 + exp(-abs(s.y + .06) * 9.) * .10 * (1. - .6 * abs(s.x)));
        col *= 1. + (g.g - .5) * .14 + g.r * .16 + (g2.b - .5) * .35;
        // the lamp of the shadow play: a round window of warm paper, brightest where the flame stands, never quite still
        if (uLamp.w > .002) { vec2 q = (s - uLamp.xy) / uLamp.z; float a = atan(q.y, q.x), l = length(q) * (1. + .012 * sin(a * 3. + uTime * .7) + .008 * sin(a * 7. - uTime * 1.1) + (g2.b - .5) * .05), flick = 1. + .05 * sin(uTime * 7.3) + .04 * sin(uTime * 11.9 + 1.7), e = fwidth(l) * 1.5 + .012;
          float inside = smoothstep(1. + e, 1. - e, l), core = exp(-dot(q - vec2(.0, -.16), q - vec2(.0, -.16)) * 1.7), edge = exp(-abs(l - 1.) * 34.), halo = exp(-max(l - 1., 0.) * 3.2) * (1. - inside);
          vec3 lampCol = mix(vec3(.96, .30, .06), vec3(1., .64, .24), core); col = mix(col, col * .25, inside * uLamp.w); col += lampCol * uLamp.w * flick * (inside * (.13 + .92 * core) * (.80 + .34 * g.g + .40 * (g2.b - .5)) + edge * .34 + halo * .12); }
        // clouds cut into the curtain: paper on paper, a shadow below and a thread of light above
        vec2 sq = vP; sq.x = mod(sq.x + uTime * .35 + 150., 600.); sq.x = sq.x > 300. ? 600. - sq.x : sq.x; sq.x -= 150.;
        vec2 su = (sq * .1 - vec2(-15., -8.4375)) / vec2(30., 16.875); vec4 sk = texture(tSky, su);
        float se = max(fwidth(sk.r), 1e-4), body = clamp(sk.r / se + .5, 0., 1.), sh = texture(tSky, su + vec2(-.002, .006)).r;
        col *= 1. - .30 * exp(min(sh, 0.) * 9.) * (1. - body);
        float glowNear = exp(-max(md, 0.) * 5.);
        col = mix(col, col * (1.22 + .5 * sk.a) + uGlow * (.012 + .10 * glowNear), body);
        col += (uGlow * (.05 + .55 * glowNear)) * body * (1. - smoothstep(0., se * 2.2 + .008, sk.r));
        col *= 1. - .88 * uGloom;
        // moon: thin tissue over a round window
        float px = fwidth(md); float disc = smoothstep(px, -px, md);
        if (disc > 0.) { vec2 mu = m / uMoon.z * .5 + .5; vec4 art = texture(tMoon, mu); float seas = art.b * .5 + art.a * .18;
          float shade = 1. - .42 * smoothstep(.0, .12, seas) * (.6 + .4 * g2.b) - .12 * g.r;
          float ecl = smoothstep(-px, px, length(m - vec2(1. - uEclipse, .25 * (1. - uEclipse)) * uMoon.z * 2.4) - uMoon.z * 1.02);
          vec3 moon = uMoonCol * shade * (.80 + .30 * smoothstep(0., -uMoon.z, md) + .5 * smoothstep(-.012, 0., md)) * mix(.06, 1., ecl);
          col = mix(col, moon, disc); }
        col += uMoonCol * .13 * exp(-max(md, 0.) * 22.) * (1. - uEclipse * .6);
        col += uMoonCol * .5 * uEclipse * exp(-abs(md) * 160.);
        // stars are bullet holes
        vec4 st = texture(tStars, (vWorld.xy - vec2(${CURTAIN.x}., ${CURTAIN.y})) / vec2(${CURTAIN.w}., ${CURTAIN.h}));
        float ins = step(st.b, -.5); st.r += ins * (1. - uScript) * 5.;   // writing cut into the night can close again
        if (st.r < 3.) { float spx = clamp(fwidth(st.r), 1e-4, .3); float in_ = smoothstep(spx, -spx, st.r); float age = uTime + st.g; float hot = exp(-age * 1.6), halo = smoothstep(3., 1.2, st.r);
          float tw = .8 + .2 * sin(uTime * (1.2 + 3. * fract(st.b * 7.)) + st.b * 60.);
          vec3 lc = mix(uLight, vec3(1., .96, .88), fract(st.b * 3.) * .5);
          col = mix(col, ins > .5 ? mix(uLight, vec3(1., .80, .50), .35) * (1.22 + .70 * smoothstep(0., -1.5, st.r) + 12. * hot + .25 * (g2.b - .5)) * (.96 + .04 * sin(uTime * 2.3 + vWorld.x * .05)) : lc * (3.2 + 14. * hot) * tw * (1. + uFeast * 2.), in_);
          col += lc * halo * exp(-max(st.r, 0.) * (2.6 - uFeast)) * (.16 + 1.6 * hot + uFeast * .4 + ins * .10) * tw; }
        col = mix(col, uLight * (1.6 + .7 * g2.b) , uDawn * smoothstep(1.2 - uDawn * 1.6, 1.4 - uDawn * 1.2, 1. - length(s - uMoon.xy)));
        outColor = vec4(col, 1.);
      }` });
    this.curtainMesh = new THREE.Mesh(g, this.curtain); this.curtainMesh.frustumCulled = false; this.curtainMesh.renderOrder = 0;
    this.root.add(this.curtainMesh, ...this.sheets.flatMap((s) => [s.depthMesh, s.paintMesh]));
    // cutting a hole: nearest edge wins, the youngest hole keeps its time stamp
    this.punch = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendEquationAlpha: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uC: { value: new THREE.Vector4() }, uR: { value: 0.3 }, uSeed: { value: 0 }, uT: { value: 0 }, uRagged: { value: 1 }, uSizePx: { value: new THREE.Vector2() } },
      vertexShader: /* glsl */ `out vec2 v; uniform vec4 uC; uniform float uR; void main(){ v = position.xy * (uR + 3.); gl_Position = vec4((uC.xy + v / uC.zw) * 2. - 1., 0., 1.); }`,
      fragmentShader: GLSL_COMMON + /* glsl */ `in vec2 v; out vec4 o; uniform float uR, uSeed, uT, uRagged;
        void main(){ float a = atan(v.y, v.x), r = length(v);
          float n = 0.; for (int i=1;i<=5;i++){ float k = float(i) + 1.; n += sin(a * k + hash11(uSeed + k * 3.7) * 6.28) / k; }
          float tear = 0.; for (int i=0;i<4;i++){ float c = hash11(uSeed * 1.7 + float(i) * 5.3) * 6.2832; float w = abs(mod(a - c + 9.4248, 6.2832) - 3.1416); tear += (.25 + .55 * hash11(uSeed + float(i))) * exp(-w * (9. + 8. * hash11(uSeed * 2.3 + float(i)))); }
          float d = (r - uR * (1. + .26 * n * uRagged + tear * uRagged)) * .86;
          o = vec4(d, d < 1.4 ? -uT : 1e4, d < 1.4 ? hash11(uSeed) : 1., 1.); }` });
  }

  /** cut a shape into the night itself, so that the light behind it shows; the art is measured in curtain units */
  script = 0; private pen: THREE.ShaderMaterial | null = null;
  inscribe(sdf: THREE.Texture, x: number, y: number, w: number, h: number) {
    const m = (this.pen ??= new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendEquationAlpha: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { t: { value: null }, uC: { value: new THREE.Vector4() }, uT: { value: 0 } },
      vertexShader: /* glsl */ `out vec2 v; uniform vec4 uC; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(uC.xy + position.xy * uC.zw, 0., 1.); }`,
      fragmentShader: GLSL_COMMON + /* glsl */ `in vec2 v; out vec4 o; uniform sampler2D t; uniform float uT; void main(){ float d = -texture(t, v).r; o = vec4(d, d < 3.2 ? -uT : 1e4, d < 3.2 ? -1. : 1., 1.); }` }));
    m.uniforms.t.value = sdf; m.uniforms.uT.value = this.time; m.uniforms.uC.value.set((x - CURTAIN.x) / CURTAIN.w * 2 - 1, (y - CURTAIN.y) / CURTAIN.h * 2 - 1, w / CURTAIN.w, h / CURTAIN.h);
    this.mesh.material = m; const r = this.gfx.renderer; r.setRenderTarget(this.curtainHoles); r.render(this.scene, this.cam); r.setRenderTarget(null);
  }

  setPalette(p: Palette, instant = false) {
    this.palette = p;
    this.goal = { zenith: hex(p.zenith), horizon: hex(p.horizon), glow: hex(p.glow), far: hex(p.far), mid: hex(p.mid), near: hex(p.near), rim: hex(p.rim), line: hex(p.line), glassA: hex(p.glassA).multiplyScalar(1.9), glassB: hex(p.glassB).multiplyScalar(1.9), light: hex(p.light), moon: hex(p.moon.color).multiplyScalar(0.92 * (p.moon.gain ?? 1)) };
    if (instant) { for (const k of Object.keys(this.tones) as (keyof typeof this.tones)[]) this.tones[k].copy(this.goal[k]); this.moon = { x: p.moon.x, y: p.moon.y, r: p.moon.r }; }
  }
  setMoonArt(t: THREE.Texture) { this.curtain.uniforms.tMoon.value = t; }
  setSky(t: THREE.Texture) { this.curtain.uniforms.tSky.value = t; }

  static depthAt(u: number) { return 3.2 + 13.6 * (Math.exp(2.2 * u) - 1); }

  /** fill the conveyor from scratch */
  deal() { this.sheets.forEach((s, i) => { s.u = (i + 0.5) / this.count; this.renew(s); }); this.clearStars(); }
  clearStars() { const r = this.gfx.renderer; r.setRenderTarget(this.curtainHoles); r.setClearColor(new THREE.Color(9, 99, 1), 1); r.clear(true, false, false); r.setRenderTarget(null); }
  private renew(s: Sheet) {
    const n = this.next(); if (!n) { s.art = null; return; }
    s.art = n.art; s.x = n.x; s.y = n.y ?? 0; s.flip = n.flip; s.seed = Math.random() * 10;
    const r = this.gfx.renderer; r.setRenderTarget(s.holes); r.setClearColor(new THREE.Color(9, 99, 0), 1); r.clear(true, false, false); r.setRenderTarget(null);
  }

  update(dt: number, time: number) {
    this.time = time; this.shared.uTime.value = time;
    const k = 1 - Math.exp(-dt / 1.1);
    for (const n of Object.keys(this.tones) as (keyof typeof this.tones)[]) this.tones[n].lerp(this.goal[n], k);
    if (this.palette) { this.moon.x += (this.palette.moon.x - this.moon.x) * k; this.moon.y += (this.palette.moon.y - this.moon.y) * k; this.moon.r += (this.palette.moon.r - this.moon.r) * k; }
    const du = dt * this.speed / this.count;
    for (const s of this.sheets) { s.u -= du; if (s.u <= 0) { s.u += 1; this.renew(s); } s.dist = Sheets.depthAt(s.u); s.z = CAM_Z - s.dist; }
    this.sorted = [...this.sheets].sort((a, b) => b.dist - a.dist);
  }
  setLights(ls: Light[]) {
    const P = this.shared.uLightPos.value as THREE.Vector4[], C = this.shared.uLightCol.value as THREE.Vector3[];
    for (let i = 0; i < 4; i++) { const l = ls[i]; if (l) { P[i].set(l.x, l.y, l.z, l.reach); C[i].set(l.r, l.g, l.b); } else P[i].w = 0; }
  }

  /** cut a hole along the ray from the eye through (x,y) on the play plane */
  shoot(x: number, y: number, size = 1, from = 0, to = 1e9) {
    const dx = (x - this.camX) / CAM_Z, dy = (y - this.camY) / CAM_Z;
    for (const s of this.sheets) {
      if (s.dist < Math.max(from, 9.5) || s.dist > to || !s.art) continue;
      let hx = this.camX + dx * s.dist - s.x; const hy = this.camY + dy * s.dist - s.y; hx *= s.flip;
      const u = (hx - HOLES.x) / HOLES.w, v = (hy - HOLES.y) / HOLES.h; if (u < 0 || v < 0 || u > 1 || v > 1) continue;
      this.queue.push({ target: s.holes, uv: [u, v], size: [HOLES.w, HOLES.h], r: size * (0.13 + 0.0125 * s.dist), seed: Math.random() * 50, ragged: 1 });
    }
    if (to >= CURTAIN_D) this.star(this.camX + dx * CURTAIN_D, this.camY + dy * CURTAIN_D, size);
  }
  star(x: number, y: number, size = 1) { this.queue.push({ target: this.curtainHoles, uv: [(x - CURTAIN.x) / CURTAIN.w, (y - CURTAIN.y) / CURTAIN.h], size: [CURTAIN.w, CURTAIN.h], r: size * (0.34 + Math.random() * 0.3), seed: Math.random() * 50, ragged: 0.5 }); }

  private flush() {
    if (!this.queue.length) return;
    const u = this.punch.uniforms, r = this.gfx.renderer;
    this.mesh.material = this.punch;
    for (const q of this.queue) { u.uC.value.set(q.uv[0], q.uv[1], q.size[0], q.size[1]); u.uR.value = q.r; u.uSeed.value = q.seed; u.uT.value = this.time; u.uRagged.value = q.ragged; r.setRenderTarget(q.target); r.render(this.scene, this.cam); }
    this.queue.length = 0;
  }
  private cam = new THREE.Camera();

  /** the visible rectangle at distance d, for an off-axis eye */
  private span(d: number, u: Record<string, THREE.IUniform>) { const k = d / CAM_Z; u.uMid.value.set(this.camX * (1 - k), this.camY * (1 - k)); u.uHalf.value.set(this.halfW * d * 1.01, this.halfH * d * 1.01); }

  /** before the main target is bound: hole maps and per-sheet uniforms */
  prepare() {
    this.flush(); this.shared.uPixel.value = 2 * this.halfH / this.pixels;
    const col = new THREE.Vector3(), T = this.tones, lit = 1 - 0.9 * this.gloom;
    const src = this.moon;
    for (let i = 0; i < this.sorted.length; i++) {
      const s = this.sorted[i], u = s.paint.uniforms;
      const k = clamp((s.dist - 7) / 95, 0, 1), haze = Math.pow(k, 0.62);
      col.copy(T.near).lerp(T.mid, clamp(haze * 2, 0, 1)).lerp(T.far, clamp(haze * 2 - 1, 0, 1));
      u.uTone.value.copy(col).multiplyScalar(0.62 * lit); u.uCrown.value.copy(col).lerp(T.glow, 0.02 + 0.16 * haze * haze).multiplyScalar(1.15); u.uGloom.value = this.gloom; u.uHaze.value = haze;
      u.uAir.value.copy(T.far).multiplyScalar(0.5 * lit).addScaledVector(T.glow, 0.10 * lit); u.uRim.value.copy(T.rim).multiplyScalar((0.35 + 0.65 * haze) * lit); u.uLine.value.copy(T.line).multiplyScalar((0.35 + 0.5 * haze) * lit);
      u.uGlassA.value.copy(T.glassA).multiplyScalar(1 - 0.72 * this.gloom); u.uGlassB.value.copy(T.glassB).multiplyScalar(1 - 0.72 * this.gloom); u.uSeed.value = s.seed; u.uDist.value = s.dist; u.uSource.value.set(src.x, src.y);
      u.uRimWidth.value = 0.0035 * s.dist + 0.012;
      u.uPlace.value.set(s.x, s.y, s.z); u.uFlip.value = s.flip; u.uCam.value.set(this.camX, this.camY); this.span(s.dist, u);
      s.depthMesh.renderOrder = -1 - i; s.paintMesh.renderOrder = 10 + i * 10; s.depthMesh.visible = s.paintMesh.visible = !!s.art && s.dist > 3.4;
      u.tArt.value = s.art; u.uOpen.value = Math.max(0, (10.5 - s.dist) * 0.42);
      const f = this.sorted[i + 1];
      if (f && f.art) { u.tFront.value = f.art; u.tFrontHoles.value = f.holes.texture; u.uFront.value.set(f.x, f.y, f.dist, f.flip); u.uFrontOpen.value = Math.max(0, (10.5 - f.dist) * 0.42); }
      else { u.tFront.value = s.art; u.tFrontHoles.value = s.holes.texture; u.uFront.value.set(0, 900, 1e5, 1); }
    }
    const c = this.curtain.uniforms;
    c.uCam.value.set(this.camX, this.camY); this.span(CURTAIN_D, c); c.uMoon.value.set(src.x, src.y, src.r, 0); c.uDawn.value = this.dawn; c.uEclipse.value = this.eclipse; c.uGloom.value = this.gloom; c.uScript.value = this.script; c.uLamp.value.set(this.lamp.x / CAM_Z, this.lamp.y / CAM_Z, this.lamp.r / CAM_Z, this.lamp.k);
    c.uPlace.value.set(this.camX, this.camY, CAM_Z - CURTAIN_D);
  }
}
