import { RNG } from '../core/rng.js';
import { clamp, damp, smoothstep } from '../core/math.js';
import { Terrain } from './terrain.js';
import { Tank } from './tank.js';
import { Fx } from './fx.js';
import { Town, Props } from './town.js';
import { computeSky } from './sky.js';
import { spawnEnemy, updateEnemies, updateEnemyShots, drawEnemies } from './enemies.js';
import { splash } from './combat.js';
import { updateShells, updateClouds, updateTracers, updateMissiles, drawShots } from './weapons.js';
import { Arsenal, DEFS } from './arsenal.js';
import { Gunner } from './gunner.js';
import { Night } from './night.js';
import { Airship } from './boss.js';
import { Weather } from './weather.js';
import { drawSkill, skillLights, skillReady, useSkill } from './skills.js';
import { Meta } from '../meta.js';
import { TANKS, SKINS, TANK_ORDER, SKIN_ORDER, START_ORDER } from '../data/tanks.js';
import { PT } from '../gfx/particles.js';
import { C } from '../data/palette.js';
import { SH } from '../gfx/shapes.js';

import { WORLD_W, TOWN_X, WAVES } from '../data/consts.js';
export { WORLD_W, TOWN_X, WAVES };
const TR = [0, 0, 1, 1, 1, 2, 1, 2];
const ET = [0, 1, 1, 2, 2, 2, 1, 3]; // enemy tanks per wave
const B = [2, 3, 3, 4, 5, 5, 6, 7], S = [3, 4, 5, 6, 7, 8, 9, 10], D = [0, 1, 2, 3, 3, 4, 5, 6];
const NAMES = ['黄昏', '暮色', '入夜', '深夜', '午夜', '夜半', '拂晓前', '黎明'];
export const DIFF = {
  easy: { name: '简单', hp: 0.75, dmg: 0.6, count: 0.75 },
  normal: { name: '普通', hp: 1, dmg: 1, count: 1 },
  hard: { name: '困难', hp: 1.3, dmg: 1.35, count: 1.25 },
};
// one line of narration at the start of every wave
const NARR = [
  '最后一班列车开走了。镇上还有九盏灯，而你是这里唯一的炮。',
  '侦察机记下了每一扇亮着的窗。今夜不会太平。',
  '收音机里只剩沙沙声——不是信号，是沙暴。援军说会在黎明前赶到。',
  '灯火管制失败了：孩子们不肯吹灭窗台上的蜡烛。打开探照灯吧。',
  '下雨了。他们换上了不开灯的轰炸机——让曳光弹替你照路。',
  '雷声里混着运输机的轰鸣。闪电亮起的那一瞬，整片天空都是你的。',
  '云层后面，有一道比整座小镇还长的影子。',
  '东边开始泛白了。再撑一会儿，就一会儿。',
];
const NARR_ENDLESS = ['黎明之后，又是黄昏。灯还亮着，炮也还在。', '他们没有停下。你也没有。', '星星换了位置，敌人没有换。', '这一夜比上一夜更长。'];

export class Game {
  constructor(renderer, audio, settings, input) {
    this.r = renderer; this.audio = audio; this.set = settings; this.input = input;
    this.fx = new Fx(renderer.particles, settings);
    this.camera = {
      x: 0, y: 0, halfW: 533, halfH: 300, cssW: 1280, cssH: 720,
      screenToWorld(px, py) {
        const nx = px / this.cssW * 2 - 1, ny = -(py / this.cssH * 2 - 1);
        return { x: this.x + nx * this.halfW, y: this.y + ny * this.halfH };
      },
      worldToScreen(wx, wy) {
        return { x: ((wx - this.x) / this.halfW * 0.5 + 0.5) * this.cssW, y: (1 - ((wy - this.y) / this.halfH * 0.5 + 0.5)) * this.cssH };
      },
    };
    this.lp = new Float32Array(64); this.lc = new Float32Array(64); this.shocks = new Float32Array(64); this.attr = new Float32Array(16); this.attrCount = 0;
    this.state = 'title';
    this.skyPhase = 0.04;
    this.fxDt = 0;
    this.bot = null;
    this.gunner = new Gunner();
    this.autoOn = false;
    this.offer = null; this.pickT = 0;
    this.meta = new Meta();
    this.tankOverride = null; this.skinOverride = null; // test / URL overrides
    this.startDemo();
  }

