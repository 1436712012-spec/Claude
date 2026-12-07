import * as THREE from 'three';
import { G } from '../core/G.js';
import { COMMON } from '../core/glsl.js';

function concreteMat(base = [0.22, 0.23, 0.25]) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uBase: { value: new THREE.Color(...base) } },
    vertexShader: `varying vec3 vP; varying vec3 vN; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform vec3 uBase; varying vec3 vP; varying vec3 vN;
      void main(){
        vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP); float d=length(cameraPosition-vP);
        vec2 uv = abs(N.y)>0.5 ? vP.xz : (abs(N.x)>0.5 ? vP.zy : vP.xy);
        float panel = smoothstep(0.03,0.0,abs(fract(uv.x/4.0)-0.5)-0.47) + smoothstep(0.03,0.0,abs(fract(uv.y/3.0)-0.5)-0.47);
        vec3 alb = uBase*(0.7+0.5*fbm(uv*0.4))*(1.0-0.35*clamp(panel,0.0,1.0));
        float frost = smoothstep(0.3,0.9,N.y)*0.8 + smoothstep(0.55,0.8,fbm(uv*0.2+3.0))*0.3;
        alb = mix(alb, vec3(0.6,0.64,0.7), clamp(frost,0.0,1.0)*(1.0-uMelt*0.8));
        vec3 c = shade(alb,N,vP,V,0.85,0.08);
        gl_FragColor = vec4(finalize(c,0.06,d),1.0);
      }`,
  });
}

function glowMat(color, strength) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uCol: { value: new THREE.Color(...color) }, uStr: { value: strength } },
    vertexShader: `varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${COMMON} uniform vec3 uCol; uniform float uStr; varying vec3 vP;
      void main(){ float d=length(cameraPosition-vP); gl_FragColor=vec4(mix(fogit(uCol*uStr,d*0.3), iron(0.55), uThermal),1.0); }`,
  });
}

function coneMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uCol: { value: new THREE.Color(...color) }, uStr: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vP; varying float vT;
      void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vT=uv.y; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${COMMON} uniform vec3 uCol; uniform float uStr; varying vec3 vN; varying vec3 vP; varying float vT;
      void main(){ vec3 V=normalize(cameraPosition-vP); float edge=pow(abs(dot(normalize(vN),V)),1.6);
        float along = pow(vT, 1.6);
        float dust = 0.75+0.25*vnoise(vP.xz*0.4+vP.y*0.3+uTime*0.2);
        gl_FragColor=vec4(uCol*edge*along*uStr*dust*(1.0-uThermal), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

export function createBunker(scene) {
  const g = new THREE.Group();
  const cm = concreteMat();
  const box = (w, h, d, x, y, z, m = cm) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  // opening: x in [-13,13], y in [0,20], tunnel z in [-325,-305]
  box(140, 46, 40, 0, 23, -345);
  box(57, 46, 20, -41.5, 23, -315);
  box(57, 46, 20, 41.5, 23, -315);
  box(26, 26, 20, 0, 33, -315);
  box(170, 8, 60, 0, 50, -335);
  box(36, 18, 30, -55, 63, -340); box(20, 30, 20, 50, 69, -345);
  for (const x of [-62, -20, 25, 58]) box(0.6, 26, 0.6, x, 66, -330, concreteMat([0.3, 0.31, 0.33]));
  // buttresses
  for (const x of [-70, -16, 16, 70]) box(3, 46, 6, x, 23, -303);
  // interior light wall
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), glowMat([0.72, 0.85, 1.0], 2.2));
  wall.position.set(0, 10, -324.8); g.add(wall);
  // slit windows
  const slit = glowMat([0.6, 0.75, 1.0], 3);
  for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.6), slit); s.position.set(-48 + i * 16, 40, -304.9); if (Math.abs(-48 + i * 16) > 13) g.add(s); }
  // sealed door leaves
  const doorM = concreteMat([0.3, 0.31, 0.33]);
  const L = box(13.4, 20.4, 1.8, -6.7, 10.2, -304.2, doorM);
  const Rr = box(13.4, 20.4, 1.8, 6.7, 10.2, -304.2, doorM);
  // light spilling out of the door and two roof floodlights
  const spill = new THREE.Mesh(new THREE.CylinderGeometry(12, 24, 26, 32, 1, true), coneMat([0.35, 0.45, 0.6]));
  spill.geometry.translate(0, -13, 0); spill.rotation.x = -Math.PI / 2 + 0.08; spill.position.set(0, 10, -306);
  g.add(spill);
  const cones = [];
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(16, 120, 32, 1, true), coneMat([0.25, 0.3, 0.4]));
    c.geometry.translate(0, -60, 0);
    c.position.set(28 * s, 52, -305); c.rotation.set(-1.0, 0, 0.25 * s);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), glowMat([0.9, 0.95, 1.0], 12));
    lamp.position.copy(c.position);
    g.add(c, lamp); cones.push(c);
  }
  scene.add(g);
  return {
    group: g,
    setOpen(o) { L.position.x = -6.7 - o * 13.2; Rr.position.x = 6.7 + o * 13.2; spill.material.uniforms.uStr.value = o * 0.22; },
    setLights(v) { for (const c of cones) c.material.uniforms.uStr.value = v; },
  };
}
