// Everything the sound department needs to know, as JSON: eras, cues, footfalls. Honours FILM_ORDER like the renderer does.
process.env.FILM_SCALE = '.5'; const F = require('../src/film'), U = require('../src/core/util');
const eras = F.eras.map(e => ({ id: e.id, t0: e.t0, t1: e.t1, dur: e.dur, ground: e.ground || 'stone', dog: !!e.dogAct, amb: e.amb || null })), cues = [], steps = [], paws = [];
for (const e of F.eras) for (const [t, name, ...a] of e.cues || []) cues.push({ t: +(e.t0 + t).toFixed(4), name, era: e.id, a });
for (let p = Math.ceil(F.phi(0)), P1 = F.phi(F.TOTAL - .01); p < P1; p++) { const t = F.tOf(p), e = F.eras.find(q => t >= q.t0 && t < q.t1); if (!e) continue; const pose = F.walkerPose(t).pose; if ((e.mute || []).some(([a, b]) => t - e.t0 >= a && t - e.t0 < b)) continue; steps.push({ t: +t.toFixed(4), v: Math.round((F.walkX(t + .05) - F.walkX(t - .05)) * 10), side: ((p % 2) + 2) % 2, era: e.id, ground: e.ground || 'stone', air: (pose.jump || 0) > 6 }); if (e.dogAct) for (const d of [.0, .12, .25, .37]) paws.push({ t: +(t + d).toFixed(4), era: e.id, ground: e.ground || 'stone' }); }
console.log(JSON.stringify({ total: F.TOTAL, eras, cues, steps, paws }));
