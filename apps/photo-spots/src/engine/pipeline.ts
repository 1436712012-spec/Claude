// 取景引导的一步：方向融合 → 评估 → 会话防抖。
// 取景页与离线回放共用这一份逻辑：回放现场记录时，同样的输入一定得到与当时屏幕上相同的指令序列；
// 算法或阈值改了以后，用旧记录回放，看到的就是新逻辑在那次现场会给出的结果。
import type { AlignResult } from './align.ts';
import { AimFusion, type FusionOutput } from './fusion.ts';
import { GuidanceSession, assess, type Assessment, type Instruction, type Observation, type SessionEvent, type ShotTarget } from './guidance.ts';
import type { MotionReading } from './motion.ts';
import type { Attitude } from './orientation.ts';
import type { Landmark } from './pose.ts';

/** 视觉计算新到的一个结果：对齐、画面位移，以及那一帧的采集时刻与当时的姿态 */
export interface VisionDelivery {
  align: AlignResult | null;
  motion: MotionReading | null;
  capture: { at: number; attitude: Attitude | null };
}

/** 一步的全部输入。现场记录存的就是它，回放时原样送回 */
export interface StepInput {
  now: number;
  /** 传感器原始姿态（未经融合）；没有传感器时为 null */
  attitude: Attitude | null;
  headingTrusted: boolean;
  aspect: number;
  longFov: number;
  pose: Landmark[] | null;
  toStand: Observation['toStand'];
  /** 本帧新到的视觉结果；没有新结果时为 null。同一个结果只能出现在一步里 */
  vision: VisionDelivery | null;
}

export interface StepOutput {
  fused: FusionOutput;
  assessment: Assessment;
  instruction: Instruction;
  events: SessionEvent[];
}

export class GuidePipeline {
  readonly fusion = new AimFusion();
  readonly session = new GuidanceSession();
  readonly target: ShotTarget;
  readonly practice: boolean;
  /** 最近一次画面位移：视觉结果每秒约 6 个，两次之间沿用上一次 */
  private motion: MotionReading | null = null;

  constructor(target: ShotTarget, opts: { practice?: boolean } = {}) {
    this.target = target;
    this.practice = !!opts.practice;
  }

  step(inp: StepInput): StepOutput {
    if (inp.vision) this.motion = inp.vision.motion;
    const fused = this.fusion.update({
      now: inp.now,
      attitude: inp.attitude,
      // 罗盘再准，参考图没有朝向时也无从比较：视为不可信，等画面对齐锁定（锁定后融合会把方向换算成相对参考图的）
      headingTrusted: inp.headingTrusted && !this.target.headingUnknown,
      align: inp.vision?.align ?? null,
      alignCapture: inp.vision?.capture,
      aspect: inp.aspect,
      longFov: inp.longFov,
      target: this.target,
      motion: this.motion,
    });
    const assessment = assess(this.target, {
      attitude: fused.attitude,
      headingTrusted: fused.headingTrusted,
      frameAspect: inp.aspect,
      longFov: inp.longFov,
      pose: inp.pose,
      align: fused.align,
      toStand: inp.toStand,
      practice: this.practice,
    });
    const { instruction, events } = this.session.update(assessment, inp.now);
    return { fused, assessment, instruction, events };
  }

  /** 画面不再连续（切到后台、摄像头重开）：融合、画面位移、达标计时全部作废 */
  discontinuity(): void {
    this.session.interrupt();
    this.fusion.reset();
    this.motion = null;
  }

  /** 方向基准变了（手动校准、模拟器里切换罗盘偏差）：只清融合 */
  resetFusion(): void {
    this.fusion.reset();
  }
}
