// 取景方向的融合：画面对齐 × 陀螺仪一致性检验。
// 问题：单帧的画面对齐会被重复的楼群、夜景灯光骗到「错一格」的位置，而且这种假匹配的置信度不一定低。
// 观察：对齐正确时，它隐含的「罗盘偏差」= 传感器朝向 −（目标朝向 − 对齐误差）在手机转动过程中保持不变；
// 假匹配不会跟着陀螺仪的转动同步移动，隐含偏差会漂。
// 做法：收集最近 2.5 秒的隐含偏差，多数一致且手机确实转动过（或长时间高置信）才「锁定」。
// 锁定后用偏差修正罗盘，之后的取景方向由陀螺仪平滑给出——人走到镜头前挡住风景，方向也不会丢。
// 一致性检验拦不住一种假匹配：场景里别处有相似的结构（重复的窗格、同高的地面线），它会老老实实跟着手机转动。
// 所以还要求匹配足够独特：平均起来，最优位置必须明显领先同一帧里的其他位置（AlignResult.lead）。
// 锁定以后继续收集证据，别处出现更独特的一簇就改判。
// 没有传感器时同理，只是把陀螺仪换成画面自身的运动（见 motion.ts）：正确的对齐与画面内容同步移动，
// 「对齐位置 − 画面位移」保持不变；单帧再高的置信度也不放行，因为标定表明它分不清对准与否。
import { RAD, angleDiff, norm360 } from './angles.ts';
import type { AlignResult } from './align.ts';
import { focalY } from './camera.ts';
import { ALIGN_MIN_CONFIDENCE } from './guidance.ts';
import type { MotionReading } from './motion.ts';
import type { Attitude } from './orientation.ts';

export interface FusionInput {
  now: number;
  attitude: Attitude | null;
  headingTrusted: boolean;
  align: AlignResult | null;
  aspect: number;
  longFov: number;
  target: { heading: number; pitch: number; pitchUnknown?: true };
  /** 画面自身的累计位移；没有传感器时用来检验对齐，跟丢或未计算时为 null */
  motion?: MotionReading | null;
  /**
   * 对齐所用那一帧的采集时刻与当时的姿态。对齐在 Worker 里算，结果比画面晚几十到上百毫秒；
   * 手机转动时若与「当前」姿态配对，这段时差会被当成罗盘偏差（20°/s × 0.1s = 2°）。缺省时按当前时刻与姿态处理。
   */
  alignCapture?: { at: number; attitude: Attitude | null };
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
  lead: number;
}

/**
 * 一簇一致的样本，平均领先幅度的下限。合成街景里假匹配中位 0.010，真匹配在目标附近 0.035~0.064；
 * 真实照片（端到端测试的海边人像）的真匹配为 0.029~0.039。真机记录多了以后应当用它们复核
 */
const LEAD_MIN = 0.02;
/** 已锁定时，另一个方向的证据要更独特这么多才改判 */
const TAKEOVER_MARGIN = 0.005;
/** 两簇偏差相差超过这么多度才算「别处」 */
const APART_DEG = 5;

/** 平均领先幅度；对齐结果没有给出时不作判断 */
const meanLead = (v: { lead: number }[]) => v.reduce((sum, s) => sum + s.lead, 0) / v.length;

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

/** 只有画面时的样本：对齐位置减去画面位移，正确匹配时它是常数 */
interface VisualSample {
  t: number;
  ox: number;
  oy: number;
  mx: number;
  my: number;
  lead: number;
}

/** 画面一致性的容差（归一化）：约等于 96 像素宽分析图上的 2 个像素 */
const VISUAL_INLIER = 0.02;
/** 画面需要移动过的幅度：静止时假匹配也可以很稳定 */
const VISUAL_MIN_SPAN = 0.03;
/** 锁定后连续这么多次对齐都与锁定结果矛盾，就放弃锁定重新寻找 */
const VISUAL_MAX_CONFLICTS = 5;

/** 最小二乘斜率 dy/dx；x 几乎不变时返回 0 */
function slope(xs: number[], ys: number[]): number {
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let cov = 0;
  let vx = 0;
  for (let i = 0; i < xs.length; i++) {
    cov += (xs[i] - mx) * (ys[i] - my);
    vx += (xs[i] - mx) ** 2;
  }
  return vx > 1e-9 ? cov / vx : 0;
}

export class AimFusion {
  private samples: Sample[] = [];
  private lock: { bias: number; pitchBias: number; lead: number } | null = null;
  private visual: VisualSample[] = [];
  private visualLock: { ox: number; oy: number; template: AlignResult } | null = null;
  private conflicts = 0;
  private epoch = -1;
  /** 上一次计入的对齐结果：调用方可能每帧都传入最近一次结果，同一个结果只能算一个样本 */
  private lastAlign: AlignResult | null = null;

  get locked(): boolean {
    return this.lock !== null || this.visualLock !== null;
  }

  reset(): void {
    this.samples = [];
    this.lock = null;
    this.visual = [];
    this.visualLock = null;
    this.conflicts = 0;
    this.epoch = -1;
    this.lastAlign = null;
  }

