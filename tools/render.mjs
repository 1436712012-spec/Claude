// 全片渲染调度：把镜头切成小段，几个浏览器抢同一条队列；完成的段落跳过，可随时中断续渲。
// node tools/render.mjs <宽> <高> <输出目录> [n=子帧] [jobs=2] [th=2] [crf=8] [only=01,05] [chunk=20] [text=1 把字幕也烧进画面]
import fs from 'fs'; import path from 'path'; import { spawn, spawnSync } from 'child_process'; import { launch } from './browser.mjs';
const [W, H, out, ...kv] = process.argv.slice(2), o = Object.fromEntries(kv.map(s => s.split('='))), seg = path.join(out, 'seg'); fs.mkdirSync(seg, { recursive: true });
const jobs = +(o.jobs || 2), th = o.th || '2', C = +(o.chunk || 20), only = o.only ? o.only.split(',') : null, log = s => { const l = new Date().toISOString().slice(11, 19) + ' ' + s; console.log(l); fs.appendFileSync(path.join(out, 'render.log'), l + '\n'); };
const boot = async () => { const h = await launch(+W, +H, th); await h.p.evaluate(x => plate(x), o.text !== '1'); return h; };
const first = await boot(), list = await first.p.evaluate(() => sheet()), Q = []; let total = 0, done = 0, t0 = Date.now(), made = 0;
for (const [id, start, len, n] of list) for (let a = 0; a < len; a += C) { const m = Math.min(C, len - a), f = path.join(seg, String(start + a).padStart(5, '0') + '.mkv'); total += m; if (fs.existsSync(f)) { done += m; continue; } if (!only || only.some(k => id.startsWith(k))) Q.push({ id, a, m, n: +(o.n || n), f, tries: 0 }); }
log(`共 ${total} 帧，已完成 ${done}，待渲 ${Q.reduce((s, q) => s + q.m, 0)}`);
async function chunk(p, q) {
  const tmp = q.f.replace('.mkv', '.tmp.mkv'), ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', '24', '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv444p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', o.crf || '8', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', tmp], { stdio: ['pipe', 'inherit', 'inherit'] }), end = new Promise((r, j) => { ff.on('close', c => c ? j(new Error('ffmpeg ' + c)) : r()); });
  try { for (let i = 0; i < q.m; i++) { const s = await p.evaluate(([id, i, n]) => frame(id, i, n), [q.id, q.a + i, q.n]); const buf = Buffer.from(s, 'base64'); if (buf.length !== W * H * 3) throw new Error('帧大小不对 ' + buf.length); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); done++; made++; } } catch (e) { ff.stdin.destroy(); ff.kill(); await end.catch(() => { }); throw e; }
  ff.stdin.end(); await end; fs.renameSync(tmp, q.f);
}
async function worker(k, h) {
  h = h || await boot();
  while (Q.length) { const q = Q.shift(), t = Date.now(), d0 = done; try { await chunk(h.p, q); const el = (Date.now() - t0) / 1000, left = Q.reduce((s, x) => s + x.m, 0); log(`${q.id} +${q.a} ${((Date.now() - t) / q.m).toFixed(0)}ms/帧  ${done}/${total}  余约 ${(left * el / made / 60).toFixed(1)}min`); } catch (e) { log(`出错 ${q.id} +${q.a}: ${e.message.slice(0, 200)}`); done = Math.max(d0, 0); if (++q.tries < 3) Q.push(q); await h.b.close().catch(() => { }); h = await boot(); } }
  await h.b.close().catch(() => { });
}
await Promise.all(Array.from({ length: jobs }, (_, k) => worker(k, k ? null : first)));
const all = fs.readdirSync(seg).filter(f => /^\d+\.mkv$/.test(f)).sort(); fs.writeFileSync(path.join(out, 'list.txt'), all.map(f => `file 'seg/${f}'`).join('\n') + '\n'); log(`完成：${all.length} 段`);
