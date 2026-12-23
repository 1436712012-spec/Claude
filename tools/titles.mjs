// 字幕层：逐帧导出文字（盖上去）与光（加上去）两层透明 PNG，空白帧共用一张空图。改文案后重跑这一步即可，不必重渲画面。
// node tools/titles.mjs [jobs=2] [only=03b,14]  →  out/final/text/%05d.png、out/final/glow/%05d.png；新片：PAGE=war OUT=out/war
import fs from 'fs'; import path from 'path'; import { launch, root } from './browser.mjs';
const A = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), jobs = +(A.jobs || 2), only = A.only && A.only.split(','), dir = path.join(root, process.env.OUT || 'out/final'), D = { text: path.join(dir, 'text'), glow: path.join(dir, 'glow') };
Object.values(D).forEach(d => fs.mkdirSync(d, { recursive: true })); const name = n => String(n).padStart(5, '0') + '.png', t0 = Date.now(); let list = null, next = 0, inked = 0;
const blank = async p => { const f = path.join(dir, 'blank.png'); fs.writeFileSync(f, Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = G.W; c.height = G.H; return c.toDataURL('image/png').slice(22); }), 'base64')); return f; };
const put = (k, n, b64, empty) => { const f = path.join(D[k], name(n)); fs.rmSync(f, { force: true }); b64 ? fs.writeFileSync(f, Buffer.from(b64, 'base64')) : fs.linkSync(empty, f); };
await Promise.all(Array.from({ length: jobs }, async (_, j) => {
  if (j) while (!list) await new Promise(r => setTimeout(r, 50));
  const { b, p } = await launch(1920, 804, '1'); if (!list) { const e = await blank(p); fs.writeFileSync(path.join(dir, 'label.png'), Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1920; c.height = 138; g.font = '600 25px SongL'; g.letterSpacing = '6px'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(244,239,226,.62)'; g.fillText('玩家自制概念 CG · 非实机画面', 963, 66); return c.toDataURL('image/png').slice(22); }), 'base64')); const S = await p.evaluate(() => SHOTS.map(s => [s.id, s.start, s.len])); list = S.filter(s => !only || only.some(o => s[0].startsWith(o))).flatMap(([id, st, len]) => Array.from({ length: Math.ceil(len / 20) }, (_, k) => [id, st, k * 20, Math.min(len, k * 20 + 20)])); list.empty = e; }
  while (next < list.length) { const [id, st, a, z] = list[next++], r = await p.evaluate(([id, a, z]) => Array.from({ length: z - a }, (_, k) => caption(id, a + k)), [id, a, z]); r.forEach((c, k) => { put('text', st + a + k, c.text, list.empty); put('glow', st + a + k, c.glow, list.empty); inked += c.text || c.glow ? 1 : 0; }); }
  await b.close();
}));
console.log(`字幕层完成：${inked} 帧有内容，用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);
