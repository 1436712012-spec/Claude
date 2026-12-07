import * as THREE from 'three';
import { G } from '../core/G.js';
import { COMMON } from '../core/glsl.js';
import { rng } from '../core/util.js';
import { buildSuitGeometry, makeBodyMaterial } from './suit.js';

export const OLD_MAN_FIELD = new THREE.Vector3(6, 0, 25);
export const COLUMN = { width: 6, rows: 70, dx: 0.96, dz: 1.7, x0: -2.4 };
export const OLD_SLOT = 30 * 6 + 0; // row 30, left file
export const NARRATOR_POV = new THREE.Vector3(10, 0, -5.4);
export const NARRATOR_S4 = new THREE.Vector3(8.5, 0, -150);
export const GIRL_POS = new THREE.Vector3(-5.2, 0, -150);
export const OLD_ROW = new THREE.Vector3(-12 + 13 * 1.25, 0, 6);
// camera keep-out zones (circles [x,z,r] and rects [x0,x1,z0,z1]) so nobody stands inside a lens
const KEEP_OUT_C = [[10, -5.4, 3.2], [13, -2, 4], [8.5, -150, 1.6], [-5.2, -150, 1.6], [-5.6, -14.6, 3.2], [-18.5, -21, 3.5], [0.5, -13, 2.5], [-22.5, 0, 4]];
const KEEP_OUT_R = [[3.4, 9.5, -273, -256], [-9.6, -8.0, -240, -205]];
export const keepOut = (x, z) => KEEP_OUT_C.some(([a, b, r]) => Math.hypot(x - a, z - b) < r) || KEEP_OUT_R.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1);

