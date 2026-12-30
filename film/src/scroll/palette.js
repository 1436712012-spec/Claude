'use strict';
// The colour script: sixty million years told as two days. Nothing divides one era from the next except the hour.
// sky: zenith, upper, lower, horizon. far / mid / fig: cut-out colours by distance. gnd: the road. rim: where the light catches.
const { clamp, lerp, mix } = require('../core/util');
const E = (sky, far, near, rim, o = {}) => ({ sky, far, near, rim, gnd: near, fig: near, ink: '#fff4dc', ...o });
const KEYS = [
  E(['#0a1830', '#123a4c', '#2a6a68', '#86b89c'], '#1d4d54', '#05121a', '#a8ecc8'),
  E(['#1a2350', '#47396f', '#9a587c', '#eea088'], '#5a4070', '#110e24', '#ffc0a0'),
  E(['#55407f', '#bd5680', '#f6885e', '#ffd88a'], '#a2505f', '#2a1024', '#ffe0a0'),
  E(['#6c8ccb', '#a6bce4', '#e2d0e2', '#ffeeda'], '#8aa0c8', '#1b2545', '#ffffff'),
  E(['#5c9fd4', '#a2cee0', '#e4edd2', '#fff1c2'], '#84b3a4', '#17342f', '#fff6cc'),
  E(['#4aa0d0', '#a6d3d8', '#f2e4b4', '#ffecb4'], '#d3a565', '#43261a', '#fff0b8'),
  E(['#66a0c2', '#bfd0c4', '#efdcb0', '#f7d9a0'], '#b4967a', '#35231f', '#ffe9b8'),
  E(['#b2c9cc', '#dbe3da', '#f0eddf', '#f7f0df'], '#93a8a5', '#1f2c2c', '#ffffff'),
  E(['#7bafc2', '#cbd0b0', '#f5d48e', '#ffcf7a'], '#ae9166', '#35271b', '#ffe6a4'),
  E(['#4c7ba4', '#c4968c', '#f5a162', '#ffd07a'], '#866878', '#1d192b', '#ffd692'),
  E(['#483d64', '#a05058', '#e27240', '#ffb652'], '#783e47', '#1b0f17', '#ffb460'),
  E(['#2d2d63', '#79487e', '#d6686a', '#ffac7a'], '#683f67', '#160f1e', '#ffb48c'),
  E(['#151e4d', '#333577', '#76528e', '#d48892'], '#3b396e', '#0c0e23', '#ffcf90'),
  E(['#0d1136', '#291e5a', '#682e73', '#c05588'], '#32275c', '#09091b', '#ff9ac8'),
  E(['#0c1017', '#1b232d', '#38424a', '#6c7370'], '#28313a', '#07090c', '#a8b0b0'),
  E(['#0f1938', '#1e3967', '#38688c', '#8cb4ae'], '#264569', '#0a1121', '#a8e0ff'),
  E(['#03050e', '#090f22', '#141d38', '#2c3757'], '#6d778f', '#27304c', '#ffffff', { gnd: '#a4adbf', ink: '#26304c' }),
  E(['#668bc4', '#ecb4a0', '#ffd7a0', '#ffeec6'], '#ab8b94', '#292a43', '#fff0c0'),
  E(['#2d97dc', '#78c3ea', '#c6eaf0', '#eefae6'], '#78afcb', '#1a304d', '#ffffff'),
  E(['#485cb4', '#a37cc5', '#f198b0', '#ffc7a0'], '#8674b0', '#1d1938', '#ffd8b8'),
  E(['#0f1138', '#2a2263', '#772e84', '#ee5f99'], '#392b6e', '#09091f', '#ff9ad0'),
  E(['#091330', '#11254a', '#234465', '#487284'], '#1c3554', '#060b1b', '#ffd89a'),
  E(['#0c153e', '#293372', '#685898', '#cc8c9e'], '#393e78', '#0a0d25', '#a8f0ff'),
  E(['#5868be', '#cc789e', '#fe986f', '#ffe098'], '#a0637f', '#2a1430', '#ffe8b0'),
];
const at = (e, f) => { const x = clamp(e, 0, KEYS.length - 1), i = Math.min(KEYS.length - 2, Math.floor(x)); return mix(f(KEYS[i]), f(KEYS[i + 1]), x - i); };
module.exports = { KEYS, at, N: KEYS.length };
