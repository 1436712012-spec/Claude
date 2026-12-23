// 实测剧本与回归比较的测试：合成实测在各类手机上判定通过；故意弄错引导，判定必须抓得出来。
import test from 'node:test';
import assert from 'node:assert/strict';
import { DRILLS, judgeDrill, measure } from '../src/engine/drill.ts';
import { compareSummary, deviceLabel, summarize, type TraceSummary } from '../src/engine/regress.ts';
import { replayTrace, type ReplayResult, type ReplayStep } from '../src/engine/replay.ts';
import { parseTrace } from '../src/engine/trace.ts';
import { fieldRun, type FieldRunOptions } from '../src/sim/field-run.ts';

function judge(o: FieldRunOptions) {
  const trace = parseTrace(fieldRun(o));
  const r = replayTrace(trace);
  assert.equal(r.divergence, null, '合成记录回放必须逐步一致');
  return judgeDrill(trace.header.drill!, r)!;
}
const failed = (v: { checks: { name: string; ok: boolean; detail: string }[] }) => v.checks.filter((c) => !c.ok).map((c) => `${c.name}：${c.detail}`);

for (const phone of ['android', 'iphone'] as const)
  test(`四段剧本在合成街景上全部通过（${phone}）`, () => {
    for (const d of DRILLS) {
      const v = judge({ drill: d.id, phone, seed: 7 });
      assert.deepEqual(failed(v), [], d.title);
      // 只有安卓有绝对朝向，能核对锁定的方向
      if (d.id !== 'elsewhere') assert.equal(v.metrics.lockError !== null, phone === 'android');
      if (v.metrics.lockError !== null) assert.ok(v.metrics.lockError < 3, `${d.title} 方向误差 ${v.metrics.lockError.toFixed(1)}°`);
    }
  });

test('判定能抓到「把没有朝向的参考图当成朝正北」：背对目标时给出了左右转向', () => {
  const v = judge({ drill: 'elsewhere', phone: 'android', seed: 7, retarget: ({ headingUnknown: _h, ...t }) => t });
  assert.equal(v.pass, false);
  assert.ok(failed(v).some((f) => f.startsWith('不给出左右转向')), failed(v).join('；'));
});

/** 手工拼一段回放结果：每 100ms 一步 */
function fake(steps: Partial<ReplayStep>[], extra: Partial<ReplayResult> = {}): ReplayResult {
  const replayed = steps.map((s, i) => ({ t: i * 100, ins: 'aim-search', text: s.ins ?? '寻找', fusion: 'searching' as const, score: 50, burst: false, ...s }));
  const lockAt = replayed.findIndex((s) => s.fusion === 'locked' as string);
  return {
    steps: replayed.length, frames: 0, duration: replayed.length / 10, recorded: replayed, replayed,
    probe: replayed.map((s) => ({ heading: 0, bias: (s.fusion as string) === 'locked' ? 40 : null })),
    breaks: [], divergence: null, visionDelta: 0,
    bursts: replayed.flatMap((s) => (s.burst ? [s.t / 1000] : [])), lockedAt: lockAt < 0 ? null : lockAt / 10, ...extra,
  };
}
const rep = (n: number, s: Partial<ReplayStep>) => Array.from({ length: n }, () => ({ ...s }));

test('切走再回来：沿用旧方向、没锁定就切走、一回来就连拍，分别判为不通过', () => {
  const tag = { id: 'interrupt', truthHeading: null };
  const before = rep(20, { fusion: 'locked', ins: 'turn-right' });
  const good = fake([...before, ...rep(12, {}), ...rep(10, { fusion: 'locked', ins: 'hold' })], { breaks: [2] });
  assert.deepEqual(failed(judgeDrill(tag, good)!), []);
  const stale = fake([...before, ...rep(20, { fusion: 'locked', ins: 'turn-right' })], { breaks: [2] });
  assert.ok(failed(judgeDrill(tag, stale)!).some((f) => f.startsWith('回来后旧方向作废')));
  const never = fake([...rep(20, {}), ...rep(12, {}), ...rep(5, { fusion: 'locked' })], { breaks: [2] });
  assert.ok(failed(judgeDrill(tag, never)!).some((f) => f.startsWith('切走前已锁定')));
  const early = fake([...before, ...rep(2, {}), { burst: true }, ...rep(12, {}), ...rep(5, { fusion: 'locked' })], { breaks: [2] });
  assert.ok(failed(judgeDrill(tag, early)!).some((f) => f.startsWith('重新对上之前不连拍')));
  const noBreak = fake(before);
  assert.ok(failed(judgeDrill(tag, noBreak)!).some((f) => f.startsWith('中途确实切走过')));
});

test('方向核对：锁定的偏差与定标读数相差过大时不通过，跨越正北也能正确计算', () => {
  const steps = [...rep(5, {}), ...rep(5, { fusion: 'locked' as const, ins: 'turn-right' })];
  const at = (truth: number) => judgeDrill({ id: 'sweep', truthHeading: truth }, fake(steps))!;
  assert.equal(at(43).pass, true);
  assert.equal(at(60).pass, false);
  const wrap = fake(steps);
  wrap.probe = wrap.probe.map((p) => ({ ...p, bias: p.bias === null ? null : 358 }));
  assert.ok(Math.abs(measure(wrap, 2).lockError! - 4) < 1e-9);
});

test('左右反转：2 秒内来回换算一次，隔得久的正常纠正不算', () => {
  const lr = (gap: number) => fake([{ ins: 'turn-left' }, ...rep(gap, {}), { ins: 'turn-right' }]);
  assert.equal(measure(lr(5)).reversals, 1);
  assert.equal(measure(lr(25)).reversals, 0);
});

test('不认识的剧本编号：不判定，而不是当作通过', () => {
  assert.equal(judgeDrill({ id: '未来的剧本', truthHeading: null }, fake(rep(3, {}))), null);
});

test('回归比较：分清变好、变坏与只是不同；机型只留大类', () => {
  const s = summarize(parseTrace(fieldRun({ drill: 'sweep', phone: 'android', seed: 7 })));
  const clone = (f: (x: TraceSummary) => void) => { const c = structuredClone(s); f(c); return c; };
  assert.equal(compareSummary(undefined, s).change, 'new');
  assert.equal(compareSummary(s, structuredClone(s)).change, 'same');
  assert.equal(compareSummary(s, clone((x) => (x.metrics.lockedAt! += 2))).change, 'worse');
  assert.equal(compareSummary(s, clone((x) => (x.metrics.lockedAt! -= 1))).change, 'better');
  assert.equal(compareSummary(s, clone((x) => (x.metrics.lockedAt = null))).change, 'worse');
  assert.equal(compareSummary(s, clone((x) => x.timeline.push('9.0s 新指令 · locked'))).change, 'changed');
  // 锁定更快但出现了新的不通过：仍然是变坏
  const mixed = compareSummary(s, clone((x) => { x.metrics.lockedAt! -= 2; x.failed.push('第一条转向是「向右」：1.0 秒「向左转 9°」'); }));
  assert.equal(mixed.change, 'worse');
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)'), 'iOS');
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 15; Pixel 7)'), 'Android');
});
