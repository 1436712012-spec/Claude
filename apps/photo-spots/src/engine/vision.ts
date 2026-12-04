// 每帧的视觉计算：对齐参考轮廓 + 视觉里程计。
// 这两步是取景引导里最耗时的部分（手机上一帧可达几十毫秒），放在 Worker 里跑才不会让画面和指令卡顿。
// 计算本身写成不依赖浏览器的状态机：Worker、主线程回退、单元测试走的是同一份代码，行为不会因运行位置而不同。
import { alignEdges, prepareLive, type AlignResult, type GrayImage } from './align.ts';
import { VisualMotion, type MotionReading } from './motion.ts';

export type VisionRequest =
  /** 换参考轮廓（换机位卡、导入新图）；null 表示不比对参考 */
  | { type: 'ref'; edges: Float32Array | null }
  /** 画面不再连续（摄像头重开、切回前台）：里程计从新的跟踪段开始 */
  | { type: 'reset' }
  /** motion：是否需要画面位移。模拟器与有陀螺仪时用不上，省掉一次匹配 */
  | { type: 'frame'; seq: number; gray: GrayImage; motion: boolean };

export interface VisionResult {
  type: 'result';
  seq: number;
  align: AlignResult | null;
  motion: MotionReading | null;
  /** 这一帧的计算耗时（毫秒） */
  ms: number;
}

export class VisionCore {
  private ref: Float32Array | null = null;
  private readonly odometry = new VisualMotion();
  private readonly clock: () => number;

  constructor(clock: () => number = () => performance.now()) {
    this.clock = clock;
  }

  handle(msg: VisionRequest): VisionResult | null {
    if (msg.type === 'ref') {
      this.ref = msg.edges && msg.edges.length >= 20 ? msg.edges : null;
      return null;
    }
    if (msg.type === 'reset') {
      this.odometry.reset();
      return null;
    }
    const t0 = this.clock();
    // 对齐与里程计共用一份距离变换：它是单帧里第二耗时的步骤
    const live = this.ref || msg.motion ? prepareLive(msg.gray) : null;
    const align = this.ref && live ? alignEdges(this.ref, live) : null;
    const motion = msg.motion && live ? this.odometry.update(msg.gray, live) : null;
    return { type: 'result', seq: msg.seq, align, motion, ms: this.clock() - t0 };
  }
}

/**
 * 送进视觉计算之前把灰度取整到 0~255。摄像头本来就是 8 位，取整不损失信息；
 * 这样现场记录存下的 8 位帧与当时计算用的数据完全一致，离线回放才能逐步复现。
 */
export function quantizeGray(g: GrayImage): GrayImage {
  const d = g.data;
  for (let i = 0; i < d.length; i++) {
    const v = Math.round(d[i]);
    d[i] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  return g;
}
