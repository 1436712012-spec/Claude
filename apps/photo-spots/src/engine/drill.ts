// 真机实测的动作剧本与判定。
// 为什么要剧本：随手拍一段，事后无从判断当时的指令对不对。剧本规定「人怎么动」，正确的结果就是确定的：
// 从左边转过来必须提示向右、背对目标时绝不能说对上了、切到后台再回来必须重新确认方向。
// 判定只看回放结果（engine/replay.ts），所以同一份记录在手机上、在开发机上、在改了算法以后都能重新判定。
import { angleDiff } from './angles.ts';
import type { ReplayResult } from './replay.ts';
import type { DrillTag } from './trace.ts';

export type DrillId = 'sweep' | 'overshoot' | 'elsewhere' | 'interrupt';

export interface Drill {
  id: DrillId;
  title: string;
  /** 逐条照做 */
  steps: string[];
  /** 为什么做这一段，以及什么算通过 */
  expect: string;
  /** 到时自动结束（秒） */
  seconds: number;
}

export const DRILLS: Drill[] = [
  {
    id: 'sweep',
    title: '从左边扫过来',
    steps: ['站在定标的位置，手机先朝左转开约 45°', '开始后停 1 秒，再慢慢向右转，大约 4 秒转回定标的方向', '之后照屏幕上的指令微调，直到自动连拍'],
    expect: '对上轮廓后锁定方向，第一条转向应为「向右」',
    seconds: 30,
  },
  {
    id: 'overshoot',
    title: '故意转过头',
    steps: ['手机先朝左转开约 40°', '开始后向右转，经过定标的方向不要停，继续转到右边约 20°', '停 3 秒，再照屏幕上的指令转回来'],
    expect: '转过头以后提示「向左」，不能继续让人向右',
    seconds: 30,
  },
  {
    id: 'elsewhere',
    title: '背对目标',
    steps: ['转身背对定标的方向', '开始后左右慢慢扫，持续到自动结束', '过程中不要转回定标的方向'],
    expect: '从头到尾都不能锁定、不能给出左右转向、不能连拍',
    seconds: 18,
  },
  {
    id: 'interrupt',
    title: '中途切走再回来',
    steps: ['手机先朝左转开约 40°，开始后慢慢向右转，看到左右转向的指令就停下', '切到别的应用，等 5 秒，期间把手机朝左偏一些', '切回来，再慢慢左右转动，照指令对准'],
    expect: '回来后先作废旧的方向，重新对上才继续引导，不能一回来就连拍',
    seconds: 60,
  },
];

export const findDrill = (id: string | null | undefined): Drill | null => DRILLS.find((d) => d.id === id) ?? null;

export interface DrillCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface DrillMetrics {
  /** 首次锁定（秒） */
  lockedAt: number | null;
  /** 锁定的方向与定标时罗盘读数之差（度，绝对值）；没有绝对朝向时为 null。含罗盘自身的漂移 */
  lockError: number | null;
  /** 指令切换次数 */
  switches: number;
  /** 2 秒内「向左」与「向右」来回换：用户感受最差的一种抖动 */
  reversals: number;
  bursts: number;
}

export interface Verdict {
  drill: DrillId;
  pass: boolean;
  checks: DrillCheck[];
  metrics: DrillMetrics;
}

/** 锁定的方向与定标读数允许相差多少：手机罗盘本身几十秒内就可能漂几度，再小就是在考罗盘而不是考引导 */
export const LOCK_ERROR_MAX = 8;
/** 从开始到锁定允许的时间（秒）：转回来约 5 秒，之后再给几秒收集样本 */
export const LOCK_TIME_MAX = 15;
/** 切回来以后至少这么久才可能重新确认方向（秒）：融合要收集 6 个样本，每秒约 6 个 */
const RELOCK_MIN = 0.8;

const LOCKED = new Set(['locked', 'align-only']);
const isTurn = (k: string) => k === 'turn-left' || k === 'turn-right';
const at = (s: number | null | undefined) => (s === null || s === undefined ? '没有' : `${s.toFixed(1)} 秒`);

