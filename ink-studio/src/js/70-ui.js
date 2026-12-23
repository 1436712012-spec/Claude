/* ---------- 70 · interface ---------- */
const TOOLS = [
  { id: 'brush', g: '笔', name: '毛笔', hint: '拖动书写：慢则笔压重、墨饱，快则飞白出锋。按 S 把笔杆放倒成侧锋：笔尖一侧利落，笔肚一侧飞白。' },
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
    this.view = new BrushView(studio);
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
    this.drawPose();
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
  /* The pose dial: the brush seen from straight above. The bar is the handle, leaning outwards;
     the dark drop at the centre is the tuft on the paper, its tip pointing the other way. */
  drawPose() {
    const s = this.s, c = $('pose'), g = c.getContext('2d'), l = s.penPose || s.lean, S = c.width, R = S / 2;
    const m = Math.hypot(l[0], l[1]), a = Math.atan2(l[1], l[0]), k = sideness(l), reach = m / LEAN_MAX * R * 0.8;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.translate(R, R); g.rotate(a);
    const L = R * (0.3 + 0.3 * k), rb = R * (0.2 - 0.03 * k);
    g.fillStyle = '#e8e2d8'; g.beginPath();                          // tuft on the paper
    g.moveTo(-L, 0); g.quadraticCurveTo(-rb * 0.6, -rb * 1.05, 0, -rb); g.arc(0, 0, rb, -Math.PI / 2, Math.PI / 2); g.quadraticCurveTo(-rb * 0.6, rb * 1.05, -L, 0); g.fill();
    const w = R * 0.075;                                             // handle
    const gr = g.createLinearGradient(0, -w, 0, w); gr.addColorStop(0, '#f0dcaa'); gr.addColorStop(0.5, '#c0965c'); gr.addColorStop(1, '#6b4522');
    g.fillStyle = gr; g.fillRect(0, -w, reach, w * 2);
    g.fillStyle = k > 0.5 ? '#cf4b3c' : '#f0dcaa'; g.beginPath(); g.arc(reach, 0, R * 0.13, 0, TAU); g.fill();
    const name = k < 0.12 ? '中锋' : k < 0.7 ? '偏锋' : '侧锋';
    if ($('tPose').textContent !== name) $('tPose').textContent = name;
    c.setAttribute('aria-valuetext', `${name}，笔杆倾斜约 ${Math.round(Math.asin(Math.min(1, m)) * 180 / Math.PI)} 度`);
  }
  setPose(x, y) {
    const m = Math.hypot(x, y), f = m > LEAN_MAX ? LEAN_MAX / m : 1;
    this.s.lean = [x * f, y * f]; this.drawPose();
  }
  togglePose() { this.setPose(...(sideness(this.s.lean) > 0.5 ? POSES.zhong : POSES.ce)); }
  toggleBrush() { this.view.on = !this.view.on; $('tShow').setAttribute('aria-pressed', this.view.on); }
  toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), 2200);
  }

  /* ---- sheet sizing ---- */
  deskBox() {
    const r = $('desk').getBoundingClientRect();
    const bare = !document.querySelector('.hint').offsetParent;      // small windows drop the line of advice above the sheet
    return { w: Math.max(120, r.width - (bare ? 4 : 24)), h: Math.max(120, r.height - (bare ? 8 : 52)) };
  }
  pickAspect() {
    const b = this.deskBox(), q = b.w / b.h;
    return q > 1.2 ? 1.5 : q < 0.85 ? 2 / 3 : 1;
  }
  layout() {
    const [w, h] = this._fit(this.s.paper ? this.s.paper.aspect : this.pickAspect()), sh = $('sheet');
    sh.style.width = w + 'px'; sh.style.height = h + 'px';
    this.s.dirty = true;
  }
  /* The largest sheet of this shape that the desk has room for, in whole pixels. The margin outweighs the
     rounding of a stored shape, so a sheet that is put away and laid out again keeps its size. */
  _fit(aspect) {
    const b = this.deskBox(), W = Math.floor(b.w), H = Math.floor(b.h), h = W / aspect;
    return h > H + 0.2 ? [Math.floor(H * aspect + 0.2), H] : [W, Math.floor(h + 0.2)];
  }
  newSheet(type = this.paperType, seed = (Math.random() * 2 ** 31) | 0, aspect = 0, lat = null) {
    if (this.s.byHand && this.s.log.length) this.s.emit('leave');     // the old sheet goes into the drawer first
    this.paperType = type;
    const sh = $('sheet');
    sh.style.width = sh.style.height = '';
    this.s.paper = null;
    const [w, h] = this._fit(aspect || this.pickAspect());
    sh.style.width = w + 'px'; sh.style.height = h + 'px';
    this.s.newSheet(type, seed, w, h, this.budget, lat);
    this.s.paper.aspect = w / h;
    this.refresh();
  }
  /* A question on a slip of paper over the sheet. */
  ask(text, yes, fn) {
    $('confirmText').textContent = text; $('bConfirmYes').textContent = yes;
    $('bConfirmYes').onclick = () => { $('confirm').hidden = true; fn(); };
    $('confirm').hidden = false; $('bConfirmYes').focus({ preventScroll: true });
  }
  askNewSheet(type, then) {
    const go = () => {
      this.emitDemoStop && this.emitDemoStop();
      if (location.hash) location.hash = '';
      this.newSheet(type); this.toast(PAPERS[type].label + '已铺好');
      if (then) then();
    };
    if (!this.s.byHand || !this.s.log.length) { go(); return; }
    this.ask(`换一张${PAPERS[type].label}，眼前这幅会收进「画廊」里的旧纸，随时可以取回。`, '换纸', go);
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
  /* Record a canvas from now until stop(); the file is offered for saving, unless cancelled. */
  recorder(canvas, name, okMsg) {
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!mime || !canvas.captureStream) { this.toast('这个浏览器不支持录制画布视频'); return null; }
    const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: mime, videoBitsPerSecond: 8e6 }), chunks = [];
    let keep = true;
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => { rec.stream.getTracks().forEach(t => t.stop()); if (keep && chunks.length) this.save(name(mime.includes('mp4') ? 'mp4' : 'webm'), new Blob(chunks, { type: mime.split(';')[0] }), okMsg); };
    rec.start(250);
    const stop = () => { if (rec.state !== 'inactive') rec.stop(); };
    return { stop, cancel: () => { keep = false; stop(); } };
  }
  /* Show the replay bar while `begin(onDone)` runs; onDone(true) means the sheet was replaced. */
  startReplay(label, begin, okMsg, after) {
    $('replayLabel').textContent = label; $('replayFill').style.width = '0'; $('bReplayEnd').hidden = false;
    const bar = $('replaybar'), done = cut => { bar.hidden = true; if (after) after(cut); if (!cut) this.toast(okMsg); };
    bar.hidden = !begin(done);
  }
  replay(record) {
    const s = this.s;
    if (s.mode !== 'live') return;
    if (!s.log.length) { this.toast('纸上还没有落墨'); return; }
    const rec = record ? this.recorder(s.cv, ext => `墨池-延时.${ext}`, '延时视频已保存') : null;
    if (record && !rec) return;
    this.emitDemoStop && this.emitDemoStop();
    this.startReplay(record ? '录制中' : '回放', cb => s.startReplay(record ? 2 : 3, cb, record), record ? '正在生成视频…' : '回放结束，可以接着画',
      cut => { if (rec) cut ? rec.cancel() : setTimeout(rec.stop, 400); });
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
    $('bReplayEnd').onclick = () => { $('bReplayEnd').hidden = true; s.finishReplay(); };
    $('bSave').onclick = () => this.savePng();
    $('bNew').onclick = () => this.askNewSheet(this.paperType);
    $('bConfirmNo').onclick = () => { $('confirm').hidden = true; };
    $('bHelp').onclick = () => { $('help').hidden = !$('help').hidden; };
    $('bHelpClose').onclick = () => { $('help').hidden = true; };
    $('bAgain').onclick = () => { $('help').hidden = true; this.again(); };

    cv.addEventListener('pointerdown', e => { if (e.button > 0) return; cv.setPointerCapture(e.pointerId); s.down(e); e.preventDefault(); });
    cv.addEventListener('pointermove', e => {
      s.hover(e.clientX, e.clientY); s.move(e);
      if (e.pointerType === 'mouse') { this.view.over = { x: e.clientX, y: e.clientY }; if (s.penPose) { s.penPose = null; this.drawPose(); } }
      else if (e.pointerType === 'pen') { s.leanOf(e); if (s.penPose) this.drawPose(); }
    });
    const end = e => s.up(e);
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => { this.view.over = null; });

    s.on('sheet', () => { $('gridOut').textContent = `按这台设备的速度，眼前这张纸分成 ${s.sim.W} × ${s.sim.H} 格。`; });
    s.on('history', n => { $('bUndo').disabled = !n; });
    s.on('load', v => this.setLoad(v));
    s.on('toast', m => this.toast(m));
    s.on('wet', w => { $('wetOut').textContent = w > 0 ? `湿润 ${Math.max(1, Math.round(w * 100))}%` : '纸面已干'; $('stepOut').textContent = `第 ${s.step} 步`; });
    s.on('replay', f => { $('replayFill').style.width = (f * 100).toFixed(1) + '%'; });

    // pose dial: drag to lean the handle, double-click to stand it up again
    const pose = $('pose');
    const poseAt = e => { const r = pose.getBoundingClientRect(); this.setPose((e.clientX - r.left - r.width / 2) / (r.width * 0.4) * LEAN_MAX, (e.clientY - r.top - r.height / 2) / (r.height * 0.4) * LEAN_MAX); };
    pose.addEventListener('pointerdown', e => { pose.setPointerCapture(e.pointerId); poseAt(e); });
    pose.addEventListener('pointermove', e => { if (pose.hasPointerCapture(e.pointerId)) poseAt(e); });
    pose.addEventListener('dblclick', () => this.setPose(...POSES.zhong));
    pose.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] }[e.key];
      if (!d) return;
      e.preventDefault(); e.stopPropagation(); this.setPose(s.lean[0] + d[0], s.lean[1] + d[1]);
    });
    $('tPose').onclick = () => this.togglePose();
    $('tShow').onclick = () => this.toggleBrush();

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
      if (k.toLowerCase() === 's') this.togglePose();
      if (k.toLowerCase() === 'b') this.toggleBrush();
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
    window.addEventListener('blur', () => { if (held.size) { held.clear(); setDial(0, 0); } });   // the key-up went elsewhere
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => this.layout(), 60); });
  }
  setLoad(v) { $('loadFill').style.height = Math.round(clamp(v, 0, 1) * 100) + '%'; }
}