  update(inp: FusionInput): FusionOutput {
    const f = focalY({ aspect: inp.aspect, longFov: inp.longFov });
    // 一致性检验靠的是「多个独立观测」：重复计入同一个结果会让 6 个样本实际只有一两次对齐
    const fresh = inp.align !== null && inp.align !== this.lastAlign;
    if (inp.align) this.lastAlign = inp.align;
    const align = fresh && inp.align!.confidence >= ALIGN_MIN_CONFIDENCE ? inp.align : null;
    this.samples = this.samples.filter((s) => inp.now - s.t <= WINDOW_MS);

    if (!inp.attitude) return this.alignOnly(inp, align);

    // 对齐描述的是采集那一刻的画面，要和那一刻的姿态配对
    const at = inp.alignCapture?.attitude ?? inp.attitude;
    if (align) {
      const eH = Math.atan((align.dx * inp.aspect) / f) * RAD;
      const eP = -Math.atan(align.dy / f) * RAD;
      this.samples.push({
        t: inp.alignCapture?.at ?? inp.now,
        bias: angleDiff(at.heading, inp.target.heading - eH),
        pitchBias: at.pitch - (inp.target.pitch - eP),
        heading: at.heading,
        confidence: align.confidence,
        lead: align.lead ?? Infinity,
      });
      this.tryLock(!inp.target.pitchUnknown);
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

  private tryLock(pitchKnown: boolean): void {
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
    // 参考图没有地平线时目标俯仰只是占位值，这个「偏差」里含有参考图的真实仰角，不能拿来否决
    if (pitchKnown && Math.abs(pb) > 6) return;
    const lead = meanLead(inliers);
    if (lead < LEAD_MIN) return;
    if (this.lock) {
      // 同一方向：证据更好时顺便修正偏差；另一方向：明显更独特才改判
      const same = Math.abs(angleDiff(this.lock.bias, b)) <= APART_DEG;
      if (lead < this.lock.lead + (same ? 0 : TAKEOVER_MARGIN)) return;
    }
    this.lock = { bias: b, pitchBias: pb, lead };
  }

  /**
   * 没有传感器（桌面浏览器、拒绝授权）：用画面自身的运动检验对齐，逻辑与有陀螺仪时对应——
   * 收集「对齐位置 − 画面位移」，多数一致、画面确实移动过、且不随移动漂移（回归斜率小）才锁定；
   * 锁定后方向由画面位移推算，人物挡住背景、对齐暂时失败也不丢。
   */
  private alignOnly(inp: FusionInput, align: AlignResult | null): FusionOutput {
    const m = inp.motion ?? null;
    const none: FusionOutput = { attitude: null, headingTrusted: false, align: null, state: 'none', bias: null };
    if (!m) {
      // 画面跟丢：之前的位移无法延续，锁定与样本一并作废
      this.visual = [];
      this.visualLock = null;
      return none;
    }
    if (m.epoch !== this.epoch) {
      this.epoch = m.epoch;
      this.visual = [];
      this.visualLock = null;
    }
    this.visual = this.visual.filter((s) => inp.now - s.t <= WINDOW_MS);
    if (align) {
      const sample = { t: inp.alignCapture?.at ?? inp.now, ox: align.dx - m.dx, oy: align.dy - m.dy, mx: m.dx, my: m.dy, lead: align.lead ?? Infinity };
      this.visual.push(sample);
      if (this.visualLock) {
        const off = Math.max(Math.abs(sample.ox - this.visualLock.ox), Math.abs(sample.oy - this.visualLock.oy));
        this.conflicts = off > VISUAL_INLIER * 2.5 ? this.conflicts + 1 : 0;
        if (this.conflicts >= VISUAL_MAX_CONFLICTS) {
          this.visualLock = null;
          this.conflicts = 0;
        }
      }
      if (!this.visualLock) this.tryVisualLock(align);
    }
    if (!this.visualLock) return none;
    const { ox, oy, template } = this.visualLock;
    return {
      attitude: null,
      headingTrusted: false,
      align: { ...template, dx: ox + m.dx, dy: oy + m.dy },
      state: 'align-only',
      bias: null,
    };
  }

  private tryVisualLock(latest: AlignResult): void {
    const v = this.visual;
    if (v.length < MIN_SAMPLES) return;
    const ox = median(v.map((s) => s.ox));
    const oy = median(v.map((s) => s.oy));
    const inliers = v.filter((s) => Math.abs(s.ox - ox) <= VISUAL_INLIER && Math.abs(s.oy - oy) <= VISUAL_INLIER);
    if (inliers.length < v.length * 0.75 || inliers.length < MIN_SAMPLES) return;
    const mxs = inliers.map((s) => s.mx);
    const mys = inliers.map((s) => s.my);
    const spanX = Math.max(...mxs) - Math.min(...mxs);
    const spanY = Math.max(...mys) - Math.min(...mys);
    if (Math.max(spanX, spanY) < VISUAL_MIN_SPAN) return;
    // 停在原处的假匹配：对齐位置不动而画面在动，ox 随 mx 以斜率 −1 漂移；正确匹配斜率≈0
    if (spanX >= VISUAL_MIN_SPAN && Math.abs(slope(mxs, inliers.map((s) => s.ox))) > 0.35) return;
    if (spanY >= VISUAL_MIN_SPAN && Math.abs(slope(mys, inliers.map((s) => s.oy))) > 0.35) return;
    if (meanLead(inliers) < LEAD_MIN) return;
    this.visualLock = { ox, oy, template: { ...latest, confidence: Math.max(latest.confidence, ALIGN_MIN_CONFIDENCE) } };
    this.conflicts = 0;
  }
}
