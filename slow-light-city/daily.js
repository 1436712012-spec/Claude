'use strict';
/* ============================================================
   慢光之城 · daily — a new district every day, grown from the date

   Everybody gets the same map on the same date: the generator uses only integer
   random numbers. Which attempt of the day is good enough was decided beforehand
   (daily-table.js) by the solver, which must find a route nobody ever sees, and by
   a bot that has to win sometimes, but not always. Dates beyond the table are
   checked by the solver in the browser instead.
   ============================================================ */
const Daily = {
  EPOCH: Date.UTC(2026, 11, 21),          // day 0 of the table
  THEMES: [                               // Sunday first
    { id: 'dark', name: '熄灯夜', c: [7, 8], n: 5, lamps: 0, note: '今晚全城停电，路灯都灭了。守望者只能看清 6 格半以内的你。' },
    { id: 'mist', name: '薄雾', c: [7], n: 4, lamps: 5, note: '普通的一晚。光速和平时一样，每秒 7 格。' },
    { id: 'lamps', name: '万灯', c: [6, 8], n: 4, lamps: 8, note: '街上点满了灯。站在灯光里，10 格远的守望者也看得见你。' },
    { id: 'mirror', name: '镜街', c: [7, 8], n: 4, lamps: 4, note: '街角都镶了镜子。守望者的视线碰到镜子会折向另一条街。' },
    { id: 'tower', name: '转塔', c: [7, 8], n: 3, lamps: 3, tower: true, note: '广场中央多了一座灯塔。躲进柱子的影子里，等光束扫过去再跑。' },
    { id: 'ring', name: '巡逻队', c: [7], n: 3, lamps: 4, blink: true, note: '一支巡逻队围着内院打转。城门就在院子里。' },
    { id: 'slow', name: '慢光日', c: [5], n: 4, lamps: 5, note: '今天的光每秒只走 5 格，冲刺比光还快。' }
  ],
  A: ['铜铃', '旧钟', '猫尾', '雨痕', '磨坊', '星砂', '白鸦', '灰桥', '晚潮', '纸灯', '盐仓', '月牙', '蓝釉', '枫火'],
  B: ['巷', '坊', '里', '街', '渡口', '桥头', '后院', '石阶'],

  dayOf(d = new Date()) { return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - this.EPOCH) / 864e5); },
  dateOf(day) { return new Date(this.EPOCH + day * 864e5).toISOString().slice(0, 10); },
  rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },

  make(day, attempt = 0) {
    const R = this.rng((day + 4000) * 7919 + attempt * 104729), int = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = (a) => a[int(0, a.length - 1)];
    const th = this.THEMES[new Date(this.EPOCH + day * 864e5).getUTCDay()], NR = this.rng((day + 4000) * 31337);
    const g = Array.from({ length: 21 }, (_, y) => Array.from({ length: 36 }, (_, x) => (x === 0 || y === 0 || x === 35 || y === 20 ? '#' : '.')));
    const fill = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = c; };

    /* streets two or three tiles wide, blocks of houses between them */
    const cut = (total, n, min) => {
      const st = Array(n + 1).fill(2), bl = Array(n).fill(min); let left = total - 2 * (n + 1) - min * n;
      while (left-- > 0) { const k = int(0, n); if (R() < 0.15 && st[k] < 3) st[k]++; else bl[int(0, n - 1)]++; }
      const out = []; let p = 1; for (let k = 0; k < n; k++) { p += st[k]; out.push([p, p + bl[k] - 1]); p += bl[k]; } return out;
    };
    const cols = cut(34, 4, 4), rows = cut(19, 3, 3), blocks = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) blocks.push({ c, r, x0: cols[c][0], x1: cols[c][1], y0: rows[r][0], y1: rows[r][1], kind: '' });
    const at = (c, r) => blocks[r * 4 + c], letters = [];

    /* ways to build a block */
    const solid = (b) => {
      fill(b.x0, b.y0, b.x1, b.y1, '#');
      for (let k = int(1, 2); k > 0; k--) {             // doorways deep enough to stand in
        const s = int(0, 3); if (s < 2) g[s ? b.y1 : b.y0][int(b.x0 + 1, b.x1 - 1)] = '.'; else g[int(b.y0 + 1, b.y1 - 1)][s === 2 ? b.x0 : b.x1] = '.';
      }
    };
    const pillars = (b) => { for (let y = b.y0; y <= b.y1; y += 2) for (let x = b.x0; x <= b.x1; x += 2) g[y][x] = '#'; };
    const alley = (b, vert, p) => { fill(b.x0, b.y0, b.x1, b.y1, '#'); if (vert) fill(p, b.y0, p, b.y1, '.'); else fill(b.x0, p, b.x1, p, '.'); };
    const court = (b, side = int(0, 3)) => {            // a yard with one door and a letter box at the far end
      fill(b.x0, b.y0, b.x1, b.y1, '#'); fill(b.x0 + 1, b.y0 + 1, b.x1 - 1, b.y1 - 1, '.');
      const d = side < 2 ? [int(b.x0 + 1, b.x1 - 1), side ? b.y1 : b.y0] : [side === 2 ? b.x0 : b.x1, int(b.y0 + 1, b.y1 - 1)]; g[d[1]][d[0]] = '.';
      if (b.x1 - b.x0 > 8 && b.y1 - b.y0 > 3) for (let x = b.x0 + 3; x < b.x1 - 2; x += 3) g[b.y0 + 2][x] = '#';
      let best = null, bd = -1; for (let y = b.y0 + 1; y < b.y1; y++) for (let x = b.x0 + 1; x < b.x1; x++) { const q = Math.abs(x - d[0]) + Math.abs(y - d[1]); if (g[y][x] === '.' && q > bd) { bd = q; best = [x, y]; } }
      return best;
    };

    let gate = pick([[34, 19], [34, 19], [34, 1], [1, 19]]), tower = null; const watchers = [], speed = () => int(13, 17) / 10;
    const loop = (x0, y0, x1, y1) => {                  // walk round a block, either way, starting far from the courier
      let L = [[x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x1 + 1, y1 + 1], [x0 - 1, y1 + 1]]; if (R() < 0.5) L.reverse();
      const far = L.map((p, i) => [p[0] + p[1], i]).filter(q => q[0] > 12), s = (far.length ? pick(far) : [0, 2])[1]; return L.slice(s).concat(L.slice(0, s));
    };

    /* the centrepiece of the day takes the two middle blocks */
    const mid = [at(1, 1), at(2, 1)];
    if (th.id === 'tower') {
      const cx = (mid[0].x0 + mid[1].x1) >> 1, cy = (mid[0].y0 + mid[0].y1) >> 1; mid.forEach(b => { b.kind = 'plaza'; });
      for (const [dx, dy] of [[4, 0], [-4, 0], [3, 2], [3, -2], [-3, 2], [-3, -2], [0, 3], [0, -3], [7, 1], [-7, -1], [7, -1], [-7, 1]]) if (g[cy + dy] && g[cy + dy][cx + dx] === '.') g[cy + dy][cx + dx] = '#';
      g[cy][cx] = 'H'; tower = { omega: pick([1.3, 1.5, 1.7]), arms: 2, width: 0.11 };
    } else if (th.id === 'ring') {
      const x0 = mid[0].x0, x1 = mid[1].x1, y0 = mid[0].y0, y1 = mid[0].y1; mid.forEach(b => { b.kind = 'keep'; });
      fill(x0, y0, x1, y1, '#'); fill(x0 + 1, y0 + 1, x1 - 1, y1 - 1, '.');
      const up = R() < 0.5, b = at(int(1, 2), up ? 0 : 2), dx = int(b.x0 + 1, b.x1 - 1); g[up ? y0 : y1][dx] = '.'; alley(b, true, dx); b.kind = 'alley';   // a lane that points at the door
      const inner = [x1 - 1, x0 + 1].sort((p, q) => Math.abs(q - dx) - Math.abs(p - dx)); gate = [inner[0], y0 + 1]; letters.push([inner[1], y1 - 1]);
      const C = [[x0 - 1, y1 + 1], [x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x1 + 1, y1 + 1]], len = [y1 - y0 + 2, x1 - x0 + 2, y1 - y0 + 2, x1 - x0 + 2], per = 2 * (len[0] + len[1]), n = Math.max(3, Math.round(per / 9)), v = int(16, 18) / 10;
      for (let i = 0; i < n; i++) {
        let d = Math.round(i * per / n), k = 0; while (d >= len[k]) { d -= len[k]; k++; }
        const a = C[k], z = C[(k + 1) % 4], p = [a[0] + Math.sign(z[0] - a[0]) * d, a[1] + Math.sign(z[1] - a[1]) * d], r = [p]; for (let q = 1; q <= 4; q++) r.push(C[(k + q) % 4]);
        watchers.push({ route: r.filter((v_, j) => !j || v_[0] !== r[j - 1][0] || v_[1] !== r[j - 1][1]), speed: v });
      }
    }

    /* now and then two neighbours have grown into one big house */
    for (let k = int(1, 3); k > 0; k--) { const b = pick(blocks), n = b.c < 3 ? at(b.c + 1, b.r) : null; if (!n || b.kind || n.kind || b.big || n.big || b.c + b.r === 0) continue; b.x1 = n.x1; b.big = true; n.kind = 'gone'; }

    /* letters go to yards spread over the town, everything else becomes houses, lanes and arcades */
    const free = blocks.filter(b => !b.kind), want = 4 - letters.length, chosen = [];
    while (chosen.length < want) {
      let best = null, bs = -1; for (const b of free) { if (chosen.includes(b)) continue; const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2, ds = chosen.map(o => Math.abs(mx - (o.x0 + o.x1) / 2) + Math.abs(my - (o.y0 + o.y1) / 2)).concat([mx + my + 4]), s = Math.min(...ds) + R() * 9; if (s > bs) { bs = s; best = b; } }
      chosen.push(best); best.kind = 'court'; letters.push(court(best));
    }
    for (const b of blocks) if (!b.kind) { const k = R(); if (k < 0.45) { b.kind = 'solid'; solid(b); } else if (k < 0.75) { b.kind = 'alley'; const vert = R() < 0.6; alley(b, vert, vert ? int(b.x0 + 1, b.x1 - 1) : int(b.y0 + 1, b.y1 - 1)); } else { b.kind = 'pillars'; pillars(b); } }

    if (th.id === 'mirror') {
      const M = blocks.filter(b => b.kind !== 'pillars' && b.kind !== 'gone');
      for (let k = 0; k < 5; k++) { const b = pick(M), c = int(0, 3), x = c & 1 ? b.x1 : b.x0, y = c & 2 ? b.y1 : b.y0; if (g[y][x] === '#') g[y][x] = c === 0 || c === 3 ? '/' : '\\'; }     // bevelled corners send a look round the corner
      for (let k = 0; k < 4; k++) { const b = pick(M), y = R() < 0.5 ? b.y0 : b.y1; for (let x = b.x0 + 1; x < b.x1; x++) if (g[y][x] === '#') g[y][x] = 'M'; }
    }

    /* watchers walk round one block, or round two neighbours */
    const beats = []; for (const b of blocks) if (b.c + b.r > 0 && b.kind !== 'gone') { beats.push([b, b]); for (const n of [b.c < 3 && at(b.c + 1, b.r), b.r < 2 && at(b.c, b.r + 1)]) if (n && n.kind !== 'gone') beats.push([b, n]); }
    const used = new Set(th.id === 'ring' || th.id === 'tower' ? mid : []);
    if (th.id === 'tower') watchers.push({ route: loop(mid[0].x0, mid[0].y0, mid[1].x1, mid[1].y1), speed: speed() });
    for (let tries = 0, n = 0; n < th.n && tries < 200; tries++) {
      const [a, b] = pick(beats); if (used.has(a) || used.has(b)) continue; used.add(a); used.add(b); n++;
      watchers.push({ route: loop(Math.min(a.x0, b.x0), Math.min(a.y0, b.y0), Math.max(a.x1, b.x1), Math.max(a.y1, b.y1)), speed: speed() });
    }

    /* street lamps at the crossings */
    const lamps = {}, cross = []; for (let k = 0; k <= 4; k++) for (let j = 0; j <= 3; j++) cross.push([k < 4 ? cols[k][0] - 1 : 33, j < 3 ? rows[j][0] - 1 : 18]);
    for (let k = 0; k < th.lamps; k++) { const [q] = cross.splice(int(0, cross.length - 1), 1); if (g[q[1]][q[0]] === '.' && q[0] + q[1] > 6) { g[q[1]][q[0]] = 'L'; lamps[q[0] + ',' + q[1]] = [int(22, 40) / 10, int(11, 20) / 10, int(0, 20) / 10]; } }
    letters.forEach(q => { g[q[1]][q[0]] = 'B'; }); g[1][1] = 'P'; g[gate[1]][gate[0]] = 'X';

    /* turn the town round so that days do not all start in the same corner */
    const fx = R() < 0.5, fy = R() < 0.5, X = (x) => (fx ? 35 - x : x), Y = (y) => (fy ? 20 - y : y);
    let map = g.map(r => (fx ? r.slice().reverse() : r).join('')); if (fy) map.reverse();
    if (fx !== fy) map = map.map(r => r.replace(/[\\/]/g, (c) => (c === '/' ? '\\' : '/')));
    const flip = {}; for (const k in lamps) { const [x, y] = k.split(',').map(Number); flip[X(x) + ',' + Y(y)] = lamps[k]; }
    const ct = pick(th.c), date = this.dateOf(day);
    return {
      id: 'daily-' + date, daily: day, attempt, theme: th.id, name: this.A[Math.floor(NR() * this.A.length)] + this.B[Math.floor(NR() * this.B.length)], en: date, tag: th.name, ct, par: 90,
      story: th.note, lesson: `今天的光速是每秒 ${ct} 格。` + (ct < DASH ? '冲刺每秒 6.2 格，已经超过光：你会甩开自己的影像，守望者会先看到你到达，再看到你出发。' : `离你 ${ct} 格远的守望者，你看到的是他 1 秒前的样子。`),
      abilities: { dash: true, watch: true, blink: !!th.blink }, map, lamps: flip, tower,
      watchers: watchers.map(w => ({ route: w.route.map(([x, y]) => [X(x), Y(y)]), speed: w.speed })), tips: [[0, `今日街区 · <em>${th.name}</em>。${th.note}`]]
    };
  },

  /* is this map playable at all? cheap checks before the solver gets to work */
  sound(def) {
    if (def.map.length !== 21 || def.map.some(r => r.length !== 36)) return false;
    const g = Game.headless(def), W = g.world, s = g.tileOf(g.player.x, g.player.y), k = g.gate ? g.gate.ty * W.w + g.gate.tx : -1; if (k < 0 || g.boxes.length !== 4) return false;
    W.g[k] = T.FLOOR; const ok = g.boxes.every(b => { const q = g.tileOf(b.x, b.y); return g.bfs(s[0], s[1], q[0], q[1]); }) && g.bfs(s[0], s[1], g.gate.tx, g.gate.ty); W.g[k] = T.GATE; if (!ok) return false;
    if (def.watchers.some(w => w.route.some(q => W.solid(q[0], q[1])))) return false;
    for (let i = 0; i < 240; i++) { g.update(1 / 60); if (g.stats.seen > 0 || g.mode !== 'play') return false; }      // four quiet seconds to look around
    return true;
  },
  parFor(time) { return Math.ceil(time * 1.5 / 5) * 5; },
  /* the good attempt of a day: from the table, or found here with the solver */
  known(day) { const s = typeof DAILY_TABLE === 'string' ? DAILY_TABLE.slice(day * 2, day * 2 + 2) : ''; if (day < 0 || s.length < 2 || s === 'zz') return null; const def = this.make(day, parseInt(s[0], 36)); def.par = parseInt(s[1], 36) * 5; return def; }
};
