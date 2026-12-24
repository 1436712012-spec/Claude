/** photographs every panel without playing up to it: node test/gallery/screens.mjs [names…] */
import { open } from '../e2e/page.mjs';
const want = process.argv.slice(2), on = (n) => !want.length || want.includes(n), g = await open({ w: 1280, h: 720 }); await g.p.addStyleTag({ content: '*{transition:none!important}' });
const ev = (f, a) => g.p.evaluate(f, a); await g.step(5.2); if (on('title')) await g.shot('s-title');
if (on('settings')) { await ev(() => document.querySelector('[data-shoot=settings]').click()); await g.step(0.3); await g.shot('s-settings'); await ev(() => document.querySelector('[data-shoot=close]').click()); await g.step(0.3); }
await ev(() => { localStorage.setItem('poye.learned', '["mouse","hands"]'); document.querySelector('[data-shoot=mouse]').click(); }); await g.step(1.2);
if (on('perks')) { await g.step(2); await ev(() => { const n = window.__night; n.w.script.stop(); n.w.idle = true; n.w.foes.length = 0; }); await g.step(2.2); await g.shot('s-perks'); await ev(() => document.querySelector('.bless').click()); await g.step(2.4); }
if (on('pause')) { await ev(() => { void window.__night.rest('key'); }); await g.step(0.3); await g.shot('s-pause'); await ev(() => document.querySelector('[data-shoot=go]').click()); await g.step(0.3); }
if (on('out')) { await ev(() => { const w = window.__night.w; w.lives = 1; w.crane.inv = 0; w.hurt([w.crane.x, w.crane.y, 0]); }); await g.step(2.4); await g.shot('s-out'); }
if (on('trouble')) { await ev(() => { window.__ui.only(); void window.__ui.trouble('denied'); }); await g.shot('s-trouble'); }
if (on('dawn')) { await ev(async () => { const n = window.__night, w = n.w; w.stars.length = 0; for (let i = 0; i < 1100; i++) w.stars.push({ x: (Math.random() - .5) * 14, y: Math.random() * 6 - 1.8, size: Math.random() < .12 ? 1.3 + Math.random() : .6 + Math.random() * .4, stage: Math.floor(i / 220) }); Object.assign(w.stats, { shots: 1300, hits: 1010, kills: 312, grazes: 188, maxChain: 74, hurts: 3 }); w.score = 184320; window.__ui.only(); void n.dawn().catch(() => {}); }); await g.step(3.5); await g.p.waitForTimeout(2500); await g.shot('s-dawn'); }
console.log('problems', g.problems.length); await g.close();
