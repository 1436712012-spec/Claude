'use strict';
// He took the crescent moon for a banana. Everything we ever invented was an attempt to reach it.
const { clamp, lerp, smooth } = require('../core/util');
const V = 340, HX = 860, LEAD = 1, ERA = [ // name, seconds, when, how he tried
  ['rainforest', 3, '6000 万年前', '天上有根香蕉'], ['treetop', 2.5, '2500 万年前', '爬高点，够不着'], ['savanna', 3, '400 万年前', '站起来，够不着'], ['ice', 2.5, '4 万年前', '跳起来，够不着'], ['fields', 2.5, '1 万年前', '种一棵，等它长'],
  ['egypt', 3, '前 2560 年', '垒高点'], ['qin', 3, '前 210 年', '垒歪了，垒长了'], ['song', 3.5, '1113 年', '画一根，解解馋'], ['renaissance', 3.5, '1505 年', '插上翅膀'], ['sea', 5, '1519 年', '说不定在海那边'],
  ['steam', 3.5, '1830 年', '跑快点'], ['iron', 3.5, '1889 年', '用铁的，三百米'], ['flight', 3, '1903 年', '离地三米了！'], ['shanghai', 4, '1935 年', '歌里天天唱它'], ['war', 3, '1944 年', '抬头，只有飞机'], ['tv', 3.5, '1957 年', '先扔个球上去'],
  ['moon', 5, '1969 年', '到了。是石头。'], ['bicycles', 4, '1985 年', '算了，回家'], ['boom', 4, '1995 年', '先挣钱'], ['online', 4, '2005 年', '上网搜一搜'], ['phone', 4, '2015 年', '忘了抬头'], ['window', 3.5, '2020 年', '隔着窗，看了看'], ['machine', 4, '2026 年', '让机器画一根'], ['tonight', 8.5, '今晚', '抬头'],
];
const N = ERA.length, DUR = ERA.map(e => e[1]), T0 = []; let q = 0; for (const d of DUR) { T0.push(q); q += d; } const LEN = q, TOTAL = LEN + LEAD;
const I = Object.fromEntries(ERA.map((e, i) => [e[0], i])), MID = DUR.map((d, i) => T0[i] + d / 2);
// how far along the road he is, in seconds of steady walking: he looks up at the sky first, then goes
const road = t => (t < .7 ? 0 : t < 1.3 ? (t - .7) ** 2 / 1.2 : t - 1), pace = t => (t < .7 ? 0 : t < 1.3 ? (t - .7) / .6 : 1);
// a continuous era number: whole at the middle of each era, never a jump
const HOLD = DUR.map((d, i) => d * (i === I.moon ? .27 : .05)); // the Moon has only one hour; it keeps it longer
const eOf = s => { for (let i = 0; i < N; i++) { if (s <= MID[i] - HOLD[i]) return i === 0 ? 0 : i - 1 + (s - MID[i - 1] - HOLD[i - 1]) / (MID[i] - HOLD[i] - MID[i - 1] - HOLD[i - 1]); if (s <= MID[i] + HOLD[i]) return i; } return N - 1; };
const iOf = s => { let i = 0; while (i < N - 1 && s >= T0[i + 1]) i++; return i; };
const when = t => { const s = road(t), i = iOf(s); return { t, s, X: s * V, i, lt: s - T0[i], e: eOf(s), id: ERA[i][0] }; };
// a bump that is 1 across eras a..b and fades over w era-widths on both sides
const span = (e, a, b, w = .4) => smooth(a - w, a, e) * (1 - smooth(b, b + w, e));
module.exports = { V, HX, LEAD, ERA, N, DUR, T0, MID, LEN, TOTAL, I, road, pace, eOf, iOf, when, span };