  reset(seed) {
    this.seed = seed;
    this.rng = new RNG(seed);
    this.terrain = new Terrain(WORLD_W, TOWN_X);
    this.r.initTerrain(this.terrain);
    this.town = new Town(this.terrain, TOWN_X, this.rng);
    this.props = new Props(this.terrain, TOWN_X, this.rng);
    this.enemies = []; this.shells = []; this.tracers = []; this.ebullets = []; this.bombs = []; this.missiles = []; this.clouds = []; this.wrecks = [];
    this.tip = null; this.tipsSeen = {};
    this.combo = { n: 0, t: 0, meter: 0, odT: 0, kills: [], lastSlow: -10, odBlend: 0 };
    this.wind = { v: 0, target: 0, t: 4 };
    this.score = 0; this.kills = 0; this.chains = 0; this.escaped = 0; this.lightsLost = 0;
    this.time = 0; this.uid = 0; this.overT = 0;
    this.fx.lights.length = 0; this.fx.glows.length = 0; this.fx.rings.length = 0; this.fx.shocks.length = 0; this.fx.texts.length = 0;
    this.fx.trauma = 0; this.fx.hitstop = 0; this.fx.slowT = 0; this.fx.slowScale = 1; this.fx.slowCur = 1;
    this.arms = new Arsenal(this);
    this.night = new Night();
    this.weather = new Weather();
    this.tankType = this.tankOverride || this.meta.sel.tank; this.tankSkin = this.skinOverride || this.meta.sel.skin;
    this.tank = new Tank(this);
    this.bossKills = 0; this.metaBase = null; this.lastAward = null; this.awardState = 'none'; this.startWeapon = null;
    this.camera.x = this.tank.x; this.camera.y = this.tank.y + 120;
    this.wave = { n: 0, state: 'idle', t: 0, events: [], idx: 0, prog: 0 };
    this.skyPhase = 0.04;
    this.banner = null; this.narr = null; this.endless = false; this.boss = null;
  }

  startGame(seed, loadout) {
    this.reset(seed || ('run' + Math.floor(Math.random() * 1e6)));
    if (loadout) { for (const [id, lv] of loadout) for (let i = 0; i < lv; i++) this.arms.add(id); this.state = 'play'; this.startWave(1); }
    else {
      // the opening weapon bought in the hangar comes free, before the first pick
      const st = this.meta.sel.start;
      if (st && DEFS[st]) { this.arms.add(st); this.startWeapon = st; }
      this.state = 'pick'; this.pickStart = true; this.openPick();
    }
  }

  /** attract mode: a random showy loadout fights the first waves behind the title */
  startDemo() {
    this.reset('demo' + Math.floor(Math.random() * 999));
    const ids = ['tesla', 'rail', 'gravity', 'prism', 'firework', 'drones', 'pulse', 'ion', 'barrage', 'missiles'].sort(() => Math.random() - 0.5).slice(0, 4);
    for (const id of ids) { this.arms.add(id); this.arms.add(id); }
    this.state = 'title';
    this.startWave(1);
  }

  // ---- weapon picks --------------------------------------------------------------------------
  openPick() {
    let offer = this.arms.offer(this.rng, 3);
    if (this.pickStart) offer = offer.filter((o) => !DEFS[o.id].passive);
    while (this.pickStart && offer.length < 3) { const extra = this.arms.offer(this.rng, 6).find((o) => !DEFS[o.id].passive && !offer.some((x) => x.id === o.id)); if (!extra) break; offer.push(extra); }
    if (!offer.length) { this.pickStart = false; this.state = 'play'; return; }
    this.offer = offer; this.pickT = 0; this.state = 'pick';
    this.sfx('cardOpen', this.camera.x, {});
  }
  choose(i) {
    if (this.state !== 'pick' || !this.offer || !this.offer[i]) return;
    const o = this.offer[i], id = o.id, d = DEFS[id];
    let s;
    if (o.evo) { s = this.arms.evolve(id); this.fx.text(this.tank.x, this.tank.y + 170, '进化 · ' + d.evo.name, '#ffd27a', 34, 2.2); this.fx.shock(this.tank.x, this.tank.y + 60, 500, 0.05, 0.8); }
    else { s = this.arms.add(id); this.fx.text(this.tank.x, this.tank.y + 170, (s.lv === 1 ? '获得 ' : '升级 ') + d.name + ' Lv' + s.lv, '#fff', 28, 1.8); }
    this.fx.ring(this.tank.x, this.tank.y + 50, 10, 200, 5, 0.6, d.col, 3);
    this.fx.light(this.tank.x, this.tank.y + 60, 80, 400, d.col, 5, 0.5);
    this.sfx('cardPick', this.tank.x, {});
    this.offer = null; this.state = 'play';
    if (this.pickStart) { this.pickStart = false; this.startWave(1); } else this.wave.t = Math.max(this.wave.t, 1.5);
  }

