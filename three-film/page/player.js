/* The film arrives in six-second pieces. Every piece is a complete little MP4 that knows which seconds it belongs to,
   so they can be fetched in any order: jump to a chapter and only that chapter is downloaded. */
class Reel {
  constructor(video, length, tell) {
    this.v = video; this.length = length; this.tell = tell; this.goal = null;
    this.MS = self.MediaSource || self.ManagedMediaSource;
    this.set = this.choose();
    for (const e of ['timeupdate', 'waiting', 'play']) video.addEventListener(e, () => this.pump());
    video.addEventListener('seeking', () => { if (this.job && this.want() !== this.job.i) this.job.stop.abort(); this.pump(); });
    video.addEventListener('loadedmetadata', () => { if (this.goal !== null) video.currentTime = this.goal; });
    video.addEventListener('seeked', () => { this.goal = null; });
  }

  /* a: AV1, ten bits, grain grown again by the viewer's machine. h: H.264, for everyone else. null: no streaming here, load the film whole. The first of them that is really there wins. */
  async choose() {
    const a = 'video/mp4; codecs="av01.0.08M.10, opus"', h = 'video/mp4; codecs="avc1.640028, mp4a.40.2"', can = t => !!this.MS && this.MS.isTypeSupported(t);
    let smooth = false;
    if (can(a)) try {
      const r = await navigator.mediaCapabilities.decodingInfo({ type: 'media-source', video: { contentType: 'video/mp4; codecs="av01.0.08M.10"', width: 1920, height: 1080, bitrate: 2400000, framerate: 24 } });
      smooth = r.supported && r.smooth;
    } catch { smooth = true; }
    const A = { id: 'a', type: a }, H = { id: 'h', type: h }, all = [can(a) && smooth && A, can(h) && H, can(a) && A, { id: this.v.canPlayType(h) ? 'h' : 'a', type: null }].filter(Boolean);
    for (const set of all) { const r = await fetch(`film/${set.id}.json`); if (r.ok) { set.list = await r.json(); return this.ready = set; } }
    throw Error('no film');
  }

  async piece(id, i, signal) {
    for (let n = 0; ; n++) try {
      const r = await fetch(`film/${id}${String(i).padStart(2, '0')}.mp4`, { signal }); if (!r.ok) throw Error(r.status); return await r.arrayBuffer();
    } catch (e) { if (e.name === 'AbortError' || n > 3) throw e; await new Promise(k => setTimeout(k, 400 * 2 ** n)); }
  }

  /* Call this from a click: the browser lets sound start only then. */
  play(t) {
    if (t !== undefined) { this.goal = t; if (this.v.readyState) this.v.currentTime = t; }
    if (!this.open) this.open = this.start();
    const p = this.v.play(); if (p) p.catch(e => { if (e.name === 'NotAllowedError') this.tell('点一下画面里的播放键，就开始了。'); });
  }

  async start() {
    if (this.ready ? !this.ready.type : !this.MS) return this.whole();
    const ms = this.ms = new this.MS(), v = this.v; if (this.MS !== self.MediaSource) v.disableRemotePlayback = true;
    v.src = URL.createObjectURL(ms); ms.addEventListener('startstreaming', () => this.pump());
    await new Promise(k => ms.addEventListener('sourceopen', k, { once: true }));
    const set = await this.set; if (!set.type) return this.whole();
    this.at = set.list.at; this.ahead = 45; this.sb = ms.addSourceBuffer(set.type); ms.duration = this.length; this.pump();
  }

  end(i) { return this.at[i + 1] ?? this.length; }
  has(i) {
    const b = this.sb.buffered, x = this.at[i] + .3, y = Math.max(x, this.end(i) - .3);
    for (let k = 0; k < b.length; k++) if (b.start(k) <= x && b.end(k) >= y) return true;
    return false;
  }
  want() {
    const t = this.goal ?? this.v.currentTime; let i = 0; while (i + 1 < this.at.length && this.at[i + 1] <= t + .05) i++;
    for (; i < this.at.length && this.at[i] < t + this.ahead; i++) if (!this.has(i)) return i;
    return -1;
  }

  async pump() {
    if (!this.sb || this.job || this.ms.readyState === 'closed' || this.ms.streaming === false) return;
    const i = this.want(), last = this.at.length - 1;
    if (i < 0) { if (this.ms.readyState === 'open' && this.has(last)) this.ms.endOfStream(); return; }
    const job = this.job = { i, stop: new AbortController() };
    try { const b = await this.piece(this.ready.id, i, job.stop.signal); if (!job.stop.signal.aborted) await this.append(b); this.tell(''); }
    catch (e) { if (e.name !== 'AbortError') { this.job = null; this.tell('这一段没有下载成功。', () => { this.tell(''); this.pump(); }); return; } }
    this.job = null; this.pump();
  }

  idle() { return new Promise(k => this.sb.updating ? this.sb.addEventListener('updateend', k, { once: true }) : k()); }
  async append(b) {
    for (let n = 0; ; n++) try { await this.idle(); this.sb.appendBuffer(b); await this.idle(); return; }
    catch (e) {
      if (e.name !== 'QuotaExceededError' || n > 2) throw e;                  // the player's memory is full: let go of what has been watched
      const t = this.v.currentTime; this.ahead = Math.max(15, this.ahead / 2); await this.idle();
      for (const [x, y] of [[0, t - 8], [t + this.ahead, this.length]]) if (y > x) { this.sb.remove(x, y); await this.idle(); }
    }
  }

  /* One file, put together from all the pieces: for players that cannot stream, and for saving. */
  async join(id, step) {
    const list = await (await fetch(`film/${id}.json`)).json(), out = []; let n = 0;
    for (let i = 0; i < list.at.length; i++) { const b = await this.piece(id, i); out.push(i ? b.slice(list.head) : b); n += b.byteLength; step(Math.min(1, n / list.bytes)); }
    return new Blob(out, { type: 'video/mp4' });
  }
  async whole() {
    const set = await this.set;
    try { this.v.src = URL.createObjectURL(await this.join(set.id, p => this.tell(`正在装片，${Math.round(p * 100)}%`))); this.tell('片子装好了，点播放键开始。'); this.v.play().then(() => this.tell(''), () => {}); }
    catch { this.open = null; this.tell('影片没有下载成功。', () => this.play()); }
  }
}
