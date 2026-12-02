// Load the browser scripts into a Node global context (no DOM needed for the sim).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
module.exports = function load(files) {
  for (const f of files) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'ink-ecology', 'js', f), 'utf8');
    vm.runInThisContext(src, { filename: f });
  }
  return globalThis.Ink;
};
