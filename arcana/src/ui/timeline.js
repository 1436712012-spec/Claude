// The timeline is a depth chart of the ritual: the ridge rises as recursion
// dives deeper, coloured by which spell is on top of the stack. Click or drag
// anywhere on it to travel through time.

import { spellTint } from '../stage/themes.js';

export class Timeline {
  constructor(canvas, { onSeek, onHover }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSeek = onSeek;
    this.onHover = onHover;
    this.data = null;
    this.theme = null;
    this.dragging = false;
    this.hoverX = -1;
    canvas.addEventListener('pointerdown', (e) => { this.dragging = true; canvas.setPointerCapture(e.pointerId); this.seekFrom(e); });
    canvas.addEventListener('pointermove', (e) => {
      this.hoverX = this.localX(e);
      if (this.dragging) this.seekFrom(e);
      if (this.data) this.onHover(this.timeAt(this.hoverX), e.clientX, e.clientY);
    });
    canvas.addEventListener('pointerup', () => { this.dragging = false; });
    canvas.addEventListener('pointerleave', () => { this.hoverX = -1; this.onHover(null); });
    canvas.addEventListener('keydown', (e) => {
      if (!this.data) return;
      const step = this.data.total / 50;
      if (e.key === 'ArrowLeft') { this.onSeek(Math.max(0, this.t - step)); e.preventDefault(); }
      if (e.key === 'ArrowRight') { this.onSeek(Math.min(this.data.total, this.t + step)); e.preventDefault(); }
    });
    this.t = 0;
  }

  localX(e) { const r = this.canvas.getBoundingClientRect(); return e.clientX - r.left; }
  timeAt(x) { const w = this.canvas.clientWidth; return Math.max(0, Math.min(1, x / w)) * (this.data?.total || 0); }
  seekFrom(e) { if (this.data) this.onSeek(this.timeAt(this.localX(e))); }

  load(script, ritual, theme) {
    const frames = ritual.frames;
    let maxDepth = 1;
    for (const [, d] of script.depthSteps) maxDepth = Math.max(maxDepth, d);
    this.data = { steps: script.depthSteps, total: script.total, end: script.end, maxDepth, frames, error: ritual.error, truncated: ritual.truncated };
    this.theme = theme;
  }

  setTheme(theme) { this.theme = theme; }

  draw(t) {
    this.t = t;
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.data || !this.theme) return;
    const th = this.theme;
    const { steps, total, maxDepth, frames } = this.data;
    const X = (tt) => (tt / total) * w;
    const top = 6, bottom = h - 4;
    const Y = (d) => bottom - (d / maxDepth) * (bottom - top);

    // faint depth grid
    ctx.strokeStyle = th.faint; ctx.lineWidth = 1;
    const gridStep = maxDepth > 12 ? Math.ceil(maxDepth / 6) : maxDepth > 6 ? 2 : 1;
    for (let d = gridStep; d <= maxDepth; d += gridStep) {
      ctx.beginPath(); ctx.moveTo(0, Math.round(Y(d)) + 0.5); ctx.lineTo(w, Math.round(Y(d)) + 0.5); ctx.stroke();
    }

    // ridge: one filled column per step, tinted by the spell on top
    for (let i = 0; i < steps.length; i++) {
      const [t0, d, fid] = steps[i];
      const t1 = i + 1 < steps.length ? steps[i + 1][0] : this.data.end;
      const x0 = X(t0), x1 = Math.max(x0 + 0.6, X(t1));
      ctx.fillStyle = spellTint(th, frames[fid].sigil);
      ctx.globalAlpha = t0 <= t ? 0.85 : 0.28;
      ctx.fillRect(x0, Y(d), x1 - x0, bottom - Y(d));
    }
    ctx.globalAlpha = 1;
    // outline of the ridge
    ctx.strokeStyle = th.line; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, bottom);
    for (let i = 0; i < steps.length; i++) {
      const [t0, d] = steps[i];
      const t1 = i + 1 < steps.length ? steps[i + 1][0] : this.data.end;
      ctx.lineTo(X(t0), Y(d)); ctx.lineTo(X(t1), Y(d));
    }
    ctx.lineTo(X(this.data.end), bottom);
    ctx.stroke();

    // ending marker
    const ex = X(this.data.end);
    ctx.fillStyle = this.data.error ? th.error : this.data.truncated ? th.captionDim : th.mana;
    ctx.fillRect(ex - 1, top, 2, bottom - top);

    // hover and playhead
    if (this.hoverX >= 0) {
      ctx.strokeStyle = th.captionDim; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(this.hoverX + 0.5, 0); ctx.lineTo(this.hoverX + 0.5, h); ctx.stroke();
      ctx.setLineDash([]);
    }
    const px = X(Math.min(t, total));
    ctx.fillStyle = th.mana;
    ctx.fillRect(px - 1, 0, 2, h);
    ctx.beginPath(); ctx.moveTo(px - 5, 0); ctx.lineTo(px + 5, 0); ctx.lineTo(px, 6); ctx.closePath(); ctx.fill();
  }
}
