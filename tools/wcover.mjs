// 封面：node tools/wcover.mjs [输出目录=发布] [质量=3]  →  封面-永不过时-16x10.jpg、4x3.jpg。底图由 src/light/cover.cpp 渲染，文字在网页里排
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { launch, root } from './browser.mjs';
const [dir = '发布', q = '3'] = process.argv.slice(2), bin = path.join(root, 'out/light/cover'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cover-')), run = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit', cwd: root }); if (r.status) process.exit(1); };
run('g++', ['-std=c++17', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-Wno-unused-result', '-o', bin, 'src/light/cover.cpp']);
for (const [W, H, k] of [[1920, 1200, '16x10'], [1920, 1440, '4x3']]) {
  const a = path.join(tmp, k + '.ppm'), b = path.join(tmp, k + '.png'), c = path.join(tmp, k + '-t.png'); run(bin, [W, H, q, a].map(String)); run('ffmpeg', ['-loglevel', 'error', '-y', '-i', a, b]);
  const { b: br, p } = await launch(W, H, '1', 'wcover'); fs.writeFileSync(c, Buffer.from(await p.evaluate(a => wcover(...a), [W, H, 'data:image/png;base64,' + fs.readFileSync(b).toString('base64')]), 'base64')); await br.close();
  run('ffmpeg', ['-loglevel', 'error', '-y', '-i', c, '-q:v', '2', '-pix_fmt', 'yuvj444p', path.join(dir, `封面-永不过时-${k}.jpg`)]); console.log(k);
}
fs.rmSync(tmp, { recursive: true });
