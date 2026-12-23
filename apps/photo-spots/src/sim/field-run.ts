// 合成的实测：一圈 360° 的假想街景 + 按剧本转动的手机，用取景页同样的顺序跑引导并写成现场记录。
// 用途：在有真机记录之前，检验剧本判定本身；并作为回归集的种子。它不能代替真机——
// 没有曝光变化、滚动快门、视差和真实罗盘的漂移，这些只有实测记录里才有。
import { edgeMap, edgePoints, type GrayImage } from '../engine/align.ts';
import { DEG, RAD, norm360 } from '../engine/angles.ts';
import { focalY } from '../engine/camera.ts';
import type { DrillId } from '../engine/drill.ts';
import type { ShotTarget } from '../engine/guidance.ts';
import { DEFAULT_TOLERANCE } from '../engine/guidance.ts';
import type { Attitude } from '../engine/orientation.ts';
import { GuidePipeline, type VisionDelivery } from '../engine/pipeline.ts';
import { TraceWriter } from '../engine/trace.ts';
import { VisionCore, quantizeGray } from '../engine/vision.ts';

const W = 96;
const H = 72;
const ASPECT = W / H;
const LONG_FOV = 67.3;
/** 环形街景的分辨率：像素 / 度 */
const PPD = 3;
const RING_W = 360 * PPD;
const RING_H = 80 * PPD;

export type Phone = 'android' | 'iphone' | 'no-sensor';

function lcg(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) / 2147483647);
}

/** 高低错落的楼群剪影：每栋楼有自己的灰度与窗格，方向之间互不相同 */
function skyline(seed: number): Float32Array {
  const rnd = lcg(seed);
  const d = new Float32Array(RING_W * RING_H);
  for (let y = 0; y < RING_H; y++) for (let x = 0; x < RING_W; x++) d[y * RING_W + x] = 205 - (y / RING_H) * 40;
  let x0 = 0;
  while (x0 < RING_W) {
    const w = Math.round((3 + rnd() * 9) * PPD);
    const top = Math.round(RING_H * (0.18 + rnd() * 0.34));
    const tone = 40 + rnd() * 90;
    const gx = 4 + Math.floor(rnd() * 8);
    const gy = 5 + Math.floor(rnd() * 9);
    for (let x = x0; x < Math.min(RING_W, x0 + w); x++)
      for (let y = top; y < RING_H; y++) {
        const window = (x - x0) % gx > gx / 2 && (y - top) % gy > gy / 2 && y < RING_H * 0.8;
        d[y * RING_W + x] = y > RING_H * 0.8 ? 95 : tone + (window ? 45 : 0);
      }
    x0 += w + Math.round(rnd() * 3 * PPD);
  }
  return d;
}

const F = focalY({ aspect: ASPECT, longFov: LONG_FOV });

/** 朝 heading 看到的画面：按针孔投影逐像素取环形街景 */
function view(ring: Float32Array, heading: number): GrayImage {
  const data = new Float32Array(W * H);
  for (let x = 0; x < W; x++) {
    const az = heading + Math.atan((((x + 0.5) / W - 0.5) * ASPECT) / F) * RAD;
    const fx = norm360(az) * PPD;
    const i = Math.floor(fx) % RING_W;
    const j = (i + 1) % RING_W;
    const k = fx - Math.floor(fx);
    for (let y = 0; y < H; y++) {
      const el = Math.atan((0.5 - (y + 0.5) / H) / F) * RAD;
      const ry = Math.min(RING_H - 1, Math.max(0, Math.round(RING_H / 2 - el * PPD)));
      data[y * W + x] = ring[ry * RING_W + i] * (1 - k) + ring[ry * RING_W + j] * k;
    }
  }
  return quantizeGray({ w: W, h: H, data });
}

/**
 * 与参考图不同的拍摄条件：换了时间的光照（对比度与左右明暗）、噪点、镜头视场差 4%、画面前方走过的行人。
 * 同光照的画面过于理想，只用它标定会高估真匹配的贴合度。
 */
function degrade(g: GrayImage, t: number, rnd: () => number): GrayImage {
  const out = new Float32Array(W * H);
  // 三个行人以不同速度横穿，每人宽约 9% 画面、占下半部
  const people = [0.13, -0.09, 0.06].map((v, i) => ((((i * 0.37 + v * t) % 1) + 1) % 1) * W);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // 视场差：绕中心放大 4%
      const sx = Math.min(W - 1, Math.max(0, Math.round(W / 2 + (x - W / 2) / 1.04)));
      const sy = Math.min(H - 1, Math.max(0, Math.round(H / 2 + (y - H / 2) / 1.04)));
      let v = 60 + g.data[sy * W + sx] * 0.55 + (x / W) * 30;
      if (y > H * 0.42 && people.some((p) => Math.abs(x - p) < W * 0.045)) v = 45;
      out[y * W + x] = v + (rnd() + rnd() - 1) * 14;
    }
  return quantizeGray({ w: W, h: H, data: out });
}

