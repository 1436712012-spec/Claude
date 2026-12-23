// 回归集：npm run regress [-- --accept] [-- --dir 目录]
// 用当前代码重算 traces/ 下的每一份现场记录，按剧本判定，并与 traces/baseline.json 里已接受的结果比较。
// 退出码：0 与基线一致；2 有变化（看过、确认可以接受以后用 --accept 更新基线）；1 有文件无法读取。
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { compareSummary, summarize, type Change, type TraceSummary } from '../src/engine/regress.ts';
import { isGzip, parseTrace } from '../src/engine/trace.ts';

const args = process.argv.slice(2);
const accept = args.includes('--accept');
const dir = args.includes('--dir') ? args[args.indexOf('--dir') + 1] : join(import.meta.dirname, '../traces');
const basePath = join(dir, 'baseline.json');
const base: Record<string, TraceSummary> = existsSync(basePath) ? JSON.parse(readFileSync(basePath, 'utf8')) : {};
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.pstrace')).sort() : [];

const LABEL: Record<Change, string> = { new: '新记录', same: '一致  ', better: '变好  ', worse: '变坏  ', changed: '有变化' };
const count: Record<Change, number> = { new: 0, same: 0, better: 0, worse: 0, changed: 0 };
const next: Record<string, TraceSummary> = {};
let unreadable = 0;

for (const f of files) {
  let now: TraceSummary;
  try {
    let bytes: Uint8Array = readFileSync(join(dir, f));
    if (isGzip(bytes)) bytes = gunzipSync(bytes);
    now = summarize(parseTrace(bytes));
  } catch (e) {
    unreadable++;
    console.log(`无法读取  ${f}  ${e instanceof Error ? e.message : String(e)}`);
    if (base[f]) next[f] = base[f];
    continue;
  }
  next[f] = now;
  const c = compareSummary(base[f], now);
  count[c.change]++;
  const m = now.metrics;
  const verdict = now.pass === null ? '无剧本' : now.pass ? '通过' : '不通过';
  console.log(`${LABEL[c.change]}  ${f}  ${verdict}；锁定 ${m.lockedAt === null ? '无' : `${m.lockedAt}s`}${m.lockError === null ? '' : `，误差 ${m.lockError}°`}，指令切换 ${m.switches} 次`);
  for (const r of c.reasons) if (c.change !== 'new') console.log(`          ${r}`);
  if (now.failed.length) for (const x of now.failed) console.log(`          不通过：${x}`);
  if (c.change === 'worse' || c.change === 'changed') {
    const was = new Set(base[f].timeline);
    const is = new Set(now.timeline);
    for (const l of base[f].timeline) if (!is.has(l)) console.log(`          - ${l}`);
    for (const l of now.timeline) if (!was.has(l)) console.log(`          + ${l}`);
  }
}
const gone = Object.keys(base).filter((f) => !files.includes(f));
for (const f of gone) console.log(`缺少    ${f}  基线里有、目录里没有`);

console.log(`\n${files.length} 份记录：一致 ${count.same}，变好 ${count.better}，变坏 ${count.worse}，有变化 ${count.changed}，新记录 ${count.new}${unreadable ? `，无法读取 ${unreadable}` : ''}`);
const dirty = count.better + count.worse + count.changed + count.new + gone.length > 0;
if (accept) {
  writeFileSync(basePath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`已更新基线 ${basePath}`);
} else if (dirty) console.log('确认可以接受以后，用 npm run regress -- --accept 更新基线');
process.exitCode = unreadable ? 1 : dirty && !accept ? 2 : 0;
