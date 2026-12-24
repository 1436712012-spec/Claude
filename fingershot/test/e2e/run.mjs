/**
 * node test/e2e/run.mjs [part of a name …]
 * Everything that needs a browser. Two at a time: with software rendering a third one would starve the others, and the
 * ones that measure hand recognition (`alone`) get the machine to themselves.
 */
import { spawn } from 'node:child_process'; import path from 'node:path'; import { ROOT } from '../../tools/serve.mjs';
const only = process.argv.slice(2), T0 = Date.now(), all = [
  { name: 'menus, first half', cmd: ['menus.mjs', 'a card', 'a pause', 'pause, settings', 'lamp', 'empty room', 'finger', 'every setting'] },
  { name: 'menus, second half', cmd: ['menus.mjs', 'unplugged', 'hidden tab', 'glance', 'back at the title', 'nobody', 'lowering', 'waiting'] },
  { name: 'menus, a night in parts', cmd: ['menus.mjs', 'half way', 'plain name'] },
  { name: 'evening, a good player', cmd: ['evening.mjs', 'good'] }, { name: 'evening, an average player', cmd: ['evening.mjs', 'average'] },
  { name: 'sound', cmd: ['sound.mjs'] }, { name: 'camera', cmd: ['camera.mjs'] },
  { name: 'vision and privacy', cmd: ['vision.mjs', 'CPU', '12'], alone: true },
  { name: 'built file', cmd: ['built.mjs', 'file'], built: true }, { name: 'built web page', cmd: ['built.mjs', 'web'], built: true },
].filter((t) => !only.length || only.some((o) => t.name.includes(o)));
const node = (args) => new Promise((ok) => { const p = spawn(process.execPath, args, { cwd: ROOT }), out = []; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => out.push(d)); p.on('close', (code) => ok([code, Buffer.concat(out).toString()])); });
const run = async (t) => { const t0 = Date.now(), [code, out] = await node([path.join('test/e2e', t.cmd[0]), ...t.cmd.slice(1)]); t.ok = code === 0; console.log(`${t.ok ? 'ok  ' : 'FAIL'} ${t.name} (${((Date.now() - t0) / 1000).toFixed(0)} s)`); if (!t.ok) console.log(out.trimEnd().split('\n').slice(-25).map((l) => '     ' + l).join('\n')); };
if (all.some((t) => t.built)) { const [code, out] = await node(['tools/build.mjs']); if (code) { console.log(out); process.exit(1); } }
const crowd = all.filter((t) => !t.alone); await Promise.all([0, 1].map(async () => { while (crowd.length) await run(crowd.shift()); })); for (const t of all.filter((t) => t.alone)) await run(t);
const bad = all.filter((t) => !t.ok).length; console.log(`${all.length - bad} of ${all.length} ok, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
