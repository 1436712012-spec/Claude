/* ---------- 75 · mounting room, gallery and scroll codes ----------
 * 装裱阁: preview the sheet mounted as a hanging scroll or handscroll, with an unrolling
 *        animation, and save the mounted image.
 * 画廊:   a shared wall (artifact db). Each entry stores a thumbnail plus the painting's
 *        compressed event log, so opening one re-grows the painting on the viewer's own sheet.
 * 画卷码: the same compressed log as text, for anywhere the gallery is not available.
 */
class Hall {
  constructor(studio, ui) {
    this.s = studio; this.ui = ui;
    this.mountOpt = { format: 'li', silk: 'yuebai', knob: 'zitan', title: '', font: 'xing' };
    this.db = null; this.user = null; this.me = null; this.items = []; this.names = {};
    this.armed = null;
    if (window.claude && window.claude.use) {
      window.claude.use('db').then(db => { this.db = db; this.renderGallery(); if (this.wantGallery) this.subscribe(); }).catch(() => {});
      window.claude.use('user').then(async u => { this.user = u; if (u) { this.me = await u.id().catch(() => null); this.canEdit = await u.canEdit().catch(() => false); this.renderGallery(); } }).catch(() => {});
    }
    this.bind();
  }
  open(id) { $(id).hidden = false; document.body.classList.add('modal-open'); }
  close(id) { $(id).hidden = true; if (!document.querySelector('.modal:not([hidden])')) document.body.classList.remove('modal-open'); if (id === 'mountDlg') cancelAnimationFrame(this.raf); }
  isOpen() { return !!document.querySelector('.modal:not([hidden])'); }

