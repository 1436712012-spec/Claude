/* ---------- 75 · mounting room, gallery and scroll codes ----------
 * 装裱阁: the sheet mounted as a hanging scroll or handscroll in a small scene that can be handled:
 *        it unrolls by itself or under the pointer, the camera walks along a handscroll with the
 *        roll, a click steps closer, and the ribbons swing in the draught. Saves a still or a film.
 * 画廊:   a shared wall (artifact db). Every painter owns one document `gallery/<id>` listing their
 *        works with small thumbnails, and the event logs live beside it in `scrolls/<id>/works/…`,
 *        so opening a work re-grows it on the viewer's own sheet. The page's access rules let people
 *        write only under their own id.
 * 旧纸:   every sheet painted by hand is kept in this browser, so changing the paper or closing the
 *        page loses nothing.
 * 画卷码: the same compressed log as text or link, for anywhere the gallery is not available.
 */
const GALLERY = { perPerson: 16, docBytes: 240000, codeBytes: 230000 };

const DRAWER = { key: 'mochi-sheets', keep: 6 };                  // browser storage: a list of sheets, newest first
const ID = /^[a-z0-9]{6,16}$/, newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('');
const CALM = matchMedia('(prefers-reduced-motion: reduce)');      // asked for less movement: scrolls open at once, ribbons hang still

/* 今天 22:31, 昨天 09:05, 12月20日 */
function dayOf(t) {
  const d = new Date(t), mid = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()), days = Math.round((mid(new Date()) - mid(d)) / 864e5);
  const time = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  return days < 1 ? `今天 ${time}` : days < 2 ? `昨天 ${time}` : d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
}

class Hall {
  constructor(studio, ui) {
    this.s = studio; this.ui = ui;
    this.mountOpt = { format: 'li', silk: 'yuebai', knob: 'zitan', title: '', font: 'xing', poem: true };
    this.db = null; this.user = null; this.me = null; this.canWrite = null; this.canEdit = false;
    this.items = []; this.names = new Map(); this.title = '';
    this.t = 1; this.cam = null; this.zoom = null; this.gust = 0; this.phase = 0; this.token = 0;
    const cl = window.claude;
    this.hosted = !!(cl && cl.use);
    if (this.hosted) {
      this.dbReady = cl.use('db').then(db => { this.db = db; this.renderGallery(); if (this.wantGallery) this.subscribe(); return db; }, () => null);
      cl.use('user').then(async u => {
        if (!u) return;
        this.user = u; this.me = await u.id(); this.canWrite = await u.can('data.write'); this.canEdit = await u.canEdit();
        await this.resolveNames(); this.renderGallery();
      }).catch(() => {});
    }
    this.sheetId = newId(); this.kept = []; this.loose = false; this.saving = Promise.resolve();
    studio.on('log', () => { if (studio.byHand) { clearTimeout(this._keep); this._keep = setTimeout(() => this.keep(), 1200); } });
    studio.on('leave', () => this.keep(true));
    studio.on('interrupt', () => { if (location.hash) location.hash = ''; });      // painted on, it is no longer the work the address names
    studio.on('sheet', () => { this.title = ''; this.mountOpt.title = ''; this.titled = false; this.sheetId = newId(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this._keep) this.keep(); });
    this.bind();
  }
  open(id) {
    this._from ||= document.activeElement;
    $(id).hidden = false; document.body.classList.add('modal-open');
    const f = $(id).querySelector('[data-close]'); if (f) f.focus({ preventScroll: true });
  }
  close(id) {
    $(id).hidden = true;
    if (id === 'mountDlg') { cancelAnimationFrame(this.raf); this.raf = 0; this.token++; if (this.film) this.film.cancel(); this.mount = this.bg = this.paint = null; }
    if (document.querySelector('.modal:not([hidden])')) return;
    document.body.classList.remove('modal-open');
    if (this._from && this._from.focus) this._from.focus({ preventScroll: true });
    this._from = null;
  }
  closeAll() { document.querySelectorAll('.modal:not([hidden])').forEach(m => this.close(m.id)); }

