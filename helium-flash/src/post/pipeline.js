import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 },
    uExposure: { value: 1.4 }, uSat: { value: 0.25 }, uContrast: { value: 1.08 }, uTint: { value: new THREE.Vector3(0.88, 0.96, 1.08) },
    uLift: { value: 0 }, uWhite: { value: 0 }, uDevelop: { value: 1 }, uDevelopOn: { value: 0 }, uSharpen: { value: 0 },
    uGrain: { value: 0.045 }, uVignette: { value: 0.6 }, uCA: { value: 0.5 }, uPOV: { value: 0 }, uThermalLook: { value: 0 },
    uFade: { value: 1 }, uScan: { value: -1 }, uShake: { value: new THREE.Vector2() },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime;
    uniform float uExposure, uSat, uContrast, uLift, uWhite, uDevelop, uDevelopOn, uSharpen, uGrain, uVignette, uCA, uPOV, uThermalLook, uFade, uScan;
    uniform vec3 uTint; uniform vec2 uShake;
    varying vec2 vUv;
    float h21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
    vec3 samp(vec2 uv){ return texture2D(tDiffuse, clamp(uv,0.001,0.999)).rgb; }
    void main(){
      vec2 uv = vUv + uShake;
      float asp = uRes.x/uRes.y;
      vec2 q = (uv-0.5)*vec2(asp,1.0);
      if(uPOV>0.0){ float r2=dot(q,q); uv = 0.5 + (uv-0.5)*(1.0 - uPOV*0.10*r2); }
      vec2 off = (uv-0.5)*uCA*0.006;
      vec3 c = vec3(samp(uv+off).r, samp(uv).g, samp(uv-off).b);
      // thermal camera artefacts
      if(uThermalLook>0.0){
        float sl = 0.92 + 0.08*sin(uv.y*uRes.y*1.6);
        float noise = h21(floor(uv*uRes/2.0)+floor(uTime*24.0))*0.08;
        c = mix(c, c*sl + noise*0.15, uThermalLook);
      }
      c *= uExposure;
      vec3 m = aces(c);
      if(uSharpen>0.0){ vec2 px=1.5/uRes;
        vec3 bl=(aces(samp(uv+vec2(px.x,0.0))*uExposure)+aces(samp(uv-vec2(px.x,0.0))*uExposure)+aces(samp(uv+vec2(0.0,px.y))*uExposure)+aces(samp(uv-vec2(0.0,px.y))*uExposure))*0.25;
        m = clamp(m + (m-bl)*uSharpen*1.4, 0.0, 1.0); }
      float l = dot(m, vec3(0.2126,0.7152,0.0722));
      float warm = smoothstep(0.04, 0.22, (c.r - c.b)/(c.r + c.g + c.b + 0.05)) * smoothstep(0.45, 1.6, max(c.r, max(c.g, c.b))) * (1.0 - uThermalLook);
      m = mix(vec3(l), m, mix(uSat, 1.0, warm)) * mix(uTint, vec3(1.0), warm);
      m = (m-0.5)*uContrast + 0.5 + uLift;
      m = clamp(m, 0.0, 1.0);
      // thermal scan line wipe
      if(uScan>=0.0 && uScan<=1.0){ float d = abs(uv.y - (1.0-uScan)); m += vec3(1.0,0.75,0.4)*smoothstep(0.012,0.0,d)*0.8; }
      // photographic development: paper white -> deepest shadows first -> midtones -> crisp
      if(uDevelopOn>0.5){
        float L = dot(m, vec3(0.2126,0.7152,0.0722));
        float T = 1.0 - uDevelop*1.35;
        float vis = smoothstep(T, T+0.28, 1.0-L);
        vec3 paper = vec3(1.0,0.995,0.985);
        vec3 early = vec3(0.06,0.065,0.07) + vec3(L)*0.25;
        vec3 dev = mix(early, m, smoothstep(0.3, 1.0, uDevelop));
        m = mix(paper, dev, vis);
      }
      m = mix(m, vec3(1.0), uWhite);
      // vignette + helmet visor rim (subjective shots)
      float v = smoothstep(1.25, 0.35, length(q*vec2(0.62,1.0)));
      m *= mix(1.0, v, uVignette);
      if(uPOV>0.0){
        float e = length(q*vec2(0.52,0.98));
        float rim = smoothstep(0.62, 0.82, e);
        m = mix(m, m*0.08 + vec3(0.02,0.025,0.03), rim*uPOV);
        float streak = smoothstep(0.14,0.0,abs(q.y - q.x*0.3 - 0.3))*smoothstep(0.75,0.3,e)*0.022;
        m += streak*uPOV;
        float breath = smoothstep(-0.32,-0.5,q.y)*0.08*(0.6+0.4*sin(uTime*1.3));
        m = mix(m, vec3(0.6,0.65,0.7), breath*uPOV);
      }
      m *= uFade;
      vec3 g = pow(clamp(m,0.0,1.0), vec3(1.0/2.2));
      g += (h21(uv*uRes + fract(uTime*7.13)*91.7)-0.5)*uGrain*(0.35+0.65*uFade);
      gl_FragColor = vec4(g, 1.0);
    }`,
};

export function createPipeline(renderer, scene, camera, { mobile = false } = {}) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: mobile ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.8, 0.55, 0.9);
  composer.addPass(bloom);
  const final = new ShaderPass(FinalShader);
  composer.addPass(final);
  return {
    composer, bloom, final, U: final.uniforms,
    setSize(w, h) { composer.setSize(w, h); final.uniforms.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); },
    render() { composer.render(); },
  };
}
