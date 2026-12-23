/* ---------- 70 · interface ---------- */
const TOOLS = [
  { id: 'brush', g: '笔', name: '毛笔', hint: '拖动书写：慢则笔压重、墨饱；快则笔压轻、飞白出锋。按住不动，墨会持续洇开。' },
  { id: 'water', g: '水', name: '清水', hint: '清水笔：润湿纸面，冲开未干的墨，形成水渍与回流。' },
  { id: 'blow', g: '吹', name: '吹墨', hint: '按下滴墨成池，向外拖动即吹散；墨沿纤维分叉，吹墨梅枝即由此来。' },
  { id: 'splat', g: '弹', name: '弹墨', hint: '快速甩动弹出墨点；点按落下一簇。' },
  { id: 'text', g: '题', name: '题字', hint: '在纸上点按，题写一行字：从点按处起笔。内容与书体在右侧设定。' },
  { id: 'seal', g: '印', name: '印章', hint: '在纸上点按盖印。印文、白文朱文与方圆在右侧设定。' },
];
const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function inkCss(pig, conc, base) {
  const c = base.map((b, i) => Math.pow(b / 255, 2.2) * Math.exp(-pig[i] * conc));
  return 'rgb(' + c.map(v => Math.round(Math.pow(v, 1 / 2.2) * 255)).join(',') + ')';
}