/** 不分剧本都有意义的质量指标，普通现场记录也可以用 */
export function measure(r: ReplayResult, truthHeading: number | null = null): DrillMetrics {
  let switches = 0;
  let reversals = 0;
  let lastTurn: { key: string; t: number } | null = null;
  for (let i = 0; i < r.replayed.length; i++) {
    const s = r.replayed[i];
    if (i && s.ins !== r.replayed[i - 1].ins) switches++;
    if (!isTurn(s.ins)) continue;
    if (lastTurn && lastTurn.key !== s.ins && s.t - lastTurn.t < 2000) reversals++;
    lastTurn = { key: s.ins, t: s.t };
  }
  const biases = r.probe.map((p) => p.bias).filter((b): b is number => b !== null);
  const lockError = truthHeading !== null && biases.length ? Math.max(...biases.map((b) => Math.abs(angleDiff(b, truthHeading)))) : null;
  return { lockedAt: r.lockedAt, lockError, switches, reversals, bursts: r.bursts.length };
}

export function judgeDrill(tag: DrillTag, r: ReplayResult): Verdict | null {
  const drill = findDrill(tag.id);
  if (!drill) return null;
  const m = measure(r, tag.truthHeading);
  const t0 = r.replayed[0]?.t ?? 0;
  const steps = r.replayed.map((s) => ({ ...s, sec: (s.t - t0) / 1000 }));
  const checks: DrillCheck[] = [];
  const check = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });

  const locks = () => check(`${LOCK_TIME_MAX} 秒内锁定方向`, r.lockedAt !== null && r.lockedAt <= LOCK_TIME_MAX, `首次锁定：${at(r.lockedAt)}`);
  const accurate = () => {
    if (m.lockError !== null) check(`锁定的方向与定标相差不超过 ${LOCK_ERROR_MAX}°`, m.lockError <= LOCK_ERROR_MAX, `相差 ${m.lockError.toFixed(1)}°`);
  };

  if (drill.id === 'sweep') {
    locks();
    const turn = steps.find((s) => isTurn(s.ins) && LOCKED.has(s.fusion));
    // 转得慢时锁定那一刻可能已经在容差内，没有转向指令也正确
    check('第一条转向是「向右」', !turn || turn.ins === 'turn-right', turn ? `${at(turn.sec)}「${turn.text}」` : '锁定时已对准，不需要转');
    accurate();
  } else if (drill.id === 'overshoot') {
    locks();
    const left = steps.find((s) => s.ins === 'turn-left' && LOCKED.has(s.fusion));
    check('转过头后提示「向左」', !!left, left ? `${at(left.sec)}「${left.text}」` : '始终没有出现「向左」');
    accurate();
  } else if (drill.id === 'elsewhere') {
    check('不锁定方向', r.lockedAt === null, r.lockedAt === null ? '没有锁定' : `${at(r.lockedAt)}误锁定`);
    const turn = steps.find((s) => isTurn(s.ins));
    check('不给出左右转向', !turn, turn ? `${at(turn.sec)}「${turn.text}」` : '没有出现');
    check('不连拍', !r.bursts.length, r.bursts.length ? `${at(r.bursts[0])}误触发` : '没有触发');
  } else {
    const brk = r.breaks[0];
    check('中途确实切走过', brk !== undefined, brk === undefined ? '记录里没有中断，这一段需要重做' : `${at(brk)}切回`);
    if (brk !== undefined) {
      const before = steps.some((s) => s.sec < brk && LOCKED.has(s.fusion));
      check('切走前已锁定', before, before ? '是' : '还没锁定就切走了，这一段需要重做');
      const after = steps.filter((s) => s.sec >= brk);
      const relock = after.find((s) => LOCKED.has(s.fusion));
      check('回来后旧方向作废', !!after.length && !LOCKED.has(after[0].fusion) && (!relock || relock.sec - brk >= RELOCK_MIN), relock ? `${(relock.sec - brk).toFixed(1)} 秒后重新锁定` : '没有沿用旧方向');
      check('重新锁定', !!relock, relock ? `${at(relock.sec)}` : '回来后没能重新锁定');
      const early = r.bursts.find((b) => b >= brk && (!relock || b < relock.sec));
      check('重新对上之前不连拍', early === undefined, early === undefined ? '没有触发' : `${at(early)}误触发`);
    }
    accurate();
  }
  check('左右指令不来回跳', m.reversals <= 1, `2 秒内左右反转 ${m.reversals} 次`);
  return { drill: drill.id, pass: checks.every((c) => c.ok), checks, metrics: m };
}
