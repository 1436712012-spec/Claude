// 回归比较：把一份现场记录的回放结果压缩成可以入库、可以人工阅读的摘要，并与已接受的基线比较。
// 改算法以后最想知道的不是「结果变没变」，而是「在哪几次现场变好、在哪几次变坏」，所以比较结果分方向。
import { judgeDrill, measure, type DrillMetrics } from './drill.ts';
import { instructionTimeline, replayTrace } from './replay.ts';
import type { Trace } from './trace.ts';

export interface TraceSummary {
  title: string;
  drill: string | null;
  device: string;
  /** 剧本判定；普通记录为 null */
  pass: boolean | null;
  failed: string[];
  metrics: DrillMetrics;
  /** 指令时间线，如「5.0s 向右转 8° · locked」；连续多条只有度数不同的指令合并成一条 */
  timeline: string[];
}

export type Change = 'new' | 'same' | 'better' | 'worse' | 'changed';

export interface Comparison {
  change: Change;
  reasons: string[];
}

const r2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

export function summarize(trace: Trace): TraceSummary {
  const r = replayTrace(trace);
  const tag = trace.header.drill;
  const v = tag ? judgeDrill(tag, r) : null;
  const m = v?.metrics ?? measure(r, tag?.truthHeading ?? null);
  const timeline: string[] = [];
  let last = '';
  for (const s of instructionTimeline(r.replayed)) {
    // 度数每帧都在变，留着会让基线充满噪声；合并时保留第一条的度数
    const key = `${s.text.replace(/\d+/g, '#')}|${s.fusion}|${s.burst}`;
    if (key !== last) timeline.push(`${s.t.toFixed(1)}s ${s.burst ? '[连拍] ' : ''}${s.text} · ${s.fusion}`);
    last = key;
  }
  return {
    title: trace.header.title,
    drill: tag?.id ?? null,
    device: deviceLabel(trace.header.userAgent),
    pass: v ? v.pass : null,
    failed: v ? v.checks.filter((c) => !c.ok).map((c) => `${c.name}：${c.detail}`) : [],
    metrics: { ...m, lockedAt: r2(m.lockedAt), lockError: r2(m.lockError) },
    timeline,
  };
}

/** 入库的摘要只留机型大类：完整的浏览器标识带有具体型号与版本，没有必要写进仓库 */
export function deviceLabel(ua: string): string {
  if (ua.startsWith('synthetic/')) return `合成（${ua.slice(10)}）`;
  if (/iPhone|iPad/.test(ua)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  return '其他';
}

/** 锁定时间、方向误差的变化超过这个幅度才算好坏，小于它只算「有变化」 */
const LOCK_SLACK_S = 0.3;
const ERROR_SLACK_DEG = 0.5;

export function compareSummary(base: TraceSummary | undefined, now: TraceSummary): Comparison {
  if (!base) return { change: 'new', reasons: ['还没有基线'] };
  if (JSON.stringify(base) === JSON.stringify(now)) return { change: 'same', reasons: [] };
  const better: string[] = [];
  const worse: string[] = [];
  const failedNow = new Set(now.failed.map((f) => f.split('：')[0]));
  const failedBase = new Set(base.failed.map((f) => f.split('：')[0]));
  for (const f of now.failed) if (!failedBase.has(f.split('：')[0])) worse.push(`新出现的不通过「${f}」`);
  for (const f of base.failed) if (!failedNow.has(f.split('：')[0])) better.push(`不再出现「${f}」`);
  const num = (label: string, a: number | null, b: number | null, slack: number, unit: string) => {
    if (a === null || b === null || Math.abs(a - b) <= slack) return;
    (b < a ? better : worse).push(`${label} ${a} → ${b}${unit}`);
  };
  // 「背对目标」时锁定本身就是错的，锁得早晚不分好坏；其他情形锁不上了才算变坏
  if (now.drill !== 'elsewhere') {
    num('首次锁定', base.metrics.lockedAt, now.metrics.lockedAt, LOCK_SLACK_S, ' 秒');
    if (base.metrics.lockedAt !== null && now.metrics.lockedAt === null) worse.push('不再能锁定方向');
    if (base.metrics.lockedAt === null && now.metrics.lockedAt !== null) better.push('能锁定方向了');
  }
  num('方向误差', base.metrics.lockError, now.metrics.lockError, ERROR_SLACK_DEG, '°');
  num('左右反转', base.metrics.reversals, now.metrics.reversals, 0, ' 次');
  // 有一处变坏就按变坏报告：好坏相抵需要人来判断
  if (worse.length) return { change: 'worse', reasons: [...worse, ...better.map((b) => `（同时变好：${b}）`)] };
  if (better.length) return { change: 'better', reasons: better };
  return { change: 'changed', reasons: ['指令时间线有变化'] };
}
