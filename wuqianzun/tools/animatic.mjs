// Caption-rhythm animatic: node tools/animatic.mjs [--w 1920] [--out out/animatic] [--deliver path.mp4] [--final]
// --final: the formal compose pass. Footage as PNG straight from the renders, every drawing handed over losslessly,
// one encode at crf 16 (preset slow). Without it: a quick review reel (JPEG in, JPEG out, crf 19).
// Reads the shot list and every caption straight from SCRIPT.md, so editing the script and re-running
// re-times the reel. Picture: src/film/animatic.js in Chromium, 12 drawings a second (the film is on twos).
// Sound: a temp track from the existing instruments, timed from the same parsed script.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { syncEdit } from './edit.mjs';
import { serve } from './serve.mjs';
import { SR, Bus, nn, db, rng, reverb, limit, truePeak, writeWav, noise, bp, lp, env, mul } from '../src/audio/dsp.mjs';
import * as I from '../src/audio/instruments.mjs';
import { BATCHES, batchTime, RUN0, TYPE0, TYPE_RATE, COPIES, copyTime, tallyCells, tallyTime } from '../src/film/leaflet.js';
import { schedule, voices, rise } from '../src/film/hour.js';
import * as MS from '../src/audio/media_sounds.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v.join(' ') || true]; }));
const W = +(A.w || 1920), H = 2 * Math.round(W / 2.39 / 2);
const OUT = A.out || 'out/animatic';
const FINAL = !!A.final, EXT = FINAL ? 'png' : 'jpg';
fs.mkdirSync(OUT, { recursive: true });
const log = (s) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${s}`);

// ---------- the script, parsed (the same edit the film and the score cut on) ----------
// Two clocks. The screen clock is SCRIPT.md (the sixth draft's accelerated edit); the choreography clock is the fifth
// draft's 3:00 edit, frozen in edit5.js, on which every render, record and sound below was built. retime.js maps one
// onto the other, shot by shot. Everything here is placed on the choreography clock and warped to the screen at the end.
const { shots, text: textNew, duration } = syncEdit();
const { CUE } = await import('../src/film/cues.js');
const { EDIT5 } = await import('../src/film/edit5.js');
const { makeRetime } = await import('../src/film/retime.js');
const E = { shots, text: textNew, duration };
const RT = makeRetime(E, EDIT5);
const shot = (id) => EDIT5.shots.find((s) => s.id === id);              // the choreography's shots
const shotNew = (id) => shots.find((s) => s.id === id);
const text = textNew.map((x) => ({ ...x, a: RT.unwarp(x.a), b: RT.unwarp(Math.max(x.a, x.b - 1e-6)) }));   // the captions, on the choreography clock
log(`script: ${shots.length} shots, ${textNew.length} lines of text, ${duration} s (choreography ${EDIT5.duration} s; flash on screen at ${RT.warp(CUE.FLASH).toFixed(3)} s)`);

// ---------- footage that already exists: the ray-marched woodcut renders, each source covering a stretch of the screen clock ----------
// 11–20, 23–26 and 36 (checkpoint ③). 12 is a card and stays 2D.
const SOURCES = [
  { file: 'out/cut4/video.mp4', from: 47, ids: ['11', '13', '14', '15', '16', '17', '18', '19', '20'] },   // re-render: outside the vote a raised fist is a sleeve
  { file: 'out/cut3a/video.mp4', from: 96, ids: ['23', '24', '25', '26'] },
  { file: 'out/cut3b/video.mp4', from: 146, ids: ['36'] },
];
const FOOTAGE = [];
for (const src of SOURCES) {
  if (!fs.existsSync(src.file)) { log(`footage source missing: ${src.file}`); continue; }
  const mtime = Math.round(fs.statSync(src.file).mtimeMs);
  for (const id of src.ids) {
    const s = shot(id), f0 = Math.round((s.a - src.from) * 24), f1 = Math.round((s.b - src.from) * 24);
    const dir = path.join(FINAL ? 'dist/final_foot' : 'dist/anim_foot', id), stamp = path.join(dir, 'source.json'), want = JSON.stringify({ file: src.file, mtime, f0, f1, EXT });
    FOOTAGE.push(id);
    if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === want) continue;
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src.file, '-vf', `trim=start_frame=${f0}:end_frame=${f1},setpts=PTS-STARTPTS`, ...(FINAL ? [] : ['-q:v', '2']), path.join(dir, `%04d.${EXT}`)]);
    fs.writeFileSync(stamp, want);
    log(`footage ${id}: frames ${f0}–${f1} of ${src.file}`);
  }
}

// ---------- picture ----------
let credit = '';
try { credit = JSON.parse(fs.readFileSync('credits.local.json', 'utf8')).credit || ''; } catch { /* no credit file: the seal reads only 重建 */ }
await build({ entryPoints: ['src/film/animatic.js'], bundle: true, format: 'iife', outfile: 'dist/animatic.js', logLevel: 'error', define: { __EDIT__: JSON.stringify(E), __CREDIT__: JSON.stringify(credit), __FOOTAGE__: JSON.stringify(FOOTAGE), __FINAL__: JSON.stringify(FINAL), __EDIT5__: JSON.stringify(EDIT5) } });
const fontCss = [400, 600, 700, 900].map((w) => `<link rel="stylesheet" href="/node_modules/@fontsource/noto-serif-sc/${w}.css">`).join('');
fs.writeFileSync('dist/animatic.html', `<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8">${fontCss}<style>html,body{margin:0;background:#000}canvas{display:block}</style></head><body><canvas id="c"></canvas><script src="/dist/animatic.js"></script></body></html>`);
const srv = await serve('.');
const video = path.join(OUT, 'video.mp4');
if (!A.soundOnly) {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('console', (m) => { if (m.type() === 'error') log('CONSOLE ' + m.text().slice(0, 300)); });
  p.on('pageerror', (e) => log('PAGEERROR ' + e.message));
  await p.goto(`http://localhost:${srv.address().port}/dist/animatic.html?w=${W}&h=${H}`);
  const { drawings } = await p.evaluate(() => window.__init());
  const only = A.stills ? String(A.stills).split(',').map(Number) : null;
  if (only) {                                                            // single drawings at given seconds, for checks
    for (const t of only) { const d = Math.round(t * 12); const b64 = await p.evaluate((d) => window.__draw(d), d); fs.writeFileSync(path.join(OUT, `s${String(t).replace('.', '_')}.jpg`), Buffer.from(b64, 'base64')); }
    await b.close(); srv.close(); log('stills done'); process.exit(0);
  }
  const enc = FINAL ? ['-preset', 'slow', '-crf', '16', '-profile:v', 'high', '-x264-params', 'keyint=48:min-keyint=12'] : ['-preset', 'medium', '-crf', '19'];
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '12', '-c:v', FINAL ? 'png' : 'mjpeg', '-i', '-',
    '-vf', 'fps=24', '-c:v', 'libx264', ...enc, '-pix_fmt', 'yuv420p', video]);
  ff.stderr.on('data', (d) => log('ffmpeg: ' + String(d).trim()));
  const done = new Promise((res, rej) => ff.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
  const t0 = Date.now();
  for (let d = 0; d < drawings; d++) {
    const buf = Buffer.from(await p.evaluate(([d, png]) => window.__draw(d, png), [d, FINAL]), 'base64');
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (d % 240 === 0) log(`drawing ${d}/${drawings} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  ff.stdin.end(); await done; await b.close();
  log(`picture -> ${video}`);
}
srv.close();

// ---------- temp sound ----------
const carveDur = (s) => Math.min(1.8, 0.09 * [...s].length + 0.2);
const buses = () => ({ dry: new Bus(duration), hall: new Bus(duration), room: new Bus(duration) });
const pre = buses(), post = buses();
const FLASH = CUE.FLASH, FLASH_N = RT.warp(CUE.FLASH);   // the burst has eaten the block: pure white, and every sound stops
const at = (t) => (t < FLASH ? pre : post);
// add: an event at choreography time t. If the edit trimmed that moment away the event is dropped, so a march or a
// tally keeps its own beats, faster, and never piles up on a cut. addA: an anchor (a bed, a door stopping on the cut)
// that is clamped onto the cut instead. span: how long a stretch of the choreography lasts on screen.
let dropped = 0;
const addA = (bus, x, t, g, pan = 0) => at(t)[bus].add(x, RT.warp(t), g, pan);
const add = (bus, x, t, g, pan = 0) => (RT.shown(t) ? addA(bus, x, t, g, pan) : dropped++);
const addSt = (bus, x, t, g) => (RT.shown(t) ? at(t)[bus].addSt(x.L, x.R, RT.warp(t), g) : dropped++);
const span = (t0, t1) => RT.warp(t1) - RT.warp(t0);
const addN = (bus, x, tN, g, pan = 0) => (tN < FLASH_N ? pre : post)[bus].add(x, tN, g, pan);   // tN already on the screen clock
const warpSpan = (t0, ts) => Float64Array.from(ts, (x) => RT.warp(t0 + x) - RT.warp(t0));   // event times inside a shot, warped
const R = rng(5);
const lerp = (a, b, k) => a + (b - a) * k;

// cards: the block is pressed, then the knife; carved lines: the knife, as long as the carving
for (const c of text.filter((x) => x.kind === '卡' && !x.text.startsWith('第六版'))) { add('dry', I.stamp(3), c.a, db(-13)); add('room', I.knife(0.4, { seed: 10 + Math.round(c.a) }), c.a + 0.5, db(-17), -0.2); }
for (const c of text.filter((x) => x.kind === '刻')) add('room', I.knife(carveDur(c.text), { seed: 30 + Math.round(c.a), push: 0.8 }), c.a, db(-15), 0.15);
// 01 the archive opens; the seal
addA('dry', I.sub(span(0, 8) + 1, 34, { att: 1.2, rel: 1.2 }), 0, db(-20));
add('dry', I.stamp(4), 5.8, db(-11));
// ---- each version in its recorder's own sound ----
// 03 the state: a constructivist march at 120 BPM, every geometric move on a beat; a brass stab for each piece that lands
{ const s = shot('03'), beat = 0.5, n = Math.round((s.b - s.a) / beat);
  for (let b = 0; b < n; b++) {
    const t = s.a + b * beat;
    if (b % 2 === 0) add('dry', MS.kick(b), t, db(-12)); else add('room', MS.snare(b), t, db(-17), 0.1);
    add('dry', MS.brass(b % 2 ? 40 : 45, 0.22, { seed: b, bright: 0.5 }), t, db(-21), -0.2);                // A1/E2 march bass
    if (b >= 3 && b <= 6) add('room', MS.brass(64 + (b - 3) * 2, 0.3, { seed: 50 + b }), t, db(-20), 0.25);  // each quarter of the sun turns
    if (b === 7) { [57, 64, 69].forEach((m, k) => add('hall', MS.brass(m, 0.9, { seed: 60 + k }), t, db(-18))); add('dry', MS.snare(99), t, db(-13)); }  // it closes, bigger
    if (b >= 9 && b <= 13) add('room', MS.snare(70 + b), t, db(-16), -0.3);                                 // engine bars, one a beat
    if (b >= 12) add('dry', MS.brass(45 + (b - 12) * 2, 0.35, { seed: 80 + b, bright: 0.8 }), t, db(-17), -0.4); // the Earth leaves, module by module
  } }
// 05 the street: a sun drops in and lands with a ding; heads pop up on a marimba, three frames apart
{ const s = shot('05'), n = 22, scale = [72, 74, 76, 79, 81, 84];
  add('dry', MS.ding(84), s.a + 0.55, db(-14));
  for (let i = 0; i < n; i++) { const t = s.a + 1.4 + i * 0.125 + 0.1; add('dry', MS.marimba(scale[(i * 3) % 6] - 12, 0.5, { seed: i }), t, db(-24), (i / n - 0.5) * 1.4); add('dry', MS.pop(i, 0.9 + 0.2 * (i % 3)), t, db(-30), (i / n - 0.5) * 1.4); } }
// 06 the academy types and beeps (left); the street plinks (right); whichever panel is spoken about is louder.
// 07 the street pushes the panel out: the beeps are cut off, and a ding
{ const s = shot('06'), e = shot('07').a, caps = text.filter((x) => x.kind === '印' && x.a >= s.a && x.a < e).sort((a, b) => a.a - b.a);
  const second = caps[1] ? caps[1].a : e, nChars = [...'日核监测 · 第 3812 次计算预测：氦闪 · 置信度 99.97%建议：维持逃逸加速'].length;
  for (let i = 0; i < nChars; i++) add('dry', MS.typeTick(200 + i), s.a + TYPE0 + i / TYPE_RATE, db(-20 - (s.a + TYPE0 + i / TYPE_RATE > second ? 8 : 0)), -0.55);
  const cut = shot('07').a + 1.0;
  for (let t = s.a + 0.6, k = 0; t < cut; t += 0.18 + R() * 0.12, k++) add('dry', MS.blip([1760, 2093, 2349, 1568][k % 4], 0.05), t, db(-25 - (t > second ? 8 : 0)), -0.6);
  add('dry', MS.ding(79), s.a + 0.55, db(-20), 0.5);                                                       // the pointing man pops in
  [67, 72, 76, 79].forEach((m, k) => add('dry', MS.marimba(m, 0.7, { seed: 300 + k }), second + 0.1 + k * 0.18, db(-16), 0.5));   // the street's answer
  add('dry', MS.ding(84), cut, db(-15)); }
// 08 the rumour: scissors round the sun; three pieces slapped down; then every batch a copier sweep and paper landing, sooner and sooner,
// until the presses run together into a roar
{ const s = shot('08');
  add('dry', MS.scissors(0.56, 21), s.a, db(-14), 0.2);
  [0.6, 0.75, 0.9].forEach((o, k) => add('dry', MS.slap(30 + k), s.a + o, db(-12 - k)));
  for (let k = 0; k < BATCHES; k++) { const t = s.a + RUN0 + batchTime(k), n = Math.min(1 + k, 4);
    add('dry', MS.copier(0.2, 40 + k), t - 0.02, db(-20 + k * 0.4), (R() - 0.5) * 0.6);
    for (let j = 0; j < n; j++) add('dry', MS.slap(60 + k * 7 + j), t + 0.12 + j * 0.013 * R(), db(-21 + k * 0.3 - j * 1.5), (R() - 0.5) * 0.8 * Math.min(1, k / 4)); }
  add('dry', I.crowd(span(s.a + RUN0 + 2.1, shot('09').b), { seed: 13, surge: 0.8 }), s.a + RUN0 + 2.1, db(-19)); }
// 08 the caption cut up into a ransom note, letter by letter; 09 the caption photocopied, batch after batch
{ const c8 = text.find((x) => x.kind === '印' && x.a >= shot('08').a && x.a < shot('08').b);
  const c8n = c8 && textNew.find((x) => x.text === c8.text), c9 = text.find((x) => x.kind === '印' && x.a >= shot('09').a && x.a < shot('09').b), c9n = c9 && textNew.find((x) => x.text === c9.text);
  if (c8n) [...c8n.text].forEach((ch, i) => { addN('dry', MS.snip(500 + i), c8n.a + i * 0.075 - 0.03, db(-27), 0.3); addN('dry', MS.slap(520 + i), c8n.a + i * 0.075, db(-22), -0.1); });
  if (c9n) for (let k = 0; k < COPIES; k++) { const t = c9n.a + copyTime(k), n = Math.min(1 + k, 4);    // the picture copies it on the screen clock
    addN('dry', MS.copier(0.2, 600 + k), t - 0.02, db(-19 + k * 0.4), (R() - 0.5) * 0.6);
    for (let j = 0; j < n; j++) addN('dry', MS.slap(640 + k * 7 + j), t + 0.12 + j * 0.013 * R(), db(-20 + k * 0.3 - j * 1.5), (R() - 0.5) * 0.9 * Math.min(1, k / 3)); } }
// 09 the motif, born out of the crowd: low strings E–D–C–A
// (placed on the screen clock: a melody keeps its own tempo, a little quicker each time the edit is)
const motif = (t0, gain, step = 1.0, hold = 3.2, seed = 100) => [['E3', 0], ['D3', step], ['C3', 2 * step], ['A2', 3 * step]].forEach(([n, o], k) => {
  const d = k === 3 ? hold : step + 0.5;
  const v = I.strings(nn(n), d, { seed: seed + k, cutoff: 1150 }), b = I.strings(nn(n) - 12, d, { seed: seed + 10 + k, cutoff: 650, voices: 4 });
  addN('dry', v, t0 + o, db(gain), -0.15); addN('dry', b, t0 + o, db(gain - 2), 0.1); addN('hall', v, t0 + o, db(gain)); addN('hall', b, t0 + o, db(gain - 4));
});
motif(RT.warp(shot('09').a + 0.4), -16, 0.55, 2.6);
// 10–11 the sealed door rolls open behind the card and stops on the first frame of 11; the crowd behind glass
{ const stop = CUE.DOOR_STOP, roll = 2.7;
  const stopN = RT.warp(stop); addN('dry', I.doorRoll(roll, { seed: 61 }), stopN - roll, db(-15)); addA('dry', I.doorStop(62), stop, db(-9)); addA('hall', I.doorStop(62), stop, db(-17));
  addA('dry', I.crowd(span(stop, shot('13').a), { seed: 31, surge: 0.5 }), stop, db(-16));
  motif(stopN + 0.3, -18, 0.9, 2.0, 140);
  add('dry', I.strings(nn('A1'), span(stop + 7, shot('16').a), { seed: 120, cutoff: 420, voices: 5, att: 1.5, rel: 0.4 }), stop + 7, db(-22)); }
// 13 thousands of sleeves rise at once, then nothing
{ const t = shot('13').a + 0.3, n = Math.round(1.2 * SR);
  const sl = mul(bp(noise(n, rng(70)), 1100, 0.6), env(n, 0.12, 0.8, 2)); add('dry', sl, t, db(-7)); add('room', sl, t, db(-12));
  add('dry', I.crowd(span(t + 2.2, shot('16').a), { seed: 32, surge: 0.4 }), t + 2.2, db(-17)); }
// 13 the vote counted in 正: a knife flick for every stroke, slow at first, then a hiss of thousands
{ const s = shot('13'), { strokes } = tallyCells(2.39);
  for (let m = 0; m < strokes; m++) add('room', MS.flick(700 + m), s.a + tallyTime(m, strokes), db(-27 + 3 * (m / strokes)), Math.sin(m * 1.7) * 0.7); }
// 14 ice and fists on padded suits
{ const s = shotNew('14'); for (let k = 0; k < 6; k++) addN('dry', I.iceCrack(40 + k, { big: 0.25 }), s.a + 0.1 + R() * (s.b - s.a - 0.3), db(-27 - R() * 5), R() * 1.4 - 0.7); }
// 15 one scream pressed into the low frequencies, ending on the cut to the ice's silent flight
addN('dry', I.scream(1.4, { seed: 51 }), shotNew('15').b - 1.45, db(-15), 0.25);
// 17 the visor cracks: sound comes back; 18 the shore
const ICE_HIT = CUE.ICE_HIT;
add('dry', I.iceCrack(7, { big: 0.7 }), ICE_HIT, db(-10)); add('room', I.iceCrack(7, { big: 0.7 }), ICE_HIT, db(-16));
add('dry', I.crowd(span(ICE_HIT, shot('18').b), { seed: 33, surge: 0.35 }), ICE_HIT, db(-19));
addA('dry', I.wind(span(shot('18').a, shot('21').a) + 0.5, { seed: 14 }), shot('18').a, db(-22));
// 19 the battery leaves the pack
{ const t = CUE.BATTERY_OUT; add('dry', I.click(4), t, db(-9)); add('room', I.click(4), t, db(-15)); add('dry', I.powerDown(1.6), t + 0.05, db(-15)); }
// 22–23 the five thousand: one sine each, stopping on the sample their dot goes out; the last is the old man's E4
{ const s22 = shot('22'), s23 = shot('23'), H5 = schedule(s22.b - s22.a, s23.b - s23.a), V5 = voices();
  const x = MS.fiveThousand(warpSpan(s22.a, H5.t), V5.midi, V5.pan, RT.warp(s23.b - 1e-6) - RT.warp(s22.a) + 0.3); addSt('dry', x, s22.a, db(-19)); addSt('hall', x, s22.a, db(-25)); }
// 22 the thermal record: the body monitor beeps further and further apart; the sun-core readout ticks closer and closer;
// the lock brackets snap shut on the last warm point
{ const s = shot('22'), d = s.b - s.a;
  for (let t = 0.2; t < d - 0.3;) { add('dry', MS.monitorBeep(988, 0.12), s.a + t, db(-24), -0.3); t += lerp(0.38, 1.3, t / d); }
  for (let t = 0.5; t < d - 0.2;) { add('dry', MS.blip(2637, 0.03), s.a + t, db(-31), 0.45); t += lerp(0.7, 0.12, t / d); }
  const lock = s.b - 1.4 + 0.25; add('dry', MS.blip(1760, 0.09), lock, db(-18)); add('dry', MS.blip(2637, 0.09), lock, db(-22)); add('dry', MS.snare(5), lock, db(-26)); }
// 22–25 the hour: the motif becomes a hymn, more certain with every chord, and stops on the flash
{ const t0 = shot('22').a, chords = [['E3', 'G3', 'B3', 'E4'], ['D3', 'F#3', 'A3', 'D4'], ['C3', 'E3', 'G3', 'C4'], ['A2', 'C3', 'E3', 'A3', 'E4']];
  const step = (shot('25').a - t0) / 4;
  // on the ice (22–23) the shore's hymn is far away, through the cold: low-passed and quiet; the hard cut to the
  // shore (24) puts it in your face
  const SHORE = CUE.SHORE;
  const farNear = (x, at) => { const c = Math.round((RT.warp(SHORE) - RT.warp(at)) * SR); if (c <= 0) return x; const fl = lp(x.L, 600), fr = lp(x.R, 600), g = db(-11);
    for (let i = 0; i < Math.min(c, x.L.length); i++) { x.L[i] = fl[i] * g; x.R[i] = fr[i] * g; } return x; };
  chords.forEach((c, k) => { const at = t0 + k * step, d = span(at, at + step), x = farNear(I.choirChord(c.map(nn), d + 1.0, { seed: 200 + k, att: Math.min(1.4, d * 0.6), rel: 0.9 }), at); addSt('dry', x, at, db(-17 + k * 2.5)); addSt('hall', x, at, db(-15 + k * 2.5)); });
  const toFlash = span(shot('25').a, FLASH), peak = I.choirChord(['E3', 'B3', 'E4', 'G#4', 'B4'].map(nn), toFlash + 0.3, { seed: 230, att: Math.min(0.8, toFlash * 0.4), rel: 0.2 });
  addSt('dry', peak, shot('25').a, db(-3)); addSt('hall', peak, shot('25').a, db(-5));
  add('dry', I.strings(nn('E2'), toFlash + 0.3, { seed: 240, cutoff: 700, voices: 6, att: Math.min(1.2, toFlash * 0.5), rel: 0.1 }), shot('25').a, db(-8)); }
// after the flash: the ear rings, the sub grows; the ice breaks; nothing else
add('dry', I.tinnitus(7, { f: 6150 }), FLASH, db(-23));
add('dry', I.sub(span(FLASH + 1.5, shot('31').a) + 2, 31, { att: 5, rel: 2 }), FLASH + 1.5, db(-15));
{ const s = shot('30'); [0.3, 1.0, 1.7, 2.6].forEach((o, k) => { add('dry', I.iceCrack(80 + k, { big: 1 }), s.a + o, db(-11 - k)); add('room', I.iceCrack(80 + k, { big: 1 }), s.a + o, db(-15)); }); }
// forty years: a pen on paper, drawing; after the click it never draws again
{ const pens = [['32', 0, 0.95], ['33', 0, 0.89], ['34', 0.3, 0.33], ['35', 0, 0.25]];
  for (const [id, o, frac] of pens) { const s = shot(id), t0 = s.a + o, d = span(t0, t0 + (s.b - s.a) * frac); if (d > 0.1) addA('room', MS.pen(d, { seed: 400 + +id }), t0, db(-13), 0.15); }
  const s35 = shot('35'); add('room', MS.pen(1.0, { seed: 435, speed: 0.6 }), s35.a + 1.8, db(-20), 0.1); }
// forty years: wind, a click, and nothing lights
addA('dry', I.wind(span(shot('32').a, shot('36').b), { seed: 15 }), shot('32').a, db(-22));
{ const t = CUE.BATTERY_IN; add('dry', I.click(5, { pitch: 0.9 }), t, db(-8)); add('room', I.click(5, { pitch: 0.9 }), t, db(-14)); }
// 36 the knife re-carves the picture; the motif turned upward on bowed glass, stopping on E, unresolved, before the last question
{ const s = shot('36'); add('room', I.knife(span(s.a, s.a + 3), { seed: 90, push: 1.2 }), s.a, db(-12));
  const last = textNew.filter((x) => x.kind === '刻' && x.a > RT.warp(s.a)).pop(), stopBy = last ? last.a - 0.6 : RT.warp(s.b);   // on the screen clock
  [['A4', 3.5], ['C5', 6.5], ['D5', 9.5], ['E5', 12.5]].forEach(([n, o], k) => { const d = k === 3 ? stopBy - 2.5 - RT.warp(s.a + o) : 3.6; const g = I.glass(nn(n), d, { seed: 300 + k, att: 1.0, rel: k === 3 ? 2.5 : 1.6 }); add('dry', g, s.a + o, db(-17)); add('hall', g, s.a + o, db(-17)); }); }
// 37 the seal, now orange; 归档
{ const s = shot('37'), V5 = voices(), land = new Float64Array(V5.midi.length);
  for (let k = 0; k < land.length; k++) { const r = rise(k); land[k] = r.start + r.flight; }
  const x = MS.landings(warpSpan(s.a, land), V5.midi, V5.pan, 4); addSt('dry', x, s.a, db(-5)); addSt('hall', x, s.a, db(-7));
  add('dry', I.stamp(8), s.a + 3.1, db(-10)); add('dry', I.sub(1.2, 38, { att: 0.01, rel: 1.0 }), s.a + 3.1, db(-16));   // the night closes into the block
  add('dry', I.stamp(6), s.a + 3.4, db(-12)); add('dry', I.stamp(7), s.a + 3.9, db(-16)); }

// mixdown: each half through its own rooms; the first half stops dead on the flash sample
const down = (b) => { const m = new Bus(duration); m.mix(b.dry); m.mix(reverb(b.hall, { decay: 3.6, damp: 4600, size: 1.15 }), 0.85); m.mix(b.room); m.mix(reverb(b.room, { decay: 0.8, damp: 7000, size: 0.5 }), 0.35); return m; };
const mix = down(pre);
{ const c = Math.round(FLASH_N * SR), rmp = Math.round(0.015 * SR);
  for (let i = c - rmp; i < mix.n; i++) { const g = i >= c ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (i - (c - rmp)) / rmp); mix.L[i] *= g; mix.R[i] *= g; } }
{ const a = Math.round(RT.warp(shot('16').a) * SR), b = Math.round(RT.warp(ICE_HIT) * SR), rmp = Math.round(0.06 * SR);   // 16: the ice's flight is silent
  for (let i = a - rmp; i < b; i++) { const g = i < a ? 0.5 + 0.5 * Math.cos(Math.PI * (i - (a - rmp)) / rmp) : 0; mix.L[i] *= g; mix.R[i] *= g; } }
mix.mix(down(post));
let pk = Math.max(truePeak(mix.L), truePeak(mix.R));
const CEIL = -1.5;                                                       // dBTP; leaves room for the AAC encoder's own overshoot
const makeup = Math.min(db(CEIL + 1.5) / pk, db(6)); for (let i = 0; i < mix.n; i++) { mix.L[i] *= makeup; mix.R[i] *= makeup; }
limit(mix, CEIL); pk = Math.max(truePeak(mix.L), truePeak(mix.R));
const wav = path.join(OUT, 'temp.wav'); writeWav(wav, mix, fs);
log(`sound: ${dropped} events fell in trimmed stretches and were left out`);
log(`temp sound -> ${wav}, true peak ${(20 * Math.log10(pk)).toFixed(2)} dBTP`);

// ---------- mux ----------
if (fs.existsSync(video)) {
  const dst = A.deliver || path.join(OUT, 'animatic.mp4');
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', '-shortest', dst]);
  log(`-> ${dst}`);
}
