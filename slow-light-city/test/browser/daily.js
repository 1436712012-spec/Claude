'use strict';
/* node test/browser/daily.js [today|later|early] — the district of the day: from the table, after it and before it */
const { kit, drive } = require('./kit.js');
(async () => {
  const part = process.argv[2] || 'today', table = part === 'today', date = { today: '2026-12-23', later: '2027-07-20', early: '2026-12-10' }[part], { cx, ok, open, shot, done } = await kit('daily ' + part, { permissions: table ? ['clipboard-read', 'clipboard-write'] : [] }); await cx.clock.setFixedTime(new Date(date + 'T12:00:00'));
  const pg = await open(), vis = s => pg.isVisible(s), txt = s => pg.textContent(s), ev = (f, a) => pg.evaluate(f, a);
  if (table) await ev(() => localStorage.setItem('slc-progress', JSON.stringify({ 'first-light': 2, daily: { '2026-12-21': { s: 2, t: 80 }, '2026-12-22': { s: 1, t: 99 }, '2026-12-19': { s: 1, t: 99 } } })));
  await pg.click('#bSelect'); await shot(pg, 'list'); const t0 = Date.now(); await pg.click('#lvGrid button:first-child'); await pg.waitForFunction(() => !document.getElementById('bGo').hidden, null, { timeout: 60000 }); ok('the map is ready', (await txt('#iNo')).includes(date), `${((Date.now() - t0) / 1000).toFixed(1)}s · ${await txt('#iName')} · ${await txt('#iNo')}`);
  const p = await drive(pg, 5); ok('the solver has a route nobody sees', p && !p.seen, p); await pg.click('#bGo'); await pg.waitForSelector('#result:not([hidden])', { timeout: 60000 }); await shot(pg, 'result'); ok('three stars', (await txt('#rStars')).trim() === '★★★', await txt('#rLine'));
  const rec = await ev(() => JSON.parse(localStorage.getItem('slc-progress')).daily); ok('saved under its date', rec[date] && rec[date].s === 3); if (table) ok('three days in a row', /连续送了 3 天/.test(await txt('#rLine'))); ok('no next button', !(await vis('#bNext')));
  if (!table) await ev(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); }); await pg.click('#bShare'); await pg.waitForTimeout(200);
  if (table) { const c = await ev(() => navigator.clipboard.readText()); ok('the result is copied', c.includes('今日街区 ' + date) && await txt('#bShare') === '已复制', c); } else { ok('without a clipboard the text is shown, selected', await vis('#shareBox') && await ev(() => { const e = document.getElementById('shareBox'); return e.value.length > 20 && e.selectionEnd - e.selectionStart === e.value.length; })); await shot(pg, 'share'); }
  await pg.click('#bMenu2'); await pg.waitForTimeout(100); ok('the card remembers the best time', /今天最快/.test(await txt('#lvGrid button:first-child'))); await done();
})();