  bind() {
    $('bMount').onclick = () => this.openMount();
    $('bHall').onclick = () => this.openGallery();
    document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => this.close(b.dataset.close); });
    document.querySelectorAll('.modal').forEach(m => m.addEventListener('pointerdown', e => { if (e.target === m) this.close(m.id); }));
    window.addEventListener('keydown', e => { if (e.key === 'Escape') this.closeAll(); });

    // mounting controls
    $('mFormat').innerHTML = '<button data-v="li">立轴</button><button data-v="juan">手卷</button>';
    $('mPoem').innerHTML = '<button data-v="1">有诗堂</button><button data-v="0">素裱</button>';
    $('mSilk').innerHTML = SILKS.map(s => `<button data-v="${s.id}" title="${s.name}绫"><i style="background:rgb(${s.c.join(',')})"></i>${s.name}</button>`).join('');
    $('mKnob').innerHTML = KNOBS.map(k => `<button data-v="${k.id}">${k.name}</button>`).join('');
    $('mFont').innerHTML = Object.entries(FONTS).map(([k, f]) => `<button data-v="${k}">${f.label}</button>`).join('');
    const pick = (id, key, conv = v => v) => { $(id).onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      this.mountOpt[key] = conv(b.dataset.v);
      if (key === 'format') {
        this.fmtChosen = true;
        if (!this.titled) $('mTitle').value = this.mountOpt.title = this.ownTitle(this.mountOpt.format === 'juan' ? 5 : TITLE_MAX);
      }
      this.syncMount(); this.buildMount(key === 'format');
    }; };
    pick('mFormat', 'format'); pick('mSilk', 'silk'); pick('mKnob', 'knob'); pick('mFont', 'font'); pick('mPoem', 'poem', v => v === '1');
    let tt; $('mTitle').oninput = e => { this.mountOpt.title = e.target.value.trim(); this.titled = !!this.mountOpt.title; clearTimeout(tt); tt = setTimeout(() => this.buildMount(false), 350); };
    $('mReplay').onclick = () => this.unrollFrom(0);
    $('mSave').onclick = () => this.saveMount();
    $('mFilm').onclick = () => this.filmMount();
    this.bindStage();
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (this.mount) { this.layoutStage(); this.wake(); } }, 80); });

    // gallery and codes
    $('gHang').onclick = () => this.hang();
    $('gCopy').onclick = () => this.copyCode(false);
    $('gLink').onclick = () => this.copyCode(true);
    $('gLink').hidden = this.hosted;                     // only a page with its own address can carry a painting in the link
    $('gOpen').onclick = () => this.openCode($('gPaste').value);
    $('gList').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const at = b.closest('[data-id]').dataset, it = this.items.find(i => i.id === at.id && i.author === at.by); if (!it) return;
      if (b.dataset.act === 'open') this.openWork(it, b);
      if (b.dataset.act === 'del' && this.sure(b, '确认取下')) this.removeWork(it, b);
    };
    $('gOld').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const { id } = b.closest('[data-id]').dataset;
      if (b.dataset.act === 'take') this.takeOut(id);
      if (b.dataset.act === 'toss' && this.sure(b, '真的丢掉')) this.toss(id);
    };
    window.addEventListener('hashchange', () => this.route());
  }
  /* What cannot be taken back asks for a second click on the same button. */
  sure(btn, ask) {
    if (btn.dataset.armed) { delete btn.dataset.armed; return true; }
    const was = btn.textContent; btn.dataset.armed = '1'; btn.textContent = ask;
    setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = was; } }, 3500);
    return false;
  }

  /* ---------------- 装裱 ---------------- */
  /* The painting's own words: the name it hung under, or what was inscribed on it. A whole line of
     verse is kept if it fits; otherwise its first four characters. */
  ownTitle(fits = TITLE_MAX) {
    const e = this.s.log.filter(x => x.t === 'text').pop(), t = [...(this.title || (e ? e.d.text : ''))];
    return (t.length <= fits ? t : t.slice(0, 4)).join('');
  }
  ownSeal() {
    const e = this.s.log.filter(x => x.t === 'seal').pop(), o = e ? e.d : this.s.sealOpt;
    return { text: o.text, style: o.style, shape: o.shape };
  }
  async openMount() {
    if (!this.s.log.length) { this.ui.toast('纸上还没有落墨，先画一笔再装裱'); return; }
    this.ui.emitDemoStop && this.ui.emitDemoStop();
    await this.s.finishReplay();
    const o = this.mountOpt;
    if (!this.fmtChosen) o.format = this.s.paper.aspect > 1.15 ? 'juan' : 'li';
    if (!this.titled) o.title = this.ownTitle(o.format === 'juan' ? 5 : TITLE_MAX);
    $('mTitle').value = o.title;
    this.open('mountDlg');
    this.paint = this.s.still(2048);
    this.syncMount();
    this.buildMount(true);
  }
  syncMount() {
    const o = this.mountOpt;
    for (const [id, v] of [['mFormat', o.format], ['mSilk', o.silk], ['mKnob', o.knob], ['mFont', o.font], ['mPoem', o.poem ? '1' : '0']])
      $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
    $('mPoemRow').hidden = o.format !== 'li';
    $('mTitleRow').hidden = $('mFontRow').hidden = o.format === 'li' && !o.poem;
    $('mTitleName').textContent = o.format === 'juan' ? '引首题名' : '诗堂题名';
    $('mNote').textContent = o.format === 'juan' ? '拖动卷轴可以收放，点画面近看，再点退回。' : '拖动地杆可以收放，点画面近看，再点退回。';
  }
  mountOptions() {
    const o = this.mountOpt, s = this.s, P = PAPERS[s.paper.type];
    return { ...o, seal: this.ownSeal(), paperBase: P.base, paperLabel: P.label, strokes: s.log.filter(e => e.t === 'stroke').length, seed: s.paper.seed };
  }
  /* Scale the painting so the mount stays under a pixel budget. */
  fitPaint(o, budget) {
    const p = this.paint, k = Math.min(1, Math.sqrt(budget / mountPixels(p.width, p.height, o)));
    if (k > 0.995) return p;
    const c = layerCanvas(p.width * k, p.height * k), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, 0, c.width, c.height);
    return c;
  }
  async buildMount(play) {
    const token = ++this.token, o = this.mountOptions();
    await Promise.all([ensureFont(FONTS[o.font].css, (o.title || '墨池清韵') + colophonDate() + '上作凡笔记于墨池' + cnNum(o.strokes) + o.paperLabel), ensureFont(SEAL_FONT, o.seal.text, 900)]);
    if (token !== this.token || !this.paint) return;     // a newer choice, or the room was closed
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.mount = mountScroll(this.fitPaint(o, coarse ? 4e6 : 7e6), o);
    this.zoom = null;
    this.layoutStage();
    if (play && !CALM.matches) this.unrollFrom(0);
    else { if (play) this.t = 1; this.wake(); }
  }

  /* ---- the stage ---- */
  layoutStage() {
    const m = this.mount, box = $('mStage').getBoundingClientRect(), cv = $('mCanvas'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = cv.width = Math.max(64, Math.round(box.width * dpr)), H = cv.height = Math.max(64, Math.round(box.height * dpr));
    this.dpr = dpr;
    const kFit = Math.min(W * 0.97 / m.w, H * 0.98 / m.h);
    const kNear = m.kind === 'juan' ? Math.max(kFit, Math.min(H * 0.86 / m.h, W * 0.9 / (m.Ph * 1.4))) : Math.max(kFit, Math.min(1.2, W * 0.9 / m.B));
    this.stage = { W, H, kFit, kNear };
    this.bg = m.scene(W, H, dpr);
    this.cam = null;
  }
  /* Where the camera wants to be: whole object, a chosen spot, or walking beside the roll. */
  cameraGoal() {
    const m = this.mount, { W, kFit, kNear } = this.stage;
    if (this.zoom) return { k: kNear, x: this.zoom.x, y: this.zoom.y };
    if (m.kind === 'li') return { k: kFit, x: m.w / 2, y: m.h / 2 };
    const far = smooth(0.84, 1, this.t), k = kNear * Math.pow(kFit / kNear, far);
    const beside = m.xR - m.reach * this.t + 0.2 * W / k * smooth(0, 0.1, this.t);
    return { k, x: lerp(beside, m.w / 2, far), y: m.h / 2 };
  }
  unrollFrom(t, done) {
    this.zoom = null; this.t = t; this.cam = null;
    this.roll = { from: t, t0: null, dur: (this.mountOpt.format === 'juan' ? 5200 : 2600) * (1 - t * 0.7), done };
    this.wake();
  }
  wake() { if (!this.raf && this.mount) { this._last = 0; this.raf = requestAnimationFrame(n => this.frame(n)); } }
  frame(now) {
    this.raf = 0;
    if (!this.mount) return;
    const dt = Math.min(50, now - (this._last || now - 16)); this._last = now;
    let busy = false;
    if (this.roll) {
      const r = this.roll; r.t0 ??= now;
      const x = Math.min(1, (now - r.t0) / r.dur);
      this.t = lerp(r.from, 1, x < 0.5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2);
      this.gust = 1;
      if (x >= 1) { this.roll = null; if (r.done) r.done(); }
      busy = true;
    }
    const goal = this.cameraGoal();
    if (!this.cam || this.roll) this.cam = goal;
    else {
      const f = 1 - Math.exp(-dt / 110), c = this.cam, moved = Math.abs(goal.k / c.k - 1) > 0.002 || Math.hypot(goal.x - c.x, goal.y - c.y) * goal.k > 0.4;
      this.cam = moved ? { k: c.k * Math.pow(goal.k / c.k, f), x: lerp(c.x, goal.x, f), y: lerp(c.y, goal.y, f) } : goal;
      busy ||= moved;
    }
    this.gust *= CALM.matches ? 0 : Math.exp(-dt / 1900); this.phase += dt * 0.0026;
    if (this.mount.kind === 'li' && this.gust > 0.03) busy = true; else this.gust = 0;
    this.paintStage();
    if (busy) this.raf = requestAnimationFrame(n => this.frame(n));
  }
  paintStage() {
    const g = $('mCanvas').getContext('2d'), m = this.mount, { W, H } = this.stage, c = this.cam || this.cameraGoal();
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high';
    g.drawImage(this.bg, 0, 0);
    g.setTransform(c.k, 0, 0, c.k, W / 2 - c.x * c.k, H / 2 - c.y * c.k);
    m.draw(g, this.t, c.k, this.gust ? { a: m.B * 0.02 * this.gust, p: this.phase } : null);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  bindStage() {
    const el = $('mStage'); let d = null;
    const at = e => { const r = el.getBoundingClientRect(), c = this.cam, { W, H } = this.stage; return [((e.clientX - r.left) * this.dpr - W / 2) / c.k + c.x, ((e.clientY - r.top) * this.dpr - H / 2) / c.k + c.y]; };
    el.addEventListener('pointerdown', e => {
      if (!this.mount || !this.cam || this.film) return;
      const m = this.mount, [x, y] = at(e), { pos, R } = m.at(this.t);
      const onRoll = m.kind === 'li' ? Math.abs(y - m.y0 - pos) < Math.max(R * 2, 16 * this.dpr / this.cam.k) : Math.abs(x - m.xR + pos) < Math.max(R * 2, 16 * this.dpr / this.cam.k);
      this.roll = null;
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, t: this.t, k: this.cam.k, at: [x, y], roll: onRoll || !this.zoom, z: this.zoom && { ...this.zoom }, moved: false };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (!this.mount || !this.cam) return;
      if (d && e.pointerId === d.id && !e.buttons) d = null;      // released while the room was closed
      if (!d || e.pointerId !== d.id) { if (this.mount.kind === 'li') { this.gust = Math.min(0.55, this.gust + Math.hypot(e.movementX, e.movementY) * 0.004); this.wake(); } return; }
      const m = this.mount, dx = (e.clientX - d.x) * this.dpr / d.k, dy = (e.clientY - d.y) * this.dpr / d.k;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
      d.moved = true;
      if (d.roll) { this.t = clamp(d.t + (m.kind === 'li' ? dy : -dx) / m.reach, 0, 1); this.gust = Math.max(this.gust, 0.6); }
      else this.zoom = { x: clamp(d.z.x - dx, 0, m.w), y: clamp(d.z.y - dy, 0, m.h) };
      this.wake();
    });
    const up = e => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.moved && e.type === 'pointerup' && this.mount) this.zoom = this.zoom ? null : { x: clamp(d.at[0], 0, this.mount.w), y: clamp(d.at[1], 0, this.mount.h) };
      d = null; this.wake();
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }

  /* ---- taking it away ---- */
  fileName(ext) { const o = this.mountOpt; return `墨池-${o.format === 'juan' ? '手卷' : '立轴'}${o.title ? '-' + o.title.replace(/[\\/:*?"<>|]/g, '') : ''}.${ext}`; }
  async saveMount() {
    const b = $('mSave'), o = this.mountOptions(), was = b.textContent;
    if (!this.paint) return;
    b.disabled = true; b.textContent = '正在装裱…';
    await new Promise(r => setTimeout(r, 40));            // let the button repaint before the heavy part
    try {
      const m = mountScroll(this.fitPaint(o, matchMedia('(pointer: coarse)').matches ? 8e6 : 16e6), o);
      const blob = await new Promise(r => mountImage(m).toBlob(r, 'image/png'));
      if (!blob) throw 0;
      await this.ui.save(this.fileName('png'), blob, '装裱图已保存');
    } catch { this.ui.toast('这台设备生成不了这么大的图'); }
    b.disabled = false; b.textContent = was;
  }
  filmMount() {
    if (!this.mount || this.film) return;
    const b = $('mFilm'), name = this.fileName.bind(this), rec = this.ui.recorder($('mCanvas'), ext => name(ext), '展卷短片已保存');
    if (!rec) return;
    b.disabled = true; b.textContent = '录制中…';
    const end = () => { this.film = null; b.disabled = false; b.textContent = '录展卷'; };
    this.film = { cancel: () => { rec.cancel(); end(); } };
    this.unrollFrom(0, () => {
      this.gust = 1;                                      // let the ribbons settle on camera
      setTimeout(() => { if (this.film) { rec.stop(); end(); } }, 1600);
    });
  }

  /* ---------------- 画卷码 ---------------- */
  async copyCode(link) {
    if (!this.s.log.length) { this.ui.toast('纸上还没有落墨'); return; }
    const ready = this.ready && this.ready.n === this.s.log.length && this.ready.code;
    const code = ready || await encodeScroll(this.s), n = this.s.log.filter(e => e.t === 'stroke').length;
    const text = link ? location.href.split('#')[0] + '#' + code : code, what = link ? '画卷链接' : '画卷码';
    const ta = $('gCode'); ta.hidden = false; ta.value = text; ta.select();
    $('gCodeSize').textContent = `${n} 笔，共 ${(text.length / 1000).toFixed(1)} 千字符`;
    try { await navigator.clipboard.writeText(text); this.ui.toast(what + '已复制'); }
    catch { this.ui.toast(`已选中${what}，可手动复制`); }
  }
  async openCode(text) {
    try { await this.play(await decodeScroll(text)); }
    catch (e) { this.ui.toast(e.message || '画卷码无法识别'); }
  }
  /* Lay a fresh sheet of the scroll's paper and let the painting grow on it again. */
  /* Someone's work grows at leisure; the painter's own sheet, named by its id, comes back as fast as it can. */
  async play(scroll, title = '', own = '') {
    this.ui.emitDemoStop && this.ui.emitDemoStop();
    this.closeAll();
    await scrollFonts(scroll.log);
    const aside = this.s.byHand && this.s.log.length ? '，刚才那幅收在旧纸里' : '，可以接着画';
    this.ui.newSheet(scroll.paper, scroll.seed, scroll.aspect, { W: scroll.W, H: scroll.H });
    this.title = title;
    this.ui.startReplay(own ? '正在铺回你的画' : '展卷', cb => this.s.playScroll(scroll, cb), own ? '你的画已铺回案上' : `${title ? `《${title}》` : '画卷'}已展开${aside}`);
    if (!own) return;
    $('bReplayEnd').hidden = true;
    this.sheetId = own; this.s.byHand = true;
    this.store(this.sheets().map(e => ({ ...e, desk: e.id === own })));
    await this.s.finishReplay();
  }
  /* What a republished page needs to bring an unfinished painting back. */
  snapshot() {
    if (!this.s.byHand || !this.s.log.length) return {};
    const { head, chunks } = serializeLog(this.s);
    return { head, cols: toB64u(packColumns(chunks)), title: this.title, id: this.sheetId };
  }
  async restore(saved) {
    try { await this.play(readScroll(saved.head, fromB64u(saved.cols)), saved.title || '', ID.test(saved.id) ? saved.id : newId()); return true; }
    catch { return false; }
  }
  /* Addresses: #hua-<id> opens a work on the gallery wall; a standalone page also takes a whole code. */
  async route(first) {
    let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* not ours */ }
    if (!h) this.shown = '';
    const go = h.startsWith(CODE_TAG) ? () => this.openCode(h) : /^hua-[a-z0-9]{6,16}$/.test(h) && h.slice(4) !== this.shown ? () => this.openShared(h.slice(4)) : null;
    if (!go) return false;
    if (!first && this.s.byHand && this.s.log.length) this.ui.ask('打开这幅画，眼前这幅会收进「画廊」里的旧纸。', '展卷', go); else await go();
    return true;
  }
  async openShared(id) {
    this.ui.toast('正在取画…');
    if (!await this.dbReady) { this.ui.toast('登录后才能打开画廊里的画'); return; }
    this.wantGallery = true; this.subscribe();
    for (let i = 0; i < 40 && (this.loading || !this.items.length); i++) await new Promise(r => setTimeout(r, 250));
    const it = this.items.find(i => i.id === id);
    if (it) await this.openWork(it); else this.ui.toast('这幅画已不在画廊');
  }

  /* ---------------- 旧纸 ---------------- */
  /* A sheet painted by hand is put aside as its scroll code and a small picture: soon after each mark,
     and at once when it leaves the desk. The one last left on the desk is laid out again on the next
     visit; the others wait in the gallery dialog. Without browser storage the drawer lasts as long
     as the page does. */
  sheets() {
    let L = this.kept;
    if (!this.loose) try { L = JSON.parse(localStorage.getItem(DRAWER.key)); } catch { /* no storage here */ }
    return (Array.isArray(L) ? L : []).filter(e => e && ID.test(e.id) && typeof e.code === 'string');
  }
  store(list) {
    this.kept = list = list.slice(0, DRAWER.keep);
    for (let n = list.length; ; n--) {                     // a full store lets the oldest go first
      try { localStorage.setItem(DRAWER.key, JSON.stringify(list.slice(0, n))); this.loose = n < list.length; break; }
      catch { if (!n) { this.loose = true; break; } }
    }
    if (!$('hallDlg').hidden) this.renderDrawer();
  }
  keep(leaving = false) {
    const s = this.s, id = this.sheetId;
    clearTimeout(this._keep); this._keep = 0;
    if (!s.byHand) return;
    if (!s.log.length) { this.toss(id); return; }          // every stroke was undone
    if (s.ptr && !leaving) { this._keep = setTimeout(() => this.keep(), 600); return; }      // never in the middle of a stroke
    const e = { id, title: this.title, paper: s.paper.type, aspect: Math.round(s.paper.aspect * 1000) / 1000, strokes: s.log.filter(x => x.t === 'stroke').length,
      at: Date.now(), desk: !leaving, thumb: s.mode === 'live' ? this.thumb() : '' };
    const code = encodeScroll(s);                          // has read the whole log by the time it returns
    this.saving = this.saving.then(async () => {
      e.code = await code;
      const L = this.sheets(), was = L.find(x => x.id === id);
      if (!e.thumb && was) e.thumb = was.thumb;            // half-way through a replay there is no picture to take
      this.store([e, ...L.filter(x => x.id !== id)]);
    }).catch(() => {});
  }
  toss(id) { this.store(this.sheets().filter(e => e.id !== id)); }
  async takeOut(id) {
    const e = this.sheets().find(x => x.id === id); if (!e) return false;
    try { await this.play(await decodeScroll(e.code), typeof e.title === 'string' ? e.title : '', id); return true; }
    catch { this.store(this.sheets().map(x => (x.id === id ? { ...x, desk: false } : x))); this.ui.toast('这张旧纸打不开了'); return false; }
  }
  /* The sheet that was on the desk when the page was last closed. */
  async reopen() { const e = this.sheets().find(x => x.desk); return !!e && this.takeOut(e.id); }
  renderDrawer() {
    const L = this.readWorks('', { works: this.sheets().filter(e => e.id !== this.sheetId) });
    $('gDrawer').hidden = !L.length;
    $('gOldNote').textContent = this.loose ? '换下来的纸收在这里。这个浏览器不让多存，关掉页面后可能就没有了。' : `换下来的纸收在这里，留最近 ${DRAWER.keep} 张，只存在这个浏览器里。`;
    $('gOld').innerHTML = L.map((e, i) => {
      const what = `${dayOf(e.at)}，${e.strokes} 笔`;
      return `<li data-id="${e.id}" style="--r:${[-1.6, 1, -0.7, 1.7, -1.1, 0.8][i % 6]}deg"><button class="loose" data-act="take" title="铺回案上" aria-label="铺回案上：${what}">${e.thumb ? `<img src="${e.thumb}" alt="" style="aspect-ratio:${e.aspect}">` : `<i style="aspect-ratio:${e.aspect}"></i>`}</button><span>${what}</span><button class="toss" data-act="toss">丢掉</button></li>`;
    }).join('');
  }

  /* ---------------- 画廊 ---------------- */
  openGallery() {
    this.open('hallDlg');
    this.wantGallery = true;
    if (this.db) this.subscribe();
    $('gTitle').placeholder = this.ownTitle() || '无题';
    this.renderGallery(); this.renderDrawer();
    $('gCode').hidden = true; $('gCodeSize').textContent = '';
    const r = this.ready = { n: this.s.log.length, code: '' };
    if (r.n) encodeScroll(this.s).then(c => { r.code = c; }, () => {});
  }
  subscribe() {
    if (this.unsub || !this.db) return;
    this.loading = true;
    const timer = setTimeout(() => { if (this.loading) { this.loadNote = '画廊暂时连不上，稍后会自动再试'; this.renderGallery(); } }, 10000);
    this.unsub = this.db.collection('gallery').onSnapshot(async snap => {
      this.items = snap.docs.flatMap(d => this.readWorks(d.id, d.data())).sort((a, b) => b.at - a.at);
      if (!snap.metadata.fromCache) { this.loading = false; this.loadNote = ''; clearTimeout(timer); }
      this.renderGallery();
      await this.resolveNames(); this.renderGallery();
    }, () => { this.loading = false; clearTimeout(timer); this.loadNote = '画廊暂时无法读取'; this.renderGallery(); });
  }
  /* Other people's documents are only data: keep what has the right shape. */
  readWorks(author, data) {
    const L = data && Array.isArray(data.works) ? data.works.slice(0, 40) : [], num = v => (Number.isFinite(v) ? v : 0);
    return L.filter(w => w && typeof w.id === 'string' && ID.test(w.id)).map(w => ({
      id: w.id, author, title: [...String(w.title || '无题')].slice(0, 24).join(''), paper: Object.hasOwn(PAPERS, w.paper) ? w.paper : 'sheng',
      strokes: num(w.strokes), at: num(w.at), aspect: clamp(num(w.aspect) || 1.5, 0.3, 3.5), thumb: /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(w.thumb) ? w.thumb : '',
    }));
  }
  async resolveNames() {
    const ids = [...new Set(this.items.map(i => i.author))];
    if (!this.user || !ids.length) return;
    const ps = await this.user.profiles(ids).catch(() => null);
    if (ps) for (const id of ids) this.names.set(id, (ps[id] && ps[id].name) || '');
  }
  renderGallery() {
    const L = $('gList'), note = $('gNote'), may = this.db && this.me && this.canWrite !== false;
    $('gHangRow').hidden = !may;
    if (!this.db) {
      note.textContent = this.hosted ? '登录后可以看画、挂画；画卷码随时可用。' : '画廊只在 claude.ai 上打开本页时可用；画卷码和链接随处可用。';
      L.innerHTML = ''; return;
    }
    const n = this.items.length, tail = may ? '' : n ? '。挂画需要作者开放编辑权限' : '';
    note.textContent = this.loadNote || (this.loading && !n ? '正在取画…' : n ? `壁上 ${n} 幅。展卷后，这幅画会在你的纸上从第一笔重新长出来${tail}` : may ? '壁上还空着，挂上第一幅吧' : '壁上还空着');
    L.innerHTML = this.items.map(it => {
      const mine = it.author === this.me, who = this.names.get(it.author) || (mine ? '我' : '佚名');
      const when = it.at ? new Date(it.at).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }) : '';
      const k = SILKS[[...it.id].reduce((a, c) => a + c.charCodeAt(0), 0) % SILKS.length].c, kn = KNOBS[it.id.charCodeAt(0) % KNOBS.length].c;
      return `<li data-id="${it.id}" data-by="${esc(it.author)}"><figure class="hung" style="--k:${rgba(k)};--hi:${rgba(light(k, 0.45))};--lo:${rgba(dark(k, 0.35))};--kn:${rgba(kn)}"><div class="silk">${it.thumb ? `<img src="${it.thumb}" alt="${esc(it.title)}" style="aspect-ratio:${it.aspect}">` : `<div class="nothumb" style="aspect-ratio:${it.aspect}"></div>`}</div></figure>
        <b>${esc(it.title)}</b><span>${esc(who)}，${PAPERS[it.paper].label}，${it.strokes} 笔${when ? `，${when}` : ''}</span>
        <div class="row"><button class="act act-strong" data-act="open">展卷</button>${mine || this.canEdit ? '<button class="act" data-act="del">取下</button>' : ''}</div></li>`;
    }).join('');
  }
  thumb() {
    const st = this.s.still(1024), w = st.width >= st.height ? 320 : 230, c = layerCanvas(w, w * st.height / st.width), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(st, 0, 0, c.width, c.height);
    for (const q of [0.76, 0.6, 0.45]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 15000 || q < 0.5) return u; }
  }
  failNote(e, what) {
    const c = e && e.code;
    if (c === 'invalid_argument') { this.canWrite = false; this.renderGallery(); return `没有${what}的权限，可以改用画卷码`; }
    return c === 'quota_exceeded' ? '画廊已满，先取下几幅' : c === 'revoked' || c === 'not_granted' ? '画廊已不可用' : `${what}没成功，稍后再试`;
  }
  async hang() {
    const s = this.s, db = this.db, btn = $('gHang');
    if (!db || !this.me || this.busy) return;
    if (!s.log.length) { this.ui.toast('纸上还没有落墨'); return; }
    this.busy = true; btn.disabled = true; btn.textContent = '正在挂画…';
    const own = db.doc('gallery/' + this.me); let scroll = null;
    try {
      await s.finishReplay();
      const code = await encodeScroll(s);
      if (code.length > GALLERY.codeBytes) throw { say: '这幅画笔数太多，画廊放不下，可以改用画卷码' };
      const snap = await own.get(), old = snap.exists && Array.isArray(snap.data().works) ? snap.data().works : [];
      const id = newId();
      const title = [...($('gTitle').value.trim() || this.ownTitle() || '无题')].slice(0, 24).join('');
      const work = { id, title, paper: s.paper.type, aspect: Math.round(s.paper.aspect * 1000) / 1000, strokes: s.log.filter(e => e.t === 'stroke').length, at: Date.now(), thumb: this.thumb() };
      const body = { works: [work, ...old] };
      if (old.length >= GALLERY.perPerson || JSON.stringify(body).length > GALLERY.docBytes) throw { say: old.length >= GALLERY.perPerson ? `每人最多挂 ${GALLERY.perPerson} 幅，先取下一幅旧作` : '你名下的位置已满，先取下一幅旧作' };
      const ref = db.doc(`scrolls/${this.me}/works/${id}`);
      await ref.set({ code }); scroll = ref;
      await own.set(body); scroll = null;
      $('gTitle').value = '';
      this.ui.toast(`《${title}》已挂上画廊`);
    } catch (e) {
      if (scroll) scroll.delete().catch(() => {});       // the wall never listed it: don't leave the log behind
      this.ui.toast(e && e.say || this.failNote(e, '挂画'));
    }
    this.busy = false; btn.disabled = false; btn.textContent = '挂上画廊';
  }
  async openWork(it, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '取画中…'; }
    try {
      const doc = await this.db.doc(`scrolls/${it.author}/works/${it.id}`).get(), code = doc.exists && doc.data().code;
      if (typeof code !== 'string') throw new Error('这幅画的画卷已不在');
      const scroll = await decodeScroll(code);
      this.shown = it.id; location.hash = 'hua-' + it.id;
      await this.play(scroll, it.title);
    } catch (e) {
      this.ui.toast(e instanceof Error ? e.message : '展卷没成功，稍后再试');
      if (btn) { btn.disabled = false; btn.textContent = '展卷'; }
    }
  }
  async removeWork(it, btn) {
    if (this.busy) return;
    this.busy = true; btn.disabled = true;
    try {
      const own = this.db.doc('gallery/' + it.author), snap = await own.get();
      if (snap.exists) await own.set({ works: (snap.data().works || []).filter(w => w.id !== it.id) });
      await this.db.doc(`scrolls/${it.author}/works/${it.id}`).delete();
      this.ui.toast('已取下');
    } catch (e) { btn.disabled = false; btn.textContent = '取下'; this.ui.toast(this.failNote(e, '取下')); }
    this.busy = false;
  }
}
