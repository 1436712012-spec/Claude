import * as THREE from 'three';
import { G } from '../core/G.js';
import { COMMON } from '../core/glsl.js';

// One surface for the whole world: frozen land (z<0, dry-ice frost) and the sea ice (z>0).
export function createTerrain() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...G },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main(){ vec4 w = modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform float uCrackFront; uniform vec2 uCrackOrigin;
      varying vec3 vP;
      // iq-style voronoi border distance
      vec2 vor(vec2 x){
        vec2 n=floor(x), f=fract(x), mg, mr; float md=8.0;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 o=hash22(n+g);
          vec2 r=g+o-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } }
        md=8.0;
        for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(float(i),float(j)); vec2 o=hash22(n+g);
          vec2 r=g+o-f; if(dot(mr-r,mr-r)>0.00001) md=min(md, dot(0.5*(mr+r), normalize(r-mr))); }
        return vec2(md, hash21(n+mg));
      }
      void main(){
        vec2 xz = vP.xz;
        vec3 V = normalize(cameraPosition - vP); float dist = length(cameraPosition - vP);
        float shoreline = -2.0 + (fbm(xz*0.035)-0.5)*10.0;
        float land = smoothstep(shoreline+1.5, shoreline-1.5, xz.y);
        // ---------- land: dry-ice frost over dark rock ----------
        float drift = fbm(xz*0.18);
        vec3 frostC = vec3(0.44,0.47,0.52)*(0.75+0.4*drift);
        float melted = uMelt*smoothstep(0.25,0.75, fbm(xz*0.09+3.1)+uMelt*0.6-0.3);
        vec3 rock = vec3(0.13,0.12,0.115)*(0.7+0.6*fbm(xz*0.6));
        vec3 landAlb = mix(frostC, rock, melted);
        vec3 nL = normalize(vec3((fbm(xz*0.5+0.3)-0.5)*0.5, 1.0, (fbm(xz*0.5+7.7)-0.5)*0.5));
        vec3 landC = shade(landAlb, nL, vP, V, 0.9, 0.06 + melted*0.3);
        // ---------- sea ice ----------
        float g1 = fbm(xz*0.045), g2 = fbm(xz*0.6);
        vec3 iceAlb = vec3(0.075,0.1,0.13) + vec3(0.18,0.2,0.22)*smoothstep(0.55,0.85,g1)*0.6 + vec3(0.03)*g2;
        float wet = uMelt;
        vec2 e = vec2(0.35,0.);
        float hC = fbm(xz*0.35), hX = fbm((xz+e.xy)*0.35), hZ = fbm((xz+e.yx)*0.35);
        float ripple = vnoise(xz*3.0)-0.5;
        vec3 nI = normalize(vec3((hC-hX)*0.9+ripple*0.08*(1.0+wet*3.0), 1.0, (hC-hZ)*0.9+ripple*0.08*(1.0+wet*3.0)));
        // cracks: large plates + fine fracture network, revealed by a travelling front
        vec2 c1 = vor(xz/38.0); vec2 c2 = vor(xz/9.0 + 11.0);
        float dO = length(xz - uCrackOrigin) + (fbm(xz*0.01)-0.5)*120.0;
        float revealed = smoothstep(uCrackFront, uCrackFront-60.0, dO) * step(0.0, uCrackFront);
        float fresh = exp(-max(uCrackFront-dO,0.0)/160.0) * revealed;
        float line1 = smoothstep(0.075, 0.015, c1.x) ;
        float line2 = smoothstep(0.045, 0.008, c2.x) * step(0.35, c2.y);
        float crack = max(line1, line2*0.8) * revealed;
        iceAlb = mix(iceAlb, vec3(0.01,0.02,0.03), crack);
        vec3 R = reflect(-V, nI);
        float fres = 0.04 + 0.96*pow(1.0-max(dot(nI,V),0.0),5.0);
        vec3 iceC = shade(iceAlb, nI, vP, V, mix(0.35,0.08,wet), 0.4+wet*0.8);
        iceC += envColor(R)*fres*(0.55+wet*0.8);
        // sun glitter road
        float glint = pow(max(dot(R,uSunDir),0.0), 900.0) * step(0.85, vnoise(xz*7.0+uTime*0.3));
        iceC += uSunColor*uSunInt*glint*14.0*(0.3+wet);
        iceC *= 1.0 - crack*0.88;
        // fresh fracture flashes catching the light
        float edgeGlow = smoothstep(0.16,0.07,c1.x)*(1.0-line1) + smoothstep(0.08,0.04,c2.x)*(1.0-line2)*step(0.35,c2.y)*0.6;
        iceC += vec3(0.75,0.88,1.0)*edgeGlow*fresh*1.6*(0.5+uSunInt*0.3);
        vec3 col = mix(iceC, landC, land);
        float heat = 0.03 + fresh*0.1;
        gl_FragColor = vec4(finalize(col, heat, dist), 1.0);
      }`,
  });
  const geo = new THREE.PlaneGeometry(6000, 6000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -5;
  return mesh;
}
