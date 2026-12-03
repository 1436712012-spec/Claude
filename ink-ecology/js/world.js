/* 墨迹生态 · world — the ecosystem simulation.
 * DOM-free so it can run headless under Node for balance testing.
 *
 * 苔 moss dots grow where the drifting "water-vapour" field is damp and where
 * dead creatures have dissolved into the paper (fertility). Creatures graze,
 * hunt, flee, court, age, and reproduce by copying their stroke with small
 * edits; when a lineage drifts far enough from its founder it becomes a new
 * species with its own name and colour. */
(function (G) {
  'use strict';
  const Ink = G.Ink;
  const U = Ink.util, Gm = Ink.genome;
  const { clamp, rand, gauss, lerp, smoothstep, wrapAngle, fbm01, noise3 } = U;

  const CFG = {
    dt: 1 / 30,
    cap: 230,               // creature population ceiling (performance + balance)
    plantValue: 4.4,        // energy in a fully grown moss dot
    plantGrow: 0.12,        // growth per second (0..1)
    plantRate: 40,          // spawn attempts per second per megapixel
    plantCapPerMpx: 560,
    plantCapMax: 1500,
    fertCell: 40,
    specThreshold: 0.28,    // genome distance from founder → new species
    mateDist: 0.2,          // max genome distance to court within a species
    hybridDist: 0.1, 
    year: 240,              // seconds of sim time per year (24 solar terms × 10s)       // max distance to court a *different* species
  };

  const TERMS = ['立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至', '小暑', '大暑',
    '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至', '小寒', '大寒'];

  /* ---------- uniform grid for neighbour queries ---------- */
  class Grid {
    constructor(cell) { this.cell = cell; this.cols = 1; this.rows = 1; this.head = new Int32Array(1); this.next = new Int32Array(16); }
    reset(w, h, n) {
      this.cols = Math.max(1, Math.ceil(w / this.cell) + 1);
      this.rows = Math.max(1, Math.ceil(h / this.cell) + 1);
      const sz = this.cols * this.rows;
      if (this.head.length < sz) this.head = new Int32Array(sz);
      this.head.fill(-1, 0, sz);
      if (this.next.length < n) this.next = new Int32Array(Math.max(n, this.next.length * 2));
    }
    insert(i, x, y) {
      const cx = clamp((x / this.cell) | 0, 0, this.cols - 1), cy = clamp((y / this.cell) | 0, 0, this.rows - 1);
      const k = cy * this.cols + cx;
      this.next[i] = this.head[k];
      this.head[k] = i;
    }
    query(x, y, r, fn) {
      const c = this.cell;
      const x0 = clamp(((x - r) / c) | 0, 0, this.cols - 1), x1 = clamp(((x + r) / c) | 0, 0, this.cols - 1);
      const y0 = clamp(((y - r) / c) | 0, 0, this.rows - 1), y1 = clamp(((y + r) / c) | 0, 0, this.rows - 1);
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          for (let i = this.head[gy * this.cols + gx]; i !== -1; i = this.next[i]) fn(i);
        }
      }
    }
  }

  /* ---------- derived physiology from traits ---------- */
  function derive(c) {
    const tr = c.g.tr;
    const s = c.g.R / 20, s2 = s * s;
    c.R = c.g.R;
    c.maxE = 26 * s2 + 10;
    c.maxSpeed = (30 + 92 * tr.swift) * (1.1 - 0.42 * tr.shell) * Math.pow(s, 0.25) * (1 - 0.1 * tr.diet);
    c.turn = 1.4 + 4.4 * tr.agile;
    c.senseR = c.R * 1.4 + 72 + 160 * tr.sense;
    c.diet = tr.diet;
    c.herbEff = c.diet > 0.94 ? 0 : Math.pow(1 - c.diet, 1.3);
    c.meatEff = 0.9 * Math.pow(c.diet, 0.6);
    c.atk = (0.3 + 1.25 * tr.fang) * s;
    c.armor = tr.shell;
    c.basal = 0.2 * s2 * (1 + 0.55 * tr.sense + 0.45 * tr.fang + 0.35 * tr.shell) + 0.06;
    c.moveCost = 0.32 * s2 * (0.55 + 0.8 * tr.swift);
    c.mature = 10 + 9 * tr.size + 3 * tr.diet;
    c.maxAge = 75 + 65 * tr.size + rand() * 25;
  }

  class World {
    constructor(w, h) {
      this.cfg = CFG;
      this.w = w; this.h = h;
      this.t = 0;
      this.creatures = [];
      this.pending = [];
      this.nextId = 1;
      this.species = new Map();
      this.speciesOrder = [];
      this.nextSpecies = 1;
      this.PMAX = CFG.plantCapMax;
      this.px = new Float32Array(this.PMAX);
      this.py = new Float32Array(this.PMAX);
      this.pe = new Float32Array(this.PMAX);
      this.ps = new Uint16Array(this.PMAX);
      this.pa = new Float32Array(this.PMAX); // age; moss withers after its lifespan
      this.pn = 0;
      this.plantAcc = 0;
      this.cgrid = new Grid(56);
      this.pgrid = new Grid(40);
      this.events = [];
      this.history = [];
      this.histInterval = 1;
      this.histAcc = 0;
      this.secAcc = 0;
      this.stats = { births: 0, deaths: 0, kills: 0, maxGen: 0, speciations: 0, hybrids: 0, drawn: 0, peakPop: 0, peakAlive: 0 };
      this.term = -1;
      this.season = this.seasonAt(0);
      this.initFert();
    }

    /* the turning year: warmth peaks at midsummer, bottoms out in deep winter */
    seasonAt(t) {
      const yr = CFG.year;
      const p = (t % yr) / yr;
      const warmth = 0.5 + 0.5 * Math.cos(2 * Math.PI * (p - 0.375));
      const bloom = Math.exp(-Math.pow((p - 0.1) / 0.09, 2)); // the spring flush after 立春
      return {
        p, warmth, bloom,
        year: Math.floor(t / yr) + 1,
        term: Math.floor(p * 24) % 24,
        name: TERMS[Math.floor(p * 24) % 24],
        quarter: Math.floor(p * 4) % 4, // 0 春 1 夏 2 秋 3 冬
        grow: 0.22 + 1.2 * warmth + 0.9 * bloom,
        cold: 1 - warmth,
      };
    }

    initFert() {
      const c = CFG.fertCell;
      this.fc = Math.ceil(this.w / c) + 1;
      this.fr = Math.ceil(this.h / c) + 1;
      this.fert = new Float32Array(this.fc * this.fr);
      this.fertTmp = new Float32Array(this.fc * this.fr);
      this.food = new Float32Array(this.fc * this.fr);
      this.foodTmp = new Float32Array(this.fc * this.fr);
    }
    resize(w, h) {
      const oldF = this.fert, ofc = this.fc, ofr = this.fr;
      this.w = w; this.h = h;
      this.initFert();
      for (let y = 0; y < Math.min(ofr, this.fr); y++)
        for (let x = 0; x < Math.min(ofc, this.fc); x++) this.fert[y * this.fc + x] = oldF[y * ofc + x];
      for (const c of this.creatures) { c.x = clamp(c.x, 4, w - 4); c.y = clamp(c.y, 4, h - 4); }
      let k = 0;
      for (let i = 0; i < this.pn; i++) {
        if (this.px[i] < w && this.py[i] < h) {
          this.px[k] = this.px[i]; this.py[k] = this.py[i]; this.pe[k] = this.pe[i]; this.ps[k] = this.ps[i]; this.pa[k] = this.pa[i]; k++;
        }
      }
      this.pn = k;
    }
    fertAt(x, y) {
      const c = CFG.fertCell;
      return this.fert[clamp((y / c) | 0, 0, this.fr - 1) * this.fc + clamp((x / c) | 0, 0, this.fc - 1)];
    }
    foodAt(x, y) {
      const c = CFG.fertCell;
      return this.food[clamp((y / c) | 0, 0, this.fr - 1) * this.fc + clamp((x / c) | 0, 0, this.fc - 1)];
    }
    addFert(x, y, amount, radius) {
      const c = CFG.fertCell;
      const r = Math.max(1, Math.ceil(radius / c));
      const cx = (x / c) | 0, cy = (y / c) | 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const gx = cx + dx, gy = cy + dy;
          if (gx < 0 || gy < 0 || gx >= this.fc || gy >= this.fr) continue;
          const f = Math.exp(-(dx * dx + dy * dy) / (r * r * 0.6));
          const k = gy * this.fc + gx;
          this.fert[k] = Math.min(2, this.fert[k] + amount * f);
        }
      }
    }

    /* ---------- species ---------- */
    addSpecies(genome, pigment, parent, opts) {
      opts = opts || {};
      const id = this.nextSpecies++;
      const p = parent ? this.species.get(parent) : null;
      let name = Gm.nameFor(genome.tr, pigment, Gm.nameSeed(genome));
      name = this.uniqueName(name);
      const sp = {
        id, name, pigment,
        dh: p ? clamp(p.dh + gauss() * 13, -55, 55) : 0,
        dl: p ? clamp(p.dl + gauss() * 4.5, -14, 14) : 0,
        parent: parent || 0,
        parent2: opts.parent2 || 0,
        founder: Gm.clone(genome),
        rep: genome,
        born: this.t,
        extinct: null,
        count: 0, peak: 0, total: 0, maxGen: 0, minGen: opts.gen || 0, kills: 0,
        fromUser: !!opts.fromUser,
        hybrid: !!opts.parent2,
        firstKill: false,
        milestones: {},
      };
      this.species.set(id, sp);
      this.speciesOrder.push(id);
      return sp;
    }
    uniqueName(name) {
      const taken = new Set();
      for (const s of this.species.values()) taken.add(s.name);
      if (!taken.has(name)) return name;
      const stems = '乙丙丁戊己庚辛壬癸';
      for (const ch of stems) if (!taken.has(name + '·' + ch)) return name + '·' + ch;
      return name + '·' + (this.nextSpecies);
    }
    color(sp) { return sp; } // colour resolved by the renderer per theme

    /* ---------- creatures ---------- */
    makeCreature(g, sp, x, y, a, gen) {
      const c = {
        id: this.nextId++, sp: sp.id, gen: gen || 0, g,
        x, y, a, v: 0, e: 0, age: 0,
        phase: rand() * Math.PI * 2, angVel: 0, bend: 0,
        wanderA: a, thinkT: rand() * 0.2, state: 'wander',
        tx: 0, ty: 0, prey: null, mate: null, fleeA: 0,
        ready: false, readyT: 0, cd: 0, eatCD: 0, hurt: 0, biteT: 0,
        digest: 0, chaseT: 0, tired: 0, searching: false,
        fx: 0, fy: 0, dead: false, birth: 0, drawn: null, trailT: rand() * 0.2,
        selected: false,
      };
      derive(c);
      return c;
    }
    register(c) {
      const sp = this.species.get(c.sp);
      sp.count++; sp.total++;
      sp.peak = Math.max(sp.peak, sp.count);
      sp.maxGen = Math.max(sp.maxGen, c.gen);
      sp.rep = c.g;
      this.stats.maxGen = Math.max(this.stats.maxGen, c.gen);
      this.pending.push(c);
    }
    /* a creature the player just painted: founder of a new species */
    spawnDrawn(g, pigment, x, y) {
      const sp = this.addSpecies(g, pigment, 0, { fromUser: true });
      const c = this.makeCreature(g, sp, x, y, g.angle, 0);
      c.e = c.maxE * 0.8;
      c.birth = 1; // birth animation running (render morphs from the drawn stroke)
      c.drawn = g.drawn || null;
      this.stats.drawn++;
      this.register(c);
      this.events.push({ type: 'drawn', c, sp });
      return c;
    }
    spawnCode(g, pigment, x, y) {
      const sp = this.addSpecies(g, pigment, 0, { fromUser: true });
      const c = this.makeCreature(g, sp, x, y, rand() * Math.PI * 2, 0);
      c.e = c.maxE * 0.8;
      this.register(c);
      this.events.push({ type: 'drawn', c, sp, imported: true });
      return c;
    }

    reproduce(c, mate) {
      const parentSp = this.species.get(c.sp);
      let g, hybrid = false;
      if (mate) {
        g = Gm.cross(c.g, mate.g);
        hybrid = mate.sp !== c.sp;
      } else {
        g = Gm.mutate(c.g, 1);
      }
      const gen = Math.max(c.gen, mate ? mate.gen : 0) + 1;
      let sp = parentSp;
      if (hybrid) {
        sp = this.addSpecies(g, parentSp.pigment, c.sp, { parent2: mate.sp, gen });
        this.stats.hybrids++;
        this.stats.speciations++;
        this.events.push({ type: 'speciate', sp, parent: parentSp, parent2: this.species.get(mate.sp), hybrid: true, x: c.x, y: c.y });
      } else if (Gm.genomeDist(parentSp.founder, g) > CFG.specThreshold) {
        sp = this.addSpecies(g, parentSp.pigment, c.sp, { gen });
        this.stats.speciations++;
        this.events.push({ type: 'speciate', sp, parent: parentSp, x: c.x, y: c.y });
      }
      const tailX = c.x - Math.cos(c.a) * c.R * 0.9, tailY = c.y - Math.sin(c.a) * c.R * 0.9;
      const child = this.makeCreature(g, sp, clamp(tailX, 6, this.w - 6), clamp(tailY, 6, this.h - 6), c.a + Math.PI + gauss() * 0.8, gen);
      const share = 0.4 * c.maxE;
      c.e -= share + 0.1 * c.maxE;
      let gift = share;
      if (mate) {
        mate.e -= 0.22 * mate.maxE;
        gift += 0.16 * mate.maxE;
        mate.cd = 8 + 6 * mate.g.tr.size;
        mate.readyT = 0;
        mate.state = 'wander';
      }
      child.e = Math.min(child.maxE * 0.9, gift);
      c.cd = 9 + 7 * c.g.tr.size + 4 * c.diet + rand() * 3;
      c.readyT = 0;
      c.state = 'wander';
      this.stats.births++;
      this.register(child);
      this.events.push({ type: 'birth', c: child, parent: c, sexual: !!mate, hybrid, x: child.x, y: child.y });
      return child;
    }

    die(c, cause, killer) {
      if (c.dead) return;
      c.dead = true;
      c.cause = cause;
      const sp = this.species.get(c.sp);
      sp.count--;
      this.stats.deaths++;
      this.addFert(c.x, c.y, 0.35 + c.R / 40, c.R * 2.2);
      this.events.push({ type: 'death', c, cause, killer, x: c.x, y: c.y });
      if (killer) {
        this.stats.kills++;
        const ks = this.species.get(killer.sp);
        ks.kills++;
        this.events.push({ type: 'kill', killer, victim: c, first: !ks.firstKill, x: c.x, y: c.y });
        ks.firstKill = true;
      }
      if (sp.count <= 0) {
        sp.count = 0;
        sp.extinct = this.t;
        this.events.push({ type: 'extinct', sp, x: c.x, y: c.y });
      }
    }

    /* ---------- plants ---------- */
    addPlant(x, y, e) {
      if (this.pn >= this.PMAX) return false;
      const i = this.pn++;
      this.px[i] = x; this.py[i] = y; this.pe[i] = e === undefined ? 0.15 : e;
      this.ps[i] = (rand() * 65535) | 0;
      this.pa[i] = -rand() * 40;
      return true;
    }
    removePlant(i) {
      const j = --this.pn;
      if (i !== j) { this.px[i] = this.px[j]; this.py[i] = this.py[j]; this.pe[i] = this.pe[j]; this.ps[i] = this.ps[j]; this.pa[i] = this.pa[j]; }
    }
    plantCap() { return Math.min(this.PMAX, Math.round(CFG.plantCapPerMpx * (this.w * this.h) / 1e6)); }
    dampAt(x, y) { return smoothstep(0.42, 0.7, fbm01(x * 0.0032, y * 0.0032, this.t * 0.011)); }
    seedPlants(n) {
      let tries = 0;
      while (n > 0 && tries++ < n * 30) {
        const x = rand() * this.w, y = rand() * this.h;
        if (rand() < 0.08 + 0.92 * this.dampAt(x, y)) {
          const k = 2 + ((rand() * 5) | 0);
          for (let j = 0; j < k && n > 0; j++, n--) this.addPlant(clamp(x + gauss() * 14, 2, this.w - 2), clamp(y + gauss() * 14, 2, this.h - 2), 0.4 + rand() * 0.6);
        }
      }
    }
    sprayMoss(x, y, r, n) {
      for (let k = 0; k < n; k++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r;
        const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        if (px > 2 && py > 2 && px < this.w - 2 && py < this.h - 2) this.addPlant(px, py, 0.25 + rand() * 0.5);
      }
      this.addFert(x, y, 0.25, r);
    }
    growPlants(dt) {
      const cap = this.plantCap();
      const S = this.season;
      this.plantAcc += CFG.plantRate * S.grow * (this.w * this.h) / 1e6 * dt;
      while (this.plantAcc >= 1) {
        this.plantAcc -= 1;
        if (this.pn >= cap) { this.plantAcc = 0; break; }
        let x, y;
        if (this.pn > 0 && rand() < 0.6) {
          const j = (rand() * this.pn) | 0;
          x = this.px[j] + gauss() * 15; y = this.py[j] + gauss() * 15;
        } else { x = rand() * this.w; y = rand() * this.h; }
        if (x < 3 || y < 3 || x > this.w - 3 || y > this.h - 3) continue;
        const p = 0.16 + 0.8 * this.dampAt(x, y) + 0.55 * this.fertAt(x, y);
        if (rand() < p) this.addPlant(x, y, 0.12);
      }
      const g = CFG.plantGrow * dt * (0.3 + 0.9 * S.warmth + 0.4 * S.bloom);
      const ageRate = 1 + 1.0 * S.cold * S.cold; // frost withers moss early
      for (let i = this.pn - 1; i >= 0; i--) {
        this.pa[i] += dt * ageRate;
        if (this.pa[i] > 110 + (this.ps[i] % 90)) { this.removePlant(i); continue; }
        if (this.pe[i] < 1) this.pe[i] = Math.min(1, this.pe[i] + g * (0.6 + 0.8 * Math.min(1, this.fertAt(this.px[i], this.py[i]) + 0.4)));
      }
    }
    tickFert() {
      // once per second: slow decay + diffusion
      const f = this.fert, t = this.fertTmp, W = this.fc, H = this.fr;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const k = y * W + x;
          const l = f[x > 0 ? k - 1 : k], r = f[x < W - 1 ? k + 1 : k], u = f[y > 0 ? k - W : k], d = f[y < H - 1 ? k + W : k];
          t[k] = (f[k] * 0.6 + (l + r + u + d) * 0.1) * 0.985;
        }
      }
      this.fert.set(t);
      // moss density map, blurred so creatures can smell pastures from afar
      const fd = this.food, ft = this.foodTmp, c = CFG.fertCell;
      fd.fill(0);
      for (let i = 0; i < this.pn; i++) {
        const k = clamp((this.py[i] / c) | 0, 0, H - 1) * W + clamp((this.px[i] / c) | 0, 0, W - 1);
        fd[k] += this.pe[i];
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const k = y * W + x;
          ft[k] = fd[k] * 0.4 + (fd[x > 0 ? k - 1 : k] + fd[x < W - 1 ? k + 1 : k] + fd[y > 0 ? k - W : k] + fd[y < H - 1 ? k + W : k]) * 0.15;
        }
        fd.set(ft);
      }
    }

    /* ---------- player tools ---------- */
    wash(x, y, r, dt) {
      const r2 = r * r;
      for (const c of this.creatures) {
        if (c.dead || c.birth > 0) continue;
        const dx = c.x - x, dy = c.y - y;
        if (dx * dx + dy * dy < r2) {
          c.e -= (14 + c.maxE * 0.9) * dt;
          c.hurt = 0.3;
          const d = Math.hypot(dx, dy) || 1;
          c.x += (dx / d) * 40 * dt; c.y += (dy / d) * 40 * dt;
          if (c.e <= 0) this.die(c, 'wash');
        }
      }
      for (let i = this.pn - 1; i >= 0; i--) {
        const dx = this.px[i] - x, dy = this.py[i] - y;
        if (dx * dx + dy * dy < r2 && rand() < dt * 6) this.removePlant(i);
      }
    }
    creatureAt(x, y, slack) {
      let best = null, bd = 1e9;
      for (const c of this.creatures) {
        if (c.dead) continue;
        const d = Math.hypot(c.x - x, c.y - y) - c.R - (slack || 0);
        if (d < 0 && d < bd) { bd = d; best = c; }
      }
      return best;
    }

    /* ---------- the main step ---------- */
    step(dt) {
      this.t += dt;
      this.season = this.seasonAt(this.t);
      if (this.season.term !== this.term) {
        const first = this.term === -1;
        this.term = this.season.term;
        if (!first) this.events.push({ type: 'term', season: this.season });
      }
      const cs = this.creatures;
      // spatial indices
      this.cgrid.reset(this.w, this.h, cs.length + 8);
      for (let i = 0; i < cs.length; i++) this.cgrid.insert(i, cs[i].x, cs[i].y);
      this.pgrid.reset(this.w, this.h, this.pn + 8);
      for (let i = 0; i < this.pn; i++) this.pgrid.insert(i, this.px[i], this.py[i]);

      for (let i = 0; i < cs.length; i++) {
        const c = cs[i];
        if (c.dead) continue;
        if (c.birth > 0) { c.birth = Math.max(0, c.birth - dt / 0.9); continue; }
        this.updateCreature(c, dt);
      }
      this.separate();
      this.growPlants(dt);

      // compact & add newborns
      let k = 0;
      for (let i = 0; i < cs.length; i++) if (!cs[i].dead) cs[k++] = cs[i];
      cs.length = k;
      if (this.pending.length) { for (const c of this.pending) cs.push(c); this.pending.length = 0; }
      this.stats.peakPop = Math.max(this.stats.peakPop, cs.length);

      this.secAcc += dt;
      if (this.secAcc >= 1) { this.secAcc -= 1; this.tickFert(); this.checkMilestones(); }
      this.histAcc += dt;
      if (this.histAcc >= this.histInterval) { this.histAcc -= this.histInterval; this.sample(); }
    }

    flushPending() {
      if (this.pending.length) { for (const c of this.pending) this.creatures.push(c); this.pending.length = 0; }
    }

    checkMilestones() {
      let alive = 0;
      for (const sp of this.species.values()) {
        if (sp.count <= 0) continue;
        alive++;
        for (const n of [20, 50, 100]) if (sp.count >= n && !sp.milestones['p' + n]) { sp.milestones['p' + n] = 1; this.events.push({ type: 'thrive', sp, n }); }
        for (const g of [10, 25, 50, 100, 200]) if (sp.maxGen >= g && !sp.milestones['g' + g]) { sp.milestones['g' + g] = 1; this.events.push({ type: 'generation', sp, n: g }); }
      }
      this.stats.peakAlive = Math.max(this.stats.peakAlive, alive);
    }

    sample() {
      const counts = {};
      for (const sp of this.species.values()) if (sp.count > 0) counts[sp.id] = sp.count;
      this.history.push({ t: this.t, counts });
      if (this.history.length > 360) {
        // halve resolution, keep the whole story
        const h = [];
        for (let i = 0; i + 1 < this.history.length; i += 2) {
          const a = this.history[i], b = this.history[i + 1], m = {};
          for (const id in a.counts) m[id] = a.counts[id];
          for (const id in b.counts) m[id] = Math.max(m[id] || 0, b.counts[id]);
          h.push({ t: b.t, counts: m });
        }
        this.history = h;
        this.histInterval *= 2;
      }
    }

    aliveSpecies() {
      const out = [];
      for (const sp of this.species.values()) if (sp.count > 0) out.push(sp);
      return out;
    }

    /* ---------- behaviour ---------- */
    think(c) {
      const cs = this.creatures;
      const R = c.R, senseR = c.senseR, s2 = senseR * senseR;
      let fx = 0, fy = 0, threat = false;
      let prey = null, preyScore = 0, mate = null, mateD = 1e9;
      const hungry = c.e < c.maxE * 0.92;
      const canHunt = c.diet > 0.3 && c.digest <= 0 && c.tired <= 0 && c.e < c.maxE * (0.45 + 0.25 * (1 - c.diet));
      const sp = this.species.get(c.sp);
      this.cgrid.query(c.x, c.y, senseR, (j) => {
        const o = cs[j];
        if (o === c || o.dead || o.birth > 0) return;
        const dx = o.x - c.x, dy = o.y - c.y, d2 = dx * dx + dy * dy;
        if (d2 > s2) return;
        const d = Math.sqrt(d2) + 0.01;
        if (o.sp !== c.sp && o.diet > 0.3 && o.R * 1.35 > R && d < senseR && o.diet > c.diet * 0.7) {
          const w = (senseR - d) / senseR;
          fx -= (dx / d) * w; fy -= (dy / d) * w;
          threat = true;
        }
        if (canHunt && o.sp !== c.sp && o.R < R * 1.35) {
          const score = ((0.6 + o.R / R) * (1 - 0.55 * o.armor)) / (d + 25);
          if (score > preyScore) { preyScore = score; prey = o; }
        }
        if (c.ready && o.ready && d < mateD) {
          const lim = o.sp === c.sp ? CFG.mateDist : CFG.hybridDist;
          if (Gm.genomeDist(c.g, o.g) < lim) { mate = o; mateD = d; }
        }
      });
      // food
      let bestPlant = -1, bestPS = 0;
      if (c.herbEff > 0.12 && hungry) {
        const r = Math.min(senseR, 220);
        const r2 = r * r;
        this.pgrid.query(c.x, c.y, r, (j) => {
          const dx = this.px[j] - c.x, dy = this.py[j] - c.y, d2 = dx * dx + dy * dy;
          if (d2 > r2) return;
          const sc = (this.pe[j] + 0.15) / (Math.sqrt(d2) + 18);
          if (sc > bestPS) { bestPS = sc; bestPlant = j; }
        });
      }
      // gentle drift current (curl noise)
      const e = 30, ns = 0.0021, tz = this.t * 0.02;
      const n1 = noise3(c.x * ns, (c.y + e) * ns, tz), n2 = noise3(c.x * ns, (c.y - e) * ns, tz);
      const n3 = noise3((c.x + e) * ns, c.y * ns, tz), n4 = noise3((c.x - e) * ns, c.y * ns, tz);
      c.fx = (n1 - n2) * 260; c.fy = -(n3 - n4) * 260;

      c.prey = null; c.mate = null;
      if (threat && !(c.state === 'hunt' && c.diet > 0.8)) {
        c.state = 'flee';
        c.fleeA = Math.atan2(fy, fx);
      } else if (mate) {
        c.state = 'mate'; c.mate = mate;
      } else if (prey && (c.diet >= 0.55 || bestPlant < 0 || preyScore * 3 > bestPS)) {
        c.state = 'hunt'; c.prey = prey;
      } else if (bestPlant >= 0) {
        c.state = 'graze'; c.tx = this.px[bestPlant]; c.ty = this.py[bestPlant];
      } else {
        c.state = 'wander';
        if (c.herbEff > 0.12) {
          // smell the paper: drift toward damp, fertile ground where moss grows
          const look = 90 + c.R * 2;
          const aL = c.a - 0.7, aR = c.a + 0.7;
          const xL = clamp(c.x + Math.cos(aL) * look, 0, this.w), yL = clamp(c.y + Math.sin(aL) * look, 0, this.h);
          const xR = clamp(c.x + Math.cos(aR) * look, 0, this.w), yR = clamp(c.y + Math.sin(aR) * look, 0, this.h);
          const qL = this.foodAt(xL, yL), qR = this.foodAt(xR, yR), q0 = this.foodAt(c.x, c.y);
          c.wanderA += clamp((qR - qL) / (0.3 + q0) * 0.8, -0.7, 0.7);
          c.searching = hungry;
        }
      }
      void sp;
    }

    updateCreature(c, dt) {
      c.age += dt;
      c.cd -= dt; c.eatCD -= dt; c.hurt = Math.max(0, c.hurt - dt); c.biteT -= dt;
      c.digest -= dt; c.tired -= dt;
      c.ready = c.age > c.mature && c.e > c.maxE * 0.72 && c.cd <= 0 && this.creatures.length + this.pending.length < CFG.cap;
      c.thinkT -= dt;
      if (c.thinkT <= 0) { this.think(c); c.thinkT = 0.16 + rand() * 0.12; }

      // desired direction
      let desired = c.a, speed = 0.45;
      switch (c.state) {
        case 'flee': desired = c.fleeA; speed = 1.12; break;
        case 'hunt':
          c.chaseT += dt;
          if (c.chaseT > 5 + 3 * c.g.tr.sense) { c.tired = 4; c.chaseT = 0; c.state = 'wander'; c.prey = null; }
          if (c.prey && !c.prey.dead) {
            const lead = 0.25;
            desired = Math.atan2(c.prey.y + Math.sin(c.prey.a) * c.prey.v * lead - c.y, c.prey.x + Math.cos(c.prey.a) * c.prey.v * lead - c.x);
            speed = 1.15;
          } else { c.state = 'wander'; c.chaseT = 0; }
          break;
        case 'mate':
          if (c.mate && !c.mate.dead && c.mate.ready) { desired = Math.atan2(c.mate.y - c.y, c.mate.x - c.x); speed = 0.75; }
          else c.state = 'wander';
          break;
        case 'graze': {
          desired = Math.atan2(c.ty - c.y, c.tx - c.x);
          const d = Math.hypot(c.tx - c.x, c.ty - c.y);
          speed = d < c.R * 2 ? 0.35 : 0.7;
          if (d < c.R * 0.5) c.thinkT = Math.min(c.thinkT, 0.05);
          break;
        }
        default: {
          c.wanderA += gauss() * dt * (c.searching ? 0.8 : 1.6);
          desired = c.wanderA;
          speed = (c.searching ? 0.62 : 0.4) + 0.15 * Math.sin(c.age * 0.5 + c.id);
        }
      }
      // keep off the paper's edge
      const m = 34 + c.R;
      let dx = Math.cos(desired), dy = Math.sin(desired);
      if (c.x < m) dx += (m - c.x) / m * 2.2;
      if (c.x > this.w - m) dx -= (c.x - (this.w - m)) / m * 2.2;
      if (c.y < m) dy += (m - c.y) / m * 2.2;
      if (c.y > this.h - m) dy -= (c.y - (this.h - m)) / m * 2.2;
      desired = Math.atan2(dy, dx);
      if (c.state === 'wander') c.wanderA = lerp(c.wanderA, desired, 0.05);

      const diff = wrapAngle(desired - c.a);
      const maxT = c.turn * dt;
      const turn = clamp(diff, -maxT, maxT);
      c.a = wrapAngle(c.a + turn);
      c.angVel = turn / dt;
      c.bend = lerp(c.bend, clamp(c.angVel / 5, -1, 1), Math.min(1, dt * 6));

      const tv = speed * c.maxSpeed * (c.e < c.maxE * 0.15 ? 0.6 : 1) * (0.84 + 0.16 * this.season.warmth);
      c.v += (tv - c.v) * Math.min(1, dt * 2.4);
      const tr = c.g.tr;
      c.phase += dt * (2.2 + 7 * (c.v / c.maxSpeed)) * Math.pow(24 / c.R, 0.3);
      const pulse = tr.closed > 0.5 ? 0.3 + 1.1 * Math.pow(Math.max(0, Math.sin(c.phase)), 2) : 0.82 + 0.18 * Math.sin(c.phase);
      const ve = c.v * pulse;
      c.x += Math.cos(c.a) * ve * dt + c.fx * dt;
      c.y += Math.sin(c.a) * ve * dt + c.fy * dt;
      if (c.x < 3) { c.x = 3; c.a = Math.PI - c.a; }
      if (c.x > this.w - 3) { c.x = this.w - 3; c.a = Math.PI - c.a; }
      if (c.y < 3) { c.y = 3; c.a = -c.a; }
      if (c.y > this.h - 3) { c.y = this.h - 3; c.a = -c.a; }

      const sv = c.v / c.maxSpeed;
      c.e -= (c.basal * (1 + 0.2 * this.season.cold) + c.moveCost * sv * sv) * dt;

      // grazing at the mouth
      const mx = c.x + Math.cos(c.a) * c.R * 0.7, my = c.y + Math.sin(c.a) * c.R * 0.7;
      if (c.herbEff > 0.12 && c.eatCD <= 0 && c.e < c.maxE) {
        const mr = c.R * 0.45 + 5, mr2 = mr * mr;
        let eat = -1;
        this.pgrid.query(mx, my, mr, (j) => {
          if (eat >= 0 || j >= this.pn) return;
          const ex = this.px[j] - mx, ey = this.py[j] - my;
          if (ex * ex + ey * ey < mr2 && this.pe[j] > 0.05) eat = j;
        });
        if (eat >= 0) {
          c.e = Math.min(c.maxE, c.e + this.pe[eat] * CFG.plantValue * c.herbEff);
          this.pe[eat] = -1; // consumed; physically removed below (indices stay valid this step)
          this.px[eat] = -9999; this.py[eat] = -9999;
          this.eaten = (this.eaten || 0) + 1;
          c.eatCD = 0.22;
        }
      }
      // biting prey
      if (c.state === 'hunt' && c.prey && !c.prey.dead) {
        const p = c.prey;
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d < p.R * 0.75 + c.R * 0.3) {
          const dmg = c.atk * 7 * dt * (1 - 0.72 * p.armor);
          p.e -= dmg;
          p.hurt = 0.25;
          c.e = Math.min(c.maxE, c.e + dmg * c.meatEff);
          if (c.biteT <= 0) { this.events.push({ type: 'bite', x: p.x, y: p.y, killer: c, victim: p }); c.biteT = 0.5; }
          if (p.e <= 0) {
            c.e = Math.min(c.maxE, c.e + p.maxE * 0.35 * c.meatEff);
            this.die(p, 'eaten', c);
            c.digest = 5 + 4 * c.g.tr.size;
            c.chaseT = 0;
            c.state = 'wander';
          }
        }
      }
      // reproduction
      if (c.ready) {
        c.readyT += dt;
        if (c.state === 'mate' && c.mate && !c.mate.dead && c.mate.ready && Math.hypot(c.mate.x - c.x, c.mate.y - c.y) < (c.R + c.mate.R) * 0.7) {
          this.reproduce(c, c.mate);
        } else if (c.readyT > 3.2) {
          this.reproduce(c, null);
        }
      }
      if (c.e <= 0) this.die(c, 'starve');
      else if (c.age > c.maxAge) this.die(c, 'age');
    }

    separate() {
      const cs = this.creatures;
      for (let i = 0; i < cs.length; i++) {
        const a = cs[i];
        if (a.dead || a.birth > 0) continue;
        this.cgrid.query(a.x, a.y, a.R * 1.2, (j) => {
          if (j <= i) return;
          const b = cs[j];
          if (b.dead || b.sp !== a.sp || b.birth > 0) return;
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) + 0.01;
          const min = (a.R + b.R) * 0.55;
          if (d < min) {
            const push = (min - d) * 0.25;
            a.x -= (dx / d) * push; a.y -= (dy / d) * push;
            b.x += (dx / d) * push; b.y += (dy / d) * push;
          }
        });
      }
      // purge consumed plants (marked with pe < 0)
      for (let i = this.pn - 1; i >= 0; i--) if (this.pe[i] < 0) this.removePlant(i);
    }
  }

  /* ---------- save / resume ---------- */
  const q = (a, k) => Array.from(a, (v) => Math.round(v * k) / k);
  const gOut = (g) => ({ s: q(g.s, 1e4), w: q(g.w, 1e3), R: Math.round(g.R * 100) / 100 });
  const gIn = (o) => { const g = { s: Float32Array.from(o.s), w: Float32Array.from(o.w), R: o.R, extent: 1 }; g.tr = Gm.analyze(g); return g; };

  World.prototype.toJSON = function () {
    const genomes = new Map();
    const gid = (g) => { if (!genomes.has(g)) genomes.set(g, genomes.size); return genomes.get(g); };
    const species = this.speciesOrder.map((id) => {
      const sp = this.species.get(id);
      const o = {};
      for (const k in sp) if (k !== 'founder' && k !== 'rep') o[k] = sp[k];
      o.founder = gid(sp.founder); o.rep = gid(sp.rep);
      return o;
    });
    const creatures = this.creatures.filter((c) => !c.dead).map((c) => ({
      id: c.id, sp: c.sp, gen: c.gen, g: gid(c.g), x: Math.round(c.x * 10) / 10, y: Math.round(c.y * 10) / 10,
      a: Math.round(c.a * 1000) / 1000, e: Math.round(c.e * 100) / 100, age: Math.round(c.age * 10) / 10,
      maxAge: Math.round(c.maxAge * 10) / 10, cd: Math.round(c.cd * 10) / 10,
    }));
    return {
      v: 1, w: this.w, h: this.h, t: this.t, nextId: this.nextId, nextSpecies: this.nextSpecies,
      stats: this.stats, history: this.history, histInterval: this.histInterval,
      genomes: [...genomes.keys()].map(gOut), species, creatures,
      plants: { x: q(this.px.subarray(0, this.pn), 10), y: q(this.py.subarray(0, this.pn), 10), e: q(this.pe.subarray(0, this.pn), 100), a: q(this.pa.subarray(0, this.pn), 10), s: Array.from(this.ps.subarray(0, this.pn)) },
      fert: q(this.fert, 1000), fc: this.fc, fr: this.fr,
    };
  };

  World.fromJSON = function (o, w, h) {
    if (!o || o.v !== 1) return null;
    const W = new World(o.w, o.h);
    W.t = o.t; W.nextId = o.nextId; W.nextSpecies = o.nextSpecies;
    Object.assign(W.stats, o.stats);
    W.history = o.history || []; W.histInterval = o.histInterval || 1;
    const gs = o.genomes.map(gIn);
    for (const so of o.species) {
      const sp = Object.assign({}, so, { founder: gs[so.founder], rep: gs[so.rep] });
      W.species.set(sp.id, sp);
      W.speciesOrder.push(sp.id);
    }
    for (const co of o.creatures) {
      const sp = W.species.get(co.sp);
      if (!sp) continue;
      const c = W.makeCreature(gs[co.g], sp, co.x, co.y, co.a, co.gen);
      c.id = co.id; c.e = co.e; c.age = co.age; c.maxAge = co.maxAge; c.cd = co.cd;
      W.creatures.push(c);
    }
    const P = o.plants;
    W.pn = Math.min(W.PMAX, P.x.length);
    for (let i = 0; i < W.pn; i++) { W.px[i] = P.x[i]; W.py[i] = P.y[i]; W.pe[i] = P.e[i]; W.pa[i] = P.a[i]; W.ps[i] = P.s[i]; }
    if (o.fc === W.fc && o.fr === W.fr) W.fert.set(o.fert);
    W.season = W.seasonAt(W.t);
    W.term = W.season.term;
    if (w !== o.w || h !== o.h) W.resize(w, h);
    return W;
  };

  Ink.World = World;
  Ink.TERMS = TERMS;
  Ink.worldCfg = CFG;
})(typeof window !== 'undefined' ? window : globalThis);
