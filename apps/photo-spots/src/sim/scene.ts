// 程序化示意场景：按景点的 SceneSpec 画出「观景点看出去的样子」。用途：
// 1. 首页与机位卡的示意图（按真实太阳位置着色）；2. 模拟器的「相机画面」；3. 画面对齐的参考轮廓来源。
// 所有物体都锚定在世界坐标里，转动镜头时它们的移动符合真实透视，画面对齐在模拟器里才有意义。
// 建筑造型是通用几何体，只为示意，不追求与实景一致。
import { DEG, clamp } from '../engine/angles.ts';
import type { CameraModel } from '../engine/camera.ts';
import { focalY } from '../engine/camera.ts';
import { attitudeVectors } from '../engine/orientation.ts';
import type { Vec3 } from '../engine/vec.ts';
import { dot, sub } from '../engine/vec.ts';
import type { BuildingKind, HillRange, SceneObject, SceneSpec, SkylineGroup } from '../data/scene-spec.ts';
import { polar } from '../data/scene-spec.ts';

export interface Environment {
  sunAzimuth: number;
  sunElevation: number;
}

export interface Figure {
  /** 33 个关键点 + 头顶的世界坐标 */
  joints: Vec3[];
  /** 衣着配色序号，区分不同的人 */
  palette?: number;
}

export interface SceneOptions {
  figures?: Figure[];
  /** 只画稳定的场景结构（不画人、太阳、灯光、星星），用于生成参考轮廓 */
  plain?: boolean;
}

// —————— 颜色 ——————

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, alpha = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;

/** 天空关键帧（太阳高度角 → 天顶色、地平线色） */
const SKY: [number, RGB, RGB][] = [
  [-14, hex('#070d1c'), hex('#141f3a')],
  [-6, hex('#16264a'), hex('#4b6497')],
  [-4, hex('#25396a'), hex('#c97d6c')],
  [0, hex('#3b5a92'), hex('#f39a5c')],
  [6, hex('#5689c6'), hex('#f3d2a3')],
  [20, hex('#4683c7'), hex('#c4dcf0')],
  [90, hex('#3a78c0'), hex('#b8d5ef')],
];

export function skyColors(el: number): { top: RGB; horizon: RGB } {
  for (let i = 1; i < SKY.length; i++) {
    if (el <= SKY[i][0]) {
      const [e0, t0, h0] = SKY[i - 1];
      const [e1, t1, h1] = SKY[i];
      const t = clamp((el - e0) / (e1 - e0), 0, 1);
      return { top: mix(t0, t1, t), horizon: mix(h0, h1, t) };
    }
  }
  return { top: SKY[0][1], horizon: SKY[0][2] };
}

/** 天黑程度 0~1：决定楼宇灯光 */
const darkness = (el: number) => clamp((2 - el) / 8, 0, 1);

/** 某个方向上的受光情况：1 = 被低角度阳光正面照亮，-1 = 背光 */
function facingLight(env: Environment, viewBearing: number): number {
  if (env.sunElevation < -3) return 0;
  const rel = Math.cos((env.sunAzimuth - viewBearing) * DEG); // 1 = 太阳在物体身后
  const low = clamp(1 - env.sunElevation / 35, 0, 1);
  return -rel * low;
}

const rng = (seed: number) => {
  let s = Math.max(1, Math.floor(seed) % 2147483647);
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
};

// —————— 投影（不含横滚：横滚等价于整幅画面绕中心旋转，由画布变换处理） ——————

interface View {
  w: number;
  h: number;
  toCam: (p: Vec3) => [number, number, number];
  fpx: number;
  cam: CameraModel;
}

function makeView(cam: CameraModel, w: number, h: number): View {
  const v = attitudeVectors({ heading: cam.heading, pitch: cam.pitch, roll: 0 });
  const origin: Vec3 = [cam.e ?? 0, cam.n ?? 0, cam.height];
  return {
    w,
    h,
    cam,
    fpx: focalY(cam) * h,
    toCam: (p) => {
      const d = sub(p, origin);
      return [dot(d, v.right), dot(d, v.up), dot(d, v.forward)];
    },
  };
}

const NEAR = 0.15;
type P2 = [number, number];

function toScreen(view: View, c: [number, number, number]): P2 {
  return [view.w / 2 + (c[0] / c[2]) * view.fpx, view.h / 2 - (c[1] / c[2]) * view.fpx];
}

/** 多边形先在相机坐标中按近平面裁剪再投影，镜头下方、身后的地面也能正确绘制 */
function projectPolygon(view: View, pts: Vec3[]): P2[] {
  const cs = pts.map(view.toCam);
  const out: [number, number, number][] = [];
  for (let i = 0; i < cs.length; i++) {
    const a = cs[i];
    const b = cs[(i + 1) % cs.length];
    const ina = a[2] >= NEAR;
    const inb = b[2] >= NEAR;
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = (NEAR - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
    }
  }
  return out.map((c) => toScreen(view, c));
}

