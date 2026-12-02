import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../src/lang/parser.js';
import { perform } from '../src/lang/interpreter.js';
import { EXAMPLES } from '../src/lang/examples.js';
import { layoutSigil, RADII } from '../src/sigil/layout.js';
import { layoutMandala } from '../src/stage/mandala.js';
import { schedule, eventAt } from '../src/stage/schedule.js';
import { cistercianGlyph } from '../src/sigil/glyphs.js';
import { sigilToSVG } from '../src/sigil/svg.js';
import { THEMES } from '../src/stage/themes.js';

const NUMBER_RE = /^-?\d+(\.\d+)?$/;

test('every sigil lays out with finite geometry inside the circle', () => {
  for (const ex of EXAMPLES) {
    const p = parse(ex.code);
    for (const sg of p.sigils) {
      const g = layoutSigil(sg, p);
      assert.equal(g.nodes.length, sg.nodes.length);
      for (const n of g.nodes) {
        assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), `${ex.id}/${sg.name} node ${n.idx}`);
        assert.ok(Math.hypot(n.x, n.y) + n.g <= RADII.leaf + 60, `${ex.id}/${sg.name} node outside leaf ring`);
        if (n.edge) for (const pt of n.edge.pts) assert.ok(Number.isFinite(pt[0]) && Number.isFinite(pt[1]));
      }
      for (const layer of Object.values(g.layers)) {
        for (const item of layer) {
          assert.ok(!/NaN|Infinity|undefined/.test(item.d), `${ex.id}/${sg.name} bad path`);
        }
      }
    }
  }
});

test('nodes on the same ring do not collide', () => {
  for (const ex of EXAMPLES) {
    const p = parse(ex.code);
    for (const sg of p.sigils) {
      const g = layoutSigil(sg, p);
      for (let i = 0; i < g.nodes.length; i++) {
        for (let j = i + 1; j < g.nodes.length; j++) {
          const a = g.nodes[i], b = g.nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          assert.ok(d >= (a.g + b.g) * 0.98, `${ex.id}/${sg.name}: ${a.label} vs ${b.label} overlap (${d.toFixed(1)} < ${(a.g + b.g).toFixed(1)})`);
        }
      }
    }
  }
});

test('data-flow channels start at the right seal', () => {
  const p = parse('spell f(a, b) = a + b * a\ncast f(1, 2)');
  const g = layoutSigil(p.sigils[0], p);
  const vars = g.nodes.filter((n) => n.type === 'Var');
  assert.deepEqual(vars.map((v) => v.flow.from), [0, 1, 0]);
  for (const v of vars) {
    const seal = g.seals[v.flow.from];
    const start = v.flow.pts[0];
    assert.ok(Math.hypot(start[0] - seal.x, start[1] - seal.y) <= seal.r + 1);
  }
});

test('Cistercian numerals: one stem plus the right number of strokes', () => {
  assert.equal(cistercianGlyph(0).segs.length, 1);
  assert.equal(cistercianGlyph(1).segs.length, 2);
  assert.equal(cistercianGlyph(9).segs.length, 4);
  assert.equal(cistercianGlyph(1993).segs.length, 1 + 3 + 3 + 1 + 1); // 1000s:1, 900s:3, 90s:3, 3:1
});

function mandalaFor(code) {
  const p = parse(code);
  const r = perform(p);
  return { p, r, m: layoutMandala(r.frames) };
}

test('mandala circles never overlap (sector layout invariant)', () => {
  const cases = [
    ...EXAMPLES.map((e) => e.code),
    'spell fib(n) = if n < 2 then n else fib(n - 1) + fib(n - 2)\ncast fib(12)',
    'spell h(n) = if n == 0 then 0 else h(n - 1) + 1 + h(n - 1)\ncast h(8)',
    'spell f(n) = if n == 0 then 0 else 1 + f(n - 1)\ncast f(200)',
    'spell t(n) = if n == 0 then 0 else t(n - 1) + t(n - 1) + t(n - 1)\ncast t(5)',
  ];
  for (const code of cases) {
    const { m } = mandalaFor(code);
    const nodes = m.nodes;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        assert.ok(d > a.r + b.r, `overlap between frame ${i} and ${j} in:\n${code}`);
      }
    }
  }
});

test('chains curl into a spiral instead of a straight line', () => {
  const { m } = mandalaFor('spell f(n) = if n == 0 then 0 else 1 + f(n - 1)\ncast f(30)');
  const thetas = m.nodes.slice(1).map((n) => n.theta);
  assert.ok(thetas[thetas.length - 1] - thetas[0] > Math.PI, 'spiral should wind at least half a turn');
});

test('schedule assigns monotone times and finds events by time', () => {
  const p = parse(EXAMPLES[0].code);
  const r = perform(p);
  const s = schedule(r, p);
  for (let i = 1; i < s.times.length; i++) assert.ok(s.times[i] > s.times[i - 1]);
  assert.equal(eventAt(s, 0), 0);
  assert.equal(eventAt(s, s.times[10] + 1e-6), 10);
  assert.equal(eventAt(s, 1e9), r.events.length - 1);
  for (const f of s.frames) assert.ok(f.callT <= f.returnT);
});

test('SVG export is a complete document', () => {
  const p = parse(EXAMPLES[0].code);
  const svg = sigilToSVG(layoutSigil(p.sigils[0], p), THEMES.night);
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
  assert.ok(!svg.includes('NaN'));
  assert.ok(NUMBER_RE.test('12'));
});
