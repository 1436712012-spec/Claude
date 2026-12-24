/**
 * node test/e2e/evening.mjs [skill]
 * One whole evening in the real page, from the title to the morning and back, by a stand-in player with two bare hands:
 * six lessons, five watches with their guardians, four window flowers, the lamp going out in the middle of a fight, the
 * four shadows of the last watch, the window pushed open with both palms, the star chart saved. The player's head is never
 * still, so aiming has to follow the parallax all the way. One frame in every eight seconds is really drawn, everything else runs in full.
 */
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { bundle, ROOT } from '../../tools/serve.mjs'; import { open } from './page.mjs';
const skill = process.argv[2] ?? 'good', T0 = Date.now(), say = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1).padStart(5) + 's', ...a), g = await open({ w: 480, h: 270 }), { p, step } = g;
const bot = await bundle(undefined, { entryPoints: undefined, stdin: { contents: `export { Bot, SKILLS } from './test/play/bot';`, resolveDir: ROOT, loader: 'ts' }, format: 'iife', globalName: 'Kit', sourcemap: false }); await p.addScriptTag({ content: Buffer.from(bot).toString() });

/** two hands: one plays, and in menus points at what `ANSWERS` says and pulls the trigger */
await p.evaluate((skill) => {
  const n = window.__night, w = n.w, H = n.hands, T = n.tracker, bot = new window.Kit.Bot(window.Kit.SKILLS[skill]), heard = (window.D = { stages: [], lessons: [], cards: [], bosses: [], relit: 0, windows: 0, lit: 0, homes: 0, seen: 0, calls: [], bored: false }); let hover = 0, time = 0;
  const ANSWERS = { perks: '[data-shoot]', out: '[data-shoot=relight]', pause: '[data-shoot=go]' }, words = () => document.querySelector('#tutor.on .say .brush')?.textContent ?? '';
  T.load = async () => {}; T.openCamera = async () => { heard.calls.push('open'); T.running = true; }; T.closeCamera = () => { if (T.running) heard.calls.push('close'); T.running = false; };
  w.on((h) => { if (h.type === 'boss' && w.boss) heard.bosses.push(w.stage); if (h.type === 'window') heard.windows++; if (h.type === 'lit') heard.lit++; if (h.type === 'home') heard.homes++; });
  H.update = (real) => {
    const c = H.control, q = bot.update(real, w), id = Object.keys(ANSWERS).find((k) => document.querySelector(`#${k}.on:not(.over)`)), head = words(); time += real; H.away = 0; H.eye = [0.16 * Math.sin(time * 0.5), 0.12 * Math.sin(time * 0.37)]; heard.seen = Math.max(heard.seen, Math.abs(w.eye.x)); /* nobody holds the head still */ Object.assign(c, q, { shots: [...q.shots], aimSeen: true, lampSeen: true, blade: false });
    if (heard.stages.at(-1) !== w.stage && n.playing) heard.stages.push(w.stage); if (head && heard.lessons.at(-1) !== head) heard.lessons.push(head);
    if (id) { const b = document.querySelector(`#${id} ${ANSWERS[id]}`), r = b.getBoundingClientRect(); c.aim = n.view.box.toPlane(r.left + r.width / 2, r.top + r.height / 2); c.shots = []; c.held = c.fist = c.push = false; hover += real; if (hover > 0.6) { c.shots = [[...c.aim]]; hover = -2; if (id === 'perks') heard.cards.push(b.dataset.shoot); if (id === 'out') heard.relit++; } return; } hover = 0;
    if (w.guide) c.lamp = [w.guide.x, w.guide.y]; if (head === '收光，放光') c.fist = time % 1.6 < 1; if (head === '剪水') { c.blade = true; c.aim = [6.5 * Math.sin(time * 5), w.crane.y + 1.2 * Math.sin(time * 1.3)]; c.shots = []; } if (head === '推窗') c.push = time % 2 > 1;
  };
}, skill);
const D = () => p.evaluate(() => { const n = window.__night, w = n.w; return { ...window.D, open: [...document.querySelectorAll('#ui > section.on')].map((s) => s.id).join(), stage: w.stage, stars: w.stars.length, score: w.score, lives: w.lives, perks: w.perks.size, stats: { ...w.stats }, best: localStorage.getItem('poye.best') }; });
/** let it run until `code` holds */
const until = async (code, most, what) => { const t = await step(most, `if (Math.round(t * 30) % 240 === 0) n.frame(1 / 60, true); if (${code}) return 'stop';`); const d = await D(); assert.ok(t < most, `${what}: still waiting after ${most} s of the game, ${JSON.stringify(d)}`); return [t, d]; };

