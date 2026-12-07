import * as THREE from 'three';
import { G } from '../core/G.js';
import { COMMON } from '../core/glsl.js';

// Sky dome: hashed stars + milky band, the Sun as a single bright star,
// helium-flash glare, atmospheric blue that did not exist before, and ray-marched aurora curtains.
export function createSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...G, uStars: G.uStars, uSunCore: G.uSunCore, uSunGlare: G.uSunGlare, uAurora: G.uAurora },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w; gl_Position.z = gl_Position.w*0.99999; }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform float uStars; uniform float uSunCore; uniform float uSunGlare; uniform float uAurora;
      varying vec3 vW;
      vec3 aurora(vec3 d){
        if(d.y<0.02) return vec3(0.);
        vec3 acc=vec3(0.);
        for(int i=0;i<34;i++){
          float fi=float(i);
          float h = 1.0 + fi*0.05;
          vec2 p = d.xz*(h/d.y)*0.42 + vec2(0.,-1.2);
          float warp = fbm3(vec2(p.x*0.35 + uTime*0.018, p.y*0.22 - uTime*0.012));
          float ribbon = abs(sin(p.y*0.75 + warp*5.0 + sin(p.x*0.21+uTime*0.03)*1.3));
          float curtain = exp(-ribbon*4.5);
          float rays = 0.55 + 0.45*vnoise(vec2(p.x*7.0 + warp*6.0, 0.5));
          float fade = (1.0 - fi/34.0); fade*=fade;
          vec3 c = mix(vec3(0.15,1.0,0.5), vec3(0.85,0.25,1.0), smoothstep(8.,30.,fi));
          c = mix(c, vec3(1.0,0.3,0.35), smoothstep(26.,34.,fi)*0.5);
          acc += c*curtain*rays*fade*0.32;
        }
        return acc*smoothstep(0.02,0.22,d.y);
      }
      void main(){
        vec3 d = normalize(vW - cameraPosition);
        vec3 col = vec3(0.0025,0.0035,0.008);
        // milky band
        float band = exp(-pow(dot(d, normalize(vec3(0.3,0.6,-0.75)))*3.2,2.0));
        col += vec3(0.03,0.036,0.055)*band*smoothstep(0.3,0.8,fbm(d.xz*9.0+d.y*5.0))*uStars;
        // stars
        vec3 sd = d*380.0; vec3 cell=floor(sd); vec3 f=fract(sd)-0.5;
        float hs = hash31(cell);
        vec3 off = vec3(hash31(cell+1.3),hash31(cell+7.1),hash31(cell+3.7))-0.5;
        float star = smoothstep(0.11,0.0,length(f-off*0.6));
        float bright = pow(hs,28.0)*2.2 + step(0.985,hs)*0.35;
        vec3 sc = mix(vec3(0.75,0.85,1.0), vec3(1.0,0.86,0.7), hash31(cell+9.0));
        col += sc*star*bright*uStars*(1.0+band*1.5);
        // the Sun: before the flash, only the brightest star
        float cs = dot(d,uSunDir); float ang = acos(clamp(cs,-1.,1.));
        col += vec3(1.0,0.96,0.88)*uSunCore*(exp(-ang*1400.0)*2.6 + exp(-ang*320.0)*0.42 + exp(-ang*70.0)*0.06 + exp(-ang*14.0)*0.008);
        // atmosphere (after the flash the frozen air glows blue)
        vec3 zen = vec3(0.025,0.11,0.42), hor = vec3(0.5,0.66,0.86);
        vec3 atm = mix(hor, zen, pow(max(d.y,0.0),0.42));
        atm += vec3(1.0,0.86,0.62)*pow(max(cs,0.0),10.0)*0.9;
        col = mix(col, atm*0.95, uAtmos);
        // helium-flash glare
        float disk = smoothstep(0.016,0.012,ang);
        float wide = mix(1.0, 0.25, uAtmos);
        col += uSunGlare*(vec3(1.0,0.98,0.92)*(disk*60.0 + exp(-ang*55.0)*10.0) + (vec3(1.0,0.92,0.82)*exp(-ang*7.0)*2.0 + vec3(0.9,0.92,1.0)*exp(-ang*1.6)*0.35)*wide);
        // anamorphic streak through the Sun
        vec3 tu = normalize(cross(uSunDir, vec3(0.0,1.0,0.0))); vec3 tv = cross(tu, uSunDir);
        float su = dot(d - uSunDir*cs, tu), sv = dot(d - uSunDir*cs, tv);
        float streak = exp(-abs(sv)*500.0)*exp(-abs(su)*3.5)*step(0.0,cs);
        col += vec3(0.75,0.85,1.0)*streak*(uSunCore*0.05 + uSunGlare*1.6);
        if(uAurora>0.001) col += aurora(d)*uAurora;
        col = mix(col, uFogColor, smoothstep(0.04,-0.03,d.y));
        // thermal: space is cold, the Sun is hot
        vec3 th = iron(0.02 + min(uSunCore*exp(-ang*300.0)+uSunGlare*exp(-ang*20.0),1.0));
        col = mix(col, th, uThermal);
        gl_FragColor = vec4(col,1.0);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (r, s, cam) => mesh.position.copy(cam.position);
  return mesh;
}
