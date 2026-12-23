'use strict';
/* node test/browser/replay.js [mirror-lane|superluminal] — every image that reached any watcher, live against the recording; then the controls, by real clicks */
const { kit } = require('./kit.js');
(async () => {
  const id = process.argv[2] || 'superluminal', { ok, open, shot, done } = await kit('replay ' + id), pg = await open(), ev = (f, a) => pg.evaluate(f, a), wait = ms => pg.waitForTimeout(ms);
  const r = await ev((id) => {
    const { Game: G, UI, LEVELS, Replay } = SLC, lv = LEVELS.findIndex(l => l.id === id); UI.intro(Object.assign({}, LEVELS[lv], { abilities: { dash: true, watch: true, blink: true } }), lv); UI.start(); G.caught = () => {}; const live = []; let k = 0;
    for (let n = 1; n <= 60 * 30; n++) {                    // thirty restless seconds: walking, jumping, and now and then somewhere else entirely
      const p = G.player; p.blinkN = 3; if (n % 120 === 0) { G.input.x = [1, 0, -1, 0][k % 4]; G.input.y = [0, 1, 0, -1][k % 4]; k++; G.tryBlink(); } else if (n % 120 > 20) { G.input.x = Math.sin(n / 50); G.input.y = Math.cos(n / 70); }
      if (n % 180 === 60) { const free = []; for (let y = 1; y < 20; y++) for (let x = 1; x < 35; x++) if (!G.world.solid(x, y)) free.push([x, y]); const q = free[(n * 7919) % free.length]; p.x = (q[0] + .5) * 32; p.y = (q[1] + .5) * 32; p.blink = null; }
      G.update(1 / 60); if (n % 4 === 0) for (const w of G.watchers) for (const q of imagesOf(G.world, p.hist, w.x, w.y, G.t, { maxDist: 960 })) live.push([w.i, G.t, q.x, q.y, q.delay, !!q.path, !!q.rev]);
    }
    delete G.caught; let worst = 0, missing = 0; for (const [i, t, x, y, d, m, rev] of live) { const me = Replay.W[i].at(t); let best = 1e9; for (const q of imagesOf(G.world, Replay.P, me.x, me.y, t, { maxDist: 960 })) if (!!q.path === m && !!q.rev === rev) best = Math.min(best, Math.hypot(q.x - x, q.y - y) + Math.abs(q.delay - d) * 32); if (best > 2) missing++; else worst = Math.max(worst, best); }
    G.end(false, G.watchers[0]); return { images: live.length, mirrored: live.filter(q => q[5]).length, backwards: live.filter(q => q[6]).length, missing, worst };
  }, id);
  ok('every image is in the recording, in the same place', r.images > 300 && !r.missing && r.worst < 0.01 && r.backwards > 0 && (id !== 'mirror-lane' || r.mirrored > 0), r); await pg.waitForSelector('#result:not([hidden])'); const len = await ev(() => SLC.Replay.P.t.length); await wait(700); ok('recording stops with the game', len === await ev(() => SLC.Replay.P.t.length));
  await pg.click('#bReplay'); await wait(200); const views = pg.locator('#rpViews button'), heads = [], n = await views.count(); for (let v = 0; v < n; v++) { await views.nth(v).click(); await wait(80); heads.push(await pg.textContent('#rpHead')); } ok('every view can be chosen', n > 3 && heads.every((h, i) => (i ? h.includes(`守望者 ${i} `) : h.startsWith('你的眼睛'))), n + ' views');
  const s = await (await pg.$('#rpSlider')).boundingBox(), y = s.y + s.height / 2; await pg.click('#rpPlay'); await pg.mouse.move(s.x + s.width * 0.2, y); await pg.mouse.down(); await pg.mouse.move(s.x + s.width * 0.75, y, { steps: 12 }); await pg.mouse.up(); const [tau, T] = await ev(() => [SLC.Replay.tau, SLC.Replay.T]); ok('dragging the slider moves time', Math.abs(tau / T - 0.75) < 0.03, `${tau.toFixed(1)} of ${T.toFixed(1)} s`); await shot(pg, 'views');
  const on = () => ev(() => SLC.Replay.playing), was = await on(); await pg.keyboard.press('Space'); ok('Space toggles once', was !== await on()); await pg.keyboard.press('Escape'); ok('Esc returns to the card', await pg.isVisible('#result')); await done();
})();