await until(`document.querySelector('#title.on')`, 20, 'the title'); await p.click('[data-shoot=mouse]'); await p.evaluate(() => { const n = window.__night; n.tracker.running = true; n.wanted = true; n.pad = n.hands; });
let [t, d] = await until('n.playing', 150, 'the lessons'); say(`school is over after ${t.toFixed(0)} s:`, d.lessons.join(' · ')); assert.deepEqual(d.lessons, ['掌灯', '弹指', '攒光', '收光，放光', '剪水', '推窗']);
let whole = 0; for (let s = 0; s < 5; s++) {
  if (s === 2) { // the lamp goes out in front of the third guardian, and is lit again by hand
    [t] = await until('w.boss && w.stage === 2', 240, 'the third guardian'); whole += t; await step(3); await p.evaluate(() => { const w = window.__night.w; w.crane.inv = 0; w.lives = 1; w.hurt([w.crane.x, w.crane.y]); }); [t] = await until('window.D.relit > 0 && !w.over', 20, 'relighting the lamp'); whole += t; assert.ok(await p.evaluate(() => !!window.__night.w.boss && window.__night.w.lives > 1), 'the guardian has waited');
  }
  [t, d] = await until(s < 4 ? `w.stage === ${s + 1} && n.playing` : `document.querySelector('#dawn.on')`, 420, 'watch ' + (s + 1)); whole += t; say(`watch ${s + 1} is over, ${whole.toFixed(0)} s of the evening: score ${d.score}, holes ${d.stars}, lamps ${d.lives}, cards ${d.cards.join()}`);
}
await step(1); d = await D(); assert.deepEqual(d.stages, [0, 1, 2, 3, 4], 'every watch once, in order'); assert.deepEqual(d.bosses, [0, 1, 2, 3], 'four guardians'); assert.equal(d.cards.length, 4); assert.ok(d.relit >= 1); assert.ok(d.windows >= 1, 'a window was pushed open'); assert.equal(d.lit, 4, 'four shadows full of light'); assert.equal(d.homes, 4, 'four guardians went home'); assert.ok(d.seen > 0.6, `the stage moved with the head, ${d.seen.toFixed(2)}`); assert.ok(d.stars > 200, 'the night is full of holes'); assert.equal(Number(d.best), d.score); assert.equal(d.open, 'dawn');
const point = (sel) => p.evaluate((sel) => { const n = window.__night, r = document.querySelector(sel).getBoundingClientRect(), at = n.view.box.toPlane(r.left + r.width / 2, r.top + r.height / 2), old = n.hands.update; let k = 0; n.hands.update = (real) => { old(real); const c = n.hands.control; c.aim = at; c.shots = []; c.held = false; if (++k === 20) { c.shots = [[...at]]; n.hands.update = old; } }; }, sel);
const file = p.waitForEvent('download', { timeout: 15000 }); await point('#dawn [data-shoot=save]'); await step(1.2); const got = await file, png = fs.readFileSync(await got.path()); say('saved', got.suggestedFilename(), (png.length / 1024).toFixed(0), 'KB'); assert.equal(got.suggestedFilename(), `弹指破夜-${d.stars}星.png`); assert.equal(png.toString('latin1', 1, 4), 'PNG'); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1600, 900]);
await point('#dawn [data-shoot=home]'); await until(`document.querySelector('#title.on')`, 25, 'the way back to the title'); assert.equal(await p.evaluate(() => window.__night.pad.kind), 'hands'); d = await D(); assert.deepEqual(d.calls, [], 'the camera was neither closed nor asked for again'); assert.equal(await p.locator('#title .way').count(), 0, 'a night that is over is not offered again');
assert.deepEqual(g.outside, []); assert.deepEqual(g.problems, []); await g.close(); say('ok');
