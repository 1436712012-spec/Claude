// 新片封面：node tools/wcover.mjs <输出目录> [子帧=12]  →  封面-16x10.png、封面-4x3.png
import fs from 'fs'; import path from 'path'; import { launch } from './browser.mjs';
const [dir, n = '12', only] = process.argv.slice(2); fs.mkdirSync(dir, { recursive: true });
await Promise.all([[1920, 1200, '16x10'], [1920, 1440, '4x3']].filter(a => !only || a[2] === only).map(async ([W, H, k]) => { const { b, p } = await launch(W, H, process.env.TH || '1', 'wcover'); fs.writeFileSync(path.join(dir, `封面-${k}.png`), Buffer.from(await p.evaluate(a => wcover(...a), [W, H, +n]), 'base64')); await b.close(); console.log(k); }));
