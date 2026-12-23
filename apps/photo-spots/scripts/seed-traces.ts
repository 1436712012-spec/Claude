// 生成回归集的种子：npm run seed-traces。合成街景 + 按剧本转动的手机（src/sim/field-run.ts），文件名以 synthetic- 开头。
// 挑的是有代表性的几段：背对目标 19 与切走再回来 7 在加入「匹配必须独特」之前会误锁定，留着防止倒退；
// 背对目标 1031 至今仍会误锁定，作为已知弱点留在集合里，修好时会显示「变好」。
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fieldRun, type FieldRunOptions } from '../src/sim/field-run.ts';

const OUT = join(import.meta.dirname, '../traces');
const SEEDS: FieldRunOptions[] = [
  { drill: 'sweep', phone: 'iphone', seed: 7 },
  { drill: 'sweep', phone: 'android', seed: 31, harsh: true },
  { drill: 'overshoot', phone: 'no-sensor', seed: 31 },
  { drill: 'elsewhere', phone: 'android', seed: 19 },
  { drill: 'elsewhere', phone: 'android', seed: 1031 },
  { drill: 'interrupt', phone: 'android', seed: 7 },
];
mkdirSync(OUT, { recursive: true });
for (const o of SEEDS) {
  const name = `synthetic-${o.drill}-${o.phone}-${o.seed}${o.harsh ? '-harsh' : ''}.pstrace`;
  const bytes = gzipSync(fieldRun(o), { level: 9 });
  writeFileSync(join(OUT, name), bytes);
  console.log(`${name}  ${(bytes.length / 1024).toFixed(0)} KB`);
}
