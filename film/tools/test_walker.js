// Contact sheet of the lead: evolution line-up, a walk cycle and expressions.
const fs = require('fs'), G = require('../src/core/gfx'), R = require('../src/core/rig'), A = require('../src/core/actor');
const s = G.surface(), c = s.ctx; G.tile(c, G.paper('t', '#efe4cc'));
const ape = A.look({}), hum = A.look({ furry: false, skin: '#e8b48f', hair: '#3a2419' });
const line = [['archi', ape, { quad: 1, lean: 72, reach: 8, bob: 3, lift: 10, bias: -8, tailUp: 1.1, tailCurl: .16 }, 110, { yaw: 55, pitch: 8 }], ['monkey', ape, { quad: 1, lean: 70, reach: 10, bias: -10, bob: 5 }, 170, { yaw: 55 }], ['ape', ape, { quad: 1, lean: 52, hunch: 12, reach: 26, bias: -8 }, 190, { yaw: 55 }], ['lucy', ape, { lean: 14, hunch: 22 }, 215, {}], ['erectus', hum, { lean: 7, hunch: 10 }, 270, {}], ['sapiens', hum, {}, 285, {}]];
line.forEach(([b, st, g, v, hd], i) => { const p = R.solve(1.62, R.BODY[b], R.pace(v), g, { head: hd }); A.drawActor(c, p, A.getEx('neutral'), st, {}, { x: 170 + i * 310, y: 520, k: .92 }); });
c.strokeStyle = '#a98'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 522); c.lineTo(1920, 522); c.moveTo(0, 1042); c.lineTo(1920, 1042); c.stroke();
const ex = ['shock', 'joy', 'angry', 'sad', 'smug', 'love', 'dizzy', 'think'];
ex.forEach((e, i) => { const h = i % 2 === 0; A.drawActor(c, R.solve(3 + i * .125, h ? R.BODY.ape : R.BODY.sapiens, R.pace(h ? 200 : 285), h ? { lean: 16, hunch: 20 } : {}, { head: { yaw: 10 + i * 8 }, hands: i === 0 ? { R: { p: [70, -60], pose: 'open' }, L: { p: [90, -20], pose: 'open' } } : i === 3 ? { R: { p: [40, -20], from: 'head', pose: 'point', a: -40 } } : {} }), A.getEx(e), h ? ape : hum, {}, { x: 120 + i * 238, y: 1040, k: .92 }); });
const D = require('../src/core/dog');
[['neutral', {}], ['happy', { tgOut: 1, op: .5 }], ['shock', {}], ['angry', {}]].forEach(([e, o], i) => D.drawDog(c, D.solveDog(1.3 + i * .11, i === 3 ? D.WOLF : D.DOG, R.pace(200, 4), { head: { yaw: 58 - i * 14 }, jump: i === 2 ? 30 : 0 }), { ...A.EX[e], ...o }, D.dogLook(i === 3 ? { fur: '#6d6a66', furD: '#45423f', cream: '#cfc8bb' } : {}), {}, { x: 300 + i * 420, y: 220, k: 1 }));
fs.writeFileSync(process.argv[2] || 'out/walker.jpg', s.cv.toBuffer('image/jpeg', 88));
