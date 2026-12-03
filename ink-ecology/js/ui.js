/* 墨迹生态 · ui — brush input, the live trait readout, codex, chronicle,
 * seals, the river of species, the phylogeny scroll, mounting, share codes. */
(function (G) {
  'use strict';
  const Ink = G.Ink;
  const U = Ink.util, Gm = Ink.genome, S = Ink.strokes;
  const { clamp, fmtTime, cnNum, hsl, TAU } = U;
  const $ = (id) => document.getElementById(id);

  const store = {
    get(k, d) { try { const v = localStorage.getItem('inkeco.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('inkeco.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };

  const PIG_NAMES = { light: ['玄墨', '朱砂', '靛青', '藤黄', '石绿', '胭脂'], dark: ['泥金', '银朱', '月白', '藤黄', '石绿', '胭脂'] };
  const STATE_CN = { wander: '游荡', graze: '觅食', hunt: '捕猎', flee: '逃逸', mate: '求偶' };

  const SEALS = [
    { id: 'first', a: '生灵', name: '落笔生灵', desc: '画出第一只生灵' },
    { id: 'speciate', a: '分化', name: '青出于蓝', desc: '见证第一次物种分化' },
    { id: 'kill', a: '捕食', name: '弱肉强食', desc: '第一次捕食发生' },
    { id: 'gen10', a: '十代', name: '生生不息', desc: '任一谱系传至第十代' },
    { id: 'gen40', a: '四十', name: '薪火相传', desc: '任一谱系传至第四十代' },
    { id: 'six', a: '共生', name: '百族共生', desc: '同时存活六个物种' },
    { id: 'pop150', a: '繁盛', name: '万物生长', desc: '生灵总数达到一百五十' },
    { id: 'hybrid', a: '混沌', name: '混沌初开', desc: '两个物种杂交出新种' },
    { id: 'relay', a: '天择', name: '物竞天择', desc: '一个物种绝迹，而它的后裔仍在' },
    { id: 'long', a: '长卷', name: '浮生长卷', desc: '生态延续十五分钟光阴' },
    { id: 'year', a: '四时', name: '四时轮转', desc: '生态挨过一个完整的冬天' },
  ];

  /* the four 立 terms open a season; the solstices get a quieter line */
  const TERM_LINES = {
    0: '苔点萌发，万物复苏。',
    3: '昼夜均分，苔色正浓。',
    6: '湿气流转，牧场迁移。',
    9: '暑气最盛，苔点疯长。',
    12: '苔点渐枯，囤积精力的时候到了。',
    15: '秋分，纸上的苔已不及夏日一半。',
    18: '寒气侵纸，苔点稀疏，生灵游得慢了。',
    21: '冬至，一年里最难熬的几日。',
  };
  const SEASON_CN = ['春', '夏', '秋', '冬'];

  /* the six laws of the brush, each with a specimen painted from a real stroke */
  const LAWS = [
    { k: '疾笔 · 迅', d: '笔走得快，线细身轻，游得飞快', pig: 0, mk: () => S.wave(200, 200, 150, 14, 1.2, 220) },
    { k: '驻笔 · 觉', d: '落笔停顿，墨聚成池，化作眼与触须', pig: 4, mk: () => S.sCurve(200, 200, 150, 1500) },
    { k: '折笔 · 牙', d: '转折出棱角，生出獠牙，以捕食为生', pig: 1, mk: () => S.zigzag(200, 200, 160, 30, 4, 520) },
    { k: '圆笔 · 甲', d: '首尾相接成环，长出甲壳，难被咬伤', pig: 2, mk: () => S.loop(200, 200, 60, 1200, 300) },
    { k: '曲笔 · 敏', d: '线条蜿蜒盘绕，转身灵活', pig: 5, mk: () => S.spiral(200, 200, 70, 2, 900) },
    { k: '笔势 · 体', d: '画得越大身躯越大，也越耗能', pig: 3, mk: () => S.wave(200, 200, 400, 36, 1, 900) },
  ];

  function sealSVG(chars, uid) {
    const [a, b] = [chars[0], chars[1]];
    return `<svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><filter id="rough${uid}" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${uid * 7 + 3}"/>
        <feDisplacementMap in="SourceGraphic" scale="4"/></filter></defs>
      <g filter="url(#rough${uid})">
        <rect x="7" y="7" width="86" height="86" rx="7" style="fill:var(--seal)"/>
        <rect x="13" y="13" width="74" height="74" rx="3" style="fill:none;stroke:var(--seal-ink);stroke-width:2.2"/>
        <text x="50" y="47" text-anchor="middle" style="fill:var(--seal-ink);font-family:var(--f-brush);font-size:34px">${a}</text>
        <text x="50" y="81" text-anchor="middle" style="fill:var(--seal-ink);font-family:var(--f-brush);font-size:34px">${b}</text>
      </g></svg>`;
  }

  class UI {
    constructor(app) {
      this.app = app;
      this.tool = 'brush';
      this.pigment = 0;
      this.ink = 100;
      this.inkMax = 100;
      this.stroke = null;
      this.strokeCost = 0;
      this.selected = null;
      this.highlight = 0;
      this.cursor = null;
      this.ghost = null;
      this.seals = new Set(store.get('seals', []));
      this.chron = [];
      this.rows = new Map();
      this.thumbs = new Map();
      this.timers = { stats: 0, codex: 0, river: 0, insp: 0, ro: 0, save: 0 };
      this.washing = null;
      this.mossing = null;
      this.everDrawn = false;
      this.allGoneNoted = false;
    }

    get world() { return this.app.world; }
    get strokeColor() { return this.R.pigmentCss(this.pigment); }
    get R() { return this.app.renderer; }

    init() {
      this.buildPigments();
      this.buildSeals();
      this.bind();
      this.setTool('brush');
      this.setPigment(0);
      this.updateInk();
      this.buildLaws();
      this.offerResume();
      $('btnSound').setAttribute('aria-pressed', String(!!this.app.audio.on));
    }

    /* ---------- palette & tools ---------- */
    buildPigments() {
      const box = $('pigments');
      box.innerHTML = '';
      const names = PIG_NAMES[this.R.theme.key];
      for (let i = 0; i < 6; i++) {
        const b = document.createElement('button');
        b.className = 'pig';
        b.style.setProperty('--c', this.R.pigmentCss(i));
        b.dataset.name = names[i];
        b.title = names[i] + '（Q/E 切换）';
        b.setAttribute('aria-label', names[i]);
        b.setAttribute('aria-pressed', String(i === this.pigment));
        b.addEventListener('click', () => this.setPigment(i));
        box.appendChild(b);
      }
    }
    setPigment(i) {
      this.pigment = ((i % 6) + 6) % 6;
      [...$('pigments').children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === this.pigment)));
    }
    setTool(t) {
      this.tool = t;
      document.querySelectorAll('.tool').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
      $('stage').className = 't-' + t;
      if (t !== 'look') this.cursor = null;
    }

    buildLaws() {
      const ol = $('laws');
      ol.innerHTML = '';
      this.lawSpecimens = [];
      LAWS.forEach((L, i) => {
        const g = Gm.fromStroke(L.mk());
        const li = document.createElement('li');
        const cv = document.createElement('canvas');
        const d = Math.min(2, devicePixelRatio || 1);
        cv.width = cv.height = 56 * d;
        li.appendChild(cv);
        const t = document.createElement('div');
        t.innerHTML = `<span class="law-k">${L.k}</span><span class="law-d">${L.d}</span>`;
        li.appendChild(t);
        ol.appendChild(li);
        this.lawSpecimens.push({ g, cv, sp: { id: -100 - i, pigment: L.pig, dh: 0, dl: 0 }, d, ph: i });
      });
    }
    animateLaws(dt) {
      if ($('intro').hidden || !this.lawSpecimens) return;
      for (const s of this.lawSpecimens) {
        s.ph += dt * 4;
        this.R.paintSpecimen(s.cv.getContext('2d'), s.g, s.sp, 56, s.d, s.ph, -Math.PI / 2 + 0.6);
      }
    }

    /* ---------- seals ---------- */
    buildSeals() {
      const box = $('seals');
      box.innerHTML = '';
      SEALS.forEach((s, i) => {
        const d = document.createElement('div');
        d.className = 'seal-card' + (this.seals.has(s.id) ? '' : ' locked');
        d.id = 'seal-' + s.id;
        d.innerHTML = sealSVG(s.a, i + 1) + `<span class="sn">${s.name}</span><span class="sd">${s.desc}</span>`;
        box.appendChild(d);
      });
      $('sealCount').textContent = `已得 ${this.seals.size} / ${SEALS.length} 枚印`;
    }
    award(id) {
      if (this.seals.has(id)) return;
      const s = SEALS.find((x) => x.id === id);
      if (!s) return;
      this.seals.add(id);
      store.set('seals', [...this.seals]);
      this.buildSeals();
      this.ink = Math.min(this.inkMax, this.ink + 25);
      this.updateInk();
      const el = document.createElement('div');
      el.className = 'stamp';
      el.innerHTML = sealSVG(s.a, 90 + SEALS.indexOf(s)) + `<span class="st-name">${s.name}</span><span class="st-desc">得印 · ${s.desc} · 墨 +25</span>`;
      $('stampLayer').appendChild(el);
      setTimeout(() => el.remove(), 3600);
      this.app.audio.seal();
      this.log(`得一方印：<b>${s.name}</b>。`);
    }

    /* ---------- chronicle ---------- */
    log(html) {
      const t = fmtTime(this.world.t);
      this.chron.unshift({ t, html });
      if (this.chron.length > 220) this.chron.length = 220;
      const li = document.createElement('li');
      li.innerHTML = `<time>光阴 ${t}</time>${html}`;
      const ol = $('chron');
      ol.insertBefore(li, ol.firstChild);
      while (ol.children.length > 220) ol.removeChild(ol.lastChild);
    }
    nm(sp) { return `<b>${sp.name}</b>`; }

    onEvent(e) {
      const w = this.world, A = this.app.audio, xn = (x) => x / w.w;
      switch (e.type) {
        case 'drawn':
          this.log(e.imported ? `${this.nm(e.sp)}自笔码引入，成为一族始祖。` : `${this.nm(e.sp)}落笔而生。${Gm.dietLabel(e.c.diet)}，${this.traitPhrase(e.c.g.tr)}。`);
          A.drawn(e.c.R, xn(e.c.x));
          this.award('first');
          this.everDrawn = true;
          this.allGoneNoted = false;
          $('hint').hidden = true;
          break;
        case 'birth':
          A.birth(e.c.R, xn(e.x));
          break;
        case 'speciate':
          if (e.hybrid) {
            this.log(`${this.nm(e.parent)}与${this.nm(e.parent2)}相合，诞下异种${this.nm(e.sp)}。`);
            this.award('hybrid');
          } else {
            this.log(`${this.nm(e.parent)}一脉笔形渐变，分化出${this.nm(e.sp)}。`);
          }
          this.award('speciate');
          A.speciate(xn(e.x));
          break;
        case 'kill':
          if (e.first) {
            const ks = w.species.get(e.killer.sp), vs = w.species.get(e.victim.sp);
            this.log(`${this.nm(ks)}开始捕食${this.nm(vs)}。`);
          }
          this.award('kill');
          A.kill(xn(e.x));
          break;
        case 'extinct': {
          const sp = e.sp;
          const span = fmtTime(sp.extinct - sp.born);
          this.log(`${this.nm(sp)}最后一只消散，此种绝迹。存世 ${span}，传至第 ${sp.maxGen} 代。`);
          A.extinct();
          // 物竞天择: a descendant species outlives it
          for (const o of w.species.values()) {
            if (o.count <= 0) continue;
            let p = o.parent, guard = 0;
            while (p && guard++ < 200) {
              if (p === sp.id) { this.award('relay'); break; }
              const ps = w.species.get(p);
              p = ps ? ps.parent : 0;
            }
          }
          if (this.highlight === sp.id) this.highlight = 0;
          break;
        }
        case 'thrive':
          this.log(`${this.nm(e.sp)}繁盛，已有 ${e.n} 只。`);
          break;
        case 'term': {
          const S = e.season;
          $('st-term').textContent = S.name;
          const line = TERM_LINES[S.term];
          if (line) this.log(`${S.term === 0 ? `第${cnNum(S.year)}年，` : ''}<b>${S.name}</b>。${line}`);
          if (S.term % 6 === 0) {
            this.seasonBanner(S, line);
            A.season(S.quarter);
          }
          if (S.term === 0 && S.year >= 2 && this.everDrawn && w.creatures.length > 0) this.award('year');
          break;
        }
        case 'generation':
          this.log(`${this.nm(e.sp)}一脉传至第${cnNum(e.n)}代。`);
          if (e.n >= 10) this.award('gen10');
          if (e.n >= 40) this.award('gen40');
          break;
      }
    }
    seasonBanner(S, line) {
      const box = $('seasonBanner');
      box.innerHTML = '';
      const d = document.createElement('div');
      d.className = 'sb';
      d.innerHTML = `<div class="sb-big">${S.name}</div><div class="sb-side"><span class="sb-year">第${cnNum(S.year)}年 · ${SEASON_CN[S.quarter]}</span><span class="sb-line">${line || ''}</span></div>`;
      box.appendChild(d);
      setTimeout(() => d.remove(), 5400);
    }

    /* ---------- the paper remembers: autosave & resume ---------- */
    saveNow() {
      const w = this.world;
      if (!this.everDrawn || this.ghost || !w.species.size) return false;
      try {
        const data = { world: w.toJSON(), chron: this.chron.slice(0, 60), ink: Math.round(this.ink), at: Date.now() };
        localStorage.setItem('inkeco.save', JSON.stringify(data));
        return true;
      } catch (e) { return false; }
    }
    peekSave() {
      try {
        const raw = localStorage.getItem('inkeco.save');
        if (!raw) return null;
        const o = JSON.parse(raw);
        return o && o.world && o.world.v === 1 ? o : null;
      } catch (e) { return null; }
    }
    offerResume() {
      const s = this.peekSave();
      const btn = $('btnResume');
      if (!s || this.everDrawn) { btn.hidden = true; return; }
      const W = s.world;
      const alive = new Set(W.creatures.map((c) => c.sp)).size;
      const yr = Ink.worldCfg.year, p = (W.t % yr) / yr;
      const term = Ink.TERMS[Math.floor(p * 24) % 24];
      $('resumeInfo').textContent = `第${cnNum(Math.floor(W.t / yr) + 1)}年${term} · 光阴 ${fmtTime(W.t)} · 存 ${alive} 种 ${W.creatures.length} 只`;
      btn.hidden = false;
    }
    resume() {
      const s = this.peekSave();
      if (!s) return;
      const W = Ink.World.fromJSON(s.world, this.world.w, this.world.h);
      if (!W) { this.toast('旧纸已损，无法续写'); return; }
      this.app.loadWorld(W);
      // the chronicle comes back in order, newest first
      const ol = $('chron');
      ol.innerHTML = '';
      this.chron = [];
      for (const it of (s.chron || []).slice().reverse()) {
        this.chron.unshift(it);
        const li = document.createElement('li');
        li.innerHTML = `<time>光阴 ${it.t}</time>${it.html}`;
        ol.insertBefore(li, ol.firstChild);
      }
      this.ink = clamp(s.ink || 60, 0, this.inkMax);
      this.everDrawn = true;
      this.allGoneNoted = W.creatures.length === 0;
      this.select(null);
      this.highlight = 0;
      for (const row of this.rows.values()) row.li.remove();
      this.rows.clear();
      $('st-term').textContent = W.season.name;
      $('intro').hidden = true;
      $('hint').hidden = true;
      this.log(`续上回的纸。时值第${cnNum(W.season.year)}年<b>${W.season.name}</b>。`);
      this.refreshCodex();
      this.drawRiver();
      this.toast('续上回的纸');
    }

    traitPhrase(tr) {
      const parts = [];
      if (tr.swift > 0.6) parts.push('身轻善游');
      if (tr.sense > 0.45) parts.push('目力深远');
      if (tr.fang > 0.55) parts.push('棱角生牙');
      if (tr.shell > 0.5) parts.push('环身为甲');
      if (tr.agile > 0.6) parts.push('蜿蜒灵动');
      if (tr.size > 0.6) parts.push('身躯庞大');
      if (!parts.length) parts.push('笔意平和');
      return parts.slice(0, 2).join('，');
    }

    /* ---------- input ---------- */
    bind() {
      const cv = $('stage');
      cv.addEventListener('pointerdown', (e) => this.down(e));
      cv.addEventListener('pointermove', (e) => this.move(e));
      cv.addEventListener('pointerup', (e) => this.up(e));
      cv.addEventListener('pointercancel', (e) => this.up(e));
      cv.addEventListener('pointerleave', () => { if (!this.stroke) this.cursor = null; });
      document.querySelectorAll('.tool').forEach((b) => b.addEventListener('click', () => this.setTool(b.dataset.tool)));
      document.querySelectorAll('.speed button').forEach((b) => b.addEventListener('click', () => this.setSpeed(+b.dataset.speed)));
      document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
      $('btnSound').addEventListener('click', () => {
        const on = !this.app.audio.on;
        this.app.audio.setOn(on);
        $('btnSound').setAttribute('aria-pressed', String(on));
        store.set('sound', on);
        if (on) this.app.audio.drawn(20, 0.5);
      });
      $('btnTheme').addEventListener('click', () => this.app.setTheme(this.R.theme.key === 'dark' ? 'light' : 'dark', true));
      $('btnHelp').addEventListener('click', () => { this.offerResume(); $('intro').hidden = false; });
      $('btnDemo').addEventListener('click', () => this.startDemo());
      $('btnResume').addEventListener('click', () => this.resume());
      const flush = () => { if (document.visibilityState !== 'visible') this.saveNow(); };
      document.addEventListener('visibilitychange', flush);
      G.addEventListener('pagehide', () => this.saveNow());
      $('btnStart').addEventListener('click', () => {
        $('intro').hidden = true;
        if (!this.everDrawn) $('hint').hidden = false;
      });
      $('btnPhylo').addEventListener('click', () => this.openPhylo());
      $('btnImport').addEventListener('click', () => { $('codeErr').hidden = true; $('codeInput').value = ''; $('codeModal').hidden = false; $('codeInput').focus(); });
      $('codeGo').addEventListener('click', () => this.importCode());
      $('btnMount').addEventListener('click', () => this.openMount());
      $('inspClose').addEventListener('click', () => this.select(null));
      $('inTrace').addEventListener('click', () => {
        if (!this.selected) return;
        this.highlight = this.highlight === this.selected.sp ? 0 : this.selected.sp;
        this.refreshInspector(true);
      });
      $('inCopy').addEventListener('click', () => this.copyCode());
      $('scrollToggle').addEventListener('click', () => {
        const open = !$('scroll').classList.contains('open');
        $('scroll').classList.toggle('open', open);
        $('scrollToggle').setAttribute('aria-expanded', String(open));
      });
      document.querySelectorAll('.modal').forEach((m) => {
        m.addEventListener('click', (e) => { if (e.target === m && m.id !== 'intro') m.hidden = true; });
        m.querySelectorAll('[data-close]').forEach((x) => x.addEventListener('click', () => { m.hidden = true; }));
      });
      const rc = $('riverCv');
      rc.addEventListener('pointermove', (e) => this.riverHover(e));
      rc.addEventListener('pointerleave', () => { $('riverTip').hidden = true; });
      window.addEventListener('keydown', (e) => this.key(e));
    }

    key(e) {
      if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
      const k = e.key;
      if (k === 'Escape') {
        document.querySelectorAll('.modal').forEach((m) => { if (m.id !== 'intro') m.hidden = true; });
        this.select(null);
      } else if (k === ' ') {
        e.preventDefault();
        this.setSpeed(this.app.speed === 0 ? (this.lastSpeed || 1) : 0);
      } else if (k >= '1' && k <= '4') {
        this.setTool(['brush', 'moss', 'look', 'wash'][+k - 1]);
      } else if (k === 'q' || k === 'Q') this.setPigment(this.pigment - 1);
      else if (k === 'e' || k === 'E') this.setPigment(this.pigment + 1);
    }

    setSpeed(s) {
      if (s > 0) this.lastSpeed = s;
      this.app.speed = s;
      document.querySelectorAll('.speed button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.speed === s)));
    }
    setTab(t) {
      for (const id of ['codex', 'chron', 'seals']) {
        $('pane-' + id).hidden = id !== t;
        $('tabbtn-' + id).setAttribute('aria-selected', String(id === t));
      }
    }

    pt(e) {
      const r = $('stage').getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    down(e) {
      if (this.ghost) return;
      const p = this.pt(e);
      if (this.app.audio.on) this.app.audio.ensure();
      if (this.tool === 'brush') {
        if (this.ink < 4) { this.lowInk(); return; }
        $('stage').setPointerCapture(e.pointerId);
        this.pid = e.pointerId;
        const now = performance.now();
        this.stroke = [{ x: p.x, y: p.y, t: now, p: e.pointerType === 'pen' ? e.pressure : 0 }];
        this.strokeCost = 0;
        this.lastMove = now;
        this.penType = e.pointerType;
        this.restTimer = setInterval(() => this.rest(), 40);
        $('readout').hidden = false;
        this.updateReadout(true);
        $('hint').hidden = true;
      } else if (this.tool === 'moss') {
        $('stage').setPointerCapture(e.pointerId);
        this.mossing = { x: p.x, y: p.y, acc: 1 };
      } else if (this.tool === 'wash') {
        $('stage').setPointerCapture(e.pointerId);
        this.washing = { x: p.x, y: p.y, acc: 0 };
      } else if (this.tool === 'look') {
        this.select(this.world.creatureAt(p.x, p.y, 14));
      }
    }
    move(e) {
      const p = this.pt(e);
      if (this.tool === 'moss') this.cursor = { x: p.x, y: p.y, r: 34, dash: true };
      else if (this.tool === 'wash') this.cursor = { x: p.x, y: p.y, r: 60 };
      if (this.mossing) { this.mossing.x = p.x; this.mossing.y = p.y; }
      if (this.washing) { this.washing.x = p.x; this.washing.y = p.y; }
      if (!this.stroke || e.pointerId !== this.pid) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      const r = $('stage').getBoundingClientRect();
      for (const ev of evs.length ? evs : [e]) {
        const q = { x: ev.clientX - r.left, y: ev.clientY - r.top, t: performance.now(), p: this.penType === 'pen' ? ev.pressure : 0 };
        const last = this.stroke[this.stroke.length - 1];
        const d = Math.hypot(q.x - last.x, q.y - last.y);
        if (d < 0.5) continue;
        this.stroke.push(q);
        this.spend(d / 9);
      }
      this.lastMove = performance.now();
      if (this.ink <= 0) this.finish();
    }
    rest() {
      // a resting brush keeps soaking ink into the paper
      if (!this.stroke) return;
      const now = performance.now();
      if (now - this.lastMove >= 38) {
        const last = this.stroke[this.stroke.length - 1];
        this.stroke.push({ x: last.x, y: last.y, t: now, p: last.p });
        this.spend(0.12);
        if (this.ink <= 0) this.finish();
      }
    }
    spend(v) {
      this.strokeCost += v;
      this.ink = Math.max(0, this.ink - v);
    }
    up(e) {
      if (this.mossing) this.mossing = null;
      if (this.washing) this.washing = null;
      if (this.stroke && e.pointerId === this.pid) this.finish();
    }
    finish() {
      if (!this.stroke) return;
      clearInterval(this.restTimer);
      const raw = this.stroke;
      this.stroke = null;
      $('readout').hidden = true;
      const g = Gm.fromStroke(raw);
      if (!g) {
        this.ink = Math.min(this.inkMax, this.ink + this.strokeCost * 0.8);
        this.toast('这一笔太短，再画长一些');
      } else {
        this.ink = Math.max(0, this.ink - 4);
        this.world.spawnDrawn(g, this.pigment, g.cx, g.cy);
      }
      this.updateInk();
    }
    lowInk() {
      const s = document.querySelector('.inkstone');
      s.classList.remove('low'); void s.offsetWidth; s.classList.add('low');
      this.toast('砚中墨尽，稍候墨回');
    }
    toast(msg) {
      const t = $('toast');
      t.textContent = msg;
      t.hidden = false;
      clearTimeout(this.toastT);
      this.toastT = setTimeout(() => { t.hidden = true; }, 1800);
    }
    updateInk() {
      const f = $('inkFill'), pct = (this.ink / this.inkMax) * 100;
      f.style.height = pct + '%';
      f.style.setProperty('--ink-w', pct + '%');
      $('inkNum').textContent = Math.floor(this.ink);
    }

    /* ---------- the live trait readout ---------- */
    updateReadout(force) {
      const raw = this.stroke;
      if (!raw) return;
      const bars = $('roBars');
      if (!bars.children.length) {
        for (const [, k] of Gm.TRAITS) {
          const d = document.createElement('div');
          d.className = 'bar';
          d.innerHTML = `<span class="bk">${k}</span><span class="bt"><span class="bf"></span></span>`;
          bars.appendChild(d);
        }
      }
      const g = Gm.fromStroke(raw);
      if (!g) {
        $('roName').textContent = '……';
        $('roDiet').textContent = '笔意未成';
        [...bars.children].forEach((d) => { d.querySelector('.bf').style.width = '0%'; });
      } else {
        $('roName').textContent = this.world.uniqueName(Gm.nameFor(g.tr, this.pigment, Gm.nameSeed(g)));
        $('roDiet').textContent = Gm.dietLabel(g.tr.diet) + ' · ' + this.traitPhrase(g.tr);
        Gm.TRAITS.forEach(([key], i) => { bars.children[i].querySelector('.bf').style.width = (g.tr[key] * 100).toFixed(0) + '%'; });
      }
      $('roCost').textContent = this.ghost ? '示范落笔' : `耗墨 ${Math.ceil(this.strokeCost + 4)} · 驻笔聚墨成目，折笔生牙，首尾相接成甲`;
      void force;
    }

    /* ---------- the ghost brush demo ---------- */
    startDemo() {
      $('intro').hidden = true;
      $('hint').hidden = true;
      const set = S.demoSet(this.world.w, this.world.h);
      this.ghost = { queue: set, cur: null, wait: 0.3 };
    }
    stepGhost(dt) {
      const gh = this.ghost;
      if (!gh) return;
      if (!gh.cur) {
        gh.wait -= dt;
        if (gh.wait > 0) return;
        const next = gh.queue.shift();
        if (!next) { this.ghost = null; this.stroke = null; $('readout').hidden = true; return; }
        gh.cur = next; gh.el = 0; gh.k = 0;
        this.setPigment(next.pigment);
        this.stroke = [];
        this.strokeCost = 0;
        $('readout').hidden = false;
        this.R.fx.push({ k: 'label', x: next.raw[0].x, y: next.raw[0].y - 30, t: 0, d: 2.2, text: next.caption, col: this.R.pigmentCss(next.pigment) });
      }
      const cur = gh.cur;
      gh.el += dt * 1000;
      const t0 = cur.raw[0].t;
      while (gh.k < cur.raw.length && cur.raw[gh.k].t - t0 <= gh.el) {
        const p = cur.raw[gh.k++];
        this.stroke.push({ x: p.x, y: p.y, t: p.t, p: 0 });
      }
      this.cursor = this.stroke.length ? { x: this.stroke[this.stroke.length - 1].x, y: this.stroke[this.stroke.length - 1].y, r: 6 } : null;
      if (gh.k >= cur.raw.length) {
        const g = Gm.fromStroke(cur.raw);
        if (g) this.world.spawnDrawn(g, cur.pigment, g.cx, g.cy);
        this.stroke = null;
        this.cursor = null;
        $('readout').hidden = true;
        gh.cur = null;
        gh.wait = 0.55;
      }
    }

    /* ---------- selection & inspector ---------- */
    select(c) {
      if (this.selected) this.selected.selected = false;
      this.selected = c;
      $('inspector').hidden = !c;
      $('inCode').hidden = true;
      if (c) { c.selected = true; this.refreshInspector(true); }
    }
    refreshInspector(full) {
      const c = this.selected;
      if (!c) return;
      if (c.dead) {
        $('inMeta').textContent = { eaten: '已被捕食', starve: '饥饿而亡', age: '寿终', wash: '被清水洗去' }[c.cause] || '已逝';
        $('inFacts').style.opacity = 0.5;
        return;
      }
      $('inFacts').style.opacity = 1;
      const sp = this.world.species.get(c.sp);
      const tr = c.g.tr;
      $('inName').textContent = sp.name;
      $('inName').style.color = this.R.spColor(sp).css;
      $('inMeta').textContent = `第 ${c.gen} 代 · ${Gm.dietLabel(c.diet)} · ${STATE_CN[c.state] || c.state}${c.digest > 0 ? '（消化中）' : ''}`;
      const ePct = clamp(c.e / c.maxE, 0, 1) * 100;
      $('inFacts').innerHTML =
        `<dt>精力</dt><dd><span class="ebar"><i style="width:${ePct.toFixed(0)}%"></i></span></dd>` +
        `<dt>年岁</dt><dd>${c.age.toFixed(0)} / ${c.maxAge.toFixed(0)} 息</dd>` +
        `<dt>游速</dt><dd>${c.maxSpeed.toFixed(0)}</dd>` +
        `<dt>目力</dt><dd>${c.senseR.toFixed(0)}</dd>` +
        `<dt>同族</dt><dd>${sp.count} 只</dd>` +
        `<dt>族中捕食</dt><dd>${sp.kills} 次</dd>`;
      $('inTrace').textContent = this.highlight === c.sp ? '取消标出' : '标出同族';
      if (full) {
        this.drawRadar(tr, this.R.spColor(sp).css);
        const d = Math.min(2, devicePixelRatio || 1);
        for (const [id, g] of [['inFounder', sp.founder], ['inSelf', c.g]]) {
          const cv = $(id);
          cv.width = cv.height = 64 * d;
          this.R.paintSpecimen(cv.getContext('2d'), g, sp, 64, d, 0.8, -Math.PI / 2 + 0.5);
        }
        $('inSelfCap').textContent = sp.fromUser && c.gen === 0 ? '此身（始祖）' : '此身';
      }
    }
    drawRadar(tr, color) {
      const cv = $('inRadar'), d = Math.min(2, devicePixelRatio || 1);
      cv.width = cv.height = 150 * d;
      const x = cv.getContext('2d');
      x.setTransform(d, 0, 0, d, 0, 0);
      const cs = getComputedStyle(document.documentElement);
      const ink = cs.getPropertyValue('--ink').trim(), rule = cs.getPropertyValue('--rule').trim();
      const cx = 75, cy = 77, R = 50;
      x.strokeStyle = rule; x.lineWidth = 1;
      for (const k of [0.33, 0.66, 1]) {
        x.beginPath();
        for (let i = 0; i <= 6; i++) {
          const a = -Math.PI / 2 + (i % 6) * TAU / 6;
          i ? x.lineTo(cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k) : x.moveTo(cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k);
        }
        x.stroke();
      }
      x.beginPath();
      Gm.TRAITS.forEach(([key], i) => {
        const a = -Math.PI / 2 + i * TAU / 6, v = 0.08 + 0.92 * tr[key];
        i ? x.lineTo(cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v) : x.moveTo(cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v);
      });
      x.closePath();
      x.fillStyle = color; x.globalAlpha = 0.28; x.fill();
      x.globalAlpha = 1; x.strokeStyle = color; x.lineWidth = 1.6; x.stroke();
      x.fillStyle = ink;
      x.font = '15px "Ma Shan Zheng", "KaiTi", serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      Gm.TRAITS.forEach(([, k], i) => {
        const a = -Math.PI / 2 + i * TAU / 6;
        x.fillText(k, cx + Math.cos(a) * (R + 14), cy + Math.sin(a) * (R + 13));
      });
    }
    copyCode() {
      const c = this.selected;
      if (!c) return;
      const sp = this.world.species.get(c.sp);
      const code = Gm.encode(c.g, sp.pigment);
      const ta = $('inCode');
      ta.value = code;
      const show = () => { ta.hidden = false; ta.focus(); ta.select(); };
      try {
        navigator.clipboard.writeText(code).then(() => this.toast('笔码已抄录'), show);
      } catch (e) { show(); }
      show();
    }
    importCode() {
      const r = Gm.decode($('codeInput').value);
      if (!r) {
        $('codeErr').textContent = '读不出这串笔码。请确认它完整，并以 INK1. 开头。';
        $('codeErr').hidden = false;
        return;
      }
      const w = this.world;
      w.spawnCode(r.genome, r.pigment, w.w * (0.35 + Math.random() * 0.3), w.h * (0.35 + Math.random() * 0.3));
      $('codeModal').hidden = true;
    }

    /* ---------- codex ---------- */
    refreshCodex() {
      const w = this.world;
      const alive = w.aliveSpecies().sort((a, b) => b.count - a.count);
      const ol = $('codex');
      $('codexEmpty').hidden = alive.length > 0;
      const max = alive.length ? alive[0].count : 1;
      const keep = new Set();
      for (const sp of alive) {
        keep.add(sp.id);
        let row = this.rows.get(sp.id);
        if (!row) {
          const li = document.createElement('li');
          li.innerHTML = `<span class="cx-thumb"></span><span class="cx-main"><span class="cx-name"></span><span class="cx-meta"></span><span class="cx-bar"></span></span><span class="cx-count"></span>`;
          li.addEventListener('click', () => {
            this.highlight = this.highlight === sp.id ? 0 : sp.id;
            this.refreshCodex();
          });
          row = { li, t: -99 };
          this.rows.set(sp.id, row);
        }
        const col = this.R.spColor(sp);
        if (w.t - row.t > 8 || row.theme !== this.R.theme.key) {
          row.t = w.t; row.theme = this.R.theme.key;
          const th = row.li.querySelector('.cx-thumb');
          th.innerHTML = '';
          th.appendChild(this.R.thumbnail(sp.rep, sp, 44, 0.6));
        }
        const name = row.li.querySelector('.cx-name');
        name.innerHTML = `${sp.name}<span class="tag${sp.rep.tr.diet > 0.7 ? ' meat' : ''}">${Gm.dietLabel(sp.rep.tr.diet)}</span>`;
        name.style.color = col.css;
        row.li.querySelector('.cx-meta').textContent = `${sp.fromUser ? '落笔所生' : sp.hybrid ? '杂交而来' : '分化而来'} · 第 ${sp.minGen}–${sp.maxGen} 代`;
        row.li.querySelector('.cx-count').textContent = sp.count;
        const bar = row.li.querySelector('.cx-bar');
        bar.style.width = ((sp.count / max) * 100).toFixed(0) + '%';
        bar.style.setProperty('--c', col.css);
        row.li.classList.toggle('on', this.highlight === sp.id);
        ol.appendChild(row.li);
      }
      for (const [id, row] of this.rows) if (!keep.has(id)) { row.li.remove(); this.rows.delete(id); }
    }

    /* ---------- river of species (streamgraph) ---------- */
    drawRiver() {
      const cv = $('riverCv');
      const box = cv.getBoundingClientRect();
      if (box.width < 10) return;
      const d = Math.min(2, devicePixelRatio || 1);
      const W = Math.round(box.width), H = Math.round(box.height);
      if (cv.width !== W * d || cv.height !== H * d) { cv.width = W * d; cv.height = H * d; }
      const x = cv.getContext('2d');
      x.setTransform(d, 0, 0, d, 0, 0);
      x.clearRect(0, 0, W, H);
      const hist = this.world.history;
      const cs = getComputedStyle(document.documentElement);
      const ink3 = cs.getPropertyValue('--ink-3').trim();
      const left = 22;
      x.strokeStyle = cs.getPropertyValue('--rule').trim();
      x.beginPath(); x.moveTo(left, H / 2); x.lineTo(W, H / 2); x.stroke();
      if (hist.length < 2) {
        x.fillStyle = ink3; x.font = '12px "Noto Serif SC", serif';
        x.fillText('生灵出现后，这里会流出一条物种的长河', left + 8, H / 2 - 6);
        this.riverGeo = null;
        return;
      }
      let maxT = 1;
      for (const h of hist) { let s = 0; for (const k in h.counts) s += h.counts[k]; maxT = Math.max(maxT, s); }
      const ids = this.world.speciesOrder.filter((id) => hist.some((h) => h.counts[id]));
      const n = hist.length, sx = (W - left - 4) / (n - 1), sy = (H - 10) / maxT;
      const base = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; for (const k in hist[i].counts) s += hist[i].counts[k]; base[i] = H / 2 - (s * sy) / 2; }
      const geo = [];
      for (const id of ids) {
        const sp = this.world.species.get(id);
        const top = new Float32Array(n), bot = new Float32Array(n);
        for (let i = 0; i < n; i++) { const v = (hist[i].counts[id] || 0) * sy; top[i] = base[i]; bot[i] = base[i] + v; base[i] += v; }
        x.fillStyle = this.R.spColor(sp).css;
        x.globalAlpha = this.highlight && this.highlight !== id ? 0.25 : 0.82;
        x.beginPath();
        x.moveTo(left, top[0]);
        for (let i = 1; i < n; i++) x.lineTo(left + i * sx, top[i]);
        for (let i = n - 1; i >= 0; i--) x.lineTo(left + i * sx, bot[i]);
        x.closePath(); x.fill();
        geo.push({ sp, top, bot });
      }
      x.globalAlpha = 1;
      x.fillStyle = ink3; x.font = '11px "Noto Serif SC", serif'; x.textAlign = 'right';
      x.fillText(fmtTime(this.world.t), W - 2, H - 2);
      this.riverGeo = { geo, left, sx, n, hist };
    }
    riverHover(e) {
      const g = this.riverGeo, tip = $('riverTip');
      if (!g) { tip.hidden = true; return; }
      const r = $('riverCv').getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const i = clamp(Math.round((mx - g.left) / g.sx), 0, g.n - 1);
      for (const b of g.geo) {
        if (my >= b.top[i] - 1 && my <= b.bot[i] + 1 && b.bot[i] - b.top[i] > 0) {
          tip.hidden = false;
          tip.style.left = mx + 'px';
          tip.textContent = `${b.sp.name} · ${g.hist[i].counts[b.sp.id] || 0} 只 · 光阴 ${fmtTime(g.hist[i].t)}`;
          return;
        }
      }
      tip.hidden = true;
    }

    /* ---------- phylogeny scroll ---------- */
    openPhylo() {
      const w = this.world;
      const all = w.speciesOrder.map((id) => w.species.get(id));
      $('phyloSub').textContent = all.length ? `共 ${all.length} 种 · 存世 ${w.aliveSpecies().length} 种 · 落笔 ${w.stats.drawn} 次` : '尚无物种';
      $('phylo').hidden = false;
      const wrap = document.querySelector('.phylo-wrap');
      const cv = $('phyloCv');
      const kids = new Map();
      for (const sp of all) { const p = sp.parent || 0; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(sp); }
      const order = [];
      const walk = (sp, depth) => { order.push({ sp, depth }); for (const k of kids.get(sp.id) || []) walk(k, depth + 1); };
      for (const r of kids.get(0) || []) walk(r, 0);
      const rowH = 46, top = 40;
      const Wd = Math.max(wrap.clientWidth - 2, 720), Hd = Math.max(160, top + order.length * rowH + 20);
      const d = Math.min(2, devicePixelRatio || 1);
      cv.width = Wd * d; cv.height = Hd * d;
      cv.style.width = Wd + 'px'; cv.style.height = Hd + 'px';
      const x = cv.getContext('2d');
      x.setTransform(d, 0, 0, d, 0, 0);
      const cs = getComputedStyle(document.documentElement);
      const ink = cs.getPropertyValue('--ink').trim(), ink3 = cs.getPropertyValue('--ink-3').trim(), rule = cs.getPropertyValue('--rule').trim();
      const T = Math.max(10, w.t), x0 = 60, x1 = Wd - 150;
      const X = (t) => x0 + (t / T) * (x1 - x0);
      // time ruler
      x.strokeStyle = rule; x.fillStyle = ink3; x.font = '11px "Noto Serif SC", serif'; x.textAlign = 'center';
      for (let i = 0; i <= 6; i++) {
        const t = (T * i) / 6;
        x.beginPath(); x.moveTo(X(t), 24); x.lineTo(X(t), Hd - 8); x.stroke();
        x.fillText(fmtTime(t), X(t), 16);
      }
      const rowOf = new Map();
      order.forEach((o, i) => rowOf.set(o.sp.id, top + i * rowH + rowH / 2));
      // branches
      for (const { sp } of order) {
        const y = rowOf.get(sp.id), col = this.R.spColor(sp);
        const end = sp.extinct != null ? sp.extinct : w.t;
        if (sp.parent && rowOf.has(sp.parent)) {
          const py = rowOf.get(sp.parent), bx = X(sp.born);
          x.strokeStyle = col.css; x.globalAlpha = 0.55; x.lineWidth = 1.4;
          x.beginPath(); x.moveTo(bx, py); x.bezierCurveTo(bx + 14, py, bx - 6, y, bx + 10, y); x.stroke();
        }
        if (sp.parent2 && rowOf.has(sp.parent2)) {
          const py = rowOf.get(sp.parent2), bx = X(sp.born);
          x.setLineDash([3, 4]); x.strokeStyle = col.css; x.globalAlpha = 0.5;
          x.beginPath(); x.moveTo(bx, py); x.bezierCurveTo(bx + 14, py, bx - 6, y, bx + 10, y); x.stroke();
          x.setLineDash([]);
        }
        x.globalAlpha = sp.count > 0 ? 0.95 : 0.4;
        x.strokeStyle = col.css; x.lineWidth = sp.count > 0 ? 4 : 2; x.lineCap = 'round';
        x.beginPath(); x.moveTo(X(sp.born) + 10, y); x.lineTo(Math.max(X(sp.born) + 11, X(end)), y); x.stroke();
        x.globalAlpha = 1;
        const th = this.R.thumbnail(sp.founder, sp, 34, 0.6);
        x.drawImage(th, X(sp.born) - 30, y - 17, 34, 34);
        x.fillStyle = sp.count > 0 ? col.css : ink3;
        x.font = '17px "Ma Shan Zheng", "KaiTi", serif'; x.textAlign = 'left';
        const lx = Math.max(X(end), X(sp.born) + 12) + 8;
        x.fillText(sp.name, lx, y + 2);
        x.font = '11px "Noto Serif SC", serif'; x.fillStyle = ink3;
        x.fillText(sp.count > 0 ? `${sp.count} 只 · 第 ${sp.maxGen} 代` : `绝迹 · 传 ${sp.maxGen} 代`, lx, y + 16);
        if (sp.fromUser) {
          x.fillStyle = ink; x.font = '11px "Noto Serif SC", serif'; x.textAlign = 'right';
          x.fillText('落笔', X(sp.born) - 32, y + 4);
        }
      }
    }

    /* ---------- mounting the present moment as a scroll ---------- */
    openMount() {
      const R = this.R, w = this.world;
      const src = R.canvas;
      const scale = Math.min(1, 1800 / src.width);
      const iw = Math.round(src.width * scale), ih = Math.round(src.height * scale);
      const pad = Math.round(iw * 0.05), col = Math.round(iw * 0.09);
      const cv = document.createElement('canvas');
      cv.width = iw + pad * 3 + col; cv.height = ih + pad * 2;
      const x = cv.getContext('2d');
      const dark = R.theme.dark;
      // silk mounting
      x.fillStyle = dark ? '#0b1020' : '#cbbd9f';
      x.fillRect(0, 0, cv.width, cv.height);
      const r = U.mulberry32(5);
      for (let i = 0; i < 2400; i++) {
        x.fillStyle = dark ? `rgba(120,140,200,${0.02 + r() * 0.04})` : `rgba(90,70,40,${0.02 + r() * 0.05})`;
        x.fillRect(r() * cv.width, r() * cv.height, 1 + r() * 18, 1);
      }
      x.fillStyle = dark ? '#d9c38a' : '#8a6d3b';
      x.fillRect(pad - 3, pad - 3, iw + 6, ih + 6);
      x.drawImage(src, pad, pad, iw, ih);
      // the inscription column (题跋), vertical
      const px = pad * 2 + iw, pw = col + pad - pad / 2;
      x.fillStyle = dark ? '#141b2e' : '#ece6d8';
      x.fillRect(px, pad, pw - pad / 2, ih);
      const inkc = dark ? '#e7d8ae' : '#1f1d1a';
      const fs = Math.round(col * 0.42);
      x.fillStyle = inkc;
      x.font = `${fs}px "Ma Shan Zheng", "KaiTi", serif`;
      x.textAlign = 'center';
      const title = '墨迹生态';
      const cxp = px + (pw - pad / 2) / 2;
      let y = pad + fs * 1.3;
      for (const ch of title) { x.fillText(ch, cxp, y); y += fs * 1.15; }
      const alive = w.aliveSpecies().sort((a, b) => b.count - a.count);
      const lines = [
        `第${cnNum(w.season.year)}年${w.season.name}`,
        `光阴${cnNum(Math.floor(w.t / 60))}分`,
        `存${cnNum(alive.length)}种 · 传${cnNum(w.stats.maxGen)}代`,
        alive[0] ? `${alive[0].name}最盛` : '万物寂灭',
      ];
      const fs2 = Math.round(fs * 0.42);
      x.font = `${fs2}px "Ma Shan Zheng", "KaiTi", serif`;
      y += fs * 0.4;
      lines.forEach((ln, k) => {
        let yy = y;
        const lx = cxp - (k - (lines.length - 1) / 2) * fs2 * 1.5;
        for (const ch of ln) { if (ch !== ' ') { x.fillText(ch === '·' ? '︰' : ch, lx, yy); } yy += fs2 * 1.12; }
      });
      // seals stamped at the foot of the column
      const earned = SEALS.filter((s) => this.seals.has(s.id)).slice(-2);
      let sy = pad + ih - 10;
      const sz = Math.round(col * 0.5);
      for (const s of earned.length ? earned : [{ a: '墨生' }]) {
        sy -= sz + 8;
        x.save();
        x.translate(cxp, sy + sz / 2);
        x.rotate(-0.04);
        x.fillStyle = dark ? '#d2543e' : '#b5372b';
        x.fillRect(-sz / 2, -sz / 2, sz, sz);
        x.fillStyle = dark ? '#131a2b' : '#f6efe3';
        x.font = `${Math.round(sz * 0.38)}px "Ma Shan Zheng", "KaiTi", serif`;
        x.textBaseline = 'middle';
        x.fillText(s.a[0], 0, -sz * 0.2);
        x.fillText(s.a[1], 0, sz * 0.22);
        x.restore();
      }
      let url = '';
      try { url = cv.toDataURL('image/png'); } catch (e) { this.toast('此处无法生成画卷'); return; }
      $('mountImg').src = url;
      const acts = $('mountActions');
      acts.innerHTML = '';
      if (!G.INK_ARTIFACT) {
        const a = document.createElement('a');
        a.className = 'btn primary';
        a.href = url;
        a.download = `墨迹生态-${fmtTime(w.t).replace(':', '')}.png`;
        a.textContent = '存为 PNG';
        acts.appendChild(a);
      }
      $('mount').hidden = false;
    }

    /* ---------- per-frame upkeep ---------- */
    frame(dt, simDt) {
      const w = this.world;
      this.stepGhost(dt);
      this.animateLaws(dt);
      // ink returns faster when the paper is alive and diverse
      if (simDt > 0 && !this.stroke) {
        const regen = (2 + 0.5 * w.aliveSpecies().length) * simDt;
        if (this.ink < this.inkMax) { this.ink = Math.min(this.inkMax, this.ink + regen); }
      }
      if (this.mossing) {
        this.mossing.acc += dt;
        if (this.mossing.acc > 0.06) {
          this.mossing.acc = 0;
          if (this.ink > 0.6) { w.sprayMoss(this.mossing.x, this.mossing.y, 34, 5); this.ink -= 0.6; } else this.lowInk();
        }
      }
      if (this.washing) {
        w.wash(this.washing.x, this.washing.y, 60, Math.max(dt, simDt));
        this.washing.acc += dt;
        if (this.washing.acc > 0.18) { this.washing.acc = 0; this.R.washRipple(this.washing.x, this.washing.y, 64); }
      }
      const T = this.timers;
      T.stats += dt; T.codex += dt; T.river += dt; T.insp += dt; T.ro += dt; T.save += dt;
      if (T.save > 18 && !this.stroke) { T.save = 0; this.saveNow(); }
      if (T.ro > 0.08 && this.stroke) { T.ro = 0; this.updateReadout(); }
      if (T.stats > 0.25) {
        T.stats = 0;
        this.updateInk();
        const alive = w.aliveSpecies();
        $('st-time').textContent = fmtTime(w.t);
        $('st-pop').textContent = w.creatures.length;
        $('st-sp').textContent = alive.length;
        $('st-gen').textContent = w.stats.maxGen;
        if (alive.length >= 6) this.award('six');
        if (w.creatures.length >= 150) this.award('pop150');
        if (w.t >= 900 && w.creatures.length > 0 && this.everDrawn) this.award('long');
        if (this.everDrawn && w.creatures.length === 0 && !this.allGoneNoted && !this.ghost) {
          this.allGoneNoted = true;
          this.log('纸上万物寂灭。砚中墨已回，可再落一笔。');
        }
      }
      if (T.codex > 0.7) { T.codex = 0; this.refreshCodex(); }
      if (T.river > 1) { T.river = 0; this.drawRiver(); }
      if (T.insp > 0.25 && this.selected) { T.insp = 0; this.refreshInspector(false); }
    }

    onTheme() {
      this.buildPigments();
      this.setPigment(this.pigment);
      for (const row of this.rows.values()) row.theme = null;
      this.refreshCodex();
      this.drawRiver();
      if (this.selected) this.refreshInspector(true);
      $('btnTheme').textContent = this.R.theme.dark ? '昼' : '夜';
      $('btnTheme').title = this.R.theme.dark ? '换宣纸' : '换磁青纸';
    }
  }

  Ink.UI = UI;
  Ink.store = store;
})(typeof window !== 'undefined' ? window : globalThis);
