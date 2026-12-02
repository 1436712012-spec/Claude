const Ink = require('./load')(['util.js', 'genome.js', 'strokes.js']);
const S = Ink.strokes, Gm = Ink.genome;
const cases = {
  'fast line': S.line(400, 400, 220, 180),
  'slow line': S.line(400, 400, 220, 2200),
  'fast wave': S.wave(400, 400, 210, 22, 1.6, 360),
  'tight wave': S.wave(400, 400, 160, 22, 2.5, 500),
  'zigzag4': S.zigzag(400, 400, 190, 34, 4, 620),
  'zigzag2': S.zigzag(400, 400, 160, 40, 2, 500),
  'loop rest': S.loop(400, 400, 52, 1500, 420),
  'loop fast': S.loop(400, 400, 52, 400, 0),
  'comma': S.comma(400, 400, 70, 260, 760),
  'spiral': S.spiral(400, 400, 70, 2.2, 1100),
  'sCurve': S.sCurve(400, 400, 230, 1700),
  'big slow wave': S.wave(400, 400, 420, 40, 1.2, 1600),
};
const f = (v) => v.toFixed(2).padStart(5);
console.log('case'.padEnd(14), 'R     swift agile fang  shell sense size  diet  | corners pools closed elong curv  meanW');
for (const [k, raw] of Object.entries(cases)) {
  const g = Gm.fromStroke(raw);
  if (!g) { console.log(k, 'null'); continue; }
  const t = g.tr;
  console.log(k.padEnd(14), f(g.R), f(t.swift), f(t.agile), f(t.fang), f(t.shell), f(t.sense), f(t.size), f(t.diet), '|',
    String(t.corners).padStart(4), String(t.pools.length).padStart(5), f(t.closed), f(t.elong), f(t.curv), f(t.meanW),
    Gm.nameFor(t, 0, 7));
}
// mutation drift check
let g = Gm.fromStroke(cases['fast wave']);
const g0 = g;
for (let i = 1; i <= 60; i++) {
  g = Gm.mutate(g);
  if (i % 10 === 0) console.log('gen', i, 'dist', Gm.genomeDist(g0, g).toFixed(3), 'fang', g.tr.fang.toFixed(2), 'shell', g.tr.shell.toFixed(2), 'swift', g.tr.swift.toFixed(2), 'R', g.R.toFixed(1));
}
const code = Gm.encode(g0, 2); const back = Gm.decode(code);
console.log('code len', code.length, 'roundtrip dist', Gm.genomeDist(g0, back.genome).toFixed(4), back.pigment);
