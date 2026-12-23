// 离线回放现场记录：npm run replay -- <记录.pstrace> [更多文件] [--json 输出.json] [--steps]
// 用当前代码重算每一步，与记录里当时屏幕上的指令逐步核对。
// 退出码：0 全部一致；2 有分歧（算法或阈值改动改变了那次现场的指令，或记录不完整）；1 文件无法读取。
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { instructionTimeline, replayTrace, type ReplayResult } from '../src/engine/replay.ts';
import { isGzip, parseTrace } from '../src/engine/trace.ts';

const args = process.argv.slice(2);
const jsonAt = args.indexOf('--json');
const jsonOut = jsonAt >= 0 ? args[jsonAt + 1] : null;
const showSteps = args.includes('--steps');
const files = args.filter((a, i) => !a.startsWith('--') && !(jsonAt >= 0 && i === jsonAt + 1));

if (!files.length) {
  console.error('用法：npm run replay -- <记录.pstrace> [更多文件] [--json 输出.json] [--steps]');
  process.exit(1);
}

const FUSION: Record<string, string> = { locked: '已锁定', 'align-only': '画面比对', 'sensor-only': '陀螺仪', searching: '寻找中', none: '无方向' };
const sec = (v: number | null) => (v === null ? '无' : `${v.toFixed(1)} 秒`);

const summary: { file: string; title: string; consistent: boolean; result: Omit<ReplayResult, 'recorded' | 'replayed' | 'probe'> }[] = [];
let diverged = false;

for (const file of files) {
  let result: ReplayResult;
  let title: string;
  try {
    let bytes: Uint8Array = readFileSync(file);
    if (isGzip(bytes)) bytes = gunzipSync(bytes);
    const trace = parseTrace(bytes);
    title = trace.header.title;
    result = replayTrace(trace);
    const h = trace.header;
    console.log(`\n== ${h.title}（${h.mode === 'site' ? '现场' : h.mode === 'demo' ? '就地练习' : '模拟'}）  ${file}`);
    console.log(`   记录于 ${h.createdAt}，时长 ${result.duration.toFixed(1)} 秒，${result.frames} 帧画面，${result.steps} 步`);
    console.log(`   设备 ${h.userAgent.slice(0, 96)}`);
    console.log(`   首次锁定方向 ${sec(result.lockedAt)}；连拍 ${result.bursts.length ? result.bursts.map((b) => `${b.toFixed(1)} 秒`).join('、') : '无'}`);
    console.log(`   视觉计算复现误差 ${result.visionDelta === 0 ? '0（与现场一致）' : result.visionDelta.toExponential(2)}`);
  } catch (e) {
    console.error(`\n== ${file}\n   无法读取：${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
    continue;
  }
  const d = result.divergence;
  if (d) {
    diverged = true;
    console.log(`   回放与现场：第 ${d.index + 1} 步（${d.t.toFixed(2)} 秒）起不同，字段 ${d.field}`);
    console.log(`     现场「${d.recorded.text}」${FUSION[d.recorded.fusion]}，${d.recorded.score} 分${d.recorded.burst ? '，连拍' : ''}`);
    console.log(`     回放「${d.replayed.text}」${FUSION[d.replayed.fusion]}，${d.replayed.score} 分${d.replayed.burst ? '，连拍' : ''}`);
  } else console.log('   回放与现场：逐步一致');

  // 指令时间线：回放结果；与现场不同的行标出现场的内容
  console.log('\n   时间     指令（方向信息）');
  const t0 = result.replayed[0]?.t ?? 0;
  const rec = instructionTimeline(result.recorded, t0);
  const rep = instructionTimeline(result.replayed, t0);
  for (let i = 0; i < Math.max(rec.length, rep.length); i++) {
    const a = rep[i];
    const b = rec[i];
    const same = a && b && a.text === b.text && a.fusion === b.fusion && a.burst === b.burst;
    const line = a ? `${a.t.toFixed(1).padStart(6)}s  ${a.burst ? '[连拍] ' : ''}${a.text}（${FUSION[a.fusion]}）` : '        （回放无）';
    console.log(`   ${line}${same || !b ? '' : `    ← 现场：${b.burst ? '[连拍] ' : ''}${b.text}（${FUSION[b.fusion]}）`}`);
  }
  if (showSteps) for (const s of result.replayed) console.log(`   ${((s.t - t0) / 1000).toFixed(3)}  ${s.ins}  ${s.fusion}  ${s.score}${s.burst ? '  burst' : ''}`);
  const { recorded: _r, replayed: _p, probe: _b, ...rest } = result;
  summary.push({ file, title, consistent: !d, result: rest });
}

if (jsonOut) writeFileSync(jsonOut, JSON.stringify(summary, null, 2));
if (diverged && !process.exitCode) process.exitCode = 2;