/** 折线逐段裁剪后投影，返回若干段连续的屏幕折线 */
function projectPolyline(view: View, pts: Vec3[]): P2[][] {
  const cs = pts.map(view.toCam);
  const runs: P2[][] = [];
  let run: P2[] = [];
  for (let i = 0; i < cs.length; i++) {
    const a = cs[i];
    if (a[2] >= NEAR) {
      if (i > 0 && cs[i - 1][2] < NEAR) {
        const b = cs[i - 1];
        const t = (NEAR - a[2]) / (b[2] - a[2]);
        run.push(toScreen(view, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]));
      }
      run.push(toScreen(view, a));
    } else if (run.length) {
      const b = cs[i - 1];
      const t = (NEAR - b[2]) / (a[2] - b[2]);
      run.push(toScreen(view, [b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t, NEAR]));
      runs.push(run);
      run = [];
    }
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

function fillPoly(ctx: CanvasRenderingContext2D, pts: P2[], style: string | CanvasGradient) {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = style;
  ctx.fill();
}

function strokeRuns(ctx: CanvasRenderingContext2D, runs: P2[][]) {
  for (const r of runs) {
    ctx.beginPath();
    ctx.moveTo(r[0][0], r[0][1]);
    for (let i = 1; i < r.length; i++) ctx.lineTo(r[i][0], r[i][1]);
    ctx.stroke();
  }
}

/** 以近景朝向为参照的点：forward 米、lateral 米（右为正） */
function groundPoint(facing: number, forward: number, lateral: number, z = 0): Vec3 {
  const f = polar(facing, 1);
  const r = polar(facing + 90, 1);
  return [f.e * forward + r.e * lateral, f.n * forward + r.n * lateral, z];
}

const bearingOf = (e: number, n: number) => (Math.atan2(e, n) / DEG + 360) % 360;

// —————— 场景物体 ——————

interface Ctx {
  ctx: CanvasRenderingContext2D;
  view: View;
  env: Environment;
  dark: number;
  plain: boolean;
  scene: SceneSpec;
  water: number;
  horizon: RGB;
  /** 大气透视：远处的颜色向地平线天空色褪去 */
  haze: (c: RGB, dist: number) => RGB;
}

interface Placed {
  dist: number;
  draw: (k: Ctx) => void;
}

/** 楼群按种子生成，确保每次渲染（含参考图与模拟画面）完全一致 */
function expandSkyline(g: SkylineGroup): SceneObject[] {
  const r = rng(g.seed);
  const out: SceneObject[] = [];
  for (let i = 0; i < g.count; i++) {
    const bearing = g.bearing[0] + r() * (g.bearing[1] - g.bearing[0]);
    const dist = g.dist[0] + r() * (g.dist[1] - g.dist[0]);
    const t = Math.pow(r(), g.skew ?? 2);
    const p = polar(bearing, dist);
    out.push({ kind: 'box', e: p.e, n: p.n, height: g.height[0] + t * (g.height[1] - g.height[0]), width: 25 + r() * 40, tone: r() });
  }
  return out;
}

const skylineCache = new WeakMap<SceneSpec, Placed[]>();

function placedObjects(scene: SceneSpec): Placed[] {
  let list = skylineCache.get(scene);
  if (list) return list;
  const objs: SceneObject[] = [...scene.skyline.flatMap(expandSkyline), ...scene.landmarks];
  list = [];
  for (const o of objs) {
    if (o.kind === 'suspension-bridge') {
      const d = Math.min(Math.hypot(o.a.e, o.a.n), Math.hypot(o.b.e, o.b.n));
      list.push({ dist: d, draw: (k) => drawBridge(k, o) });
    } else if (o.kind === 'pearl-tower') {
      list.push({ dist: Math.hypot(o.e, o.n), draw: (k) => drawPearlTower(k, o) });
    } else if (o.kind === 'spire') {
      list.push({ dist: Math.hypot(o.e, o.n), draw: (k) => drawSpire(k, o) });
    } else {
      list.push({ dist: Math.hypot(o.e, o.n), draw: (k) => drawBuilding(k, o) });
    }
  }
  for (const hill of scene.hills) list.push({ dist: hill.dist, draw: (k) => drawHills(k, hill) });
  list.sort((a, b) => b.dist - a.dist);
  skylineCache.set(scene, list);
  return list;
}

function litColor(k: Ctx, base: RGB, bearing: number, dist: number): RGB {
  const lit = facingLight(k.env, bearing);
  let c = base;
  if (lit > 0) c = mix(c, hex('#e0a56d'), lit * 0.7);
  if (lit < 0) c = mix(c, hex('#262b37'), -lit * 0.85);
  c = mix(c, hex('#151a26'), k.dark * 0.9);
  return k.haze(c, dist);
}

/** 面向观景点的立面坐标：lat 为横向（米），z 为离水面高度 */
function facade(k: Ctx, e: number, n: number) {
  const bearing = bearingOf(e, n);
  const r = polar(bearing + 90, 1);
  const z0 = k.water + 2;
  return { bearing, at: (lat: number, z: number): Vec3 => [e + r.e * lat, n + r.n * lat, z0 + z] };
}

function drawBuilding(k: Ctx, b: { kind: BuildingKind; e: number; n: number; height: number; width: number; tone: number }) {
  const { view, ctx } = k;
  const dist = Math.hypot(b.e, b.n);
  const { bearing, at } = facade(k, b.e, b.n);
  if (view.toCam(at(0, 0))[2] < 1) return;
  const color = litColor(k, mix(hex('#6f7d95'), hex('#a3adbd'), b.tone), bearing, dist);
  const W = b.width / 2;
  const H = b.height;
  let outline: Vec3[];
  switch (b.kind) {
    case 'taper':
      outline = [at(-W, 0), at(W, 0), at(W * 0.62, H * 0.9), at(W * 0.25, H), at(-W * 0.5, H * 0.96)];
      break;
    case 'opener':
      outline = [at(-W, 0), at(W, 0), at(W * 0.7, H), at(-W * 0.7, H)];
      break;
    case 'pagoda':
      outline = [at(-W, 0), at(W, 0), at(W, H * 0.55), at(W * 0.8, H * 0.55), at(W * 0.8, H * 0.8), at(W * 0.55, H * 0.8), at(W * 0.35, H * 0.95), at(0, H), at(-W * 0.35, H * 0.95), at(-W * 0.55, H * 0.8), at(-W * 0.8, H * 0.8), at(-W * 0.8, H * 0.55), at(-W, H * 0.55)];
      break;
    case 'pyramid':
      outline = [at(-W, 0), at(W, 0), at(W * 0.75, H * 0.3), at(W * 1.05, H * 0.42), at(W * 0.62, H * 0.5), at(0, H), at(-W * 0.62, H * 0.5), at(-W * 1.05, H * 0.42), at(-W * 0.75, H * 0.3)];
      break;
    default:
      outline = [at(-W, 0), at(W, 0), at(W, H), at(-W, H)];
  }
  fillPoly(ctx, projectPolygon(view, outline), css(color));
  if (b.kind === 'opener') {
    fillPoly(ctx, projectPolygon(view, [at(-W * 0.32, H * 0.9), at(W * 0.32, H * 0.9), at(W * 0.22, H * 0.97), at(-W * 0.22, H * 0.97)]), css(k.horizon));
  }
  if (b.kind === 'box') {
    // 侧面阴影：给楼体一点体积感
    fillPoly(ctx, projectPolygon(view, [at(W * 0.55, 0), at(W, 0), at(W, H), at(W * 0.55, H)]), 'rgba(0,0,0,0.12)');
  }
  if (k.dark > 0.25 && !k.plain) windowLights(k, at, b.width * (b.kind === 'box' ? 0.8 : 0.55), H, bearing);
}

/** 窗户灯光：锚定在立面上的网格，转动镜头时跟着楼走 */
function windowLights(k: Ctx, at: (lat: number, z: number) => Vec3, span: number, height: number, seedBase: number) {
  const { ctx, view } = k;
  const c = view.toCam(at(0, 0));
  if (c[2] < 1) return;
  ctx.fillStyle = `rgba(255,214,150,${0.35 + 0.5 * k.dark})`;
  const size = Math.max(0.8, (view.fpx * 3) / c[2]);
  const rows = Math.min(40, Math.floor(height / 14));
  const cols = Math.max(2, Math.floor(span / 10));
  const r = rng(seedBase * 1000 + height);
  for (let row = 1; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (r() < 0.35) continue;
      const p = view.toCam(at(-span / 2 + (col / (cols - 1)) * span, row * 14));
      if (p[2] < 1) continue;
      const [x, y] = toScreen(view, p);
      ctx.fillRect(x, y, size, size);
    }
  }
}

