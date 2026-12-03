// The stage. Given a ritual (trace), its schedule and a time t, draws the
// whole mandala exactly as it looks at that instant. No animation state is
// kept between frames, so playing, pausing and scrubbing are all the same.

import { SigilAtlas, SPRITE_SPAN } from './atlas.js';
import { layoutSigil, alongPolyline } from '../sigil/layout.js';
import { layoutMandala } from './mandala.js';
import { DUR, eventAt } from './schedule.js';
import { formatValue } from '../lang/parser.js';
import { hash01, mulberry32 } from '../sigil/random.js';
import { spellTint } from './themes.js';
import { echoThread, drawMorph } from './morph.js';

const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeBack = (x) => { const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

export const FONTS = {
  value: '600 {s}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  caption: '600 {s}px "Cormorant SC", "ZCOOL XiaoWei", "Songti SC", "Noto Serif SC", serif',
  label: '500 {s}px "JetBrains Mono", ui-monospace, monospace',
};
const font = (kind, size) => FONTS[kind].replace('{s}', size.toFixed(1));

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.w = 0; this.h = 0;
    this.theme = null;
    this.data = null;
    this.atlases = [];
    this.bgTile = null;
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  setTheme(theme) {
    this.theme = theme;
    this.bgTile = makeBackgroundTile(theme);
    if (this.data) this.atlases = this.data.geos.map((g) => new SigilAtlas(g, theme));
  }

  load(program, ritual, script) {
    const geos = program.sigils.map((sg) => layoutSigil(sg, program));
    const mandala = layoutMandala(ritual.frames);
    let errorT = Infinity, errorFrame = -1;
    script.frames.forEach((f, i) => { if (f.errorT < errorT) { errorT = f.errorT; errorFrame = i; } });
    let maxR = 0;
    for (const n of mandala.nodes) maxR = Math.max(maxR, n.rho + n.r);
    const threads = ritual.frames.filter((f) => f.status === 'echo').map((f) => echoThread(mandala.nodes[f.echoOf], mandala.nodes[f.id], f));
    this.data = { program, ritual, script, geos, mandala, errorT, errorFrame, maxR, threads };
    this.atlases = geos.map((g) => new SigilAtlas(g, this.theme));
    return this.data;
  }

  /** Where the camera should look at time t: the frame doing the work. */
  focus(t) {
    const d = this.data;
    const { ritual, script, mandala } = d;
    const nodes = mandala.nodes;
    const i = eventAt(script, t);
    if (i < 0) return { ...nodes[0], id: 0 };
    if (t >= script.end && script.ok) return { ...nodes[0], id: 0, finale: true };
    const e = ritual.events[i];
    const dur = script.times[i + 1] - script.times[i];
    const u = easeInOut(clamp01((t - script.times[i]) / dur));
    const mix = (a, b) => {
      const A = nodes[a], B = nodes[b];
      const dr = ((B.rot - A.rot + Math.PI) % TAU + TAU) % TAU - Math.PI;
      // fly out and back in: mid-flight the view widens to hold both circles
      const span = Math.hypot(B.x - A.x, B.y - A.y) / 2 + Math.max(A.r, B.r);
      const base = Math.exp(Math.log(A.r) + (Math.log(B.r) - Math.log(A.r)) * u);
      const r = Math.max(base, Math.sin(Math.PI * u) * span * 0.9);
      return { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u, r, rot: A.rot + dr * u, id: u < 0.5 ? a : b };
    };
    if (e.type === 'call') return mix(e.frame, e.child);
    if (e.type === 'return') return mix(e.frame, ritual.frames[e.frame].parent);
    if (e.type === 'echo') {
      // glance back at the circle that remembers, then settle on the echo
      const A = nodes[e.frame], B = nodes[e.source];
      const w = Math.sin(Math.PI * u) * 0.5;
      const span = Math.hypot(B.x - A.x, B.y - A.y) / 2 + Math.max(A.r, B.r);
      return { x: A.x + (B.x - A.x) * w, y: A.y + (B.y - A.y) * w, r: Math.max(A.r * 2.2, w * 2 * span * 0.95), rot: A.rot, id: e.frame };
    }
    return { ...nodes[e.frame], id: e.frame };
  }

  /** The memory collapse between two rituals of the same program (see morph.js). */
  renderMorph(m, p, cam, opts) { drawMorph(this, m, p, cam, opts); }

  /** World position of node `idx` of frame `fid`. */
  nodeWorld(fid, idx) {
    const m = this.data.mandala.nodes[fid];
    const g = this.data.geos[this.data.ritual.frames[fid].sigil].nodes[idx];
    const k = m.r / 1000, c = Math.cos(m.rot), s = Math.sin(m.rot);
    return [m.x + (g.x * c - g.y * s) * k, m.y + (g.x * s + g.y * c) * k];
  }

  pick(cam, sx, sy, t) {
    if (!this.data) return -1;
    const [wx, wy] = cam.toWorld(sx, sy);
    const { mandala, script } = this.data;
    let best = -1, bestR = Infinity;
    mandala.nodes.forEach((n, i) => {
      if (script.frames[i].callT > t) return;
      if (Math.hypot(wx - n.x, wy - n.y) <= n.r && n.r < bestR) { best = i; bestR = n.r; }
    });
    return best;
  }

  render(t, cam, opts = {}) {
    const { ctx, dpr, theme } = this;
    const ambient = opts.ambient || 0;
    const labels = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawBackground(cam);
    if (!this.data) return;
    const d = this.data;
    const { ritual, script, mandala, geos } = d;
    const frames = ritual.frames;
    const nodes = mandala.nodes;

    // finale wave and error timing
    const finaleT = script.ok && t > script.end ? t - script.end : -1;
    const waveR = finaleT >= 0 ? (finaleT / 1.5) * (d.maxR + 400) : -1;

    cam.apply(ctx, dpr);
    const zoom = cam.zoom;
    const viewR = Math.hypot(this.w, this.h) / 2 / zoom;
    const [vcx, vcy] = cam.toWorld(this.w / 2, this.h / 2);
    const visible = (n, pad = 1) => Math.hypot(n.x - vcx, n.y - vcy) < viewR + n.r * pad;

    // ---- ley lines between frames
    ctx.lineCap = 'round';
    const settled = new Path2D();
    const stackLinks = new Path2D();
    for (let i = 1; i < frames.length; i++) {
      const fs = script.frames[i];
      if (fs.callT > t) continue;
      const L = nodes[i].link;
      const p = clamp01((t - fs.callT) / (DUR.call * 0.6));
      if (p >= 1) {
        const target = t < fs.returnT ? stackLinks : settled;
        target.moveTo(L.p0[0], L.p0[1]);
        target.quadraticCurveTo(L.c[0], L.c[1], L.p2[0], L.p2[1]);
      } else {
        ctx.strokeStyle = theme.mana; ctx.lineWidth = 2.4 / zoom;
        ctx.beginPath();
        const n = Math.max(1, Math.round(p * (L.pts.length - 1)));
        ctx.moveTo(L.pts[0][0], L.pts[0][1]);
        for (let k = 1; k <= n; k++) ctx.lineTo(L.pts[k][0], L.pts[k][1]);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = theme.link; ctx.lineWidth = 1.6 / zoom; ctx.stroke(settled);
    ctx.strokeStyle = rgba(theme.manaRGB, 0.55); ctx.lineWidth = 2.6 / zoom; ctx.stroke(stackLinks);

    // ---- resonance threads: each echo is tied to the circle that remembers
    if (d.threads.length) this.drawThreads(t, zoom, finaleT);

    // ---- frames
    const ei = eventAt(script, t);
    const ev = ei >= 0 ? ritual.events[ei] : null;
    const topFrame = ev ? ev.frame : 0;
    let captions = 0;
    for (let i = 0; i < frames.length; i++) {
      const fs = script.frames[i];
      if (fs.callT > t) continue;
      const m = nodes[i];
      if (!visible(m, 1.2)) continue;
      const summon = i === 0 ? 1 : clamp01((t - fs.callT) / DUR.call);
      const ret = clamp01((t - fs.returnT) / DUR.return);
      const broken = d.errorT <= t && frames[i].status === 'broken';
      const onStack = t < fs.returnT;
      let alpha = (summon < 1 ? easeOut(summon) : 1) * (1 - ret * (1 - theme.spentAlpha));
      if (!onStack && !broken && finaleT < 0) alpha = Math.max(alpha, theme.spentAlpha);
      // once the ritual completes, the whole mandala stays lit
      if (finaleT >= 0) {
        const lit = clamp01((waveR - Math.hypot(m.x, m.y)) / (0.25 * d.maxR + 1));
        alpha = theme.spentAlpha + (0.92 - theme.spentAlpha) * lit;
      }
      const scaleS = summon < 1 ? 0.55 + 0.45 * easeBack(summon) : 1;
      const k = (m.r / 1000) * scaleS;
      const sr = 1000 * k * zoom;
      if (sr < 1.2) continue;
      const atlas = this.atlases[frames[i].sigil];
      const geo = geos[frames[i].sigil];

      if (frames[i].status === 'echo') {
        this.drawEcho(i, m, k, sr, alpha, summon, t, cam, labels, opts, ambient);
        continue;
      }

      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);
      ctx.scale(k, k);
      ctx.globalAlpha = alpha;

      if (sr < 3.5) {
        ctx.globalAlpha = alpha * (onStack ? 1 : 0.55);
        ctx.fillStyle = onStack ? theme.mana : theme.line;
        ctx.beginPath(); ctx.arc(0, 0, 1000, 0, TAU); ctx.fill();
        ctx.restore();
        continue;
      }

      // aura behind circles that are still on the call stack
      if (onStack && !broken) {
        const top = i === topFrame;
        const g = ctx.createRadialGradient(0, 0, 300, 0, 0, 1180);
        g.addColorStop(0, rgba(theme.manaRGB, 0));
        g.addColorStop(0.78, rgba(theme.manaRGB, top ? 0.16 : 0.07));
        g.addColorStop(1, rgba(theme.manaRGB, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, 1180, 0, TAU); ctx.fill();
      }

      if (summon < 1) {
        // the circle is drawn into being: a sweeping wedge reveals it
        const sweep = easeOut(summon) * TAU;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 1100, -Math.PI / 2, -Math.PI / 2 + sweep); ctx.closePath();
        ctx.save(); ctx.clip();
      }

      const bandRot = opts.reduced ? 0 : ambient * 0.05 + i * 0.7;
      const starRot = opts.reduced ? 0 : -ambient * 0.035 - i * 0.4;
      if (sr > 320) {
        const s = k * zoom;
        ctx.save(); ctx.rotate(bandRot); atlas.drawLayer(ctx, 'band', s); ctx.restore();
        ctx.save(); ctx.rotate(starRot); atlas.drawLayer(ctx, 'star', s); ctx.restore();
        atlas.drawLayer(ctx, 'core', s);
      } else {
        const dia = sr * 2 * dpr * (SPRITE_SPAN / 2000);
        const H = SPRITE_SPAN / 2;
        ctx.save(); ctx.rotate(bandRot); ctx.drawImage(atlas.sprite('band', dia), -H, -H, SPRITE_SPAN, SPRITE_SPAN); ctx.restore();
        ctx.save(); ctx.rotate(starRot); ctx.drawImage(atlas.sprite('star', dia), -H, -H, SPRITE_SPAN, SPRITE_SPAN); ctx.restore();
        ctx.drawImage(atlas.sprite('core', dia), -H, -H, SPRITE_SPAN, SPRITE_SPAN);
      }

      if (summon < 1) {
        ctx.restore();
        // leading edge of the sweep
        const a = -Math.PI / 2 + easeOut(summon) * TAU;
        ctx.globalAlpha = 1 - summon;
        ctx.strokeStyle = theme.mana; ctx.lineWidth = Math.max(10, 3 / (k * zoom));
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 1040, Math.sin(a) * 1040); ctx.stroke();
        ctx.globalAlpha = alpha;
      }

      if (sr > 34) this.drawOverlay(i, atlas, geo, k * zoom, t, ambient, labels, cam, sr, opts);

      // ignition wave of the finale
      if (waveR >= 0) {
        const dist = Math.hypot(m.x, m.y);
        const f = Math.exp(-Math.pow((waveR - dist) / (0.08 * d.maxR + m.r), 2));
        if (f > 0.02) {
          ctx.globalAlpha = f;
          ctx.strokeStyle = theme.gold; ctx.lineWidth = Math.max(16, 4 / (k * zoom));
          ctx.beginPath(); ctx.arc(0, 0, 1000, 0, TAU); ctx.stroke();
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1050);
          g.addColorStop(0, rgba(theme.goldRGB, 0.0));
          g.addColorStop(0.9, rgba(theme.goldRGB, 0.22 * f));
          g.addColorStop(1, rgba(theme.goldRGB, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1050, 0, TAU); ctx.fill();
        }
      }

      if (broken) this.drawCrack(i, geo, k * zoom, t);
      if (frames[i].echoes && sr > 10) this.drawBeads(i, k * zoom, t);
      ctx.restore();

      // caption above the circle
      if (sr > 20 && captions < 90) {
        const [sx, sy] = cam.toScreen(m.x, m.y);
        if (sy + sr > -40 && sy - sr < this.h + 40 && sx + sr > -40 && sx - sr < this.w + 40) {
          captions++;
          const fr = frames[i];
          const name = i === 0 ? '施放' : `${fr.spell}(${fr.args.map(formatValue).join(', ')})`;
          const done = fs.exit[0] <= t && Number.isFinite(fs.exit[0]);
          const val = done ? fs.values[0] : undefined;
          labels.push({
            kind: 'caption', x: sx, y: sy - sr - Math.min(10, sr * 0.08) - 4, size: Math.max(11, Math.min(20, sr * 0.075)),
            text: name, value: done && val !== undefined ? formatValue(val) : null,
            alpha: Math.max(0.45, alpha), tint: spellTint(theme, frames[i].sigil), active: onStack, broken,
          });
        }
      }
    }

    // ---- beams for the event in progress (summon / return)
    if (ev && (ev.type === 'call' || ev.type === 'return')) this.drawBeam(ev, ei, t, cam, labels);

    // ---- finale burst
    if (finaleT >= 0) this.drawFinale(finaleT, cam);

    // ---- screen-space text
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawLabels(labels);
  }

  drawOverlay(fid, atlas, geo, s, t, ambient, labels, cam, sr, opts) {
    const { ctx, theme } = this;
    const d = this.data;
    const fs = d.script.frames[fid];
    const frame = d.ritual.frames[fid];
    const paths = atlas.nodePaths;
    const minW = (px) => px / s;
    const lit = theme.gold;
    const pulse = 0.5 + 0.5 * Math.sin(ambient * 7);
    const m = d.mandala.nodes[fid];
    const kk = m.r / 1000;
    const toScreen = (lx, ly) => {
      const c = Math.cos(m.rot), sn = Math.sin(m.rot);
      return cam.toScreen(m.x + (lx * c - ly * sn) * kk, m.y + (lx * sn + ly * c) * kk);
    };
    const showValues = sr > 150;
    const prevComp = ctx.globalCompositeOperation;

    // seals light up with the arguments the moment the circle is summoned
    if (geo.seals.length) {
      for (const seal of geo.seals) {
        ctx.strokeStyle = lit; ctx.lineWidth = Math.max(4, minW(1.3));
        ctx.beginPath(); ctx.arc(seal.x, seal.y, seal.r * 1.18, 0, TAU); ctx.stroke();
        if (sr > 110) {
          const [x, y] = toScreen(seal.x * 1.13, seal.y * 1.13);
          labels.push({ kind: 'seal', x, y, text: `${seal.name}=${formatValue(frame.args[seal.index])}`, size: Math.max(10, Math.min(14, sr * 0.03)) });
        }
      }
    }

    for (let idx = 0; idx < geo.nodes.length; idx++) {
      const en = fs.enter[idx];
      if (en > t) continue;
      const n = geo.nodes[idx];
      const p = paths[idx];
      const ex = fs.exit[idx];
      const done = ex <= t;

      // data flow from seal / let binding into a variable
      if (p.flow) {
        const u = clamp01((t - en) / DUR.enterLeaf);
        ctx.strokeStyle = theme.mana; ctx.globalAlpha *= 1;
        ctx.lineWidth = Math.max(3, minW(1.1));
        ctx.setLineDash([]);
        ctx.save(); ctx.globalAlpha *= 0.65; ctx.stroke(p.flow); ctx.restore();
        if (u < 1) this.orb(alongPolyline(n.flow.pts, n.flow.len, u), Math.max(14, minW(4)), theme.manaRGB);
      }

      if (!done) {
        // evaluating right now: pulse
        const R = n.g * (1.5 + 0.35 * pulse);
        const g = ctx.createRadialGradient(n.x, n.y, n.g * 0.4, n.x, n.y, R * 1.6);
        g.addColorStop(0, rgba(theme.manaRGB, 0.45));
        g.addColorStop(1, rgba(theme.manaRGB, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(n.x, n.y, R * 1.6, 0, TAU); ctx.fill();
        ctx.strokeStyle = theme.mana; ctx.lineWidth = Math.max(6, minW(2));
        ctx.stroke(p.outline);
        ctx.beginPath(); ctx.arc(n.x, n.y, R, 0, TAU); ctx.lineWidth = Math.max(3, minW(1)); ctx.stroke();
        continue;
      }

      // resolved: the node and its edge glow, an orb carries the value inward
      if (p.edge) {
        const u = clamp01((t - ex) / DUR.exit);
        ctx.strokeStyle = lit; ctx.lineWidth = Math.max(5, minW(1.4));
        ctx.save(); ctx.globalAlpha *= 0.35 + 0.4 * u; ctx.stroke(p.edge); ctx.restore();
        if (u < 1) this.orb(alongPolyline(n.edge.pts, n.edge.len, u), Math.max(16, minW(4.5)), theme.manaRGB);
      }
      ctx.fillStyle = theme.shade; ctx.fill(p.fill);
      ctx.strokeStyle = lit; ctx.lineWidth = Math.max(5, minW(1.5));
      ctx.stroke(p.outline);
      ctx.lineWidth = Math.max(4.6, minW(1.3));
      ctx.stroke(p.glyph);
      if (p.dots) { ctx.fillStyle = lit; ctx.fill(p.dots); }

      if (showValues) {
        const v = fs.values[idx];
        const literal = n.type === 'Num' || n.type === 'Bool';
        if (!literal || opts.labels) {
          const off = n.g * 1.25;
          const [x, y] = toScreen(n.x + off * 0.8, n.y + off * 0.9);
          labels.push({ kind: 'value', x, y, text: formatValue(v), size: Math.max(10, Math.min(15, sr * 0.028)), bool: typeof v === 'boolean', root: idx === 0 });
        }
      }
    }
    if (opts.labels && sr > 200) {
      for (const n of geo.nodes) {
        const [x, y] = toScreen(n.x, n.y + n.g * 1.55);
        labels.push({ kind: 'label', x, y, text: n.label, size: Math.max(9, Math.min(13, sr * 0.024)) });
      }
    }
    ctx.globalCompositeOperation = prevComp;
  }

  /** Threads from remembered circles to their echoes, and the pulse along them. */
  drawThreads(t, zoom, finaleT) {
    const { ctx, theme } = this;
    const { script } = this.data;
    const settled = new Path2D();
    ctx.save();
    for (const th of this.data.threads) {
      const fs = script.frames[th.id];
      if (fs.echoT > t) continue;
      const u = clamp01((t - fs.echoT) / DUR.echo);
      if (u >= 1) {
        settled.moveTo(th.p0[0], th.p0[1]);
        settled.quadraticCurveTo(th.c[0], th.c[1], th.p2[0], th.p2[1]);
        continue;
      }
      // a bright filament grows from the source; an orb of memory rides its head
      const head = easeInOut(u);
      ctx.strokeStyle = theme.echo;
      ctx.lineWidth = 2.8 / zoom;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      const N = 36;
      for (let k = 0; k <= N; k++) {
        const p = alongPolyline(th.pts, th.len, (head * k) / N);
        if (k === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
      this.orb(alongPolyline(th.pts, th.len, head), 10 / zoom, theme.echoRGB);
      // the remembering circle answers with a ripple
      const src = this.data.mandala.nodes[th.src];
      const rip = clamp01(u / 0.7);
      ctx.globalAlpha = (1 - rip) * 0.9;
      ctx.lineWidth = 3 / zoom;
      ctx.beginPath(); ctx.arc(src.x, src.y, src.r * (1.02 + 0.22 * easeOut(rip)), 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = finaleT >= 0 ? 0.62 : 0.45;
    ctx.strokeStyle = theme.echo;
    ctx.lineWidth = 1.3 / zoom;
    ctx.setLineDash([7 / zoom, 6 / zoom]);
    ctx.stroke(settled);
    ctx.restore();
  }

  /**
   * An echo: the spell's sigil seen in a mirror, hollow, holding only the
   * remembered answer. It fills with light when the memory arrives.
   */
  drawEcho(i, m, k, sr, alpha, summon, t, cam, labels, opts, ambient) {
    const { ctx, theme, dpr } = this;
    const d = this.data;
    const fs = d.script.frames[i];
    const fr = d.ritual.frames[i];
    const z = cam.zoom;
    const fill = clamp01((t - fs.echoT) / DUR.echo);
    const glowing = fs.echoT <= t && t < fs.echoT + DUR.echo * 1.4;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.rot);
    ctx.scale(k, k);
    ctx.globalAlpha = alpha;
    if (sr < 3.5) {
      ctx.fillStyle = theme.echo;
      ctx.beginPath(); ctx.arc(0, 0, 1000, 0, TAU); ctx.fill();
      ctx.restore();
      return;
    }
    const s = k * z;
    // mirrored ghost of the spell's rune band
    if (sr > 9) {
      const atlas = this.atlases[fr.sigil];
      const dia = sr * 2 * dpr * (SPRITE_SPAN / 2000);
      const H = SPRITE_SPAN / 2;
      ctx.save();
      ctx.scale(-1, 1);
      ctx.rotate(opts.reduced ? 0 : -ambient * 0.05 - i * 0.7);
      ctx.globalAlpha = alpha * (0.22 + 0.3 * fill);
      ctx.drawImage(atlas.sprite('band', dia), -H, -H, SPRITE_SPAN, SPRITE_SPAN);
      ctx.restore();
    }
    // the hollow, filled from the side the memory arrived on
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1000);
    g.addColorStop(0, rgba(theme.echoRGB, 0.05 + 0.3 * fill * (glowing ? 1 : 0.55)));
    g.addColorStop(0.7, rgba(theme.echoRGB, 0.04 + 0.12 * fill));
    g.addColorStop(1, rgba(theme.echoRGB, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 960, 0, TAU); ctx.fill();
    ctx.strokeStyle = theme.echo;
    ctx.lineWidth = Math.max(10, 1.6 / s);
    ctx.beginPath(); ctx.arc(0, 0, 1000, 0, TAU); ctx.stroke();
    ctx.setLineDash([90, 70]);
    ctx.lineWidth = Math.max(7, 1.1 / s);
    ctx.beginPath(); ctx.arc(0, 0, 820, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    if (fill > 0) {
      // a ring of light sweeping round as the memory pours in
      const a0 = -Math.PI / 2;
      ctx.lineWidth = Math.max(16, 3 / s);
      ctx.globalAlpha = alpha * (glowing ? 1 : 0.7);
      ctx.beginPath(); ctx.arc(0, 0, 910, a0, a0 + easeOut(fill) * TAU); ctx.stroke();
    }
    if (summon < 1) {
      ctx.globalAlpha = 1 - summon;
      ctx.lineWidth = Math.max(10, 3 / s);
      ctx.beginPath(); ctx.arc(0, 0, 1000 * (1.4 - 0.4 * summon), 0, TAU); ctx.stroke();
    }
    ctx.restore();

    const [sx, sy] = cam.toScreen(m.x, m.y);
    if (sx + sr < -40 || sx - sr > this.w + 40 || sy + sr < -40 || sy - sr > this.h + 40) return;
    if (fill > 0 && sr > 14) {
      labels.push({ kind: 'echoValue', x: sx, y: sy, text: formatValue(fr.value), size: Math.max(10, Math.min(30, sr * 0.36)), alpha: Math.max(0.5, alpha) * Math.min(1, fill * 2) });
    }
    if (sr > 20) {
      labels.push({
        kind: 'caption', x: sx, y: sy - sr - Math.min(10, sr * 0.08) - 4, size: Math.max(11, Math.min(18, sr * 0.075)),
        text: `忆 ${fr.spell}(${fr.args.map(formatValue).join(', ')})`, value: fill >= 1 ? formatValue(fr.value) : null,
        alpha: Math.max(0.45, alpha), echo: true, active: t < fs.returnT,
      });
    }
  }

  /** One bead on the rim of a circle for each time its answer was recalled. */
  drawBeads(i, s, t) {
    const { ctx, theme } = this;
    const list = this.data.ritual.frames[i].echoes;
    const sf = this.data.script.frames;
    const n = list.length;
    const step = Math.min(0.32, (TAU * 0.4) / n);
    const R = 1075, size = Math.max(22, 2.6 / s);
    ctx.save();
    ctx.fillStyle = theme.echo;
    for (let j = 0; j < n; j++) {
      const et = sf[list[j]].echoT;
      if (et > t) continue;
      const a = Math.PI / 2 + (j - (n - 1) / 2) * step;
      const x = Math.cos(a) * R, y = Math.sin(a) * R;
      const pop = clamp01((t - et) / 0.35);
      const r = size * (pop < 1 ? 0.6 + 0.9 * easeBack(pop) : 1);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5);
      ctx.lineTo(x + Math.cos(a + Math.PI / 2) * r, y + Math.sin(a + Math.PI / 2) * r);
      ctx.lineTo(x - Math.cos(a) * r * 1.5, y - Math.sin(a) * r * 1.5);
      ctx.lineTo(x - Math.cos(a + Math.PI / 2) * r, y - Math.sin(a + Math.PI / 2) * r);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  orb([x, y], r, rgb) {
    const { ctx } = this;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
    g.addColorStop(0, rgba([255, 255, 255], 0.95));
    g.addColorStop(0.25, rgba(rgb, 0.9));
    g.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, TAU); ctx.fill();
  }

  drawBeam(ev, ei, t, cam, labels) {
    const { ctx, theme } = this;
    const d = this.data;
    const u = clamp01((t - d.script.times[ei]) / (d.script.times[ei + 1] - d.script.times[ei]));
    const childId = ev.type === 'call' ? ev.child : ev.frame;
    const child = d.mandala.nodes[childId];
    const parentId = d.ritual.frames[childId].parent;
    const callNode = d.ritual.frames[childId].callNode;
    const from = this.nodeWorld(parentId, callNode);
    const L = child.link;
    const path = [from, ...L.pts, [child.x, child.y]];
    if (ev.type === 'return') path.reverse();
    let len = 0;
    for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    const head = easeInOut(u);
    const tail = Math.max(0, head - 0.35);
    // draw the lit section of the path between tail and head
    ctx.save();
    ctx.strokeStyle = theme.mana;
    ctx.lineWidth = 3.2 / this.cameraZoom(cam);
    ctx.beginPath();
    const N = 40;
    for (let k = 0; k <= N; k++) {
      const p = alongPolyline(path, len, tail + ((head - tail) * k) / N);
      if (k === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
    const hp = alongPolyline(path, len, head);
    this.orb(hp, 9 / cam.zoom, theme.manaRGB);
    ctx.restore();
    const [sx, sy] = cam.toScreen(hp[0], hp[1]);
    const text = ev.type === 'call'
      ? `${d.ritual.frames[childId].spell}(${ev.args.map(formatValue).join(', ')})`
      : `↩ ${formatValue(ev.value)}`;
    labels.push({ kind: 'beam', x: sx, y: sy - 18, text, size: 14 });
  }

  cameraZoom(cam) { return cam.zoom; }

  drawCrack(fid, geo, s, t) {
    const { ctx, theme } = this;
    const d = this.data;
    const fs = d.script.frames[fid];
    const isOrigin = fid === d.errorFrame;
    const te = t - d.errorT;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = theme.error;
    ctx.lineWidth = Math.max(8, 1.6 / s);
    ctx.beginPath(); ctx.arc(0, 0, 1000, 0, TAU); ctx.stroke();
    if (isOrigin && fs.errorNode >= 0) {
      const n = geo.nodes[fs.errorNode];
      const grow = easeOut(clamp01(te / 0.6));
      const rnd = mulberry32(fid * 7919 + 17);
      ctx.lineWidth = Math.max(5, 1.4 / s);
      ctx.beginPath();
      for (let k = 0; k < 9; k++) {
        let a = rnd() * TAU, x = n.x, y = n.y;
        const steps = 6;
        const reach = (380 + rnd() * 700) * grow;
        ctx.moveTo(x, y);
        for (let j = 0; j < steps; j++) {
          a += (rnd() - 0.5) * 0.9;
          x += Math.cos(a) * (reach / steps); y += Math.sin(a) * (reach / steps);
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.g * 4);
      g.addColorStop(0, rgba(theme.errorRGB, 0.7)); g.addColorStop(1, rgba(theme.errorRGB, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(n.x, n.y, n.g * 4, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawFinale(ft, cam) {
    const { ctx, theme } = this;
    const z = cam.zoom;
    // expanding rings from the heart of the cast circle
    for (let k = 0; k < 3; k++) {
      const tt = ft - k * 0.25;
      if (tt < 0) continue;
      const r = 1000 + tt * 2600;
      const a = Math.max(0, 1 - tt / 2.4);
      ctx.globalAlpha = a * 0.8;
      ctx.strokeStyle = k === 1 ? theme.mana : theme.gold;
      ctx.lineWidth = (3 - k * 0.6) / z;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    }
    // stateless sparks: each spark's path is a pure function of its index
    const N = 160;
    const life = 2.6;
    if (ft < life) {
      for (let i = 0; i < N; i++) {
        const a = hash01(i, 1) * TAU;
        const v = (300 + hash01(i, 2) * 1300) / z; // world units per second, constant on screen
        const tt = ft - hash01(i, 3) * 0.35;
        if (tt <= 0) continue;
        const dist = v * tt * (1 - tt / (2 * life));
        const x = Math.cos(a) * (dist + 1000 * 0.2), y = Math.sin(a) * (dist + 200);
        const alpha = Math.max(0, 1 - tt / life);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = i % 3 === 0 ? theme.mana : theme.gold;
        const r = (1.4 + hash01(i, 4) * 2.6) / z;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawLabels(labels) {
    const { ctx, theme } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const L of labels) {
      if (L.kind === 'caption') {
        ctx.font = font('caption', L.size);
        ctx.globalAlpha = L.alpha;
        const full = L.value !== null ? `${L.text} = ${L.value}` : L.text;
        ctx.fillStyle = L.broken ? theme.error : L.echo ? theme.echo : L.active ? theme.caption : theme.captionDim;
        ctx.fillText(full, L.x, L.y);
      } else if (L.kind === 'echoValue') {
        ctx.font = font('value', L.size);
        ctx.globalAlpha = L.alpha;
        ctx.fillStyle = theme.echo;
        ctx.fillText(L.text, L.x, L.y + 1);
      } else if (L.kind === 'value' || L.kind === 'beam' || L.kind === 'seal') {
        ctx.font = font('value', L.size);
        ctx.globalAlpha = 1;
        const w = ctx.measureText(L.text).width + L.size * 0.9;
        const h = L.size * 1.55;
        ctx.fillStyle = theme.valueBg;
        roundRect(ctx, L.x - w / 2, L.y - h / 2, w, h, h / 2);
        ctx.fill();
        ctx.strokeStyle = L.kind === 'beam' ? theme.mana : L.kind === 'seal' ? theme.thin : L.root ? theme.mana : theme.faint;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = L.kind === 'beam' ? theme.mana : L.bool ? theme.mana : theme.value;
        ctx.fillText(L.text, L.x, L.y + 0.5);
      } else if (L.kind === 'label') {
        ctx.font = font('label', L.size);
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = theme.captionDim;
        ctx.fillText(L.text, L.x, L.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawBackground(cam) {
    const { ctx, w, h, theme } = this;
    const g = ctx.createRadialGradient(w * 0.55, h * 0.42, 0, w * 0.55, h * 0.42, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, theme.bg0);
    g.addColorStop(1, theme.bg1);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    if (this.bgTile) {
      const T = this.bgTile.width / 2; // tile is rendered at 2x
      const ox = -((cam.x * cam.zoom * 0.04) % T + T) % T;
      const oy = -((cam.y * cam.zoom * 0.04) % T + T) % T;
      ctx.globalAlpha = theme.id === 'night' ? 1 : 0.9;
      for (let x = ox - T; x < w; x += T) for (let y = oy - T; y < h; y += T) ctx.drawImage(this.bgTile, x, y, T, T);
      ctx.globalAlpha = 1;
    }
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, theme.id === 'night' ? 'rgba(0,0,0,0.55)' : 'rgba(90,50,10,0.28)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Star dust for the night sky; fibres and flecks for talisman paper. */
function makeBackgroundTile(theme) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  const rnd = mulberry32(theme.id === 'night' ? 1234 : 4321);
  if (theme.id === 'night') {
    for (let i = 0; i < 220; i++) {
      const x = rnd() * S, y = rnd() * S;
      const r = rnd() < 0.92 ? 0.4 + rnd() * 0.7 : 1 + rnd() * 1.1;
      g.globalAlpha = 0.15 + rnd() * 0.6;
      g.fillStyle = rnd() < 0.8 ? '#f4e6c4' : '#9fe9ff';
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    // a few faint constellation threads
    g.strokeStyle = 'rgba(226,189,107,0.06)'; g.lineWidth = 0.6;
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      let x = rnd() * S, y = rnd() * S;
      g.moveTo(x, y);
      for (let j = 0; j < 4; j++) { x += (rnd() - 0.5) * 120; y += (rnd() - 0.5) * 120; g.lineTo(x, y); }
      g.stroke();
    }
  } else {
    for (let i = 0; i < 900; i++) {
      const x = rnd() * S, y = rnd() * S;
      g.globalAlpha = 0.05 + rnd() * 0.12;
      g.fillStyle = rnd() < 0.5 ? '#8a5a1c' : '#fff3c8';
      g.fillRect(x, y, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
    }
    g.lineWidth = 0.5;
    for (let i = 0; i < 160; i++) {
      const x = rnd() * S, y = rnd() * S, a = rnd() * TAU, l = 6 + rnd() * 26;
      g.globalAlpha = 0.06 + rnd() * 0.1;
      g.strokeStyle = '#7a4c12';
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.5, y + Math.sin(a + 0.5) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }
  return c;
}
