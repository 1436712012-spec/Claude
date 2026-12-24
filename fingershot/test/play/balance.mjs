/** plays whole watches without drawing anything: node test/play/balance.mjs [skill…]   how long, how deadly, does it end? */
import { bundle, ROOT } from '../../tools/serve.mjs'; import fs from 'node:fs'; import path from 'node:path';
const src = `export { World, DIFFICULTIES } from './src/game/world'; export { PROGRAMME, STAGES } from './src/game/stages'; export { Bot, SKILLS } from './test/play/bot';`;
const js = await bundle(undefined, { entryPoints: undefined, stdin: { contents: src, resolveDir: ROOT, loader: 'ts' }, format: 'esm', platform: 'node', sourcemap: false });
const f = path.join(ROOT, 'test/.cache/balance.mjs'); fs.writeFileSync(f, js); const { World, PROGRAMME, STAGES, Bot, SKILLS, DIFFICULTIES } = await import(f);
const skills = process.argv.slice(2).filter((a) => SKILLS[a]); const level = Number(process.env.LEVEL ?? 1);
for (const name of skills.length ? skills : ['still', 'novice', 'average', 'good']) for (let s = Number(process.env.FROM ?? 0); s < 5; s++) {
  const w = new World(); w.reset(DIFFICULTIES[level]); w.reseed(s + 3); w.stage = s; w.lives = w.maxLives = 999; const log = {}; w.on((h) => { log[h.type] = (log[h.type] ?? 0) + 1; if (h.type === 'boss') log.bossAt = w.stats.seconds; }); w.run(PROGRAMME[s](w)); const b = new Bot(SKILLS[name]); let t = 0, most = 0, foes = 0; const dt = 1 / 60;
  while (!w.idle && t < 420) { w.step(dt, b.update(dt, w)); t += dt; most = Math.max(most, w.bullets.list.length); foes = Math.max(foes, w.foes.length); }
  const S = w.stats; console.log(`${name.padEnd(8)}${STAGES[s].watch}${STAGES[s].name}  ${t.toFixed(0).padStart(4)}s (boss at ${(log.bossAt ?? 0).toFixed(0)}s)  hurt ${String(S.hurts).padStart(2)}  kills ${S.kills}  shots ${S.shots} hit ${(100 * S.hits / Math.max(1, S.shots)).toFixed(0)}%  graze ${S.grazes}  popped ${S.popped}  bursts ${S.bursts} windows ${S.windows}  max bullets ${most} foes ${foes}  ${w.idle ? '' : 'NOT FINISHED'}`);
}
