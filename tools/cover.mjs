// 封面：node tools/cover.mjs <宽> <子帧> <输出目录> [coverSea coverSun]   16:10
import fs from 'fs'; import path from 'path'; import { launch } from './browser.mjs';
const [W, n, dir, ...names] = process.argv.slice(2), { b, p } = await launch(+W, Math.round(W * .625), process.env.TH || '2', 'cover'); fs.mkdirSync(dir, { recursive: true });
for (const k of names.length ? names : ['coverSea', 'coverSun']) { const t0 = Date.now(); fs.writeFileSync(path.join(dir, k + '.png'), Buffer.from(await p.evaluate(([k, n]) => cover(k, 1, n), [k, +n]), 'base64')); console.log(k, Date.now() - t0 + 'ms'); } await b.close();