  // ---- hooks used by entities --------------------------------------------------------------
  pan(x) { return clamp((x - this.camera.x) / this.camera.halfW, -1, 1); }
  sfx(name, x, a) { this.audio.play(name, this.pan(x), a || {}); }
  onTankDead() {
    this.overT = 0;
  }
  startOverdrive() {
    const c = this.combo, fx = this.fx, t = this.tank;
    c.odT = 6; c.meter = 0;
    fx.shock(t.x, t.y + 50, 520, 0.05, 0.8);
    fx.ring(t.x, t.y + 50, 20, 420, 6, 0.7, [0.3, 0.9, 1], 4);
    fx.pulse(0.2, 0.01, 0.12);
    fx.slow(0.45, 0.35);
    fx.addTrauma(0.4);
    fx.text(t.x, t.y + 170, 'OVERDRIVE', '#7af0ff', 40, 1.6);
    this.sfx('overdrive', t.x, {});
  }

  // ---- waves -----------------------------------------------------------------------------------
  get diff() { return DIFF[this.set.diff] || DIFF.normal; }
  startWave(n) {
    const W = this.wave;
    W.n = n; W.state = 'banner'; W.t = 0; W.idx = 0; W.prog = 0;
    const span = 15 + Math.min(n, 12) * 2.6;
    const ev = [];
    const bossWave = n === 7 || (n > WAVES && (n - WAVES) % 4 === 3);
    const r = this.rng, c = this.diff.count * (bossWave ? 0.5 : 1), x = Math.max(0, n - WAVES);
    const nb = Math.round((n <= WAVES ? B[n - 1] : 7 + x * 0.7) * c);
    const ns = Math.round((n <= WAVES ? S[n - 1] : 10 + x) * c);
    const nd = Math.round((n <= WAVES ? D[n - 1] : 6 + x * 0.6) * c);
    for (let i = 0; i < nb; i++) ev.push({ t: 1.5 + i * (span / nb) + r.range(0, 2), kind: 'bomber', side: r.sign() });
    for (let i = 0; i < ns; i++) ev.push({ t: 3 + i * (span / ns) + r.range(0, 2), kind: 'scout', side: r.sign() });
    const nt = Math.round((n <= WAVES ? TR[n - 1] : 2 + x * 0.3) * c);
    for (let i = 0; i < nt; i++) ev.push({ t: 5 + i * (span / Math.max(1, nt)) + r.range(0, 3), kind: 'transport', side: r.sign() });
    for (let i = 0; i < nd; i++) ev.push({ t: 7 + i * (span / Math.max(1, nd)) + r.range(0, 2), kind: 'diver', side: r.sign() });
    const ne = Math.round((n <= WAVES ? ET[n - 1] : 2 + x * 0.4) * c);
    for (let i = 0; i < ne; i++) ev.push({ t: 6 + i * (span / Math.max(1, ne)) + r.range(0, 3), kind: 'etank', side: r.sign() });
    ev.sort((a, b) => a.t - b.t);
    W.events = ev;
    const name = n <= WAVES ? NAMES[n - 1] : '无尽 · 第 ' + (n - WAVES) + ' 夜';
    this.banner = { text: '第 ' + n + ' 波', sub: name + (n === 4 ? ' · 夜幕降临，探照灯开启' : ''), t: 0, life: n === 4 ? 4 : 3 };
    if (bossWave) { this.bossPending = true; this.banner.sub = '警报：夜鲸号 空中堡垒接近'; this.banner.life = 4; }
    this.narr = { text: n <= WAVES ? NARR[n - 1] : NARR_ENDLESS[(n - WAVES - 1) % NARR_ENDLESS.length], t: 0 };
    const wk = this.state === 'title' && !this.bot?.active ? 'clear' : Weather.forWave(n, this.rng, bossWave);
    this.weather.set(wk, this.time);
    if (wk !== 'clear') this.banner.sub += ' · ' + this.weather.info.name;
  }