/** 分段线性的动作：[时刻（秒）, 相对目标的朝向（度）] */
const PATHS: Record<DrillId, [number, number][]> = {
  sweep: [[0, -45], [1, -45], [5.5, 0], [12, 0]],
  overshoot: [[0, -40], [0.8, -40], [5, 20], [8, 20], [11, 0], [14, 0]],
  elsewhere: [[0, 180], [3, 205], [7, 150], [11, 210], [16, 165]],
  interrupt: [[0, -40], [0.8, -40], [4.4, -9], [6, -9], [11, -20], [14, 0], [18, 0]],
};
/** 切到后台的时段（秒） */
const AWAY: [number, number] = [6, 11];

function along(path: [number, number][], t: number): number {
  for (let i = 1; i < path.length; i++) {
    const [t1, v1] = path[i];
    const [t0, v0] = path[i - 1];
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return path[path.length - 1][1];
}

export interface FieldRunOptions {
  drill: DrillId;
  phone: Phone;
  seed?: number;
  /** 目标的真实方位 */
  bearing?: number;
  /** 改掉引导目标，用来检验判定能不能抓到错误 */
  retarget?: (t: ShotTarget) => ShotTarget;
  /** 触发连拍后继续走完整条路径：统计融合的长期表现时用 */
  noStop?: boolean;
  /** 拍摄条件与参考图不同（见 degrade） */
  harsh?: boolean;
}

/** 跑一段合成实测，返回未压缩的现场记录 */
export function fieldRun(o: FieldRunOptions): Uint8Array {
  const seed = o.seed ?? 7;
  const bearing = o.bearing ?? 137;
  const ring = skyline(seed);
  const rnd = lcg(seed + 1000);
  const edges = edgePoints(edgeMap(view(ring, bearing)), W, H);
  const base: ShotTarget = {
    heading: 0,
    headingUnknown: true,
    pitch: 0,
    pitchUnknown: true,
    orientation: 'landscape',
    lens: 1,
    phoneHeight: 'chest',
    subject: null,
    horizonY: null,
    tolerance: { ...DEFAULT_TOLERANCE },
  };
  const target = o.retarget ? o.retarget(base) : base;
  // 安卓罗盘以磁北为准并有几度误差；iPhone 的零点是任意的
  const compass = o.phone === 'android' ? 6 : 251;
  const writer = new TraceWriter(
    {
      version: 1,
      createdAt: '2026-12-23T00:00:00.000Z',
      title: '合成街景',
      cardId: 'synthetic',
      mode: 'site',
      practice: false,
      target,
      refEdges: Array.from(edges),
      userAgent: `synthetic/${o.phone}`,
      drill: { id: o.drill, truthHeading: o.phone === 'android' ? norm360(bearing + compass) : null },
    },
    0,
  );
  const core = new VisionCore(() => 0);
  core.handle({ type: 'ref', edges });
  const pipeline = new GuidePipeline(target);
  const path = PATHS[o.drill];
  const end = path[path.length - 1][0] * 1000;
  let seq = 0;
  let lastFrame = -Infinity;
  let pending: { due: number; d: VisionDelivery } | null = null;
  let away = false;
  for (let now = 0; now <= end; now += 33) {
    if (o.drill === 'interrupt' && now >= AWAY[0] * 1000 && now < AWAY[1] * 1000) {
      away = true;
      continue;
    }
    if (away) {
      away = false;
      // 与取景页 discontinuity() 相同的顺序
      writer.control(now, 'discontinuity');
      pipeline.discontinuity();
      writer.control(now, 'vision-reset');
      core.handle({ type: 'reset' });
      pending = null;
    }
    const t = now / 1000;
    // 手持的慢速晃动，加一点传感器噪声
    const heading = bearing + along(path, t) + 0.35 * Math.sin(t * 5.1) + 0.2 * Math.sin(t * 11.7);
    const attitude: Attitude | null =
      o.phone === 'no-sensor' ? null : { heading: norm360(heading + compass + (rnd() - 0.5) * 0.3), pitch: 0.3 * Math.sin(t * 3.3) * DEG, roll: 0.4 * Math.sin(t * 2.1) };
    const vision = pending && now >= pending.due ? pending.d : null;
    if (vision) pending = null;
    if (!pending && now - lastFrame > 160) {
      const gray = o.harsh ? degrade(view(ring, heading), t, rnd) : view(ring, heading);
      // 摄像头模式下取景页总是计算画面位移
      writer.frame(now, attitude, true, gray);
      const r = core.handle({ type: 'frame', seq: ++seq, gray, motion: true });
      if (r) pending = { due: now + 60, d: { align: r.align, motion: r.motion, capture: { at: now, attitude } } };
      lastFrame = now;
    }
    const input = { now, attitude, headingTrusted: o.phone === 'android', aspect: ASPECT, longFov: LONG_FOV, pose: null, toStand: null, vision };
    const out = pipeline.step(input);
    const burst = out.events.some((e) => e.type === 'burst');
    writer.step(input, { ins: out.instruction.key, text: out.instruction.text, fusion: out.fused.state, score: Math.round(out.assessment.total * 100), burst });
    // 与取景页一致：记录到触发连拍为止
    if (burst && !o.noStop) break;
  }
  return writer.finish();
}
