// 取景方向的融合：画面对齐 × 陀螺仪一致性检验。
// 问题：单帧的画面对齐会被重复的楼群、夜景灯光骗到「错一格」的位置，而且这种假匹配的置信度不一定低。
// 观察：对齐正确时，它隐含的「罗盘偏差」= 传感器朝向 −（目标朝向 − 对齐误差）在手机转动过程中保持不变；
// 假匹配不会跟着陀螺仪的转动同步移动，隐含偏差会漂。
// 做法：收集最近 2.5 秒的隐含偏差，多数一致且手机确实转动过（或长时间高置信）才「锁定」。
// 锁定后用偏差修正罗盘，之后的取景方向由陀螺仪平滑给出——人走到镜头前挡住风景，方向也不会丢。
import { RAD, angleDiff, norm360 } from './angles.ts';
import type { AlignResult } from './align.ts';
import { focalY } from './camera.ts';
import { ALIGN_MIN_CONFIDENCE } from './guidance.ts';
import type { Attitude } from './orientation.ts';

export interface FusionInput {
  now: number;
  attitude: Attitude | null;
  headingTrusted: boolean;
  align: AlignResult | null;
  aspect: number;
  longFov: number;
  target: { heading: number; pitch: number };
}

export type FusionState = 'locked' | 'searching' | 'sensor-only' | 'align-only' | 'none';

export interface FusionOutput {
  attitude: Attitude | null;
  headingTrusted: boolean;
  /** 交给 assess 的对齐结果：有传感器时为 null（方向已折算进姿态），只有画面时为经过时间一致性筛选的结果 */
  align: AlignResult | null;
  state: FusionState;
  /** 锁定的罗盘偏差（度）：传感器读数 − 真实朝向 */
  bias: number | null;
}

interface Sample {
  t: number;
  bias: number;
  pitchBias: number;
  heading: number;
  confidence: number;
}

const WINDOW_MS = 2500;
const INLIER_DEG = 2.5;
const MIN_SAMPLES = 6;
const MIN_SPAN_DEG = 3;

/** 环形量的中位数：以第一个样本为参照展开到 ±180° 再取中位数 */
function circularMedian(values: number[]): number {
  const ref = values[0];
  const d = values.map((v) => angleDiff(v, ref)).sort((a, b) => a - b);
  return norm360(ref + d[Math.floor(d.length / 2)]);
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

export class AimFusion {
  private samples: Sample[] = [];
  private lock: { bias: number; pitchBias: number } | null = null;
  private aligns: { t: number; a: AlignResult }[] = [];

  get locked(): boolean {
    return this.lock !== null;
  }

  reset(): void {
    this.samples = [];
    this.lock = null;
    this.aligns = [];
  }

  update(inp: FusionInput): FusionOutput {
    const f = focalY({ aspect: inp.aspect, longFov: inp.longFov });
    const align = inp.align && inp.align.confidence >= ALIGN_MIN_CONFIDENCE ? inp.align : null;
    this.samples = this.samples.filter((s) => inp.now - s.t <= WINDOW_MS);
    this.aligns = this.aligns.filter((s) => inp.now - s.t <= 1500);

    if (!inp.attitude) return this.alignOnly(inp, align);

    if (align) {
      const eH = Math.atan((align.dx * inp.aspect) / f) * RAD;
      const eP = -Math.atan(align.dy / f) * RAD;
      this.samples.push({
        t: inp.now,
        bias: angleDiff(inp.attitude.heading, inp.target.heading - eH),
        pitchBias: inp.attitude.pitch - (inp.target.pitch - eP),
        heading: inp.attitude.heading,
        confidence: align.confidence,
      });
      this.tryLock();
    }

    if (this.lock) {
      return {
        attitude: {
          heading: norm360(inp.attitude.heading - this.lock.bias),
          pitch: inp.attitude.pitch - this.lock.pitchBias,
          roll: inp.attitude.roll,
        },
        headingTrusted: true,
        align: null,
        state: 'locked',
        bias: this.lock.bias,
      };
    }
    return {
      attitude: inp.attitude,
      headingTrusted: inp.headingTrusted,
      align: null,
      state: inp.headingTrusted ? 'sensor-only' : 'searching',
      bias: null,
    };
  }

  private tryLock(): void {
    if (this.samples.length < MIN_SAMPLES) return;
    const b = circularMedian(this.samples.map((s) => s.bias));
    const pb = median(this.samples.map((s) => s.pitchBias));
    const inliers = this.samples.filter((s) => Math.abs(angleDiff(s.bias, b)) <= INLIER_DEG && Math.abs(s.pitchBias - pb) <= INLIER_DEG);
    if (inliers.length < this.samples.length * 0.75 || inliers.length < MIN_SAMPLES) return;
    // 手机转动的幅度：假匹配在静止时也可能稳定，所以要求转动过，或者长时间持续高置信
    const hs = inliers.map((s) => angleDiff(s.heading, inliers[0].heading));
    const span = Math.max(...hs) - Math.min(...hs);
    const meanConf = inliers.reduce((sum, s) => sum + s.confidence, 0) / inliers.length;
    if (span < MIN_SPAN_DEG && !(inliers.length >= 10 && meanConf >= 0.75)) return;
    // 关键检验：隐含偏差对手机朝向的回归斜率。正确匹配时偏差不随转动变化（斜率≈0）；
    // 卡在某栋楼上的假匹配会跟着转动一起漂（斜率≈1）。只数内点区分不了两者：转 3° 的漂移也能落在容差内
    if (span >= MIN_SPAN_DEG) {
      const mh = hs.reduce((s, v) => s + v, 0) / hs.length;
      const bs = inliers.map((s) => angleDiff(s.bias, b));
      const mb = bs.reduce((s, v) => s + v, 0) / bs.length;
      let cov = 0;
      let varH = 0;
      for (let i = 0; i < hs.length; i++) {
        cov += (hs[i] - mh) * (bs[i] - mb);
        varH += (hs[i] - mh) ** 2;
      }
      if (Math.abs(cov / varH) > 0.35) return;
    }
    // 俯仰由重力测得，本身可靠：偏差过大说明对齐有问题，不锁定
    if (Math.abs(pb) > 6) return;
    this.lock = { bias: b, pitchBias: pb };
  }

  /** 没有传感器（桌面浏览器）：只能靠对齐本身。要求更高置信度，并取最近几帧的中位数抑制跳变 */
  private alignOnly(inp: FusionInput, align: AlignResult | null): FusionOutput {
    if (align && align.confidence >= 0.6) this.aligns.push({ t: inp.now, a: align });
    if (this.aligns.length >= 3) {
      const dx = median(this.aligns.map((s) => s.a.dx));
      const dy = median(this.aligns.map((s) => s.a.dy));
      const last = this.aligns[this.aligns.length - 1].a;
      if (Math.abs(last.dx - dx) < 0.03 && Math.abs(last.dy - dy) < 0.03) {
        return { attitude: null, headingTrusted: false, align: { ...last, dx, dy }, state: 'align-only', bias: null };
      }
    }
    return { attitude: null, headingTrusted: false, align: null, state: 'none', bias: null };
  }
}