  /** test helpers: a radial hit at a point; an enemy tank dropped under canopies */
  splashAt(x, y, R, dmg) { return splash(this, x, y, R, dmg, {}); }
  spawnDrop(side) { return spawnEnemy(this, 'etank', side, { drop: true }); }

  /** test helper: spawn an aircraft at an exact position */
  spawnDirect(kind, x, y, dir) {
    if (kind === 'etank') { const e = spawnEnemy(this, 'etank', dir > 0 ? -1 : 1, { x }); e.dir = dir; return e; }
    const e = spawnEnemy(this, kind, dir > 0 ? -1 : 1, { x, y, dir });
    e.x = x; e.y = y; e.y0 = y; e.dir = dir; e.vx = dir * e.speed; if (e.tgtY !== undefined) e.tgtY = y;
    return e;
  }

  _spawnEvent(ev) {
    const T = this.terrain;
    if (ev.kind === 'bomber') {
      // spawn just outside the current view so the fight comes to the player
      const x = clamp(this.camera.x + ev.side * (this.camera.halfW + 140), 60, T.W - 60);
      spawnEnemy(this, 'bomber', ev.side, { x, dir: -ev.side, hpMul: (1 + (this.wave.n - 1) * 0.06) * this.hpK() });
    } else if (ev.kind === 'scout') spawnEnemy(this, 'scout', ev.side, { hpMul: (1 + (this.wave.n - 1) * 0.04) * this.hpK() });
    else if (ev.kind === 'transport') spawnEnemy(this, 'transport', ev.side, { hpMul: this.hpK() });
    else if (ev.kind === 'etank') {
      // from the storm wave on, half of them come down under canopies
      const e = spawnEnemy(this, 'etank', ev.side, { hpMul: (1 + (this.wave.n - 1) * 0.06) * this.hpK(), drop: this.wave.n >= 6 && this.rng.range(0, 1) < 0.5 });
      this.showTip('etank', '新敌人 · 铁蝎坦克', [e.mode === 'drop' ? '从天而降，落地后对你抛射炮击' : '在地面与你保持距离，抛射炮击', '红色激光锁定你 · 地上红圈是炮弹落点，快躲开', '从上方空爆打顶甲伤害 ×1.5 · 跳到它头上能踩扁 · 烟云和机枪能拦截炮弹']);
    }
    else spawnEnemy(this, 'diver', ev.side, { hpMul: this.hpK() });
    this.sfx('incoming', this.camera.x + ev.side * this.camera.halfW, {});
  }

  /** a one-off rules card for something new, shown once per run */
  showTip(id, title, lines) {
    if (this.tipsSeen[id] || this.state !== 'play') return;
    this.tipsSeen[id] = true;
    this.tip = { title, lines, t: 0, life: 7.5 };
  }