class UI {
  constructor(studio, budget) {
    this.s = studio; this.budget = budget;
    this.paperType = 'sheng';
    this.downloads = null;
    if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { this.downloads = d; }).catch(() => {});
    this.build();
    this.bind();
  }
  build() {
    const s = this.s;
    $('tools').innerHTML = TOOLS.map((t, i) => `<button class="tool" data-tool="${t.id}" aria-pressed="false" title="${t.name}（${i + 1}）"><kbd>${i + 1}</kbd><b>${t.g}</b><span>${t.name}</span></button>`).join('');
    $('papers').innerHTML = Object.entries(PAPERS).map(([k, p]) =>
      `<button role="radio" aria-checked="false" data-paper="${k}" title="${p.note}"><i style="background:rgb(${p.base.join(',')})"></i>${p.label}</button>`).join('');
    $('hues').innerHTML = HUES.map((h, i) => {
      const pig = h.pig.map(v => v * h.k);
      return `<button class="well" role="radio" aria-checked="false" data-hue="${i}" title="${h.full}：蘸取并重新上墨"><i style="--c:${inkCss(pig, 1.4, [240, 236, 226])};--c2:${inkCss(pig, 3.2, [240, 236, 226])}"></i>${h.name}</button>`;
    }).join('');
    $('shades').innerHTML = SHADES.map((sh, i) => `<button class="shade" role="radio" aria-checked="false" data-shade="${i}" title="${sh.name}墨">${sh.name}</button>`).join('');
    this.refresh();
  }
  refresh() {
    const s = this.s;
    document.querySelectorAll('.tool').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === s.tool));
    document.querySelectorAll('[data-paper]').forEach(b => b.setAttribute('aria-checked', b.dataset.paper === this.paperType));
    document.querySelectorAll('.well').forEach(b => b.setAttribute('aria-checked', +b.dataset.hue === s.hue));
    const base = PAPERS[this.paperType].base, hue = HUES[s.hue], pig = hue.pig.map(v => v * hue.k);
    document.querySelectorAll('.shade').forEach(b => {
      const sh = SHADES[+b.dataset.shade];
      b.style.setProperty('--c', inkCss(pig, sh.conc * 0.7, base));
      b.style.setProperty('--t', sh.conc > 1 ? '#f1ece2' : '#2a2626');
      b.setAttribute('aria-checked', +b.dataset.shade === s.shade);
    });
    $('size').value = s.size; $('sizeOut').textContent = s.size;
    $('moist').value = Math.round(s.moisture * 100);
    $('moistOut').textContent = s.moisture < 0.25 ? '干' : s.moisture < 0.6 ? '中' : s.moisture < 0.85 ? '润' : '湿';
    $('tTip').setAttribute('aria-pressed', s.tipped); $('tDip').setAttribute('aria-pressed', s.autoDip);
    const t = TOOLS.find(t => t.id === s.tool);
    $('hint').textContent = t.hint;
    this.panel();
  }
  panel() {
    const s = this.s, P = $('panel');
    if (s.tool !== 'text' && s.tool !== 'seal') { P.hidden = true; P.dataset.tool = ''; return; }
    if (P.dataset.tool === s.tool) return;
    P.hidden = false; P.dataset.tool = s.tool;
    if (s.tool === 'text') {
      const o = s.textOpt;
      P.innerHTML = `<h3>题字</h3>
        <label for="tText">内容<input type="text" id="tText" maxlength="24" value="${esc(o.text)}"></label>
        <label>书体<div class="seg brushy" id="tFont">${Object.entries(FONTS).map(([k, f]) => `<button data-v="${k}" aria-pressed="${k === o.font}">${f.label}</button>`).join('')}</div></label>
        <label>行款<div class="seg" id="tDir"><button data-v="v" aria-pressed="${o.vertical}">竖写</button><button data-v="h" aria-pressed="${!o.vertical}">横写</button></div></label>
        <label for="tSize">字径 <input type="range" id="tSize" min="14" max="90" value="${o.size}"></label>`;
      $('tText').oninput = e => { o.text = e.target.value || '墨'; };
      this.seg('tFont', v => { o.font = v; ensureFont(FONTS[v].css, o.text).then(() => {}); });
      this.seg('tDir', v => { o.vertical = v === 'v'; });
      $('tSize').oninput = e => { o.size = +e.target.value; };
    } else {
      const o = s.sealOpt;
      P.innerHTML = `<h3>印章</h3>
        <label for="sText">印文（一至四字）<input type="text" id="sText" maxlength="4" value="${esc(o.text)}"></label>
        <label>刻法<div class="seg" id="sStyle"><button data-v="bai" aria-pressed="${o.style === 'bai'}">白文</button><button data-v="zhu" aria-pressed="${o.style === 'zhu'}">朱文</button></div></label>
        <label>印形<div class="seg" id="sShape"><button data-v="square" aria-pressed="${o.shape === 'square'}">方印</button><button data-v="round" aria-pressed="${o.shape === 'round'}">圆印</button></div></label>
        <label for="sSize">印径 <input type="range" id="sSize" min="22" max="110" value="${o.size}"></label>
        <div class="sealpreview"><canvas id="sPrev" width="256" height="256"></canvas><p>按印文生成石刻印面：笔画边缘随机崩缺，每次落印的印泥浓淡也不同。</p></div>`;
      const redraw = () => ensureFont(SEAL_FONT, o.text, 900).then(() => drawSealPreview($('sPrev'), carveSeal(o.text, o.style, o.shape, 7)));
      $('sText').oninput = e => { o.text = [...e.target.value].slice(0, 4).join('') || '印'; redraw(); };
      this.seg('sStyle', v => { o.style = v; redraw(); });
      this.seg('sShape', v => { o.shape = v; redraw(); });
      $('sSize').oninput = e => { o.size = +e.target.value; };
      redraw();
    }
  }
  seg(id, fn) {
    const el = $(id);
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      el.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      fn(b.dataset.v);
    };
  }
  toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), 2200);
  }

  /* ---- sheet sizing ---- */
  deskBox() {
    const r = $('desk').getBoundingClientRect();
    const narrow = window.innerWidth <= 860;
    return { w: Math.max(120, r.width - (narrow ? 4 : 24)), h: Math.max(120, r.height - (narrow ? 8 : 52)) };
  }
  pickAspect() {
    const b = this.deskBox(), q = b.w / b.h;
    return q > 1.2 ? 1.5 : q < 0.85 ? 2 / 3 : 1;
  }
  layout() {
    const b = this.deskBox(), a = this.s.paper ? this.s.paper.aspect : this.pickAspect();
    let w = b.w, h = w / a;
    if (h > b.h) { h = b.h; w = h * a; }
    const sh = $('sheet');
    sh.style.width = Math.floor(w) + 'px'; sh.style.height = Math.floor(h) + 'px';
    this.s.dirty = true;
  }
  newSheet(type = this.paperType, seed = (Math.random() * 2 ** 31) | 0, aspect = 0, lat = null) {
    this.paperType = type;
    const sh = $('sheet');
    sh.style.width = sh.style.height = '';
    this.s.paper = null;
    const a = aspect || this.pickAspect(), b = this.deskBox();
    let w = b.w, h = w / a;
    if (h > b.h) { h = b.h; w = h * a; }
    sh.style.width = Math.floor(w) + 'px'; sh.style.height = Math.floor(h) + 'px';
    this.s.newSheet(type, seed, Math.floor(w), Math.floor(h), this.budget, lat);
    this.s.paper.aspect = Math.floor(w) / Math.floor(h);
    this.refresh();
  }
  askNewSheet(type) {
    if (this.s.mode !== 'live') this.s.finishReplayFast();
    if (!this.s.log.length) { this.newSheet(type); this.toast(PAPERS[type].label + '已铺好'); return; }
    this._pending = type;
    $('confirmText').textContent = `换一张${PAPERS[type].label}会清空当前画面。想留下这幅，先点「存图」。`;
    $('confirm').hidden = false;
  }

  async save(name, data, okMsg) {
    try {
      if (this.downloads) { await this.downloads.save({ filename: name, data }); this.toast(okMsg); return; }
    } catch (e) {
      if (e && e.code === 'declined') { this.toast('已取消保存'); return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    this.toast(okMsg);
  }
  savePng() {
    this.s.draw();
    this.s.cv.toBlob(b => b && this.save(`墨池-${PAPERS[this.paperType].label}.png`, b, '画已保存'), 'image/png');
  }
  replay(record) {
    const s = this.s;
    if (s.mode !== 'live') return;
    if (!s.log.length) { this.toast('纸上还没有落墨'); return; }
    let rec = null, chunks = [];
    if (record) {
      const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
      if (!mime || !s.cv.captureStream) { this.toast('这个浏览器不支持录制画布视频'); return; }
      rec = new MediaRecorder(s.cv.captureStream(30), { mimeType: mime, videoBitsPerSecond: 8e6 });
      rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        this.save(`墨池-延时.${ext}`, new Blob(chunks, { type: mime }), '延时视频已保存');
      };
    }
    this.emitDemoStop && this.emitDemoStop();
    s.startReplay(record ? 2 : 3, () => {
      $('replaybar').hidden = true;
      if (rec) setTimeout(() => rec.stop(), 400);
      this.toast(record ? '正在生成视频…' : '回放结束，可以接着画');
    });
    if (rec) rec.start(250);
    $('replayLabel').textContent = record ? '录制中' : '回放';
    $('replaybar').hidden = false;
  }

  bind() {
    const s = this.s, cv = s.cv;
    $('tools').onclick = e => { const b = e.target.closest('.tool'); if (b) { s.tool = b.dataset.tool; this.refresh(); } };
    $('papers').onclick = e => { const b = e.target.closest('[data-paper]'); if (b) this.askNewSheet(b.dataset.paper); };
    $('hues').onclick = e => { const b = e.target.closest('.well'); if (b) { s.hue = +b.dataset.hue; s.load = 1; this.setLoad(1); if (s.tool === 'water') s.tool = 'brush'; this.refresh(); } };
    $('shades').onclick = e => { const b = e.target.closest('.shade'); if (b) { s.shade = +b.dataset.shade; s.load = 1; this.setLoad(1); this.refresh(); } };
    $('size').oninput = e => { s.size = +e.target.value; $('sizeOut').textContent = s.size; };
    $('moist').oninput = e => { s.moisture = e.target.value / 100; this.refresh(); };
    $('tTip').onclick = () => { s.tipped = !s.tipped; this.refresh(); };
    $('tDip').onclick = () => { s.autoDip = !s.autoDip; if (s.autoDip) { s.load = 1; this.setLoad(1); } this.refresh(); };
    $('bUndo').onclick = () => { this.emitDemoStop && this.emitDemoStop(); if (s.undo()) this.toast('已撤回一笔'); };
    $('bReplay').onclick = () => this.replay(false);
    $('bVideo').onclick = () => this.replay(true);
    $('bReplayEnd').onclick = () => s.finishReplayFast();
    $('bSave').onclick = () => this.savePng();
    $('bNew').onclick = () => this.askNewSheet(this.paperType);
    $('bConfirmYes').onclick = () => { $('confirm').hidden = true; this.emitDemoStop && this.emitDemoStop(); this.newSheet(this._pending); };
    $('bConfirmNo').onclick = () => { $('confirm').hidden = true; };
    $('bHelp').onclick = () => { $('help').hidden = !$('help').hidden; };
    $('bHelpClose').onclick = () => { $('help').hidden = true; };

    cv.addEventListener('pointerdown', e => { if (e.button > 0) return; cv.setPointerCapture(e.pointerId); s.down(e); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { s.hover(e.clientX, e.clientY); s.move(e); });
    const end = e => s.up(e);
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

    s.on('history', n => { $('bUndo').disabled = !n; });
    s.on('load', v => this.setLoad(v));
    s.on('toast', m => this.toast(m));
    s.on('wet', w => { $('wetOut').textContent = w > 0 ? `湿润 ${Math.max(1, Math.round(w * 100))}%` : '纸面已干'; $('stepOut').textContent = `第 ${s.step} 步`; });
    s.on('replay', f => { $('replayFill').style.width = (f * 100).toFixed(1) + '%'; });

    // tilt dial: drag to tilt, double-click to level
    const dial = $('dial'), knob = $('knob');
    const setDial = (x, y) => {
      const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      knob.style.transform = `translate(${x * 14}px, ${y * 14}px)`;
      dial.classList.toggle('tilted', Math.hypot(x, y) > 0.05);
      dial.setAttribute('aria-valuetext', Math.hypot(x, y) < 0.05 ? '平放' : '倾斜');
      s.setTilt(Math.abs(x) < 0.05 ? 0 : x, Math.abs(y) < 0.05 ? 0 : -y);
      this.tiltXY = [x, y];
    };
    this.setDial = setDial; this.tiltXY = [0, 0];
    const dialAt = e => { const r = dial.getBoundingClientRect(); setDial((e.clientX - r.left - r.width / 2) / (r.width / 2), (e.clientY - r.top - r.height / 2) / (r.height / 2)); };
    dial.addEventListener('pointerdown', e => { dial.setPointerCapture(e.pointerId); dialAt(e); });
    dial.addEventListener('pointermove', e => { if (dial.hasPointerCapture(e.pointerId)) dialAt(e); });
    dial.addEventListener('dblclick', () => setDial(0, 0));

    const held = new Set();
    window.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input, textarea')) return;
      if (document.body.classList.contains('modal-open')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $('bUndo').click(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k >= '1' && k <= '6') { s.tool = TOOLS[+k - 1].id; this.refresh(); }
      const si = 'qwert'.indexOf(k.toLowerCase());
      if (si >= 0) { s.shade = si; s.load = 1; this.refresh(); }
      if (k === '[') { s.size = Math.max(2, s.size - 2); this.refresh(); }
      if (k === ']') { s.size = Math.min(60, s.size + 2); this.refresh(); }
      if (k.toLowerCase() === 'p') this.replay(false);
      if (k.toLowerCase() === 'n') this.askNewSheet(this.paperType);
      if (k === 'Escape') { $('help').hidden = true; $('confirm').hidden = true; }
      if (k.startsWith('Arrow')) {
        e.preventDefault(); held.add(k);
        setDial((held.has('ArrowRight') ? 0.8 : 0) - (held.has('ArrowLeft') ? 0.8 : 0), (held.has('ArrowDown') ? 0.8 : 0) - (held.has('ArrowUp') ? 0.8 : 0));
      }
    });
    window.addEventListener('keyup', e => {
      if (!e.key.startsWith('Arrow')) return;
      held.delete(e.key);
      setDial((held.has('ArrowRight') ? 0.8 : 0) - (held.has('ArrowLeft') ? 0.8 : 0), (held.has('ArrowDown') ? 0.8 : 0) - (held.has('ArrowUp') ? 0.8 : 0));
    });
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => this.layout(), 60); });
  }
  setLoad(v) { $('loadFill').style.height = Math.round(clamp(v, 0, 1) * 100) + '%'; }
}