  bind() {
    $('bMount').onclick = () => this.openMount();
    $('bHall').onclick = () => this.openGallery();
    document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => this.close(b.dataset.close); });
    document.querySelectorAll('.modal').forEach(m => m.addEventListener('pointerdown', e => { if (e.target === m) this.close(m.id); }));
    window.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal:not([hidden])').forEach(m => this.close(m.id)); });

    // mounting controls
    $('mFormat').innerHTML = `<button data-v="li">立轴</button><button data-v="juan">手卷</button>`;
    $('mSilk').innerHTML = SILKS.map(s => `<button data-v="${s.id}" title="${s.name}绫"><i style="background:rgb(${s.c.join(',')})"></i>${s.name}</button>`).join('');
    $('mKnob').innerHTML = KNOBS.map(k => `<button data-v="${k.id}">${k.name}</button>`).join('');
    const pick = (id, key) => {
      const el = $(id);
      el.onclick = e => { const b = e.target.closest('button'); if (!b) return; this.mountOpt[key] = b.dataset.v; this.syncMount(); this.buildMount(true); };
    };
    pick('mFormat', 'format'); pick('mSilk', 'silk'); pick('mKnob', 'knob');
    let tt; $('mTitle').oninput = e => { this.mountOpt.title = e.target.value.trim(); clearTimeout(tt); tt = setTimeout(() => this.buildMount(false), 350); };
    $('mReplay').onclick = () => this.animate();
    $('mSave').onclick = () => this.saveMount();

    // gallery and codes
    $('gHang').onclick = () => this.hang();
    $('gCopy').onclick = () => this.copyCode();
    $('gOpen').onclick = () => this.openCode($('gPaste').value);
    $('gList').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const id = b.closest('[data-id]').dataset.id;
      if (b.dataset.act === 'open') this.openEntry(id, b);
      if (b.dataset.act === 'del') this.removeEntry(id, b);
    };
  }

  /* ---------------- 装裱 ---------------- */
  openMount() {
    if (this.s.mode !== 'live') this.s.finishReplayFast();
    if (!this.s.log.length) { this.ui.toast('纸上还没有落墨，先画一笔再装裱'); return; }
    const a = this.s.paper.aspect;
    if (!this._fmtChosen) this.mountOpt.format = a > 1.15 ? 'juan' : 'li';
    if (!this.mountOpt.title) this.mountOpt.title = this.s.textOpt.text.slice(0, 4);
    $('mTitle').value = this.mountOpt.title;
    this.open('mountDlg');
    this.paint = this.s.still(2048);
    this.syncMount();
    this.buildMount(true);
  }
  syncMount() {
    const o = this.mountOpt;
    for (const [id, key] of [['mFormat', 'format'], ['mSilk', 'silk'], ['mKnob', 'knob']])
      $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === o[key]));
    $('mTitleRow').hidden = o.format !== 'juan';
    this._fmtChosen = true;
  }
  async buildMount(animate) {
    const o = this.mountOpt, s = this.s;
    await Promise.all([ensureFont(FONTS[o.font].css, (o.title || '墨池清韵') + '上作凡笔记于墨池甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥正二三四五六七八九十冬腊月' + PAPERS[s.paper.type].label + '0123456789'), ensureFont(SEAL_FONT, s.sealOpt.text, 900)]);
    // the mounted image is built at a working size; the painting itself keeps full resolution
    const maxSide = 1400;
    let paint = this.paint;
    if (Math.max(paint.width, paint.height) > maxSide) {
      const k = maxSide / Math.max(paint.width, paint.height), c = document.createElement('canvas');
      c.width = Math.round(paint.width * k); c.height = Math.round(paint.height * k);
      c.getContext('2d').drawImage(paint, 0, 0, c.width, c.height);
      paint = c;
    }
    this.mount = mountScroll(paint, this.mountOptions());
    this.fitPreview();
    if (animate) this.animate(); else this.drawPreview(1);
  }
  mountOptions() {
    const o = this.mountOpt, s = this.s;
    return {
      ...o, seal: { text: s.sealOpt.text, style: s.sealOpt.style, shape: s.sealOpt.shape },
      paperBase: PAPERS[s.paper.type].base, paperLabel: PAPERS[s.paper.type].label,
      strokes: s.log.filter(e => e.t === 'stroke').length, seed: s.paper.seed,
    };
  }
  fitPreview() {
    const m = this.mount, box = $('mStage').getBoundingClientRect(), cv = $('mCanvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const k = Math.min((box.width - 16) / m.w, (box.height - 16) / m.h);
    cv.style.width = Math.floor(m.w * k) + 'px'; cv.style.height = Math.floor(m.h * k) + 'px';
    cv.width = Math.round(m.w * k * dpr); cv.height = Math.round(m.h * k * dpr);
    this.pk = k * dpr;
  }
  drawPreview(t) {
    const cv = $('mCanvas'), g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    this.mount.compose(g, t, this.pk);
  }
  /* Unroll: the roller starts slowly, runs, and eases to rest. */
  animate() {
    cancelAnimationFrame(this.raf);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.drawPreview(1); return; }
    let t0 = null; const dur = this.mountOpt.format === 'juan' ? 2600 : 2200;
    const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const frame = now => {
      if (t0 === null) t0 = now;
      const x = Math.min(1, (now - t0) / dur);
      this.drawPreview(ease(x));
      if (x < 1) this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }
  saveMount() {
    // export at full painting resolution
    const full = mountScroll(this.paint, this.mountOptions()).final();
    const name = `墨池-${this.mountOpt.format === 'juan' ? '手卷' : '立轴'}${this.mountOpt.title ? '-' + this.mountOpt.title : ''}.png`;
    full.toBlob(b => b && this.ui.save(name, b, '装裱图已保存'), 'image/png');
  }

  /* ---------------- 画卷码 ---------------- */
  async currentCode() {
    if (this.s.mode !== 'live') this.s.finishReplayFast();
    if (!this.s.log.length) return null;
    return encodeScroll(this.s);
  }
  async copyCode() {
    const code = await this.currentCode();
    if (!code) { this.ui.toast('纸上还没有落墨'); return; }
    const ta = $('gCode'); ta.hidden = false; ta.value = code; ta.select();
    $('gCodeSize').textContent = `${(code.length / 1024).toFixed(1)} KB · 含 ${this.s.log.filter(e => e.t === 'stroke').length} 笔`;
    try { await navigator.clipboard.writeText(code); this.ui.toast('画卷码已复制'); }
    catch { this.ui.toast('已选中画卷码，可手动复制'); }
  }
  async openCode(text) {
    try { await this.play(await decodeScroll(text), '画卷'); }
    catch (e) { this.ui.toast(e.message || '画卷码无法识别'); }
  }
  /* Lay a fresh sheet of the scroll's paper and let the painting grow on it again. */
  async play(obj, title) {
    this.ui.emitDemoStop && this.ui.emitDemoStop();
    if (this.s.mode !== 'live') this.s.finishReplayFast();
    document.querySelectorAll('.modal:not([hidden])').forEach(m => this.close(m.id));
    await scrollFonts(deserializeLog(obj, obj.W));
    this.ui.newSheet(obj.paper, obj.seed, obj.aspect, { W: obj.W, H: obj.H });
    $('replayLabel').textContent = '展卷';
    $('replaybar').hidden = false;
    this.s.playScroll(obj, () => { $('replaybar').hidden = true; this.ui.toast(`《${title}》已展开，可以接着画`); });
  }

  /* ---------------- 画廊 ---------------- */
  openGallery() {
    this.open('hallDlg');
    this.wantGallery = true;
    if (this.db) this.subscribe();
    this.renderGallery();
    $('gCode').hidden = true;
  }
  subscribe() {
    if (this.unsub || !this.db) return;
    this.loading = true;
    const timer = setTimeout(() => { if (this.loading) { this.loadNote = '画廊暂时连不上，稍后再试'; this.renderGallery(); } }, 10000);
    this.unsub = this.db.collection('gallery').orderBy('at', 'desc').limit(120).onSnapshot(async snap => {
      if (!snap.metadata.fromCache) { this.loading = false; this.loadNote = ''; clearTimeout(timer); }
      this.items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      await this.resolveNames();
      this.renderGallery();
    }, () => { this.loading = false; clearTimeout(timer); this.loadNote = '画廊暂时无法读取'; this.renderGallery(); });
  }
  async resolveNames() {
    if (!this.user) return;
    const ids = [...new Set(this.items.map(i => i.author).filter(Boolean))];
    if (!ids.length) return;
    try { const ps = await this.user.profiles(ids); for (const id of ids) this.names[id] = (ps[id] && ps[id].name) || ''; } catch { /* names are optional */ }
  }
  renderGallery() {
    const L = $('gList'), note = $('gNote');
    if (!L) return;
    $('gHangRow').hidden = !this.db;
    if (!this.db) {
      note.textContent = '画廊需要在 claude.ai 中打开本页并登录后使用；画卷码随处可用。';
      L.innerHTML = '';
      return;
    }
    note.textContent = this.loadNote || (this.loading && !this.items.length ? '正在取画…' : this.items.length ? `壁上 ${this.items.length} 幅，点「展卷」在你的纸上重演` : '壁上还空着，挂上第一幅吧');
    L.innerHTML = this.items.map(it => {
      const mine = it.author && it.author === this.me;
      const who = (it.author && this.names[it.author]) || (mine ? '我' : '佚名');
      const thumb = typeof it.thumb === 'string' && it.thumb.startsWith('data:image/') ? it.thumb : '';
      const when = it.at ? new Date(it.at).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }) : '';
      return `<li data-id="${esc(it.id)}"><figure>${thumb ? `<img src="${esc(thumb)}" alt="${esc(it.title || '无题')}" loading="lazy">` : '<div class="nothumb"></div>'}
        <figcaption><b>${esc(it.title || '无题')}</b><span>${esc(who)} · ${esc((PAPERS[it.paper] || {}).label || '')} · ${esc(String(it.strokes || 0))} 笔 · ${esc(when)}</span></figcaption></figure>
        <div class="row"><button class="act act-strong" data-act="open">展卷</button>${mine || this.canEdit ? '<button class="act" data-act="del">取下</button>' : ''}</div></li>`;
    }).join('');
  }
  thumb() {
    const st = this.s.still(1024), w = 360, h = Math.round(w * st.height / st.width);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(st, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.82);
  }
  async hang() {
    if (!this.db) return;
    const code = await this.currentCode();
    if (!code) { this.ui.toast('纸上还没有落墨'); return; }
    if (code.length > 230000) { this.ui.toast('这幅画笔数太多，超出画廊单幅上限，可改用画卷码分享'); return; }
    const title = ($('gTitle').value.trim() || this.s.textOpt.text.slice(0, 6) || '无题').slice(0, 24);
    const btn = $('gHang'); btn.disabled = true; btn.textContent = '正在挂画…';
    try {
      const ref = this.db.collection('gallery').doc();
      await this.db.doc('scrolls/' + ref.id).set({ code });
      await ref.set({
        title, author: this.me || null, paper: this.s.paper.type, thumb: this.thumb(), at: Date.now(),
        strokes: this.s.log.filter(e => e.t === 'stroke').length, size: code.length,
      });
      $('gTitle').value = '';
      this.ui.toast(`《${title}》已挂上画廊`);
    } catch (e) {
      this.ui.toast(e && e.code === 'quota_exceeded' ? '画廊已满，需先取下几幅' : e && e.code === 'not_granted' ? '没有挂画权限' : '挂画失败，请稍后再试');
    } finally { btn.disabled = false; btn.textContent = '挂上画廊'; }
  }
  async openEntry(id, btn) {
    if (this.s.log.length && this.armed !== id) {
      this.armed = id; btn.textContent = '再点替换当前画';
      setTimeout(() => { if (this.armed === id) { this.armed = null; btn.textContent = '展卷'; } }, 3500);
      return;
    }
    this.armed = null;
    const it = this.items.find(i => i.id === id);
    btn.disabled = true; btn.textContent = '取画中…';
    try {
      const doc = await this.db.doc('scrolls/' + id).get();
      if (!doc.exists) throw new Error('这幅画的画卷已不在');
      await this.play(await decodeScroll(doc.data().code), (it && it.title) || '无题');
    } catch (e) { this.ui.toast(e.message || '展卷失败'); btn.disabled = false; btn.textContent = '展卷'; }
  }
  async removeEntry(id, btn) {
    if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = '确认取下'; return; }
    btn.disabled = true;
    try { await this.db.doc('gallery/' + id).delete(); await this.db.doc('scrolls/' + id).delete(); this.ui.toast('已取下'); }
    catch { btn.disabled = false; this.ui.toast('取下失败'); }
  }
}
