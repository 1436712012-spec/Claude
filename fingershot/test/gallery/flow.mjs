/** walks through the evening with the mouse and photographs every screen: node test/gallery/flow.mjs [title lesson play …] */
import { open } from '../e2e/page.mjs';
const want = process.argv.slice(2), g = await open({ w: 1280, h: 720 }); const on = (n) => !want.length || want.includes(n); const t0 = Date.now(), log = (s) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', s);
await g.step(5); if (on('title')) { await g.shot('f-title'); log('title'); }
await g.p.evaluate(() => document.querySelector('[data-shoot=mouse]').click()); await g.step(2.5); if (on('lesson')) { await g.shot('f-lesson'); log('lesson'); }
await g.p.evaluate(() => document.querySelector('#tutor .skip').click()); await g.step(2.0); log(await g.p.evaluate(() => [...document.querySelectorAll('#ui > section.on')].map((s) => s.id).join()));
if (on('card')) { await g.shot('f-card'); log('card'); }
await g.step(14); if (on('play')) { await g.shot('f-play'); log('play'); }
log('problems: ' + g.problems.length); await g.close();
