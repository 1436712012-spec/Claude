/** How trustworthy is each signal? Compares features with ground truth. */
import { load } from '../unit/_load.mjs';
import fs from 'node:fs'; import path from 'node:path'; import { ROOT } from '../../tools/serve.mjs';
const { features } = await load('src/vision/handmath.ts');
const files = process.argv.slice(2);
const stat = (a) => { a = [...a].sort((x, y) => x - y); const q = (p) => a[Math.floor(p * (a.length - 1))]; return a.length ? `n=${a.length} p5=${q(.05).toFixed(3)} p50=${q(.5).toFixed(3)} p95=${q(.95).toFixed(3)}` : 'n=0'; };
function solve(X, y, lam = 1e-6) { const n = X[0].length, A = Array.from({ length: n }, () => Array(n + 1).fill(0)); X.forEach((r, k) => { for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += r[i] * r[j]; A[i][n] += r[i] * y[k]; } }); for (let i = 0; i < n; i++) A[i][i] += lam; for (let i = 0; i < n; i++) { let p = i; for (let j = i; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;[A[i], A[p]] = [A[p], A[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let c = i; c <= n; c++) A[j][c] -= f * A[i][c]; } } return A.map((r, i) => r[n] / r[i]); }
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(f)); console.log('\n==', d.style.name, d.frames.length, 'frames');
  const R = [], L = [];
  for (const fr of d.frames) { for (const h of fr.hands) { const x = features(h, 640 / 480); (h.side === 'Right' ? R : L).push({ x, tr: fr.truth, score: h.score }); } }
  console.log('right seen', R.length, 'left seen', L.length);
  const gun = R.filter((r) => r.tr.gestureR === 'gun');
  ['thumb', 'index', 'middle', 'ring', 'pinky'].forEach((n, i) => console.log(' gun ext', n.padEnd(7), stat(gun.map((r) => r.x.ext[i]))));
  console.log(' thumb cocked ', stat(gun.filter((r) => r.tr.thumb > .97).map((r) => r.x.thumb))); console.log(' thumb pressed', stat(gun.filter((r) => r.tr.thumb < .1).map((r) => r.x.thumb)));
  console.log(' depth est m  ', stat(gun.map((r) => 1.207 / r.x.scale)), 'true', d.style.dist);
  for (const g of ['palm', 'fist']) { const s = L.filter((r) => r.tr.gestureL === g); console.log(' left', g, 'mean4', stat(s.map((r) => (r.x.ext[1] + r.x.ext[2] + r.x.ext[3] + r.x.ext[4]) / 4)), 'facing', stat(s.map((r) => r.x.facing))); }
  const on = gun.filter((r) => r.tr.onTarget && r.tr.thumb > .9);
  const sets = { 'knuckle only': (x) => [1, x.knuckle[0], x.knuckle[1]], 'tip only': (x) => [1, x.tip[0], x.tip[1]], 'knuckle+slope': (x) => [1, x.knuckle[0], x.knuckle[1], x.slope[0], x.slope[1]], 'knuckle+tip': (x) => [1, x.knuckle[0], x.knuckle[1], x.tip[0], x.tip[1]] };
  for (const [n, fn] of Object.entries(sets)) { const X = on.map((r) => fn(r.x)); const e = [0, 1].map((k) => { const y = on.map((r) => r.tr.aim[k]); const b = solve(X, y); return X.map((r, i) => r.reduce((s, v, j) => s + v * b[j], 0) - y[i]); }); console.log(' aim fit', n.padEnd(14), 'err(%screen)', stat(e[0].map((v, i) => 100 * Math.hypot(v, e[1][i] * .5625)))); }
}
