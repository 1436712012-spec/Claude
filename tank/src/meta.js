import { TANKS, SKINS, STARTS } from './data/tanks.js';
import { WAVES } from './data/consts.js';

const KEY = 'nightwatch-flak-meta-v1';
const fresh = () => ({
  dust: 0, earned: 0, runs: 0, wins: 0, best: 0,
  own: { tank: ['warden'], skin: ['dusk'], start: [] },
  sel: { tank: 'warden', skin: 'dusk', start: null },
});
const DIFF_K = { easy: 0.7, normal: 1, hard: 1.4 };

/**
 * Between-run progression: 星屑 (stardust) earned at the end of every run, spent in the hangar on
 * chassis, paint and a free opening weapon. Lives in localStorage; everything degrades to an
 * in-memory profile when storage is unavailable (private mode, blocked site data).
 */
export class Meta {
  constructor() {
    this.d = fresh();
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && typeof s === 'object') {
        const f = fresh();
        this.d = { ...f, ...s, own: { ...f.own, ...(s.own || {}) }, sel: { ...f.sel, ...(s.sel || {}) } };
      }
    } catch (e) { /* keep the fresh profile */ }
    this._validate();
  }
  _validate() {
    const d = this.d, own = d.own;
    for (const k of ['tank', 'skin', 'start']) if (!Array.isArray(own[k])) own[k] = [];
    if (!own.tank.includes('warden')) own.tank.unshift('warden');
    if (!own.skin.includes('dusk')) own.skin.unshift('dusk');
    own.tank = own.tank.filter((id) => TANKS[id]); own.skin = own.skin.filter((id) => SKINS[id]); own.start = own.start.filter((id) => STARTS[id] !== undefined);
    if (!TANKS[d.sel.tank] || !own.tank.includes(d.sel.tank)) d.sel.tank = 'warden';
    if (!SKINS[d.sel.skin] || !own.skin.includes(d.sel.skin)) d.sel.skin = 'dusk';
    if (d.sel.start && !own.start.includes(d.sel.start)) d.sel.start = null;
    d.dust = Math.max(0, Math.floor(+d.dust || 0));
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) { /* storage blocked: progress lasts this session */ } }

  get dust() { return this.d.dust; }
  get sel() { return this.d.sel; }
  owns(kind, id) { return this.d.own[kind].includes(id); }
  cost(kind, id) { return kind === 'tank' ? TANKS[id].cost : kind === 'skin' ? SKINS[id].cost : STARTS[id]; }
  /** buy (if needed) and equip; returns false when the stardust is not enough */
  buy(kind, id) {
    if (!this.owns(kind, id)) {
      const c = this.cost(kind, id);
      if (this.d.dust < c) return false;
      this.d.dust -= c; this.d.own[kind].push(id);
    }
    this.d.sel[kind] = id;
    this.save();
    return true;
  }
  /** equip an owned item; tapping the equipped opening weapon again clears it */
  select(kind, id) {
    if (kind === 'start' && this.d.sel.start === id) this.d.sel.start = null;
    else if (this.owns(kind, id)) this.d.sel[kind] = id;
    this.save();
  }

  /**
   * Stardust for the part of the run since the last award (a win pays out, and an endless run that
   * continues afterwards pays again for what it adds). Returns { items: [[label, n]], total }.
   */
  award(g, win) {
    const b = g.metaBase || { kills: 0, wave: 1, boss: 0 };
    const items = [];
    const kills = g.kills - b.kills;
    if (kills > 0) items.push(['击落 ' + kills + ' 架', kills * 0.5]);
    const cleared = win ? WAVES - b.wave + 1 : Math.max(0, g.wave.n - b.wave);
    if (cleared > 0) items.push(['撑过 ' + cleared + ' 波', cleared * (g.endless ? 10 : 8)]);
    const boss = (g.bossKills || 0) - b.boss;
    if (boss > 0) items.push(['击落夜鲸号 ×' + boss, boss * 25]);
    if (win) { items.push(['守住 ' + g.town.litCount + ' 盏灯', g.town.litCount * 4]); items.push(['迎来黎明', 60]); }
    const k = DIFF_K[g.set.diff] || 1;
    let total = items.reduce((a, it) => a + it[1], 0) * k;
    total = Math.round(total);
    for (const it of items) it[1] = Math.round(it[1] * k);
    if (k !== 1) items.push([(k > 1 ? '困难加成 ×' : '简单 ×') + k, 0]);
    const d = this.d;
    d.dust += total; d.earned += total; d.runs += win ? 0 : 1; if (win) d.wins++;
    d.best = Math.max(d.best, g.score);
    this.save();
    g.metaBase = { kills: g.kills, wave: win ? WAVES + 1 : g.wave.n, boss: g.bossKills || 0 };
    return { items, total, balance: d.dust };
  }
}
