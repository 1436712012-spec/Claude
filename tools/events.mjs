// 把画面里的关键时刻导给音效：弹幕、灯海点亮、爆炸、舰队掠过。node tools/events.mjs → audio/events.json
import fs from 'fs'; import path from 'path'; import { launch, root } from './browser.mjs';
const { b, p } = await launch(320, 134, '1');
const e = await p.evaluate(() => {
  const at = id => SHOTS.find(s => s.id.startsWith(id)).start / FPS, r3 = x => Math.round(x * 1000) / 1000, o = { shots: SHOTS.map(s => [s.id, s.start, s.len]) };
  // 弹幕：出现时刻、行、化灯时刻与横向位置
  o.dm = DM.map(e => ({ t: r3(at('14') + 3.05 + e.t), fire: r3(at('14') + 3.05 + e.t + e.die), x: r3((1930 + e.sx - e.v * e.die) / 960 - 1), k: e.k, r: e.r })).filter(d => d.t < at('15') - .1);
  // 灯海：每一艘亮起的时刻、声像、远近
  { const v = fnOf(shotOf('14'))(5.2); o.wave = FLEET.filter(f => !ANS.includes(f)).map(f => { const [x, , w] = project(v, [f.x, f.y + LAMP_Y, f.z]); return { t: r3(at('14') + 3.33 + 2.5 * Math.pow(f.on, .55)), x: r3(x / 960 - 1), d: Math.round(w), k: f.k }; }).filter(q => Math.abs(q.x) < 1.1 && q.d > 0).sort((a, c) => a.t - c.t); }
  o.reply = ANS.map((f, i) => { const [x] = project(fnOf(shotOf('14'))(1.6), [f.x, f.y + LAMP_Y, f.z]); return { t: r3(at('14') + ANT[i]), x: r3(x / 960 - 1), k: f.k }; });
  { const R = rng(5), a = []; for (let i = 0; i < 16; i++) { const t = -.3 + R() * 1.9, x = (R() - .3) * 300; R(); const z = -90 - R() * 220, r = 7 + R() * 9; a.push({ t: r3(at('08') + t), x: r3(x / 300), r: r3(r) }); } o.boom08 = a.filter(q => q.t > at('08') - .05); }
  { const R = rng(12), a = []; for (let i = 0; i < 26; i++) { const x = (R() * 2 - 1) * (40 + i * 15), y = 52 + R() * 70, z = 330 + i * 46 + R() * 30; R(); R(); R(); if (Math.abs(x) < 16 && y < 70) continue; a.push({ t: r3(at('19') + z / 640), x: r3(-x / 160), d: Math.round(Math.hypot(x, y - 30)) }); } a.push({ t: r3(at('19') + 420 / 640), x: 0, d: 30 }); o.fly19 = a.sort((p, q) => p.t - q.t); }
  { const E = rng(91), a = [[-520, .15, 92], [640, .75, 110], [-180, 1.35, 120], [420, 1.95, 96], [-760, 2.35, 130], [120, 2.8, 105]].map(([x, t, r]) => ({ t: r3(at('20') + t), x: r3(x / 900), r })); for (let i = 0; i < 46; i++) { E(); const t = -.4 + E() * 3.6, x = E() * 2 - 1; E(); const r = 34 + E() * 46; a.push({ t: r3(at('20') + t), x: r3(x), r: Math.round(r * .4) }); } o.boom20 = a.filter(q => q.t > at('20')); o.near20 = [[-250, .05], [205, .30], [-128, .85], [330, 1.15], [-360, 1.60], [118, 1.95], [-215, 2.45]].map(([x, t]) => ({ t: r3(at('20') + t + .375), x: r3(x / 300) })); }
  return o;
});
fs.writeFileSync(path.join(root, 'audio/events.json'), JSON.stringify(e)); console.log(Object.entries(e).map(([k, v]) => k + ':' + v.length).join(' '), e.reply, e.fly19.slice(0, 3)); await b.close();
