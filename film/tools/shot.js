// node tools/shot.js OUT.jpg t1 t2 ...        a sheet of frames at the given film times
// node tools/shot.js OUT.jpg era:plate 0 2 4   times local to an era;   COLS=, FILM_SCALE= to taste
const fs = require('fs'); process.env.FILM_SCALE = process.env.FILM_SCALE || '0.5';
const G = require('../src/core/gfx'), F = require('../src/film');
let [out, ...a] = process.argv.slice(2), off = 0; if (a[0] && a[0].startsWith('era:')) { const id = a.shift().slice(4); off = F.eras.find(e => e.id === id).t0; }
const ts = a.map(v => +v + off), cols = +(process.env.COLS || Math.min(2, ts.length)), w = +(process.env.CW || G.PW), h = Math.round(w * 9 / 16), rows = Math.ceil(ts.length / cols);
const cv = G.createCanvas(cols * w, rows * h), c = cv.getContext('2d'); let ms = 0;
ts.forEach((t, i) => { const s = Date.now(); const f = F.render(t); f.ctx.getImageData(0, 0, 1, 1); if (i) ms += Date.now() - s; c.drawImage(f.cv, (i % cols) * w, Math.floor(i / cols) * h, w, h); if (ts.length > 1) { c.fillStyle = '#000a'; c.fillRect((i % cols) * w, Math.floor(i / cols) * h, 92, 22); c.fillStyle = '#fff'; c.font = '15px sans-serif'; c.fillText(`${t.toFixed(2)} (${(t - off).toFixed(2)})`, (i % cols) * w + 4, Math.floor(i / cols) * h + 16); } });
fs.writeFileSync(out, cv.toBuffer('image/jpeg', 86)); console.log('ms/frame', (ms / Math.max(1, ts.length - 1)).toFixed(0), out);