function drawSpire(k: Ctx, s: { e: number; n: number; height: number; width: number; antenna: number }) {
  const { view, ctx } = k;
  const dist = Math.hypot(s.e, s.n);
  const { bearing, at } = facade(k, s.e, s.n);
  if (view.toCam(at(0, 0))[2] < 1) return;
  const W = s.width / 2;
  const H = s.height;
  // 底部方形裙楼
  const base = litColor(k, hex('#8794a8'), bearing, dist);
  fillPoly(ctx, projectPolygon(view, [at(-W, 0), at(W, 0), at(W, H * 0.045), at(-W, H * 0.045)]), css(base));
  // 塔身：向上收分；倒三角切面反射天空，比两侧亮，形成标志性的棱面
  const glass = litColor(k, hex('#7f93ad'), bearing, dist);
  const sky = k.haze(mix(k.horizon, hex('#dfe8f3'), 0.25), dist);
  fillPoly(ctx, projectPolygon(view, [at(-W, H * 0.045), at(W, H * 0.045), at(W * 0.7, H), at(-W * 0.7, H)]), css(glass));
  fillPoly(ctx, projectPolygon(view, [at(-W * 0.7, H), at(W * 0.7, H), at(0, H * 0.045)]), css(mix(glass, sky, k.plain ? 0.3 : 0.45)));
  fillPoly(ctx, projectPolygon(view, [at(-W * 0.7, H), at(-W * 0.62, H * 1.02), at(W * 0.62, H * 1.02), at(W * 0.7, H)]), css(base));
  // 天线
  const runs = projectPolyline(view, [at(0, H * 1.02), at(0, H + s.antenna)]);
  ctx.strokeStyle = css(mix(base, hex('#c9ced6'), 0.3));
  ctx.lineWidth = Math.max(1, (3 * view.fpx) / dist);
  strokeRuns(ctx, runs);
  if (k.dark > 0.25 && !k.plain) {
    windowLights(k, at, s.width * 0.6, H, 7);
    // 塔顶的灯：夜里的辨认标志
    const top = view.toCam(at(0, H + s.antenna));
    if (top[2] > 1) {
      const [x, y] = toScreen(view, top);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * k.dark})`;
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPearlTower(k: Ctx, t: { e: number; n: number; height: number }) {
  const { view, ctx } = k;
  const dist = Math.hypot(t.e, t.n);
  const { bearing, at } = facade(k, t.e, t.n);
  const s = t.height / 468;
  const color = litColor(k, hex('#a8adb8'), bearing, dist);
  const line = (a: Vec3, b: Vec3, width: number) => {
    const ca = view.toCam(a);
    if (ca[2] < 1 || view.toCam(b)[2] < 1) return;
    ctx.lineWidth = Math.max(1, (width * view.fpx) / ca[2]);
    strokeRuns(ctx, projectPolyline(view, [a, b]));
  };
  const ball = (z: number, r: number, style: string, lat = 0) => {
    const c = view.toCam(at(lat, z * s));
    if (c[2] < 1) return;
    const [x, y] = toScreen(view, c);
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.5, (r * s * view.fpx) / c[2]), 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.strokeStyle = css(color);
  ctx.lineCap = 'round';
  for (const lat of [-34, 0, 34]) line(at(lat * s, 0), at(lat * 0.25 * s, 95 * s), 7 * s);
  for (const lat of [-9, 0, 9]) line(at(lat * s, 0), at(lat * 0.6 * s, 270 * s), 8 * s);
  line(at(0, 270 * s), at(0, 350 * s), 9 * s);
  line(at(0, 350 * s), at(0, 468 * s), 3 * s);
  const sphere = css(k.haze(mix(hex('#c2546a'), hex('#8a2f48'), k.dark * 0.6), dist));
  const glow = k.dark > 0.3 && !k.plain ? 'rgba(255,120,170,0.95)' : sphere;
  ball(93, 25, glow);
  ball(263, 22, glow);
  ball(350, 8, glow);
  for (const [lat, z] of [[-6, 150], [6, 165], [0, 190]] as const) ball(z, 6, css(color), lat * s);
}

function drawBridge(k: Ctx, b: Extract<SceneObject, { kind: 'suspension-bridge' }>) {
  const { view, ctx } = k;
  const len = Math.hypot(b.b.e - b.a.e, b.b.n - b.a.n);
  const u = { e: (b.b.e - b.a.e) / len, n: (b.b.n - b.a.n) / len };
  const pr = { e: u.n, n: -u.e }; // 桥轴的横向
  const z0 = k.water;
  const deckZ = z0 + b.deckHeight;
  const topZ = z0 + b.towerHeight;
  const P = (s: number, lat: number, z: number): Vec3 => [b.a.e + u.e * s + pr.e * lat, b.a.n + u.n * s + pr.n * lat, z];
  const midDist = Math.hypot((b.a.e + b.b.e) / 2, (b.a.n + b.b.n) / 2);
  const bearing = bearingOf((b.a.e + b.b.e) / 2, (b.a.n + b.b.n) / 2);
  const base = hex(b.color);
  const color = (d: number) => litColor(k, base, bearing, d);
  const sA = -b.sideSpan;
  const sB = len + b.sideSpan;
  const half = b.width / 2;

  // 主缆：边跨从锚碇升到塔顶，主跨按抛物线下垂到桥面附近
  const cableZ = (s: number) => {
    if (s <= 0) return deckZ + 2 + ((topZ - deckZ - 2) * (s - sA)) / -sA;
    if (s >= len) return deckZ + 2 + ((topZ - deckZ - 2) * (sB - s)) / (sB - len);
    const t = s / len;
    return deckZ + 3 + (topZ - deckZ - 3) * Math.pow(2 * t - 1, 2);
  };
  const depthAt = (s: number) => Math.max(1, view.toCam(P(s, 0, deckZ))[2]);

  // 桥面：侧面的钢桁架（带厚度的长条）+ 路面（从高处俯看时可见）
  ctx.lineJoin = 'round';
  const deckColor = css(mix(color(midDist), hex('#000000'), 0.3));
  const roadColor = css(k.haze(mix(hex('#5d5f66'), hex('#16181e'), k.dark * 0.8), midDist));
  for (let s = sA; s < sB; s += 40) {
    const s1 = Math.min(sB, s + 40);
    fillPoly(ctx, projectPolygon(view, [P(s, -half, deckZ), P(s1, -half, deckZ), P(s1, half, deckZ), P(s, half, deckZ)]), roadColor);
    for (const lat of [-half, half]) {
      fillPoly(ctx, projectPolygon(view, [P(s, lat, deckZ), P(s1, lat, deckZ), P(s1, lat, deckZ - 7.6), P(s, lat, deckZ - 7.6)]), deckColor);
    }
  }

  // 吊索：真实的吊索很细，远看只是一层若隐若现的纹理；屏幕上间距太密时隔根绘制
  const spacingPx = (15 * view.fpx) / depthAt(len / 2);
  const every = spacingPx < 3 ? Math.ceil(3 / Math.max(spacingPx, 0.1)) : 1;
  ctx.strokeStyle = css(color(midDist), 0.3);
  ctx.lineWidth = 0.7;
  for (const lat of [-half, half]) {
    let i = 0;
    for (let s = sA + 15; s < sB; s += 15) {
      if (i++ % every || Math.abs(s) < 8 || Math.abs(s - len) < 8) continue;
      strokeRuns(ctx, projectPolyline(view, [P(s, lat, cableZ(s)), P(s, lat, deckZ)]));
    }
  }

  // 主塔
  for (const s of [0, len]) drawBridgeTower(k, b, (lat, z) => P(s, lat, z), depthAt(s), color(Math.hypot(P(s, 0, 0)[0], P(s, 0, 0)[1])));

  // 主缆（画在塔之后，压在塔顶上）
  ctx.strokeStyle = css(mix(hex(b.cableColor), hex('#151a26'), k.dark * 0.8));
  for (const lat of [-half, half]) {
    const pts: Vec3[] = [];
    for (let s = sA; s <= sB; s += 10) pts.push(P(s, lat, cableZ(s)));
    ctx.lineWidth = Math.max(1, (1.2 * view.fpx) / depthAt(len / 2));
    strokeRuns(ctx, projectPolyline(view, pts));
  }

  if (k.dark > 0.3 && !k.plain) {
    // 夜景：沿主缆与桥面的串灯
    ctx.fillStyle = `rgba(255,236,190,${0.85 * k.dark})`;
    for (const lat of [-half, half]) {
      for (let s = sA; s <= sB; s += 12) {
        for (const z of [cableZ(s), deckZ]) {
          const c = view.toCam(P(s, lat, z));
          if (c[2] < 1) continue;
          const [x, y] = toScreen(view, c);
          ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
        }
      }
    }
  }
}

function drawBridgeTower(
  k: Ctx,
  b: Extract<SceneObject, { kind: 'suspension-bridge' }>,
  P: (lat: number, z: number) => Vec3,
  depth: number,
  color: RGB,
) {
  const { view, ctx } = k;
  const z0 = k.water;
  const top = z0 + b.towerHeight;
  const deck = z0 + b.deckHeight;
  const half = b.width / 2;
  const fill = css(color);
  if (b.style === 'deco') {
    // 两根收分的塔柱 + 若干道横梁（装饰艺术风格）
    const leg = 11;
    for (const side of [-1, 1]) {
      const outerBase = side * (half + leg);
      const outerTop = side * (half + leg * 0.55);
      fillPoly(ctx, projectPolygon(view, [P(side * (half - 2), z0), P(outerBase, z0), P(outerTop, top), P(side * (half - 2), top)]), fill);
    }
    for (const f of [0.0, 0.5, 0.68, 0.84, 0.97]) {
      const z = deck + (top - deck) * f;
      fillPoly(ctx, projectPolygon(view, [P(-half, z - 4), P(half, z - 4), P(half, z + 5), P(-half, z + 5)]), fill);
    }
    // 塔柱阴面：右侧一条暗边，让塔身有体积
    for (const side of [-1, 1]) {
      fillPoly(ctx, projectPolygon(view, [P(side * (half - 2), z0), P(side * (half + 2), z0), P(side * (half + 2), top), P(side * (half - 2), top)]), 'rgba(0,0,0,0.18)');
    }
  } else {
    // 石砌塔身 + 两个尖拱门洞（哥特风格）：用带凹口的多边形表示门洞，不需要「挖空」
    const W = half + 6;
    const spring = deck + (top - deck) * 0.45;
    const apex = deck + (top - deck) * 0.7;
    fillPoly(ctx, projectPolygon(view, [P(-W, z0), P(W, z0), P(W, deck), P(-W, deck)]), fill);
    fillPoly(ctx, projectPolygon(view, [P(-W, deck), P(-W * 0.62, deck), P(-W * 0.62, spring), P(-W, spring)]), fill);
    fillPoly(ctx, projectPolygon(view, [P(W * 0.62, deck), P(W, deck), P(W, spring), P(W * 0.62, spring)]), fill);
    fillPoly(ctx, projectPolygon(view, [P(-W * 0.14, deck), P(W * 0.14, deck), P(W * 0.14, spring), P(-W * 0.14, spring)]), fill);
    fillPoly(
      ctx,
      projectPolygon(view, [
        P(-W, spring), P(-W * 0.62, spring), P(-W * 0.38, apex), P(-W * 0.14, spring), P(W * 0.14, spring), P(W * 0.38, apex),
        P(W * 0.62, spring), P(W, spring), P(W, top), P(-W, top),
      ]),
      fill,
    );
    fillPoly(ctx, projectPolygon(view, [P(-W - 1, top), P(W + 1, top), P(W + 1, top + 2.5), P(-W - 1, top + 2.5)]), css(mix(color, hex('#000000'), 0.15)));
  }
  if (k.dark > 0.3 && !k.plain) {
    // 夜里塔身打暖色投光
    fillPoly(ctx, projectPolygon(view, [P(-half, deck), P(half, deck), P(half, top), P(-half, top)]), `rgba(255,190,110,${0.12 * k.dark})`);
  }
  void depth;
}

function drawHills(k: Ctx, hill: HillRange) {
  const { view, ctx } = k;
  const r = rng(hill.seed);
  const phases = [r() * 6.28, r() * 6.28, r() * 6.28];
  const ridge: Vec3[] = [];
  const base: Vec3[] = [];
  const [b0, b1] = hill.bearing;
  const steps = Math.max(8, Math.ceil((b1 - b0) / 0.6));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bearing = b0 + (b1 - b0) * t;
    // 三个频率的正弦叠加做山脊起伏；两端收低，像山体落到水边
    const n = 0.55 + 0.25 * Math.sin(t * 7 + phases[0]) + 0.13 * Math.sin(t * 17 + phases[1]) + 0.07 * Math.sin(t * 41 + phases[2]);
    const taper = Math.pow(Math.sin(Math.PI * t), 0.35);
    const p = polar(bearing, hill.dist);
    ridge.push([p.e, p.n, k.water + hill.height * clamp(n, 0.1, 1) * taper]);
    base.push([p.e, p.n, k.water]);
  }
  const tones: Record<HillRange['tone'], string> = { green: '#5c6b4a', gold: '#a08a58', blue: '#56657a' };
  const c = litColor(k, hex(tones[hill.tone]), (b0 + b1) / 2, hill.dist);
  fillPoly(ctx, projectPolygon(view, [...ridge, ...base.reverse()]), css(c));
}

// —————— 主绘制 ——————

export function drawScene(ctx: CanvasRenderingContext2D, w: number, h: number, cam: CameraModel, env: Environment, scene: SceneSpec, opts: SceneOptions = {}) {
  const view = makeView(cam, w, h);
  const sky = skyColors(env.sunElevation);
  const dark = darkness(env.sunElevation);
  const plain = opts.plain === true;
  const water = -scene.elevation;
  const k: Ctx = {
    ctx,
    view,
    env,
    dark,
    plain,
    scene,
    water,
    horizon: sky.horizon,
    haze: (c, dist) => mix(c, sky.horizon, (1 - Math.exp(-dist / scene.visibility)) * (1 - dark * 0.6)),
  };
  ctx.save();
  // 横滚：手机顺时针歪 ρ，画面内容逆时针转 ρ
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-cam.roll * DEG);
  ctx.translate(-w / 2, -h / 2);
  const big = Math.hypot(w, h);
  const horizonY = h / 2 + Math.tan(cam.pitch * DEG) * view.fpx;

  // 天空
  const g = ctx.createLinearGradient(0, horizonY - h * 1.1, 0, horizonY);
  g.addColorStop(0, css(sky.top));
  g.addColorStop(1, css(sky.horizon));
  ctx.fillStyle = g;
  ctx.fillRect(-big, -big, w + 2 * big, h + 2 * big);

  // 星星（入夜后）：固定在天球上，随镜头转动
  if (dark > 0.6 && !plain) {
    const r = rng(7);
    ctx.fillStyle = `rgba(255,255,255,${(dark - 0.6) * 1.5})`;
    for (let i = 0; i < 90; i++) {
      const az = r() * 360;
      const el = 8 + r() * 70;
      const c = view.toCam([Math.sin(az * DEG) * Math.cos(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG) + cam.height]);
      if (c[2] <= 0.1) continue;
      const [x, y] = toScreen(view, c);
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  }

  // 太阳与光晕
  const sunDir = (dist: number): Vec3 => [
    Math.sin(env.sunAzimuth * DEG) * Math.cos(env.sunElevation * DEG) * dist,
    Math.cos(env.sunAzimuth * DEG) * Math.cos(env.sunElevation * DEG) * dist,
    Math.sin(env.sunElevation * DEG) * dist + cam.height,
  ];
  const sc = view.toCam(sunDir(1e5));
  const sunVisible = sc[2] > 0 && env.sunElevation > -2 && !plain;
  const warm = clamp(1 - env.sunElevation / 25, 0, 1);
  if (sunVisible) {
    const [sx, sy] = toScreen(view, sc);
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, h * 0.55);
    glow.addColorStop(0, `rgba(255,${200 - warm * 40},${140 - warm * 60},${0.55 + warm * 0.3})`);
    glow.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-big, -big, w + 2 * big, h + 2 * big);
    const r = Math.max(3, view.fpx * Math.tan(0.27 * DEG) * 2.2);
    ctx.fillStyle = `rgb(255,${245 - warm * 45},${220 - warm * 90})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const F = scene.facing;
  const far = 40000;
  const waterFar = scene.farShore ?? far;
  // 对岸陆地
  if (scene.farShore !== null) {
    const land = projectPolygon(view, [groundPoint(F, scene.farShore, -far), groundPoint(F, scene.farShore, far), groundPoint(F, far, far), groundPoint(F, far, -far)].map((p) => [p[0], p[1], water + 2] as Vec3));
    fillPoly(ctx, land, css(k.haze(mix(hex('#3b4552'), hex('#0c1018'), dark), scene.farShore * 2)));
  }
  // 水面：反射天空，近处更深
  const waterPoly = projectPolygon(view, [groundPoint(F, scene.ground.edge, -far), groundPoint(F, scene.ground.edge, far), groundPoint(F, waterFar, far), groundPoint(F, waterFar, -far)].map((p) => [p[0], p[1], water] as Vec3));
  if (waterPoly.length >= 3) {
    const ys = waterPoly.map((p) => p[1]);
    const wg = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
    wg.addColorStop(0, css(mix(sky.horizon, hex('#1a2433'), 0.35)));
    wg.addColorStop(1, css(mix(sky.top, hex('#0d141f'), 0.55)));
    fillPoly(ctx, waterPoly, wg);
  }
  // 低角度阳光在水面上的光路：一串朝镜头延伸的碎光
  if (sunVisible && env.sunElevation < 15) {
    ctx.fillStyle = `rgba(255,${215 - warm * 40},${150 - warm * 50},${0.5 * warm + 0.2})`;
    for (let d = Math.max(scene.ground.edge, 30); d < waterFar; d *= 1.08) {
      const p = polar(env.sunAzimuth, d);
      const c = view.toCam([p.e, p.n, water]);
      if (c[2] < 1) continue;
      const [x, y] = toScreen(view, c);
      const half = Math.max(1, (view.fpx * d * 0.04) / c[2]) * (0.6 + 0.4 * Math.sin(d));
      ctx.fillRect(x - half, y, half * 2, Math.max(1, (view.fpx * 0.6) / c[2]));
    }
  }

  // 远近排序后的山、楼、地标
  const objects = placedObjects(scene);
  for (const o of objects) o.draw(k);

  // 夜里对岸楼群在江面上的灯影
  if (dark > 0.4 && !plain && scene.farShore !== null) {
    ctx.fillStyle = `rgba(255,210,140,${0.16 * dark})`;
    for (const g2 of scene.skyline) {
      for (const b of expandSkyline(g2)) {
        if (b.kind !== 'box' || b.height < 60) continue;
        const bearing = bearingOf(b.e, b.n);
        const p0 = polar(bearing, scene.farShore - 10);
        const p1 = polar(bearing, scene.ground.edge + 20);
        const c0 = view.toCam([p0.e, p0.n, water]);
        const c1 = view.toCam([p1.e, p1.n, water]);
        if (c0[2] < 1 || c1[2] < 1) continue;
        const [x0, y0] = toScreen(view, c0);
        const [, y1] = toScreen(view, c1);
        ctx.fillRect(x0 - 1.5, y0, 3, Math.max(0, y1 - y0));
      }
    }
  }

  // 观景点地面
  const surface = scene.ground.surface === 'stone' ? hex('#a8a093') : hex('#9b8b6c');
  fillPoly(ctx, projectPolygon(view, [groundPoint(F, -8, -80), groundPoint(F, -8, 80), groundPoint(F, scene.ground.edge, 80), groundPoint(F, scene.ground.edge, -80)]), css(mix(surface, hex('#2a2a2e'), dark * 0.85)));
  // 地砖缝 / 碎石纹：锚定在世界坐标里的横线，给近景提供透视参照
  ctx.strokeStyle = css(mix(mix(surface, hex('#000000'), 0.15), hex('#202024'), dark * 0.85), 0.8);
  ctx.lineWidth = 1;
  // 参考轮廓里不要地砖缝：等间距的重复纹理会让画面对齐找到「错一格」的假匹配
  if (!plain) for (let f = 2; f < scene.ground.edge; f += 2) strokeRuns(ctx, projectPolyline(view, [groundPoint(F, f, -60), groundPoint(F, f, 60)]));

  if (scene.railing) drawRailing(k, scene.railing);

  if (!plain) {
    const figures = [...(opts.figures ?? [])].sort((a, b) => view.toCam(b.joints[0])[2] - view.toCam(a.joints[0])[2]);
    for (const fig of figures) drawFigure(ctx, view, fig, env);
  }
  ctx.restore();
}

