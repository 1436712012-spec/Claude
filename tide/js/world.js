// 涨潮之前 · 世界构建：梦核小镇、潮水、彩虹撤离点
import * as THREE from 'three';

const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const HILL = { x: 22, z: -28 };
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  return .4 + 3.2 * (1 - ss(30, 66, r)) - 3 * ss(58, 85, r)
    + 13.5 * Math.exp(-((x - HILL.x) ** 2 + (z - HILL.z) ** 2) / 338)
    + .45 * Math.sin(x * .13 + 1) * Math.cos(z * .11) + .25 * Math.sin(x * .31 + z * .17);
}

export const PATHS = [
  [[-46, 36], [-34, 27], [-22, 20], [-10, 14], [0, 8], [8, -2], [13, -11], [17, -19], [21, -26]],
  [[-22, 20], [-21, 5], [-12, -8], [0, -14], [8, -2]],
  [[0, 8], [13, 12], [27, 10], [38, 2]],
  [[-21, 5], [-34, 0], [-44, -9]],
  [[-10, 14], [-6, 26], [2, 35]]
];
const SEGS = [];
PATHS.forEach(p => { for (let i = 0; i < p.length - 1; i++) SEGS.push([p[i], p[i + 1]]); });
function segNear(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return [a[0] + t * dx, a[1] + t * dz];
}
export function pathDist(x, z) {
  let m = 1e9;
  for (const [a, b] of SEGS) { const p = segNear(x, z, a, b); m = Math.min(m, Math.hypot(x - p[0], z - p[1])); }
  return m;
}
function nearestPathPoint(x, z) {
  let m = 1e9, best = null;
  for (const [a, b] of SEGS) { const p = segNear(x, z, a, b), d = Math.hypot(x - p[0], z - p[1]); if (d < m) { m = d; best = p; } }
  return best;
}

const HOUSES = [
  { x: -31, z: 34, c: '#ffb6c9', t: .2, s: .6 },
  { x: -14, z: 27, c: '#a9d3ff' },
  { x: -31, z: 13, c: '#ffe49a', t: -.26, s: 1.1 },
  { x: 8, z: 20, c: '#b9f0d6' },
  { x: -31, z: -9, c: '#d6c3ff', t: .16, s: .5 },
  { x: 22, z: 20, c: '#ffb6c9' },
  { x: 30, z: -5, c: '#a9d3ff', t: -.22, s: 1 },
  { x: -5, z: -25, c: '#ffe49a', t: .1, s: .3 }
];
export const PILLARS = [
  { id: 'A', x: 22, z: -29, label: '山顶彩虹' },
  { id: 'B', x: 40.5, z: 1, label: '东岸彩虹' }
];

/* ---------- 小工具 ---------- */
function canvasTex(w, h, draw, { color = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4; return t;
}
export function makeGlowTex() {
  return canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
}
function merge(geos) {
  geos = geos.map(g => g.index ? g.toNonIndexed() : g);
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return r;
}
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, ...o });
const dummy = new THREE.Object3D();
function instanced(geo, mat, list, { shadow = true, colors = null } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((f, i) => { f(dummy); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (colors) m.setColorAt(i, colors[i]); });
  m.castShadow = shadow; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  return m;
}

