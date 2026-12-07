import * as THREE from 'three';
import { G } from '../core/G.js';
import { COMMON } from '../core/glsl.js';
import { rng, clamp } from '../core/util.js';

export function simpleMat(color, { spec = 0.2, rough = 0.6, emissive = [0, 0, 0], heat = 0.5, ice = 0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uCol: { value: new THREE.Color(...color) }, uEm: { value: new THREE.Color(...emissive) }, uEmK: { value: 1 }, uHeatV: { value: heat } },
    defines: ice ? { ICE: '' } : {},
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vC;
      void main(){
        #ifdef USE_INSTANCING
          vec4 w=modelMatrix*instanceMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
        #else
          vec4 w=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal);
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC=instanceColor;
        #else
          vC=vec3(1.0);
        #endif
        vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${COMMON}
      uniform vec3 uCol; uniform vec3 uEm; uniform float uEmK; uniform float uHeatV; varying vec3 vP; varying vec3 vN; varying vec3 vC;
      void main(){ vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vP); float d=length(cameraPosition-vP);
        vec3 alb=uCol*vC;
        vec3 c=shade(alb,N,vP,V,${rough.toFixed(2)},${spec.toFixed(2)})+uEm*uEmK;
        #ifdef ICE
          float fres=pow(1.0-max(dot(N,V),0.0),3.0);
          c += envColor(reflect(-V,N))*(0.15+fres)*0.6 + alb*0.12*(uAmbSky*3.0+uSunColor*uSunInt*0.5) + uKeyColor*0.002*fres;
        #endif
        gl_FragColor=vec4(finalize(c,uHeatV,d),1.0); }`,
  });
}

// -------------------- thrown ice and stones (shot 2) --------------------
export function createProjectiles(scene, crowds, frontZ) {
  const R = rng(777);
  const lining = crowds.lining.userData.positions;
  const member = crowds.column.userData.memberPos;
  const throws = [];
  const N = 78;
  for (let i = 0; i < N; i++) {
    const tHit = 16.6 + (i / N) * 11.2 + (R() - 0.5) * 0.12;
    let win;
    if (tHit < 21) win = [-234, -214]; else if (tHit < 24.5) win = [-206, -191]; else win = [-262, -198];
    let k = 0, p;
    for (let tries = 0; tries < 60; tries++) { k = Math.floor(R() * 420); p = member(k, frontZ(tHit)); if (p.z > win[0] && p.z < win[1]) break; }
    const feet = tHit >= 21 && tHit < 24.5;
    const hit = p.clone().add(new THREE.Vector3((R() - 0.5) * 0.5, feet ? 0.12 : 1.5 + R() * 0.25, (R() - 0.5) * 0.6 + (feet ? (R() - 0.5) * 1.6 : 0)));
    const side = R() < 0.5 ? -1 : 1;
    let best = null, bd = 1e9;
    for (let s = 0; s < 40; s++) { const c = lining[Math.floor(R() * lining.length)]; const dd = Math.abs(c[2] - side) + Math.abs(c[1] - hit.z + (R() - 0.5) * 8) * 0.2 + Math.abs(Math.abs(c[0]) - 6); if (dd < bd) { bd = dd; best = c; } }
    const from = new THREE.Vector3(best[0], 2.1, best[1]);
    const flight = 0.85 + R() * 0.5;
    throws.push({ tHit, t0: tHit - flight, from, hit, k, arc: 1.2 + R() * 2.4, ice: R() < 0.62, s: 0.07 + R() * 0.09, spin: new THREE.Vector3(R(), R(), R()).normalize(), bounce: new THREE.Vector3((R() - 0.5) * 2, 1.5 + R(), (R() - 0.5) * 2), helmet: !feet && R() < 0.55 });
  }
  // visors that get cracked
  const b = crowds.column.geometry.attributes.aInfo2;
  for (const t of throws) if (t.helmet) b.array[t.k * 4 + 2] = Math.min(b.array[t.k * 4 + 2], t.tHit);
  b.needsUpdate = true;

  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mesh = new THREE.InstancedMesh(geo, simpleMat([1, 1, 1], { spec: 0.5, rough: 0.3, ice: 1, heat: 0.1 }), N);
  const ice = new THREE.Color(0.55, 0.65, 0.75), stone = new THREE.Color(0.12, 0.12, 0.12);
  throws.forEach((t, i) => mesh.setColorAt(i, t.ice ? ice : stone));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const d = new THREE.Object3D();
  return {
    mesh, throws,
    update(t) {
      throws.forEach((th, i) => {
        if (t < th.t0) { d.scale.setScalar(0); }
        else {
          let p;
          if (t <= th.tHit) {
            const s = (t - th.t0) / (th.tHit - th.t0);
            p = th.from.clone().lerp(th.hit, s); p.y += 4 * th.arc * s * (1 - s);
          } else {
            const dt = Math.min(t - th.tHit, 1.2);
            p = th.hit.clone().addScaledVector(th.bounce, dt); p.y -= 4.9 * dt * dt; p.y = Math.max(p.y, th.s * 0.6);
          }
          d.position.copy(p); d.scale.setScalar(th.s);
          d.quaternion.setFromAxisAngle(th.spin, (Math.min(t, th.tHit + 0.6) - th.t0) * 9);
        }
        d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// -------------------- loop-emitted vapour (door fog, dry-ice sublimation) --------------------
export function createSteam(scene, { count, box, rise, drift, size, life, color = [0.75, 0.82, 0.92], seed = 5 }) {
  const R = rng(seed);
  const base = new Float32Array(count * 3), sd = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    base.set([box[0] + R() * (box[1] - box[0]), box[2] + R() * (box[3] - box[2]), box[4] + R() * (box[5] - box[4])], i * 3);
    sd.set([R(), R()], i * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...G, uI: { value: 0 }, uPx: { value: 800 }, uCol: { value: new THREE.Color(...color) },
      uRise: { value: rise }, uDrift: { value: new THREE.Vector3(...drift) }, uSize: { value: new THREE.Vector2(...size) }, uLife: { value: life } },
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute vec2 aSeed; uniform float uPx; uniform float uRise; uniform vec3 uDrift; uniform vec2 uSize; uniform float uLife;
      varying float vA; varying float vSeed; varying vec3 vP;
      void main(){
        float age = mod(uTime + aSeed.x*uLife, uLife); float k = age/uLife;
        vec3 p = position + uDrift*age + vec3(0.0, uRise*age, 0.0);
        p.x += sin(age*0.7 + aSeed.y*20.0)*0.8; p.z += cos(age*0.6 + aSeed.y*13.0)*0.8;
        vec4 w = modelMatrix*vec4(p,1.0); vP=w.xyz; vec4 mv = viewMatrix*w;
        gl_Position = projectionMatrix*mv;
        float s = mix(uSize.x, uSize.y, k)*(0.7+0.6*aSeed.y);
        gl_PointSize = clamp(s*uPx/max(-mv.z,0.1), 1.0, 420.0);
        vA = sin(3.14159*k)*smoothstep(0.5, 3.0, -mv.z); vSeed = aSeed.y;
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform float uI; uniform vec3 uCol; varying float vA; varying float vSeed; varying vec3 vP;
      void main(){
        vec2 q = gl_PointCoord-0.5; float r = length(q);
        float n = vnoise(q*5.0 + vSeed*30.0);
        float a = smoothstep(0.5, 0.0, r)*(0.3+0.7*n)*vA*uI*0.55;
        if(a < 0.003) discard;
        vec3 V = normalize(cameraPosition - vP);
        float fwd = pow(max(dot(-V, uSunDir), 0.0), 6.0);
        vec3 c = uCol*(uAmbSky*1.4 + uSunColor*uSunInt*(0.05 + 0.45*fwd)) + uKeyColor*0.01;
        c = mix(c, iron(0.12), uThermal);
        gl_FragColor = vec4(c*a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = 8;
  scene.add(pts);
  return pts;
}

// -------------------- escort's glove + the battery it pulls (shot 5a) --------------------
export function createHand(scene) {
  const g = new THREE.Group();
  const glove = simpleMat([0.06, 0.06, 0.065], { heat: 0.7 });
  const sleeve = simpleMat([0.17, 0.18, 0.2], { heat: 0.7 });
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.5, 6, 14), sleeve);
  arm.rotation.x = Math.PI / 2; arm.position.set(0, 0, -0.38);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.035, 0.11), glove);
  g.add(arm, palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.06, 4, 8), glove);
    f.rotation.x = Math.PI / 2 - 0.9; f.position.set(-0.036 + i * 0.024, -0.02, 0.08); g.add(f);
  }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.05, 4, 8), glove);
  th.rotation.set(Math.PI / 2, 0, 1.1); th.position.set(0.06, -0.01, 0.03); g.add(th);
  const battMat = simpleMat([0.08, 0.08, 0.08], { emissive: [1.0, 0.42, 0.1], heat: 0.9, spec: 0.6, rough: 0.2 });
  battMat.uniforms.uEmK.value = 5;
  const batt = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.27, 20), battMat);
  scene.add(g, batt);
  g.visible = batt.visible = false;
  return { group: g, batt, battMat };
}

// -------------------- the girl's block of ice + its shards --------------------
export function createIceBlock(scene) {
  const geo = new THREE.IcosahedronGeometry(0.11, 1);
  const R = rng(99), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.8 + R() * 0.45; p.setXYZ(i, p.getX(i) * k * 1.25, p.getY(i) * k * 0.9, p.getZ(i) * k); }
  geo.computeVertexNormals();
  const mat = simpleMat([0.5, 0.62, 0.74], { spec: 0.9, rough: 0.15, ice: 1, heat: 0.05 });
  const block = new THREE.Mesh(geo, mat);
  const shardGeo = new THREE.TetrahedronGeometry(0.018, 0);
  const shards = new THREE.InstancedMesh(shardGeo, mat, 14);
  const dirs = Array.from({ length: 14 }, () => new THREE.Vector3(R() - 0.5, R() * 0.8, -R() * 0.6 - 0.2).normalize().multiplyScalar(0.6 + R() * 1.3));
  const spins = dirs.map(() => new THREE.Vector3(R(), R(), R()).normalize());
  block.frustumCulled = false; shards.frustumCulled = false;
  scene.add(block, shards);
  block.visible = shards.visible = false;
  const d = new THREE.Object3D();
  return {
    block, shards,
    shatter(origin, age) {
      shards.visible = age >= 0;
      dirs.forEach((v, i) => {
        d.position.copy(origin).addScaledVector(v, age); d.position.y -= 1.2 * age * age;
        d.scale.setScalar(clamp(1 - age * 0.25, 0.2, 1) * (0.5 + (i % 3) * 0.35));
        d.quaternion.setFromAxisAngle(spins[i], age * 6); d.updateMatrix(); shards.setMatrixAt(i, d.matrix);
      });
      shards.instanceMatrix.needsUpdate = true;
    },
  };
}
