// 离线回放现场记录：按原来的顺序把帧、重置事件、每一步的输入送回视觉计算与引导流水线，
// 重算出的指令序列与当时屏幕上的逐步核对。
// 两种用途：
// - 一致性：同一版代码回放，结果必须与现场完全相同，否则说明记录或流水线有遗漏；
// - 回归：改了算法或阈值以后回放旧记录，第一处分歧就是新逻辑在那次现场会改变的地方。
import type { GrayImage } from './align.ts';
import type { FusionState } from './fusion.ts';
import type { Attitude } from './orientation.ts';
import { GuidePipeline, type VisionDelivery } from './pipeline.ts';
import type { StepShown, Trace } from './trace.ts';
import { VisionCore, type VisionResult } from './vision.ts';

export interface ReplayStep extends StepShown {
  t: number;
}

/** 回放时才能看到的内部量：屏幕上不显示，判定实测剧本时用 */
export interface ReplayProbe {
  /** 传感器原始朝向；没有传感器时为 null */
  heading: number | null;
  /** 锁定后算出的「罗盘读数 − 参考方向」；没有锁定时为 null */
  bias: number | null;
}

export interface Divergence {
  index: number;
  t: number;
  field: keyof StepShown;
  recorded: StepShown;
  replayed: StepShown;
}

export interface ReplayResult {
  steps: number;
  frames: number;
  /** 记录时长（秒） */
  duration: number;
  recorded: ReplayStep[];
  replayed: ReplayStep[];
  /** 与 replayed 逐项对应 */
  probe: ReplayProbe[];
  /** 画面中断（切到后台、摄像头重开）的时刻（秒） */
  breaks: number[];
  /** 第一处不一致；完全一致时为 null */
  divergence: Divergence | null;
  /** 重算的对齐与现场结果的最大差（归一化），衡量视觉计算是否可复现 */
  visionDelta: number;
  /** 回放中触发连拍的时刻（相对记录开始，秒） */
  bursts: number[];
  /** 回放中首次锁定方向的时刻（秒）；没有锁定时为 null */
  lockedAt: number | null;
}

const FIELDS: (keyof StepShown)[] = ['ins', 'fusion', 'burst', 'score', 'text'];

export function replayTrace(trace: Trace): ReplayResult {
  const { header, records } = trace;
  const ref = header.refEdges ? Float32Array.from(header.refEdges) : null;
  const newCore = () => {
    const c = new VisionCore(() => 0);
    c.handle({ type: 'ref', edges: ref });
    return c;
  };
  let core = newCore();
  const pipeline = new GuidePipeline(header.target, { practice: header.practice });
  /** 按采集时刻索引：重算的视觉结果与采集时的姿态 */
  const computed = new Map<number, VisionResult>();
  const captured = new Map<number, Attitude | null>();
  const recorded: ReplayStep[] = [];
  const replayed: ReplayStep[] = [];
  const probe: ReplayProbe[] = [];
  const breaks: number[] = [];
  let divergence: Divergence | null = null;
  let visionDelta = 0;
  let seq = 0;
  let frames = 0;
  const first = records.find((r) => r.kind === 'step');
  const t0 = first && first.kind === 'step' ? first.input.now : 0;
  let tEnd = t0;
  const bursts: number[] = [];
  let lockedAt: number | null = null;

  for (const r of records) {
    if (r.kind === 'control') {
      if (r.type === 'vision-reset') core.handle({ type: 'reset' });
      else if (r.type === 'vision-fallback') core = newCore();
      else if (r.type === 'discontinuity') {
        pipeline.discontinuity();
        breaks.push((r.t - t0) / 1000);
      }
      else if (r.type === 'fusion-reset') pipeline.resetFusion();
      continue;
    }
    if (r.kind === 'frame') {
      frames++;
      const gray: GrayImage = { w: r.w, h: r.h, data: Float32Array.from(r.data) };
      const out = core.handle({ type: 'frame', seq: ++seq, gray, motion: r.motion });
      if (out) computed.set(r.at, out);
      captured.set(r.at, r.attitude);
      continue;
    }
    // 一步
    let vision: VisionDelivery | null = null;
    if (r.vision) {
      if (r.vision.lost) vision = { align: null, motion: null, capture: { at: r.vision.at, attitude: null } };
      else {
        const c = computed.get(r.vision.at);
        vision = { align: c?.align ?? null, motion: c?.motion ?? null, capture: { at: r.vision.at, attitude: captured.get(r.vision.at) ?? null } };
        const a = r.vision.align;
        const b = vision.align;
        if (a && b) visionDelta = Math.max(visionDelta, Math.abs(a.dx - b.dx), Math.abs(a.dy - b.dy), Math.abs(a.scale - b.scale));
        else if (!!a !== !!b) visionDelta = Infinity;
      }
    }
    const out = pipeline.step({ ...r.input, vision });
    const burst = out.events.some((e) => e.type === 'burst');
    const shown: StepShown = {
      ins: out.instruction.key,
      text: out.instruction.text,
      fusion: out.fused.state as FusionState,
      score: Math.round(out.assessment.total * 100),
      burst,
    };
    const t = r.input.now;
    tEnd = t;
    recorded.push({ t, ...r.shown });
    replayed.push({ t, ...shown });
    probe.push({ heading: r.input.attitude?.heading ?? null, bias: out.fused.bias });
    if (burst) bursts.push((t - t0) / 1000);
    if (lockedAt === null && (shown.fusion === 'locked' || shown.fusion === 'align-only')) lockedAt = (t - t0) / 1000;
    if (!divergence) {
      const field = FIELDS.find((k) => r.shown[k] !== shown[k]);
      if (field) divergence = { index: recorded.length - 1, t: (t - t0) / 1000, field, recorded: r.shown, replayed: shown };
    }
  }
  return { steps: recorded.length, frames, duration: (tEnd - t0) / 1000, recorded, replayed, probe, breaks, divergence, visionDelta, bursts, lockedAt };
}

/** 把逐步结果压缩成「指令变化」时间线，便于阅读与比较 */
export function instructionTimeline(steps: ReplayStep[], t0 = steps[0]?.t ?? 0): { t: number; text: string; fusion: FusionState; burst: boolean }[] {
  const out: { t: number; text: string; fusion: FusionState; burst: boolean }[] = [];
  let last = '';
  for (const s of steps) {
    const key = `${s.text}|${s.fusion}`;
    if (key !== last || s.burst) out.push({ t: (s.t - t0) / 1000, text: s.text, fusion: s.fusion, burst: s.burst });
    last = key;
  }
  return out;
}