  hpK() { return this.diff.hp * (1 + 0.12 * Math.max(0, this.wave.n - WAVES)); }
  startEndless() {
    if (this.state !== 'win') return;
    this.endless = true; this.state = 'play'; this.banner = null;
    this.startWave(WAVES + 1);
  }
  _updateWave(dt) {
    const W = this.wave;
    if (W.state === 'idle') return;
    W.t += dt;
    if (W.state === 'banner') { if (W.t > 2.8) { W.state = 'spawn'; W.t = 0; if (this.bossPending) { this.bossPending = false; this.boss = new Airship(this, this.rng.sign()); } } }
    else if (W.state === 'spawn' || W.state === 'clear') {
      while (W.idx < W.events.length && W.events[W.idx].t <= W.t) { this._spawnEvent(W.events[W.idx]); W.idx++; }
      W.prog = W.idx / W.events.length;
      if (W.idx >= W.events.length && W.state === 'spawn') W.state = 'clear';
      if (W.state === 'clear' && this.enemies.length === 0 && this.bombs.length === 0 && !this.boss) { W.state = 'rest'; W.t = 0; this._waveCleared(); }
    } else if (W.state === 'rest') {
      if (W.t > 4) {
        if (W.n >= WAVES && !this.endless) this._win();
        else this.startWave(W.n + 1);
      }
    }
  }
  _waveCleared() {
    const t = this.tank, W = this.wave;
    t.hp = Math.min(t.hpMax, t.hp + 30);
    this.banner = { text: '第 ' + W.n + ' 波 · 肃清', sub: '灯火 ' + this.town.litCount + ' / ' + this.town.houses.length, t: 0, life: 3.4 };
    this.score += this.town.litCount * 100;
    // forgiveness: one dark house is rebuilt and relit after every cleared wave
    const dead = this.town.houses.find((h) => !h.alive);
    if (dead) {
      dead.alive = true; dead.hp = dead.maxHp; dead.rubble = null; dead.smolder = 0;
      const gy = this.terrain.heightAt(dead.x);
      this.fx.text(dead.x, gy + dead.h + 60, '灯火重燃', '#ffd27a', 26, 1.8);
      this.fx.ring(dead.x, gy + dead.h * 0.5, 10, 160, 4, 0.6, [1, 0.75, 0.35], 2);
      this.fx.light(dead.x, gy + dead.h * 0.5, 60, 300, [1, 0.7, 0.35], 4, 1.2);
    }
    if (W.n < WAVES || this.endless) {
      if (this.bot) this._botPick(); // attract mode / hands-free runs: choose silently, never leave the title state
      else { this.pickStart = false; this.openPick(); }
    }
  }
  _botPick() {
    const offer = this.arms.offer(this.rng, 3);
    const o = offer.find((x) => x.evo) || offer.find((x) => !DEFS[x.id].passive) || offer[0];
    if (o && o.evo) this.arms.evolve(o.id); else if (o) this.arms.add(o.id);
  }
  /** pay out stardust once per run segment (a win, then again when an endless run ends) */
  _award(win) {
    const key = win ? 'win' : 'over';
    if (this.awardState === key || this.bot) return;
    this.awardState = key;
    this.lastAward = this.meta.award(this, win);
  }
  _win() {
    this.wave.state = 'idle';
    this.state = 'win';
    this._award(true);
    this.banner = { text: '黎明', sub: '你守住了 ' + this.town.litCount + ' 盏灯火', t: 0, life: 99 };
    this.fx.pulse(0.2, 0.004, 0.1);
  }

