// 每个镜头在正式规格下渲染一帧，估算总时长。node tools/timing.mjs [线程] [id...]
import { launch } from './browser.mjs';
const [th = '4', ...ids] = process.argv.slice(2), { b, p } = await launch(1920, 804, th); const list = (await p.evaluate(() => sheet())).filter(l => !ids.length || ids.some(i => l[0].startsWith(i))); let sum = 0;
for (const [id, , len, n] of list) { await p.evaluate(([id, i]) => { frame(id, i, 1); }, [id, 2]); const ms = await p.evaluate(([id, i]) => { const a = performance.now(); frame(id, i); return performance.now() - a; }, [id, Math.floor(len * .6)]); sum += ms * len / 1000; console.log(id.padEnd(12), 'n=' + n, Math.round(ms) + 'ms/帧', (ms * len / 60000).toFixed(1) + 'min'); }
console.log('合计', (sum / 60).toFixed(1) + ' min'); await b.close();
