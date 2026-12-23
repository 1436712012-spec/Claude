import { THRESH } from '../sim/tank.js';
import { TIER, GRAV } from '../sim/weapons.js';
import { WAVES } from '../data/consts.js';
import { DEFS } from '../sim/arsenal.js';
import { TANKS, SKILLS, SKINS, STARTS } from '../data/tanks.js';

const FONT = "'Orbitron','Rajdhani','Segoe UI','Microsoft YaHei','PingFang SC',sans-serif";
const CY = '#19f0ff', MG = '#ff2fb4', AM = '#ffb347';
const NAMES = ['黄昏', '暮色', '入夜', '深夜', '午夜', '夜半', '拂晓前', '黎明'];

export class Hud {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1; this.w = 1280; this.h = 720;
    this.showFps = false; this.fps = 0;
  }
  resize(w, h, dpr) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    this.c.width = Math.floor(w * dpr); this.c.height = Math.floor(h * dpr);
    this.c.style.width = w + 'px'; this.c.style.height = h + 'px';
    this.s = Math.max(0.6, Math.min(1.35, h / 720));
    this.w = w / this.s; this.h = h / this.s;
  }
  /** world -> logical HUD coordinates */
  ws(g, wx, wy) { const p = g.camera.worldToScreen(wx, wy); return { x: p.x / this.s, y: p.y / this.s }; }
  glowText(str, x, y, size, color, align = 'left', weight = 700, blur = 12, spacing = 0) {
    const ctx = this.ctx;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
    ctx.shadowColor = color; ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff'; ctx.globalAlpha *= 0.55;
    ctx.fillText(str, x, y);
    ctx.globalAlpha /= 0.55;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  draw(g, input) {
    const ctx = this.ctx;
    this.touch = input.touch.enabled;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.setTransform(this.dpr * this.s, 0, 0, this.dpr * this.s, 0, 0);
    const W = this.w, H = this.h;
    const cam = g.camera;
    this.ppw = (this.cssH / (2 * cam.halfH)) / this.s;
    this.cards = null;
    this.hRects = null; this.titleRects = null;
    if (g.state === 'title') { this.drawWorldTexts(g); this.drawTitle(g); this.drawTouch(g, input, true); return; }
    if (g.state === 'hangar') { this.drawWorldTexts(g); this.drawHangar(g); return; }
    if (g.state !== 'paused' && g.state !== 'pick') this.drawCrosshair(g, input);
    this.drawWorldTexts(g);
    this.drawOffscreen(g);
    this.drawHUD(g);
    this.drawArms(g);
    this.drawBanner(g);
    if (g.state === 'over') this.drawEnd(g, false);
    if (g.state === 'win') this.drawEnd(g, true);
    if (g.state === 'paused') { ctx.fillStyle = 'rgba(4,2,14,0.55)'; ctx.fillRect(0, 0, W, H); }
    if (g.state === 'pick') this.drawPick(g, input);
    this.drawTouch(g, input, false);
    if (this.notice) { ctx.fillStyle = 'rgba(4,2,14,0.6)'; ctx.fillRect(0, 0, W, H); this.glowText(this.notice, W / 2, H / 2, 26, '#7af0ff', 'center', 700, 14, 4); }
    if (this.showFps) { ctx.fillStyle = '#9f9'; ctx.font = `12px monospace`; ctx.textAlign = 'left'; ctx.fillText(this.fps.toFixed(0) + ' fps', 8, H - 8); }
  }

  drawWorldTexts(g) {
    const ctx = this.ctx;
    for (const t of g.fx.texts) {
      const p = this.ws(g, t.x, t.y);
      const a = Math.min(1, t.life / (t.max * 0.5));
      const pop = 1 + Math.max(0, (t.life / t.max - 0.85)) * 3;
      ctx.globalAlpha = a;
      this.glowText(t.str, p.x, p.y, t.size * pop, t.color, 'center', 800, 10);
      ctx.globalAlpha = 1;
    }
  }

  drawCrosshair(g, input) {
    const ctx = this.ctx, t = g.tank;
    if (t.dead) return;
    const ap = this.ws(g, t.aimX, t.aimY), ax = ap.x, ay = ap.y, ppw = this.ppw;
    // ballistic preview (no wind: reading the wind is the player's job)
    const m = t.muzzle();
    const flak = t.charging && t.charge >= THRESH[0];
    const v = flak ? TIER[1].speed : TIER[0].speed;
    let x = m.x, y = m.y, vx = Math.cos(t.barrelAng) * v, vy = Math.sin(t.barrelAng) * v;
    const maxT = flak ? Math.min(t.tof || 1, 2.5) : 0.9;
    ctx.fillStyle = 'rgba(120,235,255,0.55)';
    for (let tt = 0, i = 0; tt < maxT; tt += 0.045, i++) {
      vy -= GRAV * 0.045; x += vx * 0.045; y += vy * 0.045;
      if (i % 2) continue;
      const s = this.ws(g, x, y);
      ctx.globalAlpha = 0.6 * (1 - tt / maxT * 0.8);
      ctx.beginPath(); ctx.arc(s.x, s.y, 1.8, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;

    const ready = t.cd <= 0;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.lineWidth = 2;
    const col = t.charging ? (t.tier >= 3 ? MG : CY) : (ready ? '#bff' : '#567');
    ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, 6.283); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18); ctx.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); ctx.stroke();
    }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 2, 0, 6.283); ctx.fill();
    if (t.charging) {
      const k = Math.min(1, t.charge / 1.7);
      ctx.lineWidth = 4;
      ctx.strokeStyle = t.tier >= 3 ? MG : CY;
      ctx.beginPath(); ctx.arc(0, 0, 33, -Math.PI / 2, -Math.PI / 2 + k * 6.283); ctx.stroke();
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = t.tier > i ? (i === 2 ? MG : AM) : 'rgba(150,170,210,0.35)';
        ctx.beginPath(); ctx.arc(0, 0, 41, -Math.PI / 2 + i * 2.0944 + 0.14, -Math.PI / 2 + (i + 1) * 2.0944 - 0.14); ctx.stroke();
      }
      if (t.tier >= 1) {
        const R = TIER[t.tier].R * (g.combo.odT > 0 ? 1.25 : 1) * ppw;
        ctx.shadowBlur = 0;
        ctx.fillStyle = t.tier >= 3 ? 'rgba(255,47,180,0.07)' : 'rgba(25,240,255,0.07)';
        ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill();
        ctx.setLineDash([6, 8]); ctx.lineWidth = 1.5;
        ctx.strokeStyle = t.tier >= 3 ? 'rgba(255,120,210,0.8)' : 'rgba(120,235,255,0.8)';
        ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  drawOffscreen(g) {
    const ctx = this.ctx, W = this.w, H = this.h;
    for (const e of g.enemies) {
      if (e.state === 'dying') continue;
      const p = this.ws(g, e.x, e.y);
      if (p.x > 0 && p.x < W) continue;
      const left = p.x <= 0;
      const x = left ? 14 : W - 14, y = Math.max(80, Math.min(H * 0.6, p.y));
      const col = e.kind === 'bomber' ? '#ff4a5a' : e.kind === 'etank' ? '#ff8a3a' : e.kind === 'diver' ? AM : CY;
      const s = e.kind === 'bomber' || e.kind === 'etank' ? 11 : 8;
      ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10;
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(g.time * 8 + e.id);
      ctx.beginPath();
      ctx.moveTo(x + (left ? -s * 0.4 : s * 0.4), y);
      ctx.lineTo(x + (left ? s : -s), y - s * 0.8);
      ctx.lineTo(x + (left ? s : -s), y + s * 0.8);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
  }

  drawHUD(g) {
    const ctx = this.ctx, W = this.w, H = this.h, t = g.tank, c = g.combo;
    // top-left wave & score
    const realN = Math.max(1, g.wave.n), n = Math.min(WAVES, realN);
    this.glowText('第 ' + realN + ' 波 · ' + (realN > WAVES ? '无尽' : NAMES[n - 1]) + ' · ' + g.diff.name, 28, 34, 17, CY, 'left', 700, 10, 2);
    this.glowText(String(g.score).padStart(7, '0'), 28, 66, 34, '#fff', 'left', 800, 14, 3);
    // wave progress pips
    for (let i = 0; i < WAVES; i++) {
      ctx.fillStyle = i < n - 1 ? CY : i === n - 1 ? AM : 'rgba(150,170,210,0.3)';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = i === n - 1 ? 8 : 0;
      ctx.fillRect(28 + i * 16, 90, 12, 3);
    }
    ctx.shadowBlur = 0;

    // top-right: town lamps
    const hs = g.town.houses;
    const lx0 = W - 28 - (this.touch ? 70 : 0);
    this.glowText('灯火', lx0 - hs.length * 20, 34, 14, AM, 'left', 700, 8, 2);
    for (let i = 0; i < hs.length; i++) {
      const x = lx0 - (hs.length - i) * 20 + 10, y = 66;
      const on = hs[i].alive;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, on ? 16 : 6);
      gr.addColorStop(0, on ? 'rgba(255,200,110,1)' : 'rgba(80,70,100,0.9)');
      gr.addColorStop(0.35, on ? 'rgba(255,170,70,0.55)' : 'rgba(60,50,80,0.4)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, on ? 16 : 6, 0, 6.283); ctx.fill();
      ctx.fillStyle = on ? '#fff3d0' : '#3a3050';
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 6.283); ctx.fill();
    }

    // wind flag, top center
    this.drawWind(g, W / 2, 46);
    // boss health
    if (g.boss) {
      const bw = Math.min(520, W * 0.42), bx = W / 2 - bw / 2, by = 112, k = g.boss.hp / g.boss.maxHp;
      this.glowText('夜鲸号 · 空中堡垒' + (g.boss.parts.core.armor < 1 ? '  [装甲]' : ''), W / 2, by - 12, 14, '#ff8ab0', 'center', 800, 10, 4);
      ctx.fillStyle = 'rgba(10,6,24,0.7)'; ctx.fillRect(bx - 2, by - 2, bw + 4, 12);
      const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, '#ff2fb4'); gr.addColorStop(1, '#ffb347');
      ctx.fillStyle = gr; ctx.shadowColor = '#ff2fb4'; ctx.shadowBlur = 10; ctx.fillRect(bx, by, bw * k, 8); ctx.shadowBlur = 0;
      const ids = ['engA', 'engB', 'turA', 'turB', 'bay'];
      ids.forEach((id, i) => { const on = g.boss.alive(id); ctx.fillStyle = on ? '#ff8ab0' : 'rgba(120,100,140,0.4)'; ctx.fillRect(W / 2 - 50 + i * 22, by + 14, 16, 4); });
    }

    // bottom-left bars
    const bx = 28, by = H - 74;
    this.glowText('装甲', bx, by - 14, 12, CY, 'left', 700, 6, 2);
    const segs = 22, sw = 10, gap = 3;
    const hp = Math.max(0, t.hp / t.hpMax);
    for (let i = 0; i < segs; i++) {
      const on = i < Math.ceil(hp * segs);
      const col = hp < 0.3 ? '#ff3a4a' : hp < 0.6 ? AM : CY;
      ctx.fillStyle = on ? col : 'rgba(120,140,180,0.22)';
      ctx.shadowColor = col; ctx.shadowBlur = on ? 6 : 0;
      ctx.fillRect(bx + i * (sw + gap), by, sw, 10);
    }
    ctx.shadowBlur = 0;
    // MG heat
    const hy = by + 20;
    ctx.fillStyle = 'rgba(120,140,180,0.22)'; ctx.fillRect(bx, hy, segs * (sw + gap) - gap, 4);
    ctx.fillStyle = t.overheat ? (Math.sin(g.time * 24) > 0 ? '#ff3a4a' : '#802030') : AM;
    ctx.fillRect(bx, hy, (segs * (sw + gap) - gap) * Math.min(1, t.heat), 4);
    this.glowText(t.overheat ? '机枪过热' : '机枪', bx + segs * (sw + gap) + 8, hy + 2, 11, t.overheat ? '#ff6a7a' : AM, 'left', 600, 4, 1);
    // overdrive meter bottom center
    const ow = Math.min(420, W * 0.34), ox = W / 2 - ow / 2, oy = H - 38;
    const od = c.odT > 0;
    const k = od ? c.odT / 6 : c.meter / 100;
    ctx.fillStyle = 'rgba(10,14,40,0.55)'; ctx.fillRect(ox - 3, oy - 3, ow + 6, 14);
    const gr = ctx.createLinearGradient(ox, 0, ox + ow, 0);
    gr.addColorStop(0, '#19f0ff'); gr.addColorStop(1, '#ff2fb4');
    ctx.fillStyle = gr; ctx.shadowColor = od || c.meter >= 100 ? '#7af' : '#000'; ctx.shadowBlur = od || c.meter >= 100 ? 16 : 0;
    ctx.fillRect(ox, oy, ow * k, 8);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(160,200,255,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(ox - 3, oy - 3, ow + 6, 14);
    if (od) this.glowText('OVERDRIVE', W / 2, oy - 18, 15, '#7af0ff', 'center', 800, 14, 6);
    else if (c.meter >= 100) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(g.time * 9); this.glowText('按 E 释放过载', W / 2, oy - 18, 15, '#fff', 'center', 800, 14, 4); ctx.globalAlpha = 1; }
    else this.glowText('过载', W / 2, oy - 16, 11, 'rgba(160,200,255,0.8)', 'center', 600, 4, 3);
    // the skill badge: left of the overdrive meter on desktop; on touch that spot is taken by the gun-heat label
    this.drawSkillBadge(g, this.touch ? ox + ow + 42 : ox - 46, oy + 2);

    // combo
    if (c.n >= 2) {
      const x = W - 40, y = H * 0.45;
      const pulse = 1 + Math.max(0, c.t - 3.1) * 1.6;
      this.glowText('×' + c.n, x, y, 54 * pulse, c.n >= 8 ? MG : AM, 'right', 900, 20);
      this.glowText('连击', x, y + 40, 14, '#fff', 'right', 700, 6, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x - 100, y + 58, 100, 3);
      ctx.fillStyle = AM; ctx.fillRect(x - 100 * (c.t / 3.4), y + 58, 100 * (c.t / 3.4), 3);
    }

    // controls hint at start
    if (g.state === 'play' && g.time < 14 && g.wave.n === 1 && !this.touch) {
      const a = Math.min(1, (14 - g.time) / 2);
      ctx.globalAlpha = a * 0.9;
      this.glowText('按住左键蓄力 · 准星位置就是爆点 · 注意头顶风旗', W / 2, H - 168, 16, '#cfe', 'center', 600, 6, 2);
      this.glowText('A / D 行驶   右键 机枪   Q 导弹   空格 喷口   Esc 设置', W / 2, H - 192, 13, 'rgba(180,210,255,0.8)', 'center', 500, 4, 1);
      ctx.globalAlpha = 1;
    }
  }

  drawWind(g, x, y) {
    const ctx = this.ctx, v = g.wind.v, a = Math.abs(v);
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(190,210,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -16); ctx.stroke();
    const dir = v >= 0 ? 1 : -1;
    const len = 14 + a * 52;
    ctx.fillStyle = CY; ctx.shadowColor = CY; ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    const N = 10;
    const top = [], bot = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, wave = Math.sin(g.time * (4 + a * 8) - u * 6) * (2 + a * 6) * u;
      top.push([dir * len * u, -16 + wave + 2 * u]);
      bot.push([dir * len * u, -6 + wave + 6 * (1 - u) * 0 + 2 * u * 0]);
    }
    ctx.moveTo(top[0][0], top[0][1]);
    for (const p of top) ctx.lineTo(p[0], p[1]);
    for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1] + (1 - i / N) * 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    this.glowText('风 ' + (v >= 0 ? '→' : '←') + ' ' + (a * 10).toFixed(1), x, y + 34, 12, '#bde', 'center', 600, 4, 1);
    this.drawWeather(g, x, y + 54);
  }

  /** weather badge under the wind flag; its rules are spelled out for the first seconds of the wave */
  drawWeather(g, x, y) {
    const wx = g.weather;
    if (!wx || wx.kind === 'clear') return;
    const ctx = this.ctx, k = wx.kind, info = wx.info;
    const col = k === 'sand' ? '#ffc98a' : k === 'rain' ? '#9cc8ff' : '#c9b8ff';
    ctx.save();
    ctx.font = `700 13px ${FONT}`;
    const tw = ctx.measureText(info.name).width;
    const ix = x - tw / 2 - 12;
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.6; ctx.shadowColor = col; ctx.shadowBlur = 6;
    ctx.beginPath();
    if (k === 'sand') for (let i = 0; i < 3; i++) { const yy = y - 5 + i * 5, ph = g.time * 6 + i; ctx.moveTo(ix - 7, yy); ctx.bezierCurveTo(ix - 3, yy - 3 * Math.sin(ph), ix + 1, yy + 3 * Math.sin(ph), ix + 6, yy); }
    else for (let i = 0; i < 3; i++) { const xx = ix - 5 + i * 5, o = ((g.time * 2.4 + i * 0.37) % 1) * 4; ctx.moveTo(xx + 1.5, y - 6 + o); ctx.lineTo(xx - 0.5, y - 1 + o); }
    ctx.stroke();
    if (k === 'storm') { ctx.beginPath(); ctx.moveTo(ix + 3, y - 8); ctx.lineTo(ix - 2, y); ctx.lineTo(ix + 2, y); ctx.lineTo(ix - 3, y + 8); ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
    this.glowText(info.name, x + 6, y + 4, 13, col, 'center', 700, 6, 2);
    const age = g.time - wx.waveStart;
    const tipOn = g.state === 'play' && age > 2.8 && age < 13 && info.tip; // after the wave banner has gone
    if (tipOn) {
      ctx.globalAlpha = Math.min(1, (13 - age) / 1.2, (age - 2.8) / 0.6);
      const parts = info.tip.split(' · ');
      for (let i = 0; i < parts.length; i++) this.glowText(parts[i], x, y + 24 + i * 17, 12, 'rgba(225,235,255,0.92)', 'center', 500, 5, 1);
      ctx.globalAlpha = 1;
    }
    if (k === 'storm' && wx.reveal > 0 && g.state === 'play') {
      ctx.globalAlpha = Math.min(1, wx.reveal / 0.4);
      this.glowText('闪电 · 敌机全部暴露', x, y + 24 + (tipOn ? info.tip.split(' · ').length * 17 + 8 : 0), 15, '#e8f0ff', 'center', 800, 12, 4);
      ctx.globalAlpha = 1;
    }
  }

  /** one-off rules card for a new kind of enemy */
  drawTip(g) {
    const tp = g.tip;
    if (!tp || g.state !== 'play') return;
    const ctx = this.ctx, W = this.w, H = this.h;
    const a = Math.max(0, Math.min(1, tp.t / 0.4, (tp.life - tp.t) / 0.8));
    const narr = g.narr && g.narr.t < 7;
    const y0 = H * 0.3 + (narr ? 112 : 64);
    ctx.globalAlpha = a;
    ctx.font = `500 14px ${FONT}`;
    let tw = 0; for (const ln of tp.lines) tw = Math.max(tw, ctx.measureText(ln).width);
    tw = Math.min(W - 40, tw + 48);
    const hh = 40 + tp.lines.length * 21;
    ctx.fillStyle = 'rgba(16,4,10,0.62)'; this.rrect(W / 2 - tw / 2, y0, tw, hh, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,70,0.55)'; ctx.lineWidth = 1.2; this.rrect(W / 2 - tw / 2, y0, tw, hh, 14); ctx.stroke();
    this.glowText(tp.title, W / 2, y0 + 22, 16, '#ff9a5a', 'center', 800, 10, 3);
    tp.lines.forEach((ln, i) => this.glowText(ln, W / 2, y0 + 46 + i * 21, 14, 'rgba(250,232,225,0.95)', 'center', 500, 5, 1));
    ctx.globalAlpha = 1;
  }

  drawNarr(g) {
    const n = g.narr;
    if (!n || g.state !== 'play') return;
    const ctx = this.ctx, W = this.w, H = this.h;
    const shown = n.text.slice(0, Math.floor(Math.max(0, n.t - 0.6) * 20));
    if (!shown) return;
    const a = Math.min(1, (7 - n.t) / 0.8);
    ctx.globalAlpha = Math.max(0, a);
    ctx.font = `500 17px ${FONT}`;
    const tw = Math.min(W - 60, ctx.measureText(n.text).width + 40);
    ctx.fillStyle = 'rgba(4,2,16,0.5)'; this.rrect(W / 2 - tw / 2, H * 0.3 + 64, tw, 34, 17); ctx.fill();
    this.glowText(shown, W / 2, H * 0.3 + 81, 17, '#f4e6ff', 'center', 500, 6, 1);
    ctx.globalAlpha = 1;
  }

  drawBanner(g) {
    this.drawNarr(g);
    this.drawTip(g);
    const b = g.banner;
    if (!b || g.state === 'over' || g.state === 'win') return;
    const ctx = this.ctx, W = this.w, H = this.h;
    const a = Math.min(1, b.t / 0.45, (b.life - b.t) / 0.6);
    if (a <= 0) return;
    const cy = H * 0.3;
    ctx.globalAlpha = a;
    const bw = W * 0.5 * Math.min(1, b.t / 0.5);
    const gr = ctx.createLinearGradient(W / 2 - bw, 0, W / 2 + bw, 0);
    gr.addColorStop(0, 'rgba(25,240,255,0)'); gr.addColorStop(0.5, 'rgba(25,240,255,0.9)'); gr.addColorStop(1, 'rgba(25,240,255,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(W / 2 - bw, cy - 46, bw * 2, 2); ctx.fillRect(W / 2 - bw, cy + 50, bw * 2, 2);
    this.glowText(b.text, W / 2, cy, 46, '#fff', 'center', 800, 22, 10);
    if (b.sub) this.glowText(b.sub, W / 2, cy + 32, 20, b.text.includes('肃清') ? AM : CY, 'center', 600, 10, 8);
    ctx.globalAlpha = 1;
  }

  drawTitle(g) {
    const ctx = this.ctx, W = this.w, H = this.h, t = performance.now() / 1000;
    const gr = ctx.createLinearGradient(0, H * 0.1, 0, H * 0.75);
    gr.addColorStop(0, 'rgba(4,2,16,0.0)'); gr.addColorStop(0.5, 'rgba(4,2,16,0.55)'); gr.addColorStop(1, 'rgba(4,2,16,0.0)');
    ctx.fillStyle = gr; ctx.fillRect(0, H * 0.1, W, H * 0.65);
    const cy = H * 0.36;
    this.glowText('NIGHTWATCH FLAK', W / 2, cy, Math.min(78, W * 0.068), '#ffffff', 'center', 900, 34, 14);
    // chromatic split accents
    ctx.globalAlpha = 0.5;
    this.glowText('NIGHTWATCH FLAK', W / 2 - 3, cy, Math.min(78, W * 0.068), MG, 'center', 900, 0, 14);
    this.glowText('NIGHTWATCH FLAK', W / 2 + 3, cy, Math.min(78, W * 0.068), CY, 'center', 900, 0, 14);
    ctx.globalAlpha = 1;
    this.glowText('守 夜 炮', W / 2, cy + 62, 26, AM, 'center', 700, 16, 14);
    ctx.fillStyle = 'rgba(4,2,16,0.5)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - 170, H * 0.62 - 24, 340, 48, 24) : ctx.rect(W / 2 - 170, H * 0.62 - 24, 340, 48); ctx.fill();
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 3.2);
    this.glowText(this.touch ? '轻触屏幕开始' : '点击或按任意键开始', W / 2, H * 0.62, 20, '#fff', 'center', 600, 12, 6);
    ctx.globalAlpha = 1;
    // difficulty pills (tap to choose, tap anywhere else to start)
    this.diffRects = [];
    const opts = [['easy', '简单'], ['normal', '普通'], ['hard', '困难']], pw = 96, ph = 36, gap = 14, y0 = H * 0.62 + 46;
    opts.forEach(([id, label], i) => {
      const x = W / 2 - (3 * pw + 2 * gap) / 2 + i * (pw + gap), on = (g.set.diff || 'normal') === id;
      ctx.fillStyle = on ? 'rgba(25,240,255,0.22)' : 'rgba(4,2,16,0.55)';
      this.rrect(x, y0, pw, ph, 18); ctx.fill();
      ctx.strokeStyle = on ? CY : 'rgba(150,170,210,0.5)'; ctx.lineWidth = on ? 2 : 1; ctx.shadowColor = CY; ctx.shadowBlur = on ? 12 : 0;
      this.rrect(x, y0, pw, ph, 18); ctx.stroke(); ctx.shadowBlur = 0;
      this.glowText(label, x + pw / 2, y0 + ph / 2 + 1, 16, on ? '#fff' : 'rgba(190,210,240,0.85)', 'center', 700, on ? 8 : 0, 4);
      this.diffRects.push({ id, x: x * this.s, y: y0 * this.s, w: pw * this.s, h: ph * this.s });
    });
    // hangar entry + stardust balance
    this.titleRects = [];
    {
      const bw = 300, bh = 40, x = W / 2 - bw / 2, y = y0 + ph + 16, tk = TANKS[g.meta.sel.tank], sk = SKINS[g.meta.sel.skin];
      ctx.fillStyle = 'rgba(40,24,8,0.55)'; this.rrect(x, y, bw, bh, 20); ctx.fill();
      ctx.strokeStyle = AM; ctx.lineWidth = 1.6; ctx.shadowColor = AM; ctx.shadowBlur = 10; this.rrect(x, y, bw, bh, 20); ctx.stroke(); ctx.shadowBlur = 0;
      this.glowText((this.touch ? '机库 · ' : '机库 [H] · ') + tk.name + ' · ' + sk.name, W / 2, y + bh / 2 + 1, 15, '#ffe2b0', 'center', 700, 6, 2);
      this.titleRects.push({ id: 'hangar', x: x * this.s, y: y * this.s, w: bw * this.s, h: bh * this.s });
      this.glowText('✦ ' + g.meta.dust, W - 34, 34, 20, '#ffd27a', 'right', 800, 10, 1);
      this.glowText('星屑', W - 34, 58, 12, 'rgba(255,220,170,0.8)', 'right', 600, 4, 2);
    }
    ctx.globalAlpha = 0.85;
    this.glowText(this.touch ? '左摇杆行驶 · 右侧拖动指定瞄准点 · 全部武器自动开火 · 点按按钮跳跃 / 过载' : 'A/D 行驶 · 鼠标瞄准 · 左键 按住蓄力、松开开火 · 右键 机枪 · Q 导弹 · E 过载 · 空格 喷口 · T 全自动', W / 2, H - 46, 14, 'rgba(190,215,255,0.9)', 'center', 500, 4, 1);
    this.glowText('守住身后小镇的灯火，撑过 8 波，直到黎明', W / 2, H - 22, 13, 'rgba(255,200,140,0.9)', 'center', 500, 4, 2);
    ctx.globalAlpha = 1;
  }

  hitDiff(x, y) {
    if (!this.diffRects) return null;
    for (const r of this.diffRects) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    return null;
  }
  hitTitle(x, y) {
    if (!this.titleRects) return null;
    for (const r of this.titleRects) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    return null;
  }
  hitHangar(x, y) {
    if (!this.hRects) return null;
    for (let i = this.hRects.length - 1; i >= 0; i--) { const r = this.hRects[i]; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r; }
    return null;
  }
  hitEnd(x, y) {
    if (!this.endRects) return null;
    for (const r of this.endRects) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    return null;
  }
  hitCard(x, y) {
    if (!this.cards) return -1;
    for (let i = 0; i < this.cards.length; i++) { const c = this.cards[i]; if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return i; }
    return -1;
  }
  rrect(x, y, w, h, r) {
    const ctx = this.ctx;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }
  rgb(c, a = 1) { return `rgba(${Math.round(Math.min(1, Math.pow(c[0], 1 / 2.2)) * 255)},${Math.round(Math.min(1, Math.pow(c[1], 1 / 2.2)) * 255)},${Math.round(Math.min(1, Math.pow(c[2], 1 / 2.2)) * 255)},${a})`; }
  /** numbers and latin words stay whole; no line starts with closing punctuation or ends with an opening bracket */
  wrap(text, maxW) {
    const ctx = this.ctx, lines = [];
    let cur = '';
    for (const tok of text.match(/[\w.%+×/]+|[^]/g) || []) {
      if (cur && !/^[，。；：！？、」）·]/.test(tok) && ctx.measureText(cur + tok).width > maxW) {
        const open = /[「（]$/.test(cur) ? cur.slice(-1) : '';
        lines.push(open ? cur.slice(0, -1) : cur); cur = open + tok.trimStart();
      } else cur += tok;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  /** weapon bar: every owned weapon with cooldown fill and level pips */
  drawArms(g) {
    const ctx = this.ctx, W = this.w, H = this.h, list = g.arms.list;
    const n = list.length, sz = 40, gap = 8, total = n * sz + (n - 1) * gap;
    const x0 = W / 2 - total / 2, y = H - 114;
    list.forEach((st, i) => {
      const d0 = DEFS[st.id], d = st.evo && d0.evo ? { ...d0, glyph: d0.evo.glyph, col: [1, 0.78, 0.35] } : d0, x = x0 + i * (sz + gap), col = this.rgb(d.col);
      const rdy = g.arms.ready(st);
      ctx.fillStyle = 'rgba(8,10,30,0.72)'; this.rrect(x, y, sz, sz, 8); ctx.fill();
      ctx.save(); this.rrect(x, y, sz, sz, 8); ctx.clip();
      ctx.fillStyle = this.rgb(d.col, 0.28); ctx.fillRect(x, y + sz * (1 - rdy), sz, sz * rdy);
      ctx.restore();
      const hot = rdy >= 0.999 && !d.passive;
      ctx.strokeStyle = col; ctx.lineWidth = hot ? 2 : 1.2; ctx.shadowColor = col; ctx.shadowBlur = hot ? 10 : 0;
      this.rrect(x, y, sz, sz, 8); ctx.stroke(); ctx.shadowBlur = 0;
      this.glowText(d.glyph, x + sz / 2, y + sz / 2 + 1, 21, col, 'center', 800, 8);
      for (let k = 0; k < st.lv; k++) { ctx.fillStyle = col; ctx.fillRect(x + sz / 2 - st.lv * 4 + k * 8 + 1, y + sz + 4, 6, 2.4); }
    });
    if (g.ctrl === 'auto' || g.ctrl === 'assist') this.glowText(g.ctrl === 'auto' ? '全自动' : '自动瞄准', W / 2, y - 12, 12, '#7af0ff', 'center', 700, 6, 3);
  }

  /** three-card weapon pick (start of run and after every wave) */
  drawPick(g, input) {
    const ctx = this.ctx, sp = Math.max(0.72, Math.min(1.3, this.cssH / 560));
    ctx.setTransform(this.dpr * sp, 0, 0, this.dpr * sp, 0, 0);
    const W = this.cssW / sp, H = this.cssH / sp;
    ctx.fillStyle = 'rgba(4,2,16,0.68)'; ctx.fillRect(0, 0, W, H);
    const t = Math.min(1, g.pickT / 0.35), e = 1 - Math.pow(1 - t, 3);
    ctx.globalAlpha = e;
    this.glowText(g.pickStart ? '选择开局武器' : '补给 · 选择武器或升级', W / 2, H * 0.12, 30, '#fff', 'center', 800, 20, 8);
    this.glowText(g.pickStart ? '所有武器都会自动开火 · 你负责走位、风向与时机' : '「主修」武器每次补给都会出现 · 升满 5 级后进化', W / 2, H * 0.12 + 36, 15, 'rgba(160,220,255,0.9)', 'center', 500, 6, 2);
    const cw = 236, ch = 318, gap = 26, n = g.offer.length;
    const x0 = W / 2 - (n * cw + (n - 1) * gap) / 2, y0 = H / 2 - ch / 2 + 22 + (1 - e) * 60;
    this.cards = [];
    g.offer.forEach((o, i) => {
      const d0 = DEFS[o.id], d = o.evo ? { ...d0, name: d0.evo.name, glyph: d0.evo.glyph, desc: d0.evo.desc, stat: () => d0.evo.stat, col: [1, 0.78, 0.35] } : d0, x = x0 + i * (cw + gap), y = y0;
      const col = this.rgb(d.col), colA = (a) => this.rgb(d.col, a);
      const hover = !this.touch && input.mx >= x * sp && input.mx <= (x + cw) * sp && input.my >= y * sp && input.my <= (y + ch) * sp;
      this.cards.push({ x: x * sp, y: y * sp, w: cw * sp, h: ch * sp });
      const lift = hover ? -8 : 0;
      ctx.save(); ctx.translate(0, lift);
      const gr = ctx.createLinearGradient(x, y, x, y + ch);
      gr.addColorStop(0, 'rgba(22,14,50,0.96)'); gr.addColorStop(1, 'rgba(8,6,26,0.96)');
      ctx.fillStyle = gr; this.rrect(x, y, cw, ch, 14); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = hover ? 3 : 2; ctx.shadowColor = col; ctx.shadowBlur = hover ? 26 : 12;
      this.rrect(x, y, cw, ch, 14); ctx.stroke(); ctx.shadowBlur = 0;
      // glyph medallion
      const cx = x + cw / 2, cy = y + 96;
      const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 60);
      rg.addColorStop(0, colA(0.5)); rg.addColorStop(1, colA(0));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, 60, 0, 6.283); ctx.fill();
      ctx.strokeStyle = colA(0.8); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, 6.283); ctx.stroke();
      this.glowText(d.glyph, cx, cy + 2, 46, col, 'center', 900, 16);
      // tag
      ctx.globalAlpha = e;
      this.glowText(o.evo ? 'EVOLVE · 进化 ← ' + d0.name : o.lv === 0 ? 'NEW · 新武器' : `LV ${o.lv} → ${o.lv + 1}`, x + 16, y + 22, 13, o.evo ? '#ffd27a' : o.lv === 0 ? '#7af0ff' : '#ffb347', 'left', 800, 6, 1);
      if (o.main && !o.evo) this.glowText('主修', x + cw - (this.touch ? 14 : 38), y + 22, 13, '#ffd27a', 'right', 800, 6, 2);
      // the road to the evolution: one bar per level, the gem at the end is the evolved form
      if (d0.evo && !o.evo) {
        const px = x + 18, py = y + 42;
        for (let k = 0; k < d0.max; k++) {
          ctx.globalAlpha = e * (k < o.lv ? 1 : k === o.lv ? 0.65 + 0.35 * Math.sin(g.pickT * 7) : 0.22);
          ctx.fillStyle = col; ctx.fillRect(px + k * 15, py - 2, 11, 4);
        }
        ctx.globalAlpha = e;
        this.glowText('◆ ' + d0.evo.name, px + d0.max * 15 + 5, py + 0.5, 12.5, '#ffd27a', 'left', 700, 6, 1);
      }
      this.glowText(d.name, cx, y + 170, 22, '#fff', 'center', 800, 10, 2);
      ctx.font = `500 14px ${FONT}`;
      const lines = this.wrap(d.desc, cw - 40);
      ctx.fillStyle = 'rgba(205,220,255,0.92)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      lines.slice(0, 4).forEach((ln, k) => ctx.fillText(ln, cx, y + 202 + k * 20));
      ctx.font = `600 13px ${FONT}`;
      const stat = d.stat(o.lv + 1);
      ctx.fillStyle = '#ffb347';
      const sl = []; // lines break between the figures, never inside one
      for (const seg of stat.split(' · ')) {
        const j = sl.length - 1, joined = j >= 0 ? sl[j] + ' · ' + seg : '';
        if (joined && ctx.measureText(joined).width <= cw - 28) sl[j] = joined; else sl.push(seg);
      }
      sl.slice(0, 2).forEach((ln, k) => ctx.fillText(ln, cx, y + ch - 44 + k * 17));
      if (!this.touch) { ctx.fillStyle = 'rgba(150,170,210,0.7)'; ctx.textAlign = 'right'; ctx.font = `600 12px ${FONT}`; ctx.fillText(`[${i + 1}]`, x + cw - 12, y + 22); }
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    ctx.setTransform(this.dpr * this.s, 0, 0, this.dpr * this.s, 0, 0);
  }

  /** touch controls are drawn in raw css pixels */
  drawTouch(g, input, title) {
    if (!input.touch.enabled || title || g.state === 'pick' || g.state === 'paused') return;
    const ctx = this.ctx, T = input.touch, R = input.stickR;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // stick
    const st = T.stick, act = st.id >= 0;
    const bx = act ? st.bx : input.stickHome.x, by = act ? st.by : input.stickHome.y;
    ctx.lineWidth = 2;
    ctx.strokeStyle = act ? 'rgba(120,235,255,0.85)' : 'rgba(120,235,255,0.35)';
    ctx.fillStyle = act ? 'rgba(20,40,80,0.35)' : 'rgba(20,40,80,0.18)';
    ctx.beginPath(); ctx.arc(bx, by, R, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(160,235,255,0.5)';
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(bx + sgn * (R * 0.62), by); ctx.lineTo(bx + sgn * (R * 0.42), by - 9); ctx.lineTo(bx + sgn * (R * 0.42), by + 9); ctx.closePath(); ctx.fill(); }
    const tx = act ? st.x : bx, ty = act ? st.y : by;
    ctx.fillStyle = act ? 'rgba(160,240,255,0.7)' : 'rgba(160,240,255,0.28)';
    ctx.shadowColor = '#19f0ff'; ctx.shadowBlur = act ? 14 : 0;
    ctx.beginPath(); ctx.arc(tx, ty, R * 0.38, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
    // aim finger
    if (T.aim.active) {
      const ap = g.camera.worldToScreen(g.tank.aimX, g.tank.aimY);
      ctx.strokeStyle = 'rgba(255,200,120,0.6)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(T.aim.x, T.aim.y); ctx.lineTo(ap.x, ap.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,200,120,0.35)'; ctx.beginPath(); ctx.arc(T.aim.x, T.aim.y, 22, 0, 6.283); ctx.fill();
    }
    // buttons
    const B = input.btns, c = g.combo;
    const circle = (b, active, col) => {
      ctx.fillStyle = active ? 'rgba(40,70,120,0.55)' : 'rgba(14,20,50,0.42)';
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.shadowColor = col; ctx.shadowBlur = active ? 16 : 6;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
    };
    circle(B.jump, T.btn.jump >= 0, '#7af0ff');
    ctx.strokeStyle = '#d8faff'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(B.jump.x - B.jump.r * 0.38, B.jump.y + B.jump.r * 0.16); ctx.lineTo(B.jump.x, B.jump.y - B.jump.r * 0.28); ctx.lineTo(B.jump.x + B.jump.r * 0.38, B.jump.y + B.jump.r * 0.16); ctx.stroke();
    const od = c.odT > 0, ready = c.meter >= 100;
    circle(B.od, T.btn.od >= 0, ready || od ? '#ff2fb4' : 'rgba(255,47,180,0.5)');
    const k = od ? c.odT / 6 : c.meter / 100;
    ctx.strokeStyle = od ? '#7af0ff' : '#ff7ad0'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(B.od.x, B.od.y, B.od.r + 6, -Math.PI / 2, -Math.PI / 2 + k * 6.283); ctx.stroke();
    ctx.fillStyle = ready || od ? '#fff' : 'rgba(255,200,240,0.6)';
    ctx.shadowColor = '#ff2fb4'; ctx.shadowBlur = ready ? 14 + 8 * Math.sin(g.time * 9) : 0;
    const bo = B.od, u = bo.r * 0.5;
    ctx.beginPath(); ctx.moveTo(bo.x + u * 0.15, bo.y - u); ctx.lineTo(bo.x - u * 0.55, bo.y + u * 0.1); ctx.lineTo(bo.x - u * 0.02, bo.y + u * 0.1); ctx.lineTo(bo.x - u * 0.15, bo.y + u); ctx.lineTo(bo.x + u * 0.55, bo.y - u * 0.15); ctx.lineTo(bo.x + u * 0.02, bo.y - u * 0.15); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    // pause
    const bp = B.pause;
    ctx.fillStyle = 'rgba(14,20,50,0.4)'; ctx.strokeStyle = 'rgba(190,210,255,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(220,235,255,0.85)'; ctx.fillRect(bp.x - bp.r * 0.32, bp.y - bp.r * 0.4, bp.r * 0.22, bp.r * 0.8); ctx.fillRect(bp.x + bp.r * 0.1, bp.y - bp.r * 0.4, bp.r * 0.22, bp.r * 0.8);
    // first-time hint
    if (g.state === 'play' && g.time < 14 && g.wave.n === 1) {
      ctx.globalAlpha = Math.min(1, (14 - g.time) / 2) * 0.9;
      ctx.font = `600 14px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#cfe';
      ctx.fillText('左摇杆行驶 · 上推跳跃 · 右侧拖动指定瞄准点 · 武器自动开火', this.cssW / 2, this.cssH * 0.62);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(this.dpr * this.s, 0, 0, this.dpr * this.s, 0, 0);
  }

  drawEnd(g, win) {
    const ctx = this.ctx, W = this.w, H = this.h;
    const a = Math.min(1, g.overT / 1.2 || 1);
    ctx.fillStyle = win ? 'rgba(40,20,20,0.35)' : 'rgba(6,2,14,0.6)';
    ctx.globalAlpha = win ? 1 : Math.min(1, g.overT / 1.5);
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    if (!win && g.overT < 1.4) return;
    const cy = H * 0.3;
    const title = win ? '黎 明' : (g.tank.dead ? '战车损毁' : '灯火尽灭');
    this.glowText(title, W / 2, cy, 64, win ? AM : '#ff5a6a', 'center', 900, 30, 14);
    const lines = [
      ['评分', String(g.score).padStart(7, '0')],
      ['守住的灯火', g.town.litCount + ' / ' + g.town.houses.length],
      ['击落', g.kills + ' 架   (连锁 ' + g.chains + ')'],
      ['抵达波次', g.endless ? Math.max(1, g.wave.n) + '（无尽）' : Math.max(1, g.wave.n) + ' / ' + WAVES],
      ['难度', g.diff.name],
    ];
    lines.forEach((l, i) => {
      this.glowText(l[0], W / 2 - 20, cy + 70 + i * 34, 17, 'rgba(180,200,240,0.9)', 'right', 600, 4, 2);
      this.glowText(l[1], W / 2 + 20, cy + 70 + i * 34, 22, '#fff', 'left', 800, 8, 2);
    });
    this.endRects = null;
    let by = cy + 70 + lines.length * 34 + 16;
    // stardust earned this run
    const aw = g.lastAward;
    if (aw) {
      this.glowText('星屑 +' + aw.total + '   ✦ ' + aw.balance, W / 2, by + 6, 22, '#ffd27a', 'center', 800, 12, 2);
      const det = aw.items.map((it) => it[1] ? it[0] + ' +' + it[1] : it[0]).join('  ·  ');
      this.glowText(det, W / 2, by + 32, 12, 'rgba(255,225,180,0.85)', 'center', 500, 4, 1);
      by += 52;
    }
    if (win) {
      // two buttons: continue into endless mode, or start over
      const bw = 210, bh = 46, gap = 20;
      const btn = (id, label, x, hot) => {
        ctx.fillStyle = hot ? 'rgba(255,179,71,0.25)' : 'rgba(4,2,16,0.6)'; this.rrect(x, by, bw, bh, 23); ctx.fill();
        ctx.strokeStyle = hot ? AM : CY; ctx.lineWidth = 2; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 14; this.rrect(x, by, bw, bh, 23); ctx.stroke(); ctx.shadowBlur = 0;
        this.glowText(label, x + bw / 2, by + bh / 2 + 1, 18, '#fff', 'center', 800, 8, 3);
        this.endRects.push({ id, x: x * this.s, y: by * this.s, w: bw * this.s, h: bh * this.s });
      };
      this.endRects = [];
      btn('endless', this.touch ? '继续：无尽模式' : '继续：无尽模式 [E]', W / 2 - bw * 1.5 - gap, true);
      btn('again', this.touch ? '再来一局' : '再来一局 [Enter]', W / 2 - bw / 2, false);
      btn('hangar', this.touch ? '机库' : '机库 [H]', W / 2 + bw / 2 + gap, false);
    } else {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(performance.now() / 300);
      this.glowText((this.touch ? '轻触屏幕再来一局' : '点击或按 Enter 再来一局'), W / 2, by + 14, 18, CY, 'center', 700, 10, 4);
      ctx.globalAlpha = 1;
      const bw = 180, bh = 40, x = W / 2 - bw / 2, y = by + 40;
      ctx.fillStyle = 'rgba(40,24,8,0.55)'; this.rrect(x, y, bw, bh, 20); ctx.fill();
      ctx.strokeStyle = AM; ctx.lineWidth = 1.6; this.rrect(x, y, bw, bh, 20); ctx.stroke();
      this.glowText(this.touch ? '去机库' : '去机库 [H]', W / 2, y + bh / 2 + 1, 15, '#ffe2b0', 'center', 700, 6, 2);
      this.endRects = [{ id: 'hangar', x: x * this.s, y: y * this.s, w: bw * this.s, h: bh * this.s }];
    }
  }

  /** desktop: the chassis skill next to the overdrive meter, with its cooldown */
  drawSkillBadge(g, x, y) {
    const t = g.tank, s = t.sk;
    if (!s || t.dead || g.state !== 'play') return;
    const ctx = this.ctx, def = SKILLS[s.id], ready = s.cd <= 0 && s.t <= 0 && !s.shell, r = 20;
    ctx.fillStyle = 'rgba(8,10,30,0.72)'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    ctx.strokeStyle = ready ? def.col : 'rgba(180,190,220,0.35)'; ctx.lineWidth = 2; ctx.shadowColor = def.col; ctx.shadowBlur = ready ? 12 + 5 * Math.sin(g.time * 7) : 0;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke(); ctx.shadowBlur = 0;
    if (!ready) { ctx.strokeStyle = def.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 4, -Math.PI / 2, -Math.PI / 2 + (1 - s.cd / s.max) * 6.283); ctx.stroke(); }
    this.glowText(def.glyph, x, y + 1, 19, ready ? '#fff' : 'rgba(220,220,235,0.5)', 'center', 900, ready ? 10 : 0);
    this.glowText(def.name + (this.touch ? ' · 自动' : ' [R]'), x, y - r - 10, 11, ready ? def.col : 'rgba(200,205,225,0.6)', 'center', 700, 4, 1);
  }

  /** the hangar: chassis / opening weapon / paint, previewed on the live tank in the middle */
  drawHangar(g) {
    const ctx = this.ctx, W = this.w, H = this.h, h = g.hangar, m = g.meta;
    if (!h) return;
    const R = [], push = (kind, id, x, y, w, hh) => R.push({ kind, id, x: x * this.s, y: y * this.s, w: w * this.s, h: hh * this.s });
    // side vignettes so the panels read over the scene
    const lg = ctx.createLinearGradient(0, 0, W, 0);
    lg.addColorStop(0, 'rgba(4,2,16,0.78)'); lg.addColorStop(0.33, 'rgba(4,2,16,0.15)'); lg.addColorStop(0.67, 'rgba(4,2,16,0.15)'); lg.addColorStop(1, 'rgba(4,2,16,0.78)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
    this.glowText('HANGAR', 36, 30, 12, 'rgba(255,210,150,0.8)', 'left', 700, 4, 6);
    this.glowText('机 库', 36, 58, 30, '#fff', 'left', 900, 16, 8);
    this.glowText('✦ ' + m.dust, W - 34, 38, 26, '#ffd27a', 'right', 900, 14, 1);
    this.glowText('星屑 · 每局结束时按表现获得', W - 34, 64, 12, 'rgba(255,220,170,0.75)', 'right', 500, 4, 1);

    // tabs
    const tabs = [['tank', '战车'], ['start', '起始武器'], ['skin', '涂装']];
    let tx = 36;
    for (const [id, label] of tabs) {
      const on = h.tab === id, tw = label.length * 16 + 34;
      ctx.fillStyle = on ? 'rgba(255,179,71,0.22)' : 'rgba(4,2,16,0.55)'; this.rrect(tx, 88, tw, 34, 17); ctx.fill();
      ctx.strokeStyle = on ? AM : 'rgba(170,180,220,0.45)'; ctx.lineWidth = on ? 2 : 1; ctx.shadowColor = AM; ctx.shadowBlur = on ? 10 : 0;
      this.rrect(tx, 88, tw, 34, 17); ctx.stroke(); ctx.shadowBlur = 0;
      this.glowText(label, tx + tw / 2, 106, 15, on ? '#fff' : 'rgba(200,210,235,0.85)', 'center', 700, on ? 6 : 0, 3);
      push('tab', id, tx, 88, tw, 34);
      tx += tw + 10;
    }

    // list
    const list = g.hangarList(h.tab), LW = Math.min(360, W * 0.29), lx = 36, ly = 140;
    const status = (kind, id) => {
      const own = m.owns(kind, id), on = kind === 'start' ? m.sel.start === id : m.sel[kind] === id;
      if (on) return ['已装备', CY];
      if (own) return ['已拥有', 'rgba(200,215,240,0.85)'];
      const c = m.cost(kind, id);
      return ['✦ ' + c, m.dust >= c ? '#ffd27a' : 'rgba(255,140,150,0.85)'];
    };
    const card = (i, x, y, w, hh, draw) => {
      const focus = i === h.idx;
      ctx.fillStyle = focus ? 'rgba(40,26,70,0.9)' : 'rgba(10,8,30,0.72)'; this.rrect(x, y, w, hh, 10); ctx.fill();
      ctx.strokeStyle = focus ? AM : 'rgba(150,160,210,0.35)'; ctx.lineWidth = focus ? 2 : 1; ctx.shadowColor = AM; ctx.shadowBlur = focus ? 12 : 0;
      this.rrect(x, y, w, hh, 10); ctx.stroke(); ctx.shadowBlur = 0;
      draw(x, y, w, hh, focus);
      push('item', i, x, y, w, hh);
    };
    if (h.tab === 'tank') {
      list.forEach((id, i) => card(i, lx, ly + i * 84, LW, 74, (x, y, w, hh) => {
        const d = TANKS[id], sk = SKILLS[d.skill], st = status('tank', id);
        this.glowText(d.name, x + 16, y + 26, 22, '#fff', 'left', 900, 8, 4);
        this.glowText(d.role + ' · ' + d.en, x + 16, y + 52, 12, 'rgba(190,205,235,0.85)', 'left', 600, 2, 2);
        this.glowText(st[0], x + w - 14, y + 24, 14, st[1], 'right', 800, 6, 1);
        this.glowText('技能 · ' + sk.name, x + w - 14, y + 52, 12, sk.col, 'right', 700, 4, 2);
      }));
    } else if (h.tab === 'skin') {
      list.forEach((id, i) => card(i, lx, ly + i * 62, LW, 54, (x, y, w, hh) => {
        const d = SKINS[id], st = status('skin', id);
        const cols = [d.hull[1], d.hull[2], d.a1, d.a2];
        cols.forEach((c, k) => { ctx.fillStyle = '#' + c.toString(16).padStart(6, '0'); ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = k >= 2 ? 8 : 0; ctx.beginPath(); ctx.arc(x + 22 + k * 17, y + hh / 2, 7, 0, 6.283); ctx.fill(); });
        ctx.shadowBlur = 0;
        this.glowText(d.name, x + 98, y + hh / 2 + 1, 18, '#fff', 'left', 800, 6, 4);
        this.glowText(st[0], x + w - 14, y + hh / 2 + 1, 14, st[1], 'right', 800, 6, 1);
      }));
    } else {
      const cw = (LW - 10) / 2;
      list.forEach((id, i) => card(i, lx + (i % 2) * (cw + 10), ly + Math.floor(i / 2) * 60, cw, 52, (x, y, w, hh) => {
        const d = DEFS[id], st = status('start', id), col = this.rgb(d.col);
        this.glowText(d.glyph, x + 22, y + hh / 2 + 1, 20, col, 'center', 900, 8);
        this.glowText(d.name, x + 42, y + 18, 13, '#fff', 'left', 700, 4, 1);
        this.glowText(st[0], x + 42, y + 37, 12, st[1], 'left', 700, 4, 1);
      }));
    }

    // detail panel
    const PW = Math.min(390, W * 0.3), px = W - PW - 34, py = 140, id = list[h.idx];
    ctx.fillStyle = 'rgba(10,8,30,0.8)'; this.rrect(px, py, PW, H - py - 110, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,110,0.4)'; ctx.lineWidth = 1; this.rrect(px, py, PW, H - py - 110, 14); ctx.stroke();
    let yy = py + 34;
    const para = (text, size, col) => { ctx.font = `500 ${size}px ${FONT}`; for (const ln of this.wrap(text, PW - 40)) { this.glowText(ln, px + 20, yy, size, col, 'left', 500, 2, 1); yy += size + 7; } };
    const kind = h.tab;
    if (kind === 'tank') {
      const d = TANKS[id], sk = SKILLS[d.skill];
      this.glowText(d.name, px + 20, yy, 28, '#fff', 'left', 900, 12, 6);
      this.glowText(d.role, px + PW - 20, yy + 2, 14, AM, 'right', 700, 6, 2); yy += 34;
      para(d.desc, 13, 'rgba(215,222,245,0.9)'); yy += 4;
      for (const [k, v] of Object.entries(d.bars)) {
        this.glowText(k, px + 20, yy, 12, 'rgba(190,205,235,0.85)', 'left', 600, 2, 2);
        for (let j = 0; j < 5; j++) { ctx.fillStyle = j < v ? CY : 'rgba(120,140,180,0.25)'; ctx.shadowColor = CY; ctx.shadowBlur = j < v ? 6 : 0; ctx.fillRect(px + 70 + j * 30, yy - 5, 26, 9); }
        ctx.shadowBlur = 0; yy += 21;
      }
      yy += 6;
      this.glowText('技能 · ' + sk.name, px + 20, yy, 17, sk.col, 'left', 800, 8, 3);
      this.glowText('冷却 ' + sk.cd + 's', px + PW - 20, yy, 12, 'rgba(200,210,235,0.8)', 'right', 600, 2, 1); yy += 24;
      para(sk.desc, 12, 'rgba(230,225,215,0.9)');
    } else if (kind === 'skin') {
      const d = SKINS[id];
      this.glowText(d.name, px + 20, yy, 28, '#fff', 'left', 900, 12, 6); yy += 36;
      para('涂装只改变外观：车体三色与两道霓虹饰条。所有战车通用。', 13, 'rgba(215,222,245,0.9)');
      para('当前预览：' + TANKS[g.tank.type].name, 12, 'rgba(255,210,150,0.85)');
    } else {
      const d = DEFS[id];
      this.glowText(d.name, px + 20, yy, 26, this.rgb(d.col), 'left', 900, 12, 4); yy += 34;
      para(d.desc, 13, 'rgba(215,222,245,0.9)');
      para('Lv1：' + d.stat(1), 12, 'rgba(255,210,150,0.85)'); yy += 4;
      para('装备后，每局开局免费获得 Lv1 的这把武器，再进行开局三选一。同一时间只能装备一把；再点一次可卸下。', 12, 'rgba(190,205,235,0.8)');
    }
    // action buttons
    const own = m.owns(kind, id), on = kind === 'start' ? m.sel.start === id : m.sel[kind] === id, cost = m.cost(kind, id);
    const label = !own ? '解锁  ✦ ' + cost : on ? (kind === 'start' ? '卸下' : '已装备') : '装备';
    const bY = H - 110 - 62, bW = kind === 'tank' ? (PW - 52) / 2 : PW - 40;
    const btn = (x, w, text, col, act, enabled = true) => {
      ctx.fillStyle = enabled ? 'rgba(60,36,10,0.75)' : 'rgba(20,20,40,0.6)'; this.rrect(x, bY, w, 44, 22); ctx.fill();
      ctx.strokeStyle = enabled ? col : 'rgba(150,150,180,0.4)'; ctx.lineWidth = 2; ctx.shadowColor = col; ctx.shadowBlur = enabled ? 12 : 0; this.rrect(x, bY, w, 44, 22); ctx.stroke(); ctx.shadowBlur = 0;
      this.glowText(text, x + w / 2, bY + 23, 15, enabled ? '#fff' : 'rgba(200,200,220,0.6)', 'center', 800, 6, 2);
      push(act, id, x, bY, w, 44);
    };
    btn(px + 20, bW, label + (this.touch ? '' : ' [Enter]'), !own && m.dust < cost ? '#ff7a8a' : AM, 'act', !(on && kind !== 'start'));
    if (kind === 'tank') btn(px + 32 + bW, bW, '演示技能' + (this.touch ? '' : ' [R]'), SKILLS[TANKS[id].skill].col, 'demo');
    // back + message + key hints
    ctx.fillStyle = 'rgba(4,2,16,0.6)'; this.rrect(36, H - 70, 130, 40, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(170,190,230,0.6)'; ctx.lineWidth = 1.5; this.rrect(36, H - 70, 130, 40, 20); ctx.stroke();
    this.glowText(this.touch ? '返回' : '返回 [Esc]', 101, H - 49, 15, '#fff', 'center', 700, 4, 2);
    push('back', null, 36, H - 70, 130, 40);
    if (h.msgT > 0) {
      ctx.globalAlpha = Math.min(1, h.msgT / 0.4);
      this.glowText(h.msg, W / 2, H * 0.2, 22, h.msgCol, 'center', 800, 14, 3);
      ctx.globalAlpha = 1;
    }
    if (!this.touch) this.glowText('← → 切换分类 · ↑ ↓ 选择 · Enter 解锁/装备 · R 演示技能 · Esc 返回', W / 2, H - 22, 12, 'rgba(190,205,235,0.75)', 'center', 500, 2, 1);
    this.hRects = R;
  }
}