  // ---- sim step ----------------------------------------------------------------------------------
  step(dt) {
    const fx = this.fx, inp = this.input, cam = this.camera;
    fx.tickReal(dt);
    if (this.state === 'paused') return;
    if (this.state === 'pick') {
      this.pickT += dt;
      if (this.bot && this.pickT > 0.7 && this.offer) this.choose(Math.floor(Math.random() * this.offer.length));
      this.camera.x += 0; return;
    }
    const dtW = dt * fx.slowCur;
    const frozen = fx.hitstop > 0;
    const od = this.combo.odT > 0;
    const dtS = frozen ? 0 : dtW;
    const dtE = frozen ? 0 : dtW * (od ? 0.55 : 1) * (1 - 0.15 * this.weather.sand); // sand in the engines

    if (this.bot) this.bot.update(this, dt);
    // full-auto: cannon + MG are driven by the gunner; a finger / recent mouse move overrides the aim point
    const ctrl = this.bot ? 'bot' : this.set.ctrl;
    this.ctrl = ctrl; this.autoOn = ctrl === 'auto';
    inp.touchFire = !!(inp.touch && inp.touch.enabled && inp.touch.aim.active && ctrl !== 'auto' && ctrl !== 'bot');
    if ((ctrl === 'auto' || ctrl === 'assist') && this.state === 'play') {
      // assist = auto-aim only (you fire); auto = auto-aim + auto-fire. A finger / recent mouse move overrides the aim in auto mode.
      let manual = null;
      const ta = inp.touch && inp.touch.aim;
      if (ctrl === 'auto') {
        if (ta && ta.active) manual = cam.screenToWorld(ta.x, ta.y - ta.off);
        else if (!inp.touch?.enabled && performance.now() - inp.mouseT < 1800) manual = cam.screenToWorld(inp.mx, inp.my);
      }
      this.gunner.update(this, dt, manual);
      inp.auto = ctrl === 'assist' ? { ...this.gunner.out, aimOnly: true } : this.gunner.out;
    } else inp.auto = null;

    // wind
    const wi = this.wind;
    wi.t -= dtW;
    if (wi.t <= 0) { wi.t = 7 + Math.random() * 7; wi.target = (Math.random() * 2 - 1) * (0.35 + 0.65 * Math.min(1, this.wave.n / 6)); }
    wi.v = damp(wi.v, wi.target, 0.5, dtW);

    const playing = this.state === 'play' || this.state === 'title' || this.state === 'win' || this.state === 'over' || this.state === 'hangar';
    if (playing) {
      this.time += dtW;
      const tinp = this.state === 'over' ? NO_INPUT : this.state === 'hangar' ? this._hangarInput() : inp;
      this.weather.update(this, dtW);
      // touch has no skill button (it sat where the aiming thumb drags): the skill casts itself when a fight builds up
      if (this.state === 'play' && inp.touch && inp.touch.enabled && !this.bot && skillReady(this.tank)) {
        const t = this.tank, near = this.enemies.filter((e) => e.state !== 'dying' && Math.abs(e.x - t.x) < 700).length;
        if (near >= 3 || this.boss || (this.bombs.length >= 2 && near >= 1)) useSkill(this);
      }
      this.tank.update(this, dtW, tinp);
      this.night.update(this, dtS);
      if (this.state !== 'over' && this.state !== 'hangar') this.arms.update(dtS);
      updateShells(this, dtS); updateTracers(this, dtS); updateMissiles(this, dtS); updateClouds(this, dtS);
      updateEnemies(this, dtE); updateEnemyShots(this, dtE);
      if (this.boss) { this.boss.update(this, dtE); if (this.boss.state === 'dead') this.boss = null; }
      this.town.update(this, dtS);
      fx.tickWorld(dtS);
      this.fxDt += dtS;
      if (this.state !== 'over' && this.state !== 'hangar') this._updateWave(dtW);
      // combo
      if (this.tip) { this.tip.t += dtW; if (this.tip.t > this.tip.life) this.tip = null; }
      const c = this.combo;
      c.t -= dtW; if (c.t <= 0 && c.n > 0) c.n = 0;
      c.odBlend = damp(c.odBlend, c.odT > 0 ? 1 : 0, 6, dt);
      if (c.odT > 0) {
        c.odT -= dtW;
        if (Math.random() < 0.5) fx.ember(this.tank.x + (Math.random() - 0.5) * 90, this.tank.y + 20 + Math.random() * 60, 0, 120 + Math.random() * 120, 3, 0.6, C.plasma);
        if (c.odT <= 0) { fx.text(this.tank.x, this.tank.y + 150, '过载结束', '#9ad', 22, 1.0); this.sfx('odEnd', this.tank.x, {}); }
      }
      // state transitions
      if (this.state === 'play' || this.state === 'title') {
        if (this.tank.dead) { this.state = this.state === 'title' ? 'title' : 'over'; this.overT = 0; }
        if (this.town.litCount === 0 && this.state === 'play') { this.state = 'over'; this.overT = 0; this.banner = { text: '灯火尽灭', sub: '', t: 0, life: 99 }; }
        if (this.state === 'over') this._award(false);
      }
      if (this.state === 'over') this.overT += dt;
      if (this.state === 'title' && (this.tank.dead || this.town.litCount === 0)) {
        this.overT += dt;
        if (this.overT > 3) this.startDemo();
      }
    }
    if (this.narr) { this.narr.t += dt; if (this.narr.t > 7) this.narr = null; }
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.life) this.banner = null; }

    // camera
    const t = this.tank;
    const lead = clamp((t.aimX - t.x) * 0.22, -150, 150);
    const hang = this.state === 'hangar';
    const tx = hang ? t.x : t.x + lead + (t.vx * 0.35);
    const hw = cam.halfW;
    cam.x = clamp(damp(cam.x, tx, hang ? 4 : 6, dt), hw, this.terrain.W - hw);
    cam.y = damp(cam.y, hang ? t.y + 120 : t.y * 0.8 + this.terrain.heightAt(t.x) * 0.2 + 200, 3, dt);

    // sky
    let target;
    if (this.state === 'win') target = 1;
    else if (this.state === 'hangar') target = 0.16;
    else if (this.state === 'title' && !this.bot?.active) target = 0.06;
    else if (this.endless) target = 0.36 + 0.22 * (0.5 - 0.5 * Math.cos((this.wave.n - WAVES) * 1.3)); // endless: always somewhere in the night
    else target = clamp(((this.wave.n || 1) - 1 + (this.wave.prog || 0) * 0.85) / WAVES, 0, 0.98);
    this.skyPhase = damp(this.skyPhase, target, 0.6, dt);
  }

  // ---- hangar: spend stardust, preview chassis and paint on the live tank ------------------------
  openHangar() {
    this.startDemo();
    this.arms = new Arsenal(this);
    this.enemies.length = 0; this.wave.state = 'idle'; this.banner = null; this.narr = null;
    this.weather.set('clear');
    this.state = 'hangar';
    this.hangar = { tab: 'tank', idx: Math.max(0, TANK_ORDER.indexOf(this.meta.sel.tank)), msg: '', msgCol: '#fff', msgT: 0, demo: false };
    this.camera.x = this.tank.x; this.camera.y = this.tank.y + 120;
  }
  closeHangar() { this.hangar = null; this.startDemo(); }
  hangarList(tab) { return tab === 'tank' ? TANK_ORDER : tab === 'skin' ? SKIN_ORDER : START_ORDER; }
  hangarTab(tab) {
    const h = this.hangar; if (!h) return;
    h.tab = tab;
    const cur = tab === 'start' ? this.meta.sel.start : this.meta.sel[tab];
    h.idx = Math.max(0, this.hangarList(tab).indexOf(cur));
    this._hangarPreview();
  }
  hangarFocus(i) {
    const h = this.hangar; if (!h) return;
    const n = this.hangarList(h.tab).length;
    h.idx = (i + n) % n;
    this._hangarPreview();
  }
  /** the focused chassis / paint goes on the tank right away, owned or not */
  _hangarPreview() {
    const h = this.hangar, id = this.hangarList(h.tab)[h.idx];
    const type = h.tab === 'tank' ? id : (h.previewType || this.meta.sel.tank);
    const skin = h.tab === 'skin' ? id : this.meta.sel.skin;
    if (h.tab === 'tank') h.previewType = id;
    if (type !== this.tank.type || skin !== this.tankSkin) {
      const x = this.tank.x;
      this.tankType = type; this.tankSkin = skin;
      this.tank = new Tank(this);
      this.tank.x = x; this.tank.y = this.terrain.heightAt(x);
      this.fx.ring(x, this.tank.y + 40, 10, 160, 3, 0.4, [0.5, 0.9, 1], 2.2);
      this.sfx('cardOpen', x, {});
    }
  }
  hangarAct() {
    const h = this.hangar; if (!h) return;
    const kind = h.tab, id = this.hangarList(kind)[h.idx], m = this.meta, t = this.tank;
    const name = kind === 'tank' ? TANKS[id].name : kind === 'skin' ? SKINS[id].name : DEFS[id].name;
    if (m.owns(kind, id)) {
      m.select(kind, id);
      const on = kind === 'start' ? m.sel.start === id : true;
      h.msg = on ? '已装备 · ' + name : '已卸下起始武器'; h.msgCol = '#7af0ff';
      this.sfx('cardPick', t.x, {});
    } else if (m.buy(kind, id)) {
      h.msg = '解锁并装备 · ' + name; h.msgCol = '#ffd27a';
      this.fx.ring(t.x, t.y + 50, 10, 260, 5, 0.6, [1, 0.8, 0.4], 3);
      this.fx.light(t.x, t.y + 80, 80, 420, [1, 0.8, 0.45], 5, 0.6);
      this.sfx('cardPick', t.x, {});
    } else {
      h.msg = '星屑不足 · 还差 ' + (m.cost(kind, id) - m.dust); h.msgCol = '#ff7a8a';
      this.sfx('overheat', t.x, {});
    }
    h.msgT = 2.4;
    if (kind === 'tank' && m.sel.tank === id) h.previewType = id;
  }
  /** fire the previewed chassis's signature skill at the empty sky */
  hangarDemo() {
    const h = this.hangar; if (!h || !this.tank.sk) return;
    if (this.tank.sk.t > 0 || this.tank.sk.shell) return;
    this.tank.sk.cd = 0; h.demo = true;
  }
  _hangarInput() {
    const h = this.hangar, cam = this.camera, demo = !!(h && h.demo);
    if (h) { h.demo = false; h.msgT = Math.max(0, h.msgT - 1 / 60); }
    return { axis: 0, left: false, right: false, fire: false, mg: false, jump: false, missile: false, overdrive: false, skill: demo, aimX: cam.cssW * 0.5, aimY: cam.cssH * 0.16 };
  }

  /** step GPU particles for the sim time accumulated since the last draw (used when stepping headless) */
  flushParticles() {
    if (this.fxDt > 0) { this.r.simParticles(this.fxDt, this.weather.particleWind(this.wind.v), this.time, this.attr, this.attrCount); this.fxDt = 0; }
  }

  resizeCamera(cssW, cssH) {
    const c = this.camera;
    c.cssW = cssW; c.cssH = cssH;
  }

  // ---- frame assembly ------------------------------------------------------------------------------
  draw(realDt) {
    const fx = this.fx, cam = this.camera, r = this.r;
    const zoom = 1 + fx.zoomPunch * 0.04;
    cam.halfH = (this.state === 'hangar' ? 290 : 470) / zoom;
    cam.halfW = cam.halfH * (cam.cssW / cam.cssH);
    const shake = fx.shakeOffset();
    const day = this.arms.by.flare && this.arms.by.flare.day; // 照明弹's evolution hangs its own sun in the sky
    const sky = computeSky(this.skyPhase, day && day.k > 0.001 ? { k: day.k, red: day.red, uv: [(day.x - cam.x) / (2 * cam.halfW) + 0.5, (day.y - cam.y) / (2 * cam.halfH) + 0.5] } : null);

    const sh = r.shapes;
    sh.clear();
    const L0 = sh.lists[0], L1 = sh.lists[1], LA = sh.lists[2];
    this.props.draw(this, L0, LA, true);
    this.town.draw(this, L0, LA);
    this.props.draw(this, L0, LA, false);
    this.tank.draw(this, L0, LA);
    this.night.draw(this, L0, LA);
    drawSkill(this, L0, LA);
    if (this.boss) this.boss.draw(this, L0, LA);
    drawEnemies(this, L0, LA);
    drawShots(this, L0, L1, LA);
    this.weather.draw(this, L0, LA);
    this.arms.draw(L0, L1, LA);
    fx.drawAdd(LA);

    // overdrive aura
    if (this.combo.odBlend > 0.02) {
      const t = this.tank, k = this.combo.odBlend;
      LA.glow(t.x, t.y + 40, 90, 60, 0, 0, SH.ELL, 38, C.plasma, 0.8 * k);
    }

    // lights
    const persistent = [];
    this.town.lights(this, persistent);
    this.night.lights(this, persistent);
    this.arms.lights(persistent);
    this.weather.lights(this, persistent);
    skillLights(this, persistent);
    const t = this.tank;
    persistent.push({ x: t.x, y: t.y - 14, z: 26, r: 170, col: [0.3, 0.85, 1.0], i: 0.65 + this.combo.odBlend * 1.8 });
    const lightCount = fx.packLights(cam, persistent, this.lp, this.lc);
    const shockCount = fx.packShocks(cam, this.shocks);

    const set = this.set;
    const lowHp = this.tank.hp < 30 && !this.tank.dead ? (0.5 + 0.5 * Math.sin(this.time * 6)) * 0.25 : 0;
    const post = {
      exposure: 0.86 + fx.exposure, bloom: 0.2 * set.bloom, threshold: 1.5, glowK: 0.32 + 0.24 * Math.min(1.5, set.bloom), ca: 0.0009 + fx.ca + this.combo.odBlend * 0.0016, vig: 1.0,
      grain: 0.03, hurt: Math.min(1, fx.hurt * 0.9 + lowHp), od: this.combo.odBlend, ray: 0, flash: fx.flash,
      sunUv: [(sky.rayUv[0] - 0.5) + 0.5, sky.rayUv[1]],
    };
    const weather = this.weather.apply(sky, post, cam, set);
    post.ray = sky.rayAmt * set.rays;
    const frame = {
      cam: { x: cam.x, y: cam.y, halfW: cam.halfW, halfH: cam.halfH },
      shake, time: this.time + fx.t * 0, wind: this.weather.particleWind(this.wind.v), windV: this.wind.v, fxDt: this.fxDt, attr: this.attr, attrCount: this.attrCount,
      sky, lightCount, lightPos: this.lp, lightCol: this.lc, shockCount, shocks: this.shocks, post, weather,
    };
    this.fxDt = 0;
    this.lastFrame = frame;
    r.render(frame);
  }
}

const NO_INPUT = { axis: 0, left: false, right: false, fire: false, mg: false, jump: false, missile: false, overdrive: false, aimX: 640, aimY: 300 };