function drawRailing(k: Ctx, r: NonNullable<SceneSpec['railing']>) {
  const { ctx, view, scene, dark } = k;
  const F = scene.facing;
  const metal = r.style === 'steel' ? hex('#e5e1d8') : hex('#7a5a3c');
  ctx.strokeStyle = css(mix(metal, hex('#3a3b40'), dark * 0.8));
  ctx.lineCap = 'butt';
  const seg = (a: Vec3, b: Vec3, width: number) => {
    const d = Math.max(view.toCam(a)[2], 1);
    ctx.lineWidth = Math.max(1, (width * view.fpx) / d);
    strokeRuns(ctx, projectPolyline(view, [a, b]));
  };
  const step = r.style === 'steel' ? 2.5 : 3;
  const post = r.style === 'steel' ? 0.08 : 0.14;
  for (let lat = -60; lat <= 60; lat += step) seg(groundPoint(F, r.forward, lat), groundPoint(F, r.forward, lat, r.height), post);
  seg(groundPoint(F, r.forward, -60, r.height), groundPoint(F, r.forward, 60, r.height), post + 0.01);
  seg(groundPoint(F, r.forward, -60, r.height * 0.5), groundPoint(F, r.forward, 60, r.height * 0.5), post * 0.6);
}

const PALETTES = [
  { top: '#e4604e', bottom: '#2c3656', skin: '#f0c6a3', hair: '#2a1d15', shoe: '#f4f1ea' },
  { top: '#3c8f86', bottom: '#d9d0bd', skin: '#e9b896', hair: '#3b2a1e', shoe: '#2b2b2b' },
];