/* ---------- 构建 ---------- */
export function buildWorld(scene) {
  const sunDir = new THREE.Vector3(.25, .33, -.9).normalize();
  scene.fog = new THREE.Fog(0xf9d6dc, 90, 380);

  // 天空：桃粉地平线 → 薰衣草 → 天蓝，太阳光晕
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { sunDir: { value: sunDir } },
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `uniform vec3 sunDir;varying vec3 vD;void main(){float h=vD.y;
      vec3 hor=vec3(1.,.83,.78),mid=vec3(.97,.76,.90),top=vec3(.44,.62,1.);
      vec3 c=mix(hor,mid,smoothstep(0.,.14,h));c=mix(c,top,smoothstep(.14,.7,h));
      float s=max(dot(vD,sunDir),0.);c+=vec3(1.,.82,.6)*(pow(s,6.)*.28+pow(s,300.)*1.2);
      if(h<0.)c=hor;gl_FragColor=vec4(c,1.);}`
  }));
  sky.renderOrder = -10; scene.add(sky);

  // 光：低角度金色斜阳 + 粉蓝环境光
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0xf7c3d4, .95));
  const sun = new THREE.DirectionalLight(0xffcf98, 3.1);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 200 });
  sun.shadow.bias = -.0006; sun.shadow.normalBias = .05;
  scene.add(sun, sun.target);

  // 地形：草地 + 海滩
  const tg = new THREE.PlaneGeometry(280, 280, 200, 200); tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position, col = new Float32Array(tp.count * 3), c = new THREE.Color();
  const gA = new THREE.Color('#4f9e3e'), gB = new THREE.Color('#93d065'), sand = new THREE.Color('#f3dcc4');
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i), h = heightAt(x, z); tp.setY(i, h);
    const n = .5 + .5 * Math.sin(x * .21 + 1.3) * Math.cos(z * .17 - x * .05);
    c.copy(gA).lerp(gB, n * .7 + Math.random() * .15);
    if (h < 1.1) c.lerp(sand, ss(1.1, .3, h));
    col.set([c.r, c.g, c.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }));
  terrain.receiveShadow = true; scene.add(terrain);

  // 粉色砖路（贴地条带）
  const brick = canvasTex(128, 128, (g) => {
    g.fillStyle = '#f7a8bd'; g.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) {
      const x = k * 32 + (r & 1 ? 16 : 0), y = r * 16;
      g.fillStyle = `hsl(${343 + Math.random() * 8},${70 + Math.random() * 15}%,${80 + Math.random() * 6}%)`;
      g.fillRect(x + 1.5, y + 1.5, 29, 13); g.fillRect(x - 128 + 1.5, y + 1.5, 29, 13);
    }
  }, { repeat: true });
  const pathMat = new THREE.MeshStandardMaterial({ map: brick, roughness: .8 });
  PATHS.forEach((p, i) => scene.add(ribbon(p, 2.7, .05 + i * .006, pathMat)));

  // 白色尖桩栅栏
  const pk = new THREE.Shape(); pk.moveTo(-.045, 0); pk.lineTo(.045, 0); pk.lineTo(.045, .8); pk.lineTo(0, .93); pk.lineTo(-.045, .8); pk.closePath();
  const pkG = new THREE.ExtrudeGeometry(pk, { depth: .035, bevelEnabled: false });
  const fenceMat = M('#fffaf5', { roughness: .5 });
  const pickets = [], rails = [];
  const pushRail = (a, b) => {
    if (!a || !b || Math.hypot(b[0] - a[0], b[2] - a[2]) < .5) return;
    for (const hy of [.32, .64]) rails.push(o => {
      o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + hy, (a[2] + b[2]) / 2);
      o.lookAt(b[0], b[1] + hy, b[2]); o.scale.set(1, 1, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    });
  };
  for (const [a, b] of SEGS) {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, rot = Math.atan2(-dz, dx);
    for (const side of [-1, 1]) {
      let run0 = null, prev = null;
      for (let s = 0; s <= len; s += .36) {
        const x = a[0] + ux * s - uz * 1.75 * side, z = a[1] + uz * s + ux * 1.75 * side, y = heightAt(x, z);
        const ok = pathDist(x, z) > 1.55 && y > .5;
        if (ok) {
          pickets.push(o => { o.position.set(x, y - .05, z); o.rotation.set(0, rot, 0); o.scale.set(1, 1 + Math.random() * .06, 1); });
          if (!run0) run0 = [x, y, z]; prev = [x, y, z];
        } else { pushRail(run0, prev); run0 = prev = null; }
      }
      pushRail(run0, prev);
    }
  }
  scene.add(instanced(pkG, fenceMat, pickets));
  scene.add(instanced(new THREE.BoxGeometry(.045, .07, 1), fenceMat, rails));

  // 房子
  const houses = [], lootSpots = [];
  const white = M('#fffaf6', { roughness: .45 });
  const glass = new THREE.MeshStandardMaterial({ color: '#c4e6ff', emissive: '#ffe2b8', emissiveIntensity: .35, roughness: .1, metalness: .1 });
  for (const o of HOUSES) {
    const w = rnd(6, 7.6), d = rnd(5.6, 6.6), h = rnd(3.7, 4.6), g = new THREE.Group(), wall = M(o.c, { roughness: .8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h + 2.5, d), wall); body.position.y = h / 2 - 1.25;
    const rs = new THREE.Shape(); rs.moveTo(-(w + .9) / 2, 0); rs.lineTo((w + .9) / 2, 0); rs.lineTo(0, 2.5); rs.closePath();
    const rg = new THREE.ExtrudeGeometry(rs, { depth: d + .9, bevelEnabled: false }); rg.translate(0, 0, -(d + .9) / 2);
    const roof = new THREE.Mesh(rg, M(o.c === '#ffe49a' ? '#ff9fb8' : '#fff1f5', { roughness: .6 })); roof.position.y = h;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + .35, .26, d + .35), white); trim.position.y = h;
    const chim = new THREE.Mesh(new THREE.BoxGeometry(.6, 1.8, .6), M('#e99aa6')); chim.position.set(w * .24, h + 1.6, -d * .2);
    g.add(body, roof, trim, chim);
    const win = (x, y, z, ry, s = 1) => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(1.25 * s, 1.35 * s, .12), white); f.position.set(x, y, z); f.rotation.y = ry;
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.02 * s, 1.12 * s), glass); gl.position.z = .065; f.add(gl);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.07, 1.12 * s, .02), white); bar.position.z = .075; f.add(bar);
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(1.02 * s, .07, .02), white); bar2.position.z = .075; f.add(bar2);
      g.add(f);
    };
    win(-w * .29, h * .6, d / 2 + .02, 0); win(w * .29, h * .6, d / 2 + .02, 0);
    win(w / 2 + .02, h * .58, 0, Math.PI / 2); win(-w / 2 - .02, h * .58, 0, -Math.PI / 2);
    win(0, h * .58, -d / 2 - .02, Math.PI); win(0, h + .9, d / 2 + .46, 0, .6);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, .14), M('#ffffff', { roughness: .4 })); door.position.set(0, 1.05, d / 2 + .04); g.add(door);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2, .25, 1), white); step.position.set(0, .05, d / 2 + .5); g.add(step);
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    const np = nearestPathPoint(o.x, o.z), face = Math.atan2(np[0] - o.x, np[1] - o.z);
    g.rotation.order = 'YXZ'; g.rotation.set((o.t || 0) * .35, face, o.t || 0);
    g.position.set(o.x, heightAt(o.x, o.z) - (o.s || 0), o.z);
    scene.add(g);
    houses.push({ x: o.x, z: o.z, r: Math.max(w, d) / 2 + .55, face });
    const local = [[0, d / 2 + 1.6], [w / 2 + 1.5, 1], [-(w / 2 + 1.5), -1], [0, -(d / 2 + 1.6)]];
    for (const [lx, lz] of local) {
      const cs = Math.cos(face), sn = Math.sin(face);
      lootSpots.push([o.x + lx * cs + lz * sn, o.z - lx * sn + lz * cs]);
    }
  }
  for (const p of [[-40, 30], [-12, 22], [4, 4], [18, 6], [-16, -4], [10, -18], [15, -23], [-38, -6], [33, 8], [-2, 30], [-25, 9], [4, -9]]) lootSpots.push(p);

  // 植被
  const okPlant = (x, z, pd, hd) => pathDist(x, z) > pd && houses.every(h => Math.hypot(x - h.x, z - h.z) > h.r + hd) && heightAt(x, z) > .9;
  const trees = [], crownCol = [];
  for (let k = 0; trees.length < 30 && k < 800; k++) {
    const a = Math.random() * TAU, r = rnd(8, 56), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!okPlant(x, z, 4.2, 2.5) || Math.hypot(x - PILLARS[0].x, z - PILLARS[0].z) < 8) continue;
    const s = rnd(.8, 1.35), y = heightAt(x, z); trees.push([x, y, z, s]);
    crownCol.push(new THREE.Color(Math.random() < .2 ? '#ffb4d0' : ['#4d9a3d', '#69b84b', '#3e8a3c', '#7cc35a'][k % 4]));
  }
  const trunkG = new THREE.CylinderGeometry(.16, .28, 2.6, 7); trunkG.translate(0, 1.3, 0);
  const crownG = new THREE.IcosahedronGeometry(2, 1);
  scene.add(instanced(trunkG, M('#8a6a55'), trees.map(([x, y, z, s]) => o => { o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.setScalar(s); })));
  scene.add(instanced(crownG, M('#ffffff', { roughness: .85, flatShading: true }), trees.map(([x, y, z, s]) => o => { o.position.set(x, y + 3.2 * s, z); o.rotation.set(Math.random(), Math.random() * 3, 0); o.scale.set(s * 1.1, s * .95, s * 1.1); }), { colors: crownCol }));

  // 棕榈：弯曲树干 + 下垂叶片
  const trunkCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.3, 2.5, 0), new THREE.Vector3(.9, 5, 0), new THREE.Vector3(1.6, 7, 0)]);
  const palmTrunk = new THREE.TubeGeometry(trunkCurve, 10, .2, 6);
  const fronds = [];
  for (let k = 0; k < 9; k++) {
    const pg = new THREE.PlaneGeometry(.8, 4.4, 1, 8), pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const u = pp.getX(i), s = pp.getY(i) + 2.2;
      pp.setXYZ(i, u * (1 - s / 5.2), .55 * s - .14 * s * s, s);
    }
    pg.rotateY(k / 9 * TAU + Math.random() * .3); pg.translate(1.6, 7, 0); fronds.push(pg);
  }
  const palmLeaf = merge(fronds), palms = [];
  for (let k = 0; palms.length < 18 && k < 600; k++) {
    const a = Math.random() * TAU, r = rnd(46, 62), x = Math.cos(a) * r, z = Math.sin(a) * r, y = heightAt(x, z);
    if (y < .6 || !okPlant(x, z, 3, 2)) continue; palms.push([x, y, z, rnd(.85, 1.2), Math.random() * TAU]);
  }
  scene.add(instanced(palmTrunk, M('#a78466'), palms.map(([x, y, z, s, r]) => o => { o.position.set(x, y, z); o.rotation.set(0, r, 0); o.scale.setScalar(s); })));
  scene.add(instanced(palmLeaf, M('#3f9e55', { side: THREE.DoubleSide, roughness: .8 }), palms.map(([x, y, z, s, r]) => o => { o.position.set(x, y, z); o.rotation.set(0, r, 0); o.scale.setScalar(s); })));

  // 花丛、灌木、草簇
  const flowers = [], fCol = [], FC = ['#ffc93c', '#ffb03a', '#ff8fb8', '#ffffff', '#ffd95e'];
  for (let k = 0; flowers.length < 900 && k < 4000; k++) {
    const seg = SEGS[(Math.random() * SEGS.length) | 0], t = Math.random(), side = Math.random() < .5 ? -1 : 1;
    const dx = seg[1][0] - seg[0][0], dz = seg[1][1] - seg[0][1], l = Math.hypot(dx, dz);
    const cx = seg[0][0] + dx * t - dz / l * 2.6 * side, cz = seg[0][1] + dz * t + dx / l * 2.6 * side;
    if (!okPlant(cx, cz, 2.1, .5)) continue;
    const colr = new THREE.Color(FC[(Math.random() * FC.length) | 0]);
    for (let j = 0; j < 9; j++) {
      const x = cx + rnd(-1, 1), z = cz + rnd(-1, 1);
      if (pathDist(x, z) < 1.9) continue; flowers.push([x, heightAt(x, z), z]); fCol.push(colr);
    }
  }
  const flowerG = new THREE.IcosahedronGeometry(.17, 0);
  scene.add(instanced(flowerG, M('#ffffff', { roughness: .6, emissive: '#332200', emissiveIntensity: .05 }), flowers.map(([x, y, z]) => o => { o.position.set(x, y + rnd(.25, .55), z); o.rotation.set(0, 0, 0); o.scale.setScalar(rnd(.8, 1.4)); }), { shadow: false, colors: fCol }));
  const bushes = [], bCol = [];
  for (let k = 0; bushes.length < 60 && k < 900; k++) {
    const a = Math.random() * TAU, r = rnd(6, 58), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!okPlant(x, z, 2.4, .4)) continue; bushes.push([x, heightAt(x, z), z, rnd(.6, 1.1)]);
    bCol.push(new THREE.Color(['#d7b8ff', '#ffadd0', '#5aa64a', '#6fbf55'][k % 4]));
  }
  scene.add(instanced(new THREE.IcosahedronGeometry(1, 2), M('#ffffff', { roughness: .9 }), bushes.map(([x, y, z, s]) => o => { o.position.set(x, y + .3 * s, z); o.rotation.set(0, Math.random() * 3, 0); o.scale.set(s * .8, s * .55, s * .8); }), { colors: bCol }));
  const tufts = [], tCol = [];
  for (let k = 0; tufts.length < 3500 && k < 9000; k++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 60, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (pathDist(x, z) < 1.5 || heightAt(x, z) < 1) continue; tufts.push([x, heightAt(x, z), z]);
    tCol.push(new THREE.Color().setHSL(.26 + Math.random() * .06, .55, .38 + Math.random() * .15));
  }
  scene.add(instanced(new THREE.ConeGeometry(.06, .34, 3), M('#ffffff', { roughness: 1 }), tufts.map(([x, y, z]) => o => { o.position.set(x, y + .12, z); o.rotation.set(rnd(-.3, .3), Math.random() * 3, rnd(-.3, .3)); o.scale.setScalar(rnd(.7, 1.4)); }), { shadow: false, colors: tCol }));

  // 远方：从海里长出来的高楼
  const winTex = canvasTex(64, 128, (g) => {
    g.fillStyle = '#9cc4f2'; g.fillRect(0, 0, 64, 128);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = Math.random() < .15 ? '#ffe2b0' : Math.random() < .5 ? '#d9ecff' : '#b9d6f7'; g.fillRect(x * 16 + 3, y * 8 + 2, 10, 5);
    }
  });
  const towerMat = new THREE.MeshStandardMaterial({ map: winTex, roughness: .25, metalness: .25, emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: .12 });
  for (const [x, z, h, w] of [[78, -70, 62, 13], [95, -48, 84, 15], [62, -92, 48, 12], [-84, -94, 74, 14], [-108, -70, 52, 12], [124, 26, 66, 14], [140, -92, 96, 18]]) {
    const g = new THREE.BoxGeometry(w, h, w), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 8, uv.getY(i) * h / 10);
    const m = new THREE.Mesh(g, towerMat); m.position.set(x, h / 2 - 3, z); m.castShadow = true; scene.add(m);
  }

  // 海上风车
  const turbines = [], tWhite = M('#ffffff', { roughness: .4 });
  const bladeG = new THREE.BoxGeometry(.5, 15, .18); bladeG.translate(0, 7.5, 0);
  for (let k = 0; k < 14; k++) {
    const a = Math.PI * .55 + k / 14 * Math.PI * 1.35 + rnd(-.05, .05), r = rnd(105, 200), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const g = new THREE.Group(), tower = new THREE.Mesh(new THREE.CylinderGeometry(.55, 1.1, 34, 10), tWhite); tower.position.y = 17;
    const nac = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 3), tWhite); nac.position.y = 34.5;
    const bl = new THREE.Group(); bl.position.set(0, 34.5, 1.7);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(bladeG, tWhite); b.rotation.z = i * TAU / 3; bl.add(b); }
    bl.rotation.z = Math.random() * TAU; g.add(tower, nac, bl);
    g.position.set(x, -1, z); g.lookAt(0, -1, 0); scene.add(g); turbines.push({ bl, sp: rnd(.5, .9) });
  }

  // 海与潮水：程序生成的可平铺法线贴图
  const N = 128, hgt = new Float32Array(N * N), waves = [[1, 2, 0], [3, 1, 1.3], [2, 5, 2.1], [6, 3, .4], [5, 7, 3.3], [9, 4, 1.7], [11, 13, .9]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h = 0; for (const [a, b, p] of waves) h += Math.sin(TAU * (a * x + b * y) / N + p) / (a + b); hgt[y * N + x] = h; }
  const nTex = canvasTex(N, N, (g) => {
    const img = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const hx = hgt[y * N + (x + 1) % N] - hgt[y * N + (x + N - 1) % N], hy = hgt[((y + 1) % N) * N + x] - hgt[((y + N - 1) % N) * N + x];
      const nx = -hx * 6, ny = -hy * 6, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
      img.data[i] = (nx / l * .5 + .5) * 255; img.data[i + 1] = (ny / l * .5 + .5) * 255; img.data[i + 2] = (1 / l * .5 + .5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { color: false, repeat: true });
  nTex.repeat.set(90, 90);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshStandardMaterial({
    color: '#5fd8cf', roughness: .08, metalness: .05, normalMap: nTex, normalScale: new THREE.Vector2(.55, .55),
    transparent: true, opacity: .9, side: THREE.DoubleSide
  }));
  water.rotation.x = -Math.PI / 2; water.receiveShadow = true; scene.add(water);

  // 天边的大彩虹
  const rainbowMat = a => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { a: { value: a } },
    vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float a;varying vec2 vP;vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);}
      void main(){float b=(length(vP)-90.)/14.;if(b<0.||b>1.)discard;gl_FragColor=vec4(mix(hue((1.-b)*.78),vec3(1.),.12),sin(b*3.1416)*a);}`
  });
  const arc = new THREE.Mesh(new THREE.RingGeometry(90, 104, 128, 1, 0, Math.PI), rainbowMat(.55));
  arc.position.set(60, -14, -200); arc.lookAt(0, -14, 0); scene.add(arc);

  // 彩虹光柱撤离点
  const glow = makeGlowTex();
  const pillarMat = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { t: { value: 0 }, a: { value: 1 } },
    vertexShader: 'varying vec2 vUv;varying float vF;void main(){vUv=uv;vec4 wp=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);vF=abs(dot(n,normalize(cameraPosition-wp.xyz)));gl_Position=projectionMatrix*viewMatrix*wp;}',
    fragmentShader: `uniform float t,a;varying vec2 vUv;varying float vF;vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);}
      void main(){float fade=smoothstep(1.,.25,vUv.y)*smoothstep(0.,.01,vUv.y);float sh=.85+.15*sin(vUv.y*90.-t*4.);
      vec3 c=mix(hue((1.-vF)*.82),vec3(1.),pow(vF,8.)*.6);float al=(.22+.6*pow(vF,.8))*fade*sh*a;gl_FragColor=vec4(c,al);}`
  });
  const pillars = PILLARS.map(p => {
    const y = heightAt(p.x, p.z), m = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 170, 40, 1, true), pillarMat());
    m.geometry.translate(0, 85, 0); m.position.set(p.x, y - .5, p.z); scene.add(m);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.9, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, y + .12, p.z); scene.add(ring);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#fff2d8', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    sp.scale.set(9, 9, 1); sp.position.set(p.x, y + 1.5, p.z); scene.add(sp);
    return { ...p, y, mesh: m, ring, sp, alpha: 1, open: true, why: '' };
  });

  // 云
  const cloudTex = canvasTex(128, 64, (g) => {
    for (let i = 0; i < 14; i++) {
      const x = 20 + Math.random() * 88, y = 26 + Math.random() * 18, r = 12 + Math.random() * 16, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
    }
  });
  const clouds = [];
  for (let k = 0; k < 18; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: k % 3 ? '#ffffff' : '#ffe6f0', transparent: true, depthWrite: false, fog: false }));
    const a = Math.random() * TAU, r = rnd(120, 320); s.position.set(Math.cos(a) * r, rnd(55, 110), Math.sin(a) * r);
    const sc = rnd(50, 95); s.scale.set(sc, sc / 2, 1); scene.add(s); clouds.push({ s, v: rnd(.6, 1.6) });
  }

  // 住户出生点 / 高处集结点 / 开局位置
  const spawns = [[-26, 23], [-6, 19], [15, 15], [-25, -2], [24, 4], [2, -19], [-40, -15], [31, 14], [12, -6], [-1, 27], [-16, 7], [-36, 22]];
  const hillSpawns = [[16, -22], [27, -33], [15, -33], [29, -22]];
  const start = { x: -38, z: 30, yaw: Math.atan2(-(-22 + 38), -(20 - 30)) };

  // 漫游镜头用：沿主路取点
  const tour = PATHS[0], tourLen = []; let acc = 0;
  for (let i = 0; i < tour.length - 1; i++) { tourLen.push(acc); acc += Math.hypot(tour[i + 1][0] - tour[i][0], tour[i + 1][1] - tour[i][1]); }
  function tourAt(s) {
    s = ((s % (2 * acc)) + 2 * acc) % (2 * acc); if (s > acc) s = 2 * acc - s;
    let i = tourLen.length - 1; while (i > 0 && tourLen[i] > s) i--;
    const a = tour[i], b = tour[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = (s - tourLen[i]) / l;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  function update(T, dt, L, cam) {
    sky.position.copy(cam.position);
    water.position.y = L;
    nTex.offset.set(T * .004, T * .0025);
    for (const t of turbines) t.bl.rotation.z += dt * t.sp;
    for (const c of clouds) { c.s.position.x += c.v * dt; if (c.s.position.x > 330) c.s.position.x = -330; }
    for (const p of pillars) {
      p.mesh.material.uniforms.t.value = T; p.mesh.material.uniforms.a.value = p.alpha;
      p.ring.material.opacity = .85 * p.alpha; p.sp.material.opacity = p.alpha;
      p.ring.scale.setScalar(1 + .06 * Math.sin(T * 3));
    }
    const px = cam.position.x, pz = cam.position.z;
    sun.position.set(px + sunDir.x * 90, sunDir.y * 90 + 4, pz + sunDir.z * 90); sun.target.position.set(px, 2, pz);
  }

  return { update, sun, water, pillars, houses, lootSpots, spawns, hillSpawns, start, tourAt, glow };
}

function ribbon(pts, w, yoff, mat) {
  const S = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / .6));
    for (let j = i ? 1 : 0; j <= n; j++) S.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]);
  }
  const pos = [], uv = [], idx = []; let acc = 0;
  for (let i = 0; i < S.length; i++) {
    const p = S[i], q = S[Math.min(i + 1, S.length - 1)], o = S[Math.max(i - 1, 0)];
    let tx = q[0] - o[0], tz = q[1] - o[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    if (i) acc += Math.hypot(p[0] - S[i - 1][0], p[1] - S[i - 1][1]);
    for (const s of [-1, 1]) {
      const x = p[0] - tz * w / 2 * s, z = p[1] + tx * w / 2 * s;
      pos.push(x, heightAt(x, z) + yoff, z); uv.push(s < 0 ? 0 : 1, acc / w);
    }
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