function instAttrs(geo, n) {
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
  geo.setAttribute('aInfo2', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
}

function makeGroup(n, geo, opts) {
  const g = geo.clone();
  instAttrs(g, n);
  const mat = makeBodyMaterial(opts);
  const mesh = new THREE.InstancedMesh(g, mat, n);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

const dummy = new THREE.Object3D();
function place(mesh, i, x, z, rotY, s = 1) {
  dummy.position.set(x, 0, z); dummy.rotation.set(0, rotY, 0); dummy.scale.setScalar(s); dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

export function createCrowds(scene, { mobile = false } = {}) {
  const lo = buildSuitGeometry(false, true);
  const R = rng(20261207);

  // ---- the 5000 on the sea ice ----
  const fieldPos = [];
  const cols = 96, rows = 54;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = -115 + (c + 0.5) * (230 / cols) + (R() - 0.5) * 1.6;
    const z = 22 + (r + 0.5) * (128 / rows) + (R() - 0.5) * 1.5;
    if (Math.hypot(x - OLD_MAN_FIELD.x, z - OLD_MAN_FIELD.z) < 1.6) continue;
    fieldPos.push([x, z]);
  }
  while (fieldPos.length > 4999) fieldPos.splice(Math.floor(R() * fieldPos.length), 1);
  const field = makeGroup(fieldPos.length, lo, { tint: [0.2, 0.21, 0.23] });
  const fieldShadow = new THREE.InstancedMesh(field.geometry, makeBodyMaterial({ shadow: true }), fieldPos.length);
  fieldShadow.frustumCulled = false; fieldShadow.renderOrder = 2;
  {
    const a = field.geometry.attributes.aInfo.array, b = field.geometry.attributes.aInfo2.array;
    fieldPos.forEach(([x, z], i) => {
      const toShore = Math.atan2(-x * 0.15, -(z + 20)); // roughly face the shore crowd
      place(field, i, x, z, toShore + (R() - 0.5) * 0.9, 0.93 + R() * 0.14);
      const radial = Math.min(1, Math.hypot(x / 115, (z - 86) / 64));
      a.set([R(), radial, R() * 6.28, 0], i * 4);
      b.set([1e6, 0, 1e6, 0], i * 4);
    });
  }
  field.userData.radialOf = (x, z) => Math.min(1, Math.hypot(x / 115, (z - 86) / 64));

  // ---- the marching column ----
  const nCol = COLUMN.width * COLUMN.rows;
  const column = makeGroup(nCol, lo, { tint: [0.2, 0.21, 0.23] });
  const colJit = [];
  {
    const a = column.geometry.attributes.aInfo.array, b = column.geometry.attributes.aInfo2.array;
    for (let i = 0; i < nCol; i++) {
      a.set([R(), 0, R() * 6.28, 0.42 + R() * 0.12], i * 4);
      b.set([1e6, 0, 1e6, 0], i * 4);
      colJit.push([(R() - 0.5) * 0.35, (R() - 0.5) * 0.5, (R() - 0.5) * 0.25, 0.94 + R() * 0.12]);
    }
  }
  column.material.uniforms.uWalkRate.value = 5.2;
  column.material.uniforms.uWalkAmp.value = 1;
  column.userData.memberPos = (k, frontZ) => {
    const row = Math.floor(k / COLUMN.width), file = k % COLUMN.width, j = colJit[k];
    return new THREE.Vector3(COLUMN.x0 + file * COLUMN.dx + j[0], 0, frontZ - row * COLUMN.dz + j[1]);
  };
  column.userData.layout = (frontZ, exclude = -1) => {
    for (let k = 0; k < nCol; k++) {
      const p = column.userData.memberPos(k, frontZ), j = colJit[k];
      place(column, k, p.x, p.z, j[2], k === exclude ? 0 : j[3]);
    }
    column.instanceMatrix.needsUpdate = true;
  };

  // ---- the crowd lining the road from the control centre to the shore ----
  const linePos = [];
  const nLineTarget = mobile ? 900 : 2200;
  let guard = 0;
  while (linePos.length < nLineTarget && guard++ < 50000) {
    const side = R() < 0.5 ? -1 : 1;
    const x = side * (4.6 + Math.pow(R(), 1.6) * 12);
    const z = -292 + R() * 286;
    if (keepOut(x, z)) continue;
    if (linePos.some(([px, pz]) => Math.abs(px - x) < 0.55 && Math.abs(pz - z) < 0.55)) continue;
    linePos.push([x, z, side]);
  }
  const lining = makeGroup(linePos.length, lo, { tint: [0.17, 0.18, 0.2] });
  {
    const a = lining.geometry.attributes.aInfo.array, b = lining.geometry.attributes.aInfo2.array;
    linePos.forEach(([x, z, side], i) => {
      place(lining, i, x, z, (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (R() - 0.5) * 0.9, 0.9 + R() * 0.18);
      a.set([R(), 0, R() * 6.28, 0], i * 4);
      b.set([1e6, R() < 0.28 ? -2.2 - R() * 0.7 : -R() * 0.4, 1e6, 1], i * 4);
    });
  }
  lining.userData.positions = linePos;

  // ---- a row on the ice edge, batteries pulled one by one (shot 5b) ----
  const nRow = 46;
  const row = makeGroup(nRow, lo, { tint: [0.2, 0.21, 0.23] });
  {
    const a = row.geometry.attributes.aInfo.array, b = row.geometry.attributes.aInfo2.array;
    for (let i = 0; i < nRow; i++) {
      place(row, i, -12 + i * 1.25 + (R() - 0.5) * 0.3, 6 + (R() - 0.5) * 0.5, (R() - 0.5) * 0.3, i === 13 ? 0 : 0.94 + R() * 0.12);
      a.set([R(), 0, 0, 0], i * 4);
      b.set([48.1 + i * 0.075 + R() * 0.05, 0, 1e6, 0], i * 4);
    }
  }

  for (const m of [field, column, lining, row]) { m.instanceMatrix.needsUpdate = true; }
  fieldShadow.instanceMatrix.copy(field.instanceMatrix);
  fieldShadow.instanceMatrix.needsUpdate = true;
  fieldShadow.material.uniforms.uHeatModel.value = 1;
  field.material.uniforms.uHeatModel.value = 1;
  scene.add(field, fieldShadow, column, lining, row);

  // ---- the shore: 120k people as GPU silhouettes ----
  const shore = createShore(mobile ? 40000 : 120000, R);
  scene.add(shore);
  return { field, fieldShadow, column, lining, row, shore };
}

function createShore(n, R) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  let i = 0;
  while (i < n) {
    const x = (R() - 0.5) * 1100;
    const depth = Math.pow(R(), 1.7);
    const z = -6.5 - depth * 130 + Math.sin(x * 0.02) * 3;
    if (Math.abs(x) < 4.2 && z > -300) continue; // the road
    if (keepOut(x, z)) continue;
    pos.set([x, 0, z], i * 3); seed[i] = R(); i++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...G, uPx: { value: 800 } },
    vertexShader: /* glsl */ `
      ${COMMON}
      attribute float aSeed; uniform float uPx; varying float vSeed; varying float vDist; varying vec3 vP; varying float vSize;
      void main(){
        float h = 1.6 + aSeed*0.3;
        vec4 w = modelMatrix*vec4(position + vec3(0.0, h*0.5, 0.0), 1.0);
        vec4 mv = viewMatrix*w; vDist = -mv.z; vP = w.xyz; vSeed = aSeed;
        gl_Position = projectionMatrix*mv;
        vSize = h*uPx/max(vDist,0.1);
        gl_PointSize = clamp(vSize, 1.5, 90.0);
      }`,
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying float vSeed; varying float vDist; varying vec3 vP; varying float vSize;
      void main(){
        vec2 q = gl_PointCoord - vec2(0.5, 0.0);
        float y = gl_PointCoord.y;
        float head = smoothstep(0.075, 0.06, length(q - vec2(0.0, 0.1)));
        float body = step(abs(q.x), 0.15 - max(0.0, y-0.75)*0.2) * step(0.18, y);
        float shape = max(head, body);
        if(vSize < 4.0) shape = smoothstep(0.5, 0.2, length(gl_PointCoord-0.5));
        if(shape < 0.5) discard;
        vec3 alb = vec3(0.16,0.17,0.19)*(0.8+0.4*vSeed);
        vec3 N = normalize(vec3(q.x*2.0, 0.3, 1.0));
        vec3 col = alb*(uSunColor*uSunInt*0.6 + uAmbSky*1.2);
        col += uSunColor*uSunInt*0.25*smoothstep(0.1,0.15,abs(q.x));
        float lamp = smoothstep(0.06, 0.0, length(q - vec2(0.05, 0.33)));
        col += vec3(1.0,0.45,0.1)*uWarm*(lamp*2.0 + (vSize < 4.0 ? 0.1 : 0.0));
        gl_FragColor = vec4(finalize(col, 0.82 + vSeed*0.1, vDist), 1.0);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}