function drawFigure(ctx: CanvasRenderingContext2D, view: View, fig: Figure, env: Environment) {
  const pal = PALETTES[(fig.palette ?? 0) % PALETTES.length];
  const cs = fig.joints.map(view.toCam);
  if ([11, 12, 23, 24].some((i) => cs[i][2] < NEAR)) return;
  const pt = (i: number) => toScreen(view, cs[i][2] < NEAR ? [cs[i][0], cs[i][1], NEAR] : cs[i]);
  const depth = cs[0][2];
  const px = (m: number) => (m * view.fpx) / Math.max(depth, 0.3);
  // 逆光时人物变成剪影：太阳在镜头前方且较低
  const backlit = env.sunElevation > -3 && env.sunElevation < 20 && Math.cos((env.sunAzimuth - view.cam.heading) * DEG) > 0.5;
  const sil = backlit ? clamp((20 - env.sunElevation) / 18, 0, 1) * 0.92 : 0;
  const dim = clamp((2 - env.sunElevation) / 10, 0, 0.55);
  const tone = (c: string) => css(mix(mix(hex(c), hex('#141720'), sil), hex('#0f121a'), dim));

  const limb = (a: number, b: number, width: number, color: string) => {
    const [x0, y0] = pt(a);
    const [x1, y1] = pt(b);
    ctx.strokeStyle = tone(color);
    ctx.lineWidth = Math.max(2, px(width));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  // 后面的腿先画：按深度判断
  const legs: [number, number, number][] = [
    [23, 25, 27],
    [24, 26, 28],
  ];
  legs.sort((a, b) => cs[b[2]][2] - cs[a[2]][2]);
  for (const [hip, knee, ankle] of legs) {
    limb(hip, knee, 0.15, pal.bottom);
    limb(knee, ankle, 0.12, pal.bottom);
    limb(ankle === 27 ? 29 : 30, ankle === 27 ? 31 : 32, 0.08, pal.shoe);
  }
  const [l1, l2, l3, l4] = [pt(11), pt(12), pt(24), pt(23)];
  ctx.fillStyle = tone(pal.top);
  ctx.beginPath();
  ctx.moveTo(l1[0], l1[1]);
  ctx.lineTo(l2[0], l2[1]);
  ctx.lineTo(l3[0], l3[1]);
  ctx.lineTo(l4[0], l4[1]);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = tone(pal.top);
  ctx.lineWidth = Math.max(2, px(0.1));
  ctx.lineJoin = 'round';
  ctx.stroke();
  for (const [s, e, wr] of [
    [11, 13, 15],
    [12, 14, 16],
  ] as const) {
    limb(s, e, 0.09, pal.top);
    limb(e, wr, 0.075, pal.skin);
  }
  // 头：以鼻子与头顶的中点为圆心
  const top = pt(33);
  const nose = pt(0);
  const neck: P2 = [(l1[0] + l2[0]) / 2, (l1[1] + l2[1]) / 2];
  ctx.strokeStyle = tone(pal.skin);
  ctx.lineWidth = Math.max(2, px(0.08));
  ctx.beginPath();
  ctx.moveTo(neck[0], neck[1]);
  ctx.lineTo((nose[0] + neck[0]) / 2, (nose[1] + neck[1]) / 2);
  ctx.stroke();
  const cx = (top[0] + nose[0]) / 2;
  const cy = (top[1] + nose[1]) / 2 + px(0.02);
  const r = Math.max(3, px(0.115));
  ctx.fillStyle = tone(pal.skin);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = tone(pal.hair);
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.15, r * 1.02, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  if (sil > 0.3) {
    // 逆光轮廓光：沿头顶描一道亮边
    ctx.strokeStyle = `rgba(255,200,140,${sil * 0.6})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 0.8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
}

/** 三分线 */
export function drawThirds(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.35) {
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const k of [1, 2]) {
    ctx.moveTo((w * k) / 3, 0);
    ctx.lineTo((w * k) / 3, h);
    ctx.moveTo(0, (h * k) / 3);
    ctx.lineTo(w, (h * k) / 3);
  }
  ctx.stroke();
}
