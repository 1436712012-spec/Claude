// Turns a sigil's path data into drawable form: Path2D objects for crisp
// vector drawing of large circles, and pre-rendered mip sprites (with baked
// glow) for the hundreds of small circles in a big mandala.

import { roleColor } from './themes.js';

const SPAN = 2100; // sprite covers [-1050, 1050] in sigil units
const MIP_SIZES = [64, 128, 256, 512];

export class SigilAtlas {
  constructor(geo, theme) {
    this.geo = geo;
    this.theme = theme;
    this.layers = {};
    for (const [name, items] of Object.entries(geo.layers)) {
      this.layers[name] = items.map((it) => ({ ...it, path: new Path2D(it.d) }));
    }
    this.nodePaths = geo.nodes.map((n) => ({
      fill: new Path2D(n.fillD),
      outline: new Path2D(n.outlineD),
      glyph: new Path2D(n.glyphD),
      dots: n.dotsD ? new Path2D(n.dotsD) : null,
      edge: n.edge ? new Path2D(n.edge.d) : null,
      flow: n.flow ? new Path2D(n.flow.d) : null,
    }));
    this.mips = { band: [], star: [], core: [] };
    for (const layer of Object.keys(this.mips)) {
      for (const size of MIP_SIZES) this.mips[layer].push(this.renderSprite(layer, size));
    }
  }

  /** Draw one layer as vectors in the current transform (1 unit = `scale` px). */
  drawLayer(ctx, layer, scale, glow = this.theme.glow) {
    const items = this.layers[layer];
    const minW = 0.9 / scale;
    if (glow) {
      ctx.save();
      ctx.globalAlpha *= 0.16;
      for (const it of items) {
        if (it.fill || it.role === 'shade' || it.role === 'faint') continue;
        ctx.strokeStyle = roleColor(this.theme, it.role);
        ctx.lineWidth = Math.max(it.w * 3.4, minW * 4);
        ctx.setLineDash([]);
        ctx.stroke(it.path);
      }
      ctx.restore();
    }
    for (const it of items) {
      const color = roleColor(this.theme, it.role);
      if (it.fill) { ctx.fillStyle = color; ctx.fill(it.path); continue; }
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(it.w, minW);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash(it.dash || []);
      ctx.stroke(it.path);
    }
    ctx.setLineDash([]);
  }

  renderSprite(layer, size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const scale = size / SPAN;
    const sharp = document.createElement('canvas');
    sharp.width = sharp.height = size;
    const sg = sharp.getContext('2d');
    sg.translate(size / 2, size / 2);
    sg.scale(scale, scale);
    // thicken lines at small sizes so the circle stays legible
    const boost = size <= 64 ? 2.2 : size <= 128 ? 1.6 : size <= 256 ? 1.2 : 1;
    const items = this.layers[layer];
    for (const it of items) {
      const color = roleColor(this.theme, it.role);
      if (it.fill) { sg.fillStyle = color; sg.fill(it.path); continue; }
      sg.strokeStyle = color;
      sg.lineWidth = Math.max(it.w * boost, 0.8 / scale);
      sg.lineCap = 'round';
      sg.lineJoin = 'round';
      sg.setLineDash(size <= 128 ? [] : it.dash || []);
      sg.stroke(it.path);
    }
    if (this.theme.glow && 'filter' in g) {
      g.filter = `blur(${Math.max(1.2, size / 140)}px)`;
      g.globalAlpha = 0.85;
      g.drawImage(sharp, 0, 0);
      g.filter = 'none';
      g.globalAlpha = 1;
    }
    g.drawImage(sharp, 0, 0);
    return c;
  }

  /** Pick the smallest mip at least as large as the on-screen diameter. */
  sprite(layer, screenDiameter) {
    const list = this.mips[layer];
    for (const m of list) if (m.width >= screenDiameter * 1.05) return m;
    return list[list.length - 1];
  }
}

export const SPRITE_SPAN = SPAN;
