'use strict';
// Loads the browser scripts into a bare Node context, so the simulation can be tested without a browser.
const fs = require('fs'), vm = require('vm'), path = require('path');
module.exports = function load(files = ['core.js', 'levels.js', 'game.js']) {
  const dir = path.join(__dirname, '..');
  const ctx = { console, performance: { now: () => Date.now() }, setTimeout: () => 0, clearTimeout: () => {}, window: {} };
  vm.createContext(ctx);
  const names = ['Game', 'LEVELS', 'LAB', 'World', 'Hist', 'imagesOf', 'PHYS', 'TILE', 'ST', 'CONE', 'RANGE_DARK', 'RANGE_LIT', 'WALK', 'DASH', 'cpx', 'angDiff', 'clamp', 'T', 'TAU', 'Solver', 'Daily', 'Replay', 'LogHist', 'doppler', 'BLINK_V'];
  const src = files.map(f => fs.readFileSync(path.isAbsolute(f) ? f : path.join(dir, f), 'utf8')).join('\n;\n') +
    `;this.X = {${names.map(n => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(',')}};`;
  vm.runInContext(src, ctx);
  return ctx.X;
};
