/** Every word on the screen. Panels answer with promises; anything marked data-shoot can be clicked or shot. */
import { MARKS, medallion } from './icons';
import { drawShadows } from './shadows';
import type { HandPilot, Hint } from '../vision/hands';
import type { Perk, World } from '../game/world';
import type { StageCard } from '../game/stages';
import { canFill, hosted } from '../platform';

type Kid = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) if (k) e.append(k); return e; }
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const svg = (s: string) => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild as SVGElement; };
const strip = (label: string, value: string, cls = '') => { const b = h('button', `strip ${cls}`, h('span', '', label)); b.type = 'button'; b.dataset.shoot = value; return b; };

/** the tally sticks of the night watch: one is lit for every watch that is over */
const tally = (n: number) => h('span', 'watches', ...Array.from({ length: 5 }, (_, i) => h('i', i < n ? 'done' : i === n ? 'now' : '')));
export const BLESSINGS: Record<Perk, { name: string; line: string }> = {
  twin: { name: '并蒂', line: '每一枪，再开一朵打向旁边的敌人' }, pierce: { name: '穿云', line: '子弹能多穿过一层' }, rapid: { name: '连珠', line: '扣住不放时，连射更快' },
  quick: { name: '满月', line: '指尖的光珠攒得更快' }, wick: { name: '长明', line: '添两盏灯，把灯点满' }, graze: { name: '惜光', line: '擦过弹幕，能多收一些光' },
  ember: { name: '余烬', line: '敌人烧尽时会炸开' }, lead: { name: '引线', line: '子弹更会找目标' }, blade: { name: '剪水', line: '剑更宽，也更耐用' },
};
export const HINTS: Record<Hint, string> = { none: '', 'show-hands': '把手举到镜头前', 'raise-muzzle': '枪口再抬高一点，虎口朝向镜头', 'too-close': '离镜头远一点', 'too-far': '靠近一点', 'hands-apart': '两只手分开些', 'back-in-frame': '手快出画面了' };
const NAMES = { none: '', gun: '枪', sword: '剑', palm: '掌', fist: '拳' };

export interface Settings { level: number; music: number; sound: number; steady: number; trigger: 'thumb' | 'auto'; sense: number; side: 'auto' | 'Right' | 'Left'; quality: 'auto' | 'high' | 'low'; calm: boolean; depth: boolean; camera: string; }
export const DEFAULTS: Settings = { level: 1, music: 0.8, sound: 0.85, steady: 0.5, trigger: 'thumb', sense: 1, side: 'auto', quality: 'auto', calm: false, depth: true, camera: '' };

/** the lamp before anybody lit it: folded paper, one sheet, seven planes */
const CRANE = `<svg class="crane" viewBox="-104 -84 208 150"><g class="far"><path class="w1" d="M-2 4 L26 -78 L22 8Z"/></g><path class="p1" d="M-14 14 L-96 -34 L-22 26Z"/><path class="p2" d="M-14 14 L-96 -34 L0 2Z"/><path class="p3" d="M16 14 L70 -44 L24 26Z"/><path class="p4" d="M16 14 L70 -44 L0 2Z"/><path class="p5" d="M70 -44 L94 -28 L64 -31Z"/><path class="belly" d="M-22 26 L0 2 L24 26 L1 44Z"/><g class="near"><path class="w2" d="M-4 6 L-40 -70 L20 14Z"/><path class="w3" d="M-4 6 L-40 -70 L-18 18Z"/></g><circle class="flame" cx="1" cy="22" r="5"/></svg>`;

/** the crosshair once more, above the paper: the painted one disappears under every panel */
const FINGER = `<svg id="finger" viewBox="-50 -50 100 100"><circle class="edge" r="21"/><g class="ring"><circle class="line" r="21"/>${[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * 6.2832 - 1.5708; return `<circle class="bead" cx="${(21 * Math.cos(a)).toFixed(2)}" cy="${(21 * Math.sin(a)).toFixed(2)}" r="3.1"/>`; }).join('')}</g><circle class="dwell" r="31" pathLength="1" transform="rotate(-90)"/><circle class="dot" r="2.6"/><g class="burst">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M0 -14 L2.6 -25 L0 -33 L-2.6 -25Z" transform="rotate(${i * 45})"/>`).join('')}</g></svg>`;

export class UI {
  root = h('div'); private sec: Record<string, HTMLElement> = {}; private hover: HTMLElement | null = null; private dwell = 0;
  /** set by the game: something was chosen / touched, for the sounds */
  onAim = () => {}; onShoot = (_: HTMLElement) => {};
  /** every panel waits for its own answer, so that a pause on top of another panel cannot steal it */
  private waits = new Map<string, (v: string) => void>();
  /** things that change where they are; a hand also says how far along the thing was hit, 0..1 */
  private acts = new WeakMap<HTMLElement, (at: number | null) => void>();
  private finger = svg(FINGER) as SVGSVGElement; private fingerAt = -1;
  // hud
  private place = h('div', 'place'); private score = h('div', 'score'); private num = h('span', '', '0'); private chain = h('div', 'chain'); private chainB = h('b', '', ''); private chainBar = h('i'); private boss = h('div', 'boss'); private bossName = h('div', 'brush'); private bar1 = h('u'); private bar2 = h('s'); private win = h('div', 'window'); private winC = h('canvas'); private winP = h('p'); private callE = h('div', 'call brush'); private shown = { score: -1, chain: -1, hp: -1, mult: 0 }; private callT = 0;
  // lens
  private lensSay = h('div', 'say'); private lensHint = h('div', 'hint'); private lensMoon = h('div', 'moon'); private lensC = h('canvas'); private lensWait = h('div', 'wait'); private lensBar = h('i'); private lensWaitP = h('p'); private roleL = h('div', 'role'); private roleR = h('div', 'role'); private lensBelow = h('div', 'below');
  private loadCut = h('div', 'cut'); private loadSay = h('p', '', '裁纸中'); private tutorSay = h('div', 'say'); private tutorDots = h('div', 'dots');

  constructor(host: HTMLElement) {
    this.root.id = 'ui'; host.append(this.root, this.finger);
    const S = (id: string, ...kids: Kid[]) => { const e = h('section', '', ...kids); e.id = id; this.sec[id] = e; this.root.append(e); return e; };
    this.loadCut.append(h('i'), h('b'), svg(`<svg viewBox="0 0 100 100" style="transform:rotate(90deg)">${medallionPath('blade')}</svg>`)); S('load', h('div', '', this.loadCut, this.loadSay));
    S('title'); this.lensMoon.append(this.lensC, this.lensWait); this.lensWait.append(this.lensWaitP, this.lensBar); S('lens', this.lensSay, h('div', 'frame', this.roleL, this.lensMoon, this.roleR), this.lensHint, this.lensBelow);
    this.chain.append(this.chainB, this.chainBar); this.score.append(this.num, this.chain); const bar = h('div', 'bar', this.bar2, this.bar1); this.boss.append(this.bossName, bar); this.win.append(this.winC, this.winP); S('hud', this.place, this.score, this.boss, this.win, this.callE);
    S('card'); S('perks'); S('tutor', this.tutorSay, this.tutorDots, Object.assign(strip('跳过', 'skip', 'small quiet'), {})).lastElementChild!.classList.add('skip'); S('pause'); S('out'); S('dawn'); S('trouble'); S('set');
    this.root.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-shoot]'); if (b) this.choose(b); });
  }
  show(id: string, on = true) { this.sec[id].classList.toggle('on', on); if (!on && this.hover && this.sec[id].contains(this.hover)) this.aim(-1, -1, 0); }
  isOn(id: string) { return this.sec[id].classList.contains('on'); }
  only(...ids: string[]) { for (const k of Object.keys(this.sec)) this.show(k, ids.includes(k)); }
  /** resolves with the value of whatever gets chosen next in this panel */
  answer(id: string): Promise<string> { return new Promise((ok) => { this.waits.set(id, ok); }); }
  /** the uppermost open panel that has something to choose; whatever lies under it is out of reach */
  private top(): HTMLElement | null { let t: HTMLElement | null = null; for (const e of Object.values(this.sec)) if (e.classList.contains('on') && e.querySelector('[data-shoot]')) t = e; return t; }
  /** a button that answers its panel answers once; one that stays can be hit as fast as somebody can shoot */
  private choose(b: HTMLElement, at: number | null = null) {
    const stays = b.dataset.stay !== undefined; if (!stays) { if (b.classList.contains('shot')) return; b.classList.add('shot'); setTimeout(() => b.classList.remove('shot'), 900); }
    this.onShoot(b); const v = b.dataset.shoot!; if (stays) { this.acts.get(b)?.(at); this.onStay?.(v, b); return; }
    const id = b.closest('section')?.id ?? '', w = this.waits.get(id); this.waits.delete(id); w?.(v);
  }
  onStay: ((v: string, b: HTMLElement) => void) | null = null;

  /** the crosshair as a pointer, in css pixels; returns true when it is over something */
  aim(x: number, y: number, dt: number, dwellToShoot = false, shy = false): boolean {
    const top = x < 0 ? null : this.top(), hit = top && document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-shoot]'), e = top && (hit && top.contains(hit) ? hit : this.near(top, x, y)); if (e !== this.hover) { this.hover?.classList.remove('aimed'); this.hover = e; e?.classList.add('aimed'); this.dwell = 0; if (e) this.onAim(); } else if (e && dwellToShoot) { this.dwell += dt; if (this.dwell > 1.3) { this.dwell = -9; this.shoot(); } }
    this.finger.classList.toggle('on', x >= 0 && (!shy || !!e)); this.finger.classList.toggle('lock', !!e); if (x >= 0) { this.fingerAt = x; this.finger.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; this.finger.style.setProperty('--k', dwellToShoot && e ? clamp01(this.dwell / 1.3).toFixed(3) : '0'); }
    return !!e;
  }
  /** no panel to point at, or nobody pointing */
  lower() { if (this.fingerAt < 0) return; this.aim(-1, -1, 0); this.fingerAt = -1; }
  /** hands are not mice: a near miss counts */
  private near(top: HTMLElement, x: number, y: number): HTMLElement | null { let best: HTMLElement | null = null, d = innerHeight * 0.05; for (const e of top.querySelectorAll<HTMLElement>('[data-shoot]')) { const r = e.getBoundingClientRect(), q = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (q < d && r.width) { d = q; best = e; } } return best; }
  shoot(): boolean {
    const b = this.hover; if (!b || !b.isConnected) return false; const r = b.getBoundingClientRect(); this.finger.classList.remove('bang'); void this.finger.getBoundingClientRect(); this.finger.classList.add('bang');
    this.choose(b, clamp01((this.fingerAt - r.left) / Math.max(1, r.width))); return true;
  }

  /** browsers let the music in only after a click, so the first click is the one that lights the lamp */
  knock(say = '点一下，把灯点亮'): Promise<void> { const s = this.sec.load; this.loadSay.replaceChildren(say, h('small', '', '这一夜有音乐')); this.loadCut.before(svg(CRANE)); s.classList.add('ask'); return new Promise((ok) => { const go = () => { removeEventListener('click', go); removeEventListener('keydown', go); s.classList.add('lit'); ok(); }; addEventListener('click', go); addEventListener('keydown', go); }); }
  loading(k: number) { this.loadCut.style.setProperty('--k', String(k)); }

  /** way: a night that was left half way */
  title(o: { way: { watch: number; name: string; onward: boolean } | null; best: number; level: number; levels: { name: string; line: string }[]; camera: boolean; bare: boolean }): Promise<string> {
    const T = this.sec.title; T.replaceChildren(); const lv = h('div', 'levels'); o.levels.forEach((l, i) => { const b = h('button', i === o.level ? 'on' : '', Object.assign(h('i'), { style: `--full:${[100, 50, 6][i]}%` }), l.name, h('small', '', l.line)); b.dataset.shoot = `level${i}`; b.dataset.stay = ''; lv.append(b); });
    const go = strip(o.bare ? '再守一夜' : o.camera ? '点亮摄像头' : '开始', o.camera ? 'camera' : 'mouse', 'go'), side = h('div', 'side'); for (const [t, v] of [['设置', 'settings'], ['跋', 'credits']]) { const b = h('button', '', t); b.dataset.shoot = v; side.append(b); }
    if (canFill() && !o.bare) { const b = h('button', '', '全屏'); b.dataset.shoot = 'fill'; b.dataset.stay = ''; side.prepend(b); } if (hosted) { const s = h('claude-share' as 'div', '', h('button', 'live', '请朋友来')); s.hidden = true; side.prepend(s); }
    let way: HTMLElement | null = null; if (o.way) { const on = h('button', '', tally(o.way.watch), '接着守', h('b', 'brush', o.way.name)), anew = h('button', '', '另起一夜'); on.dataset.shoot = 'onward'; anew.dataset.shoot = 'anew'; on.dataset.stay = anew.dataset.stay = ''; way = h('div', 'way', on, anew); }
    this.way = (onward) => { way?.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', !i === onward)); if (o.bare) go.firstElementChild!.textContent = way && onward ? '接着守夜' : '再守一夜'; }; this.way(!!o.way?.onward);
    T.append(h('div', 'line', '左手掌灯，右手弹指'), way!, go, o.camera ? strip('先用鼠标试玩', 'mouse', 'small quiet second') : null!, h('div', 'note', o.camera ? '摄像头只在这台电脑里辨认手势，画面不保存，也不上传' : '这里用不了摄像头，先用鼠标和键盘玩'), lv, side, o.best ? h('div', 'best', `最远的一夜　${o.best.toLocaleString()}`) : ''); this.show('title'); return this.answer('title');
  }
  /** the choice between the two nights was changed */
  way: (onward: boolean) => void = () => {};
  level(i: number) { this.sec.title.querySelectorAll('.levels button').forEach((b, k) => b.classList.toggle('on', k === i)); }

  /* ------------------------------------------------------------ camera */
  lens(video: HTMLVideoElement | null) {
    this.lensMoon.querySelector('video')?.remove(); if (video) this.lensMoon.prepend(video); const role = (e: HTMLElement, icon: string, a: string, b: string) => e.replaceChildren(svg(icon), h('h3', 'brush', a), h('p', '', b)); role(this.roleL, MARKS.palm, '左手掌灯', '五指张开'); role(this.roleR, MARKS.gun, '右手弹指', '比一把枪，枪口斜着抬高');
    this.lensChoices(['改用鼠标', 'mouse']); this.lensSay.textContent = '让灯看见你的手'; this.lensHint.textContent = ''; this.lensWait.classList.remove('off'); this.show('lens');
  }
  lensTip(t: string) { this.lensHint.textContent = t; }
  lensProgress(k: number, text: string) { this.lensBar.style.setProperty('--k', String(k)); this.lensWaitP.textContent = text; this.lensWait.classList.toggle('off', k >= 1); }
  lensChoices(...c: [string, string][]) { this.lensBelow.replaceChildren(...c.map(([t, v]) => strip(t, v, 'small quiet'))); }
  lensUpdate(p: HandPilot, light: number, hold: number) {
    const right = p.gunSide === 'Right', okG = p.gun.seen && p.gun.pose === 'gun', okL = p.lamp.seen && p.lamp.pose === 'palm'; const [G, L] = right ? [this.roleR, this.roleL] : [this.roleL, this.roleR]; G.classList.toggle('ok', okG); L.classList.toggle('ok', okL);
    if (this.lensMoon.dataset.side !== p.gunSide) { this.lensMoon.dataset.side = p.gunSide; for (const [e, icon, t, u] of [[G, MARKS.gun, right ? '右手弹指' : '左手弹指', '比一把枪，枪口斜着抬高'], [L, MARKS.palm, right ? '左手掌灯' : '右手掌灯', '五指张开']] as const) { e.replaceChildren(svg(icon), h('h3', 'brush', t), h('p', '', u)); if (icon === MARKS.gun && !right || icon === MARKS.palm && !right) (e.firstChild as SVGElement).style.transform = 'scaleX(-1)'; } }
    this.lensHint.textContent = okG && okL ? '很好，就这样别动' : light < 0.14 && light > 0 ? '有点暗，开一盏灯会认得更准' : HINTS[p.hint] || (okG && !okL ? '另一只手也张开举起来' : okL && !okG ? '再用另一只手比枪' : '左撇子就用左手比枪，灯会自己换手');
    drawShadows(this.lensC, p, { ghost: true, hold });
  }

  trouble(kind: string, extra = ''): Promise<string> {
    const T: Record<string, [string, string[]]> = {
      denied: ['浏览器没让我看见你', ['点地址栏左边的图标，把“摄像头”改成“允许”', '电脑的系统设置里，也要允许这个浏览器使用摄像头', '改好之后点“再试一次”；还不行就刷新页面']],
      missing: ['没有找到摄像头', ['插上摄像头，或者打开笔记本上的镜头盖', '外接摄像头换一个接口再试']],
      busy: ['摄像头正被别的程序用着', ['关掉正在开会或录像的软件', '关掉其他用着摄像头的网页']],
      insecure: ['这个页面拿不到摄像头', ['请用新版的 Chrome、Edge、Firefox 或 Safari 打开', '下载到电脑上的版本，请直接双击打开']],
      failed: ['手势识别没有启动', ['刷新页面再试一次', '关掉一些占用显卡的程序']],
      lost: ['摄像头断开了', ['检查一下摄像头的连接，然后再试一次']],
    }; const [a, list] = T[kind] ?? T.failed; const ol = h('ol'); for (const l of list) ol.append(h('li', '', l));
    this.sec.trouble.replaceChildren(h('div', 'sheet live', h('h2', 'brush', a), ol, extra ? h('small', '', extra) : '', h('div', 'row', strip('再试一次', 'retry'), strip('先用鼠标玩', 'mouse', 'quiet')))); this.show('trouble'); return this.answer('trouble').then((v) => { this.show('trouble', false); return v; });
  }
  /** nothing in the page can mend this one: say what happened and offer the only thing that helps */
  broken(title: string, list: string[], detail = '') {
    const ol = h('ol'), again = strip('刷新页面', 'reload'); for (const l of list) ol.append(h('li', '', l)); again.addEventListener('click', () => location.reload());
    this.only(); this.sec.trouble.replaceChildren(h('div', 'sheet live', h('h2', 'brush', title), ol, detail ? h('small', '', detail) : '', h('div', 'row', again))); this.show('trouble');
  }

  /* ----------------------------------------------------------- playing */
  stage(n: number, c: StageCard) { this.place.replaceChildren(h('span', 'brush', c.name), tally(n)); }
  card(c: StageCard) { this.sec.card.replaceChildren(h('div', 'slip', h('div', 'name brush', c.name), h('div', 'seal', c.watch), h('div', 'poem', c.line))); this.show('card', false); void this.sec.card.offsetWidth; this.show('card'); }
  call(t: string, seconds = 2.2) { this.callE.textContent = t; this.callE.classList.add('on'); this.callT = seconds; }
  setBoss(name: string | null, sub = '') { if (name) { this.bossName.replaceChildren(name, h('small', '', sub)); this.shown.hp = -1; } this.boss.classList.toggle('on', !!name); }
  update(dt: number, w: World, pilot: HandPilot | null, light: number) {
    if (this.callT > 0 && (this.callT -= dt) <= 0) this.callE.classList.remove('on');
    const s = this.shown; if (Math.abs(w.score - s.score) > 0.5) { s.score = s.score < 0 ? w.score : s.score + (w.score - s.score) * Math.min(1, dt * 14); if (Math.abs(w.score - s.score) < 4) s.score = w.score; this.num.textContent = Math.round(s.score).toLocaleString(); }
    if (w.chain !== s.chain) { s.chain = w.chain; this.chain.classList.toggle('on', w.chain >= 8); const m = w.multiplier; if (m !== s.mult) { if (m > s.mult) { this.chain.classList.remove('up'); void this.chain.offsetWidth; this.chain.classList.add('up'); } s.mult = m; this.chainB.textContent = `×${m}`; } }
    if (w.chain >= 8) this.chainBar.style.setProperty('--k', (Math.max(0, w.chainT) / 3.2).toFixed(2));
    if (w.boss) { const k = Math.max(0, w.boss.hp / w.boss.max); if (Math.abs(k - s.hp) > 0.002) { s.hp = k; this.bar1.style.setProperty('--k', k.toFixed(3)); this.bar2.style.setProperty('--l', k.toFixed(3)); } } else if (w.sky) { const k = 1 - Math.min(1, w.sky.got / w.sky.need); if (Math.abs(k - s.hp) > 0.002) { s.hp = k; this.bar1.style.setProperty('--k', k.toFixed(3)); this.bar2.style.setProperty('--l', k.toFixed(3)); } }
    if (pilot) { const t = pilot.hint === 'none' ? (light > 0 && light < 0.1 ? '有点暗，开一盏灯' : '') : HINTS[pilot.hint]; if (this.winP.textContent !== t && t) this.winP.textContent = t; this.winP.classList.toggle('on', !!t); drawShadows(this.winC, pilot, { names: NAMES }); }
  }
  window(on: boolean) { this.win.style.display = on ? '' : 'none'; }

  /* ---------------------------------------------------------- learning */
  tutor(step: number, of: number, head: string, line: string) { const p = h('p'); p.innerHTML = line; this.tutorSay.replaceChildren(h('div', 'brush', head), p); this.tutorDots.replaceChildren(...Array.from({ length: of }, (_, i) => h('i', i < step ? 'done' : ''))); this.show('tutor'); }

  perks(c: StageCard, stats: [string, string][], choice: Perk[]): Promise<Perk> {
    const p = h('p'); for (const [a, b] of stats) p.append(a, h('b', '', b)); const hang = h('div', 'hang'); for (const k of choice) { const b = h('button', 'bless', svg(medallion(k)), h('h3', 'brush', BLESSINGS[k].name), h('p', '', BLESSINGS[k].line)); b.dataset.shoot = k; hang.append(b); }
    const P = this.sec.perks; P.classList.remove('over'); P.replaceChildren(h('div', 'done', h('div', 'brush', `${c.name}已破`), p), hang, h('div', 'ask', '射下一张窗花，带它上路')); this.show('perks'); return this.answer('perks').then((v) => { P.classList.add('over'); setTimeout(() => this.show('perks', false), 850); return v as Perk; });
  }
  pause(hands: boolean, why: 'away' | 'key' | 'asleep', kept: string): Promise<string> { this.sec.pause.replaceChildren(h('div', 'brush', '歇一歇'), h('p', '', { away: '把手举回镜头前，灯会自己亮起来', key: '夜还长，不着急', asleep: '好一会儿没见到你，摄像头先关上了；点“继续”再打开' }[why]), kept ? h('small', '', `手酸了就明天再来，这一夜已经记到${kept}`) : '', h('div', 'row', strip('继续', 'go'), hands ? strip('重新校枪', 'zero', 'quiet') : '', strip('设置', 'settings', 'quiet'), strip('回到开头', 'home', 'quiet'))); this.show('pause'); return this.answer('pause'); }
  out(score: number, kept: string): Promise<string> { this.sec.out.replaceChildren(h('div', 'brush', '灯灭了'), h('p', '', `夜还没破。这一夜到现在：${score.toLocaleString()}${score ? '，重新点灯留六成' : ''}`), kept ? h('small', '', `想歇了也不要紧，这一夜已经记到${kept}`) : '', h('div', 'row', strip('再点一次', 'relight'), strip('回到开头', 'home', 'quiet'))); this.show('out'); return this.answer('out').then((v) => { this.show('out', false); return v; }); }
  private dawnSay = h('div', 'say'); dawnNote(t: string) { this.dawnSay.textContent = t; }
  dawn(map: HTMLCanvasElement): Promise<string> { this.sec.dawn.replaceChildren(map, h('div', 'row', strip('存下这片星空', 'save'), strip('再守一夜', 'home', 'quiet')), this.dawnSay); this.show('dawn'); return this.answer('dawn'); }

  /* ---------------------------------------------------------- settings */
  /** something that is clicked, or shot, and stays open */
  private stay(e: HTMLElement, name: string, act: (at: number | null) => void) { e.dataset.shoot = name; e.dataset.stay = ''; this.acts.set(e, act); }
  settings(s: Settings, o: { cameras: { id: string; name: string }[]; proof: string; change: (s: Settings, key: keyof Settings) => void; hands: boolean }): Promise<string> {
    const g = h('div', 'grid'), put = <K extends keyof Settings>(k: K, v: Settings[K]) => { s[k] = v; o.change(s, k); };
    const row = (t: string, e: HTMLElement) => g.append(h('label', '', t), e); const opts = <K extends keyof Settings>(k: K, list: [string, Settings[K]][]) => { const d = h('div', 'opts'); for (const [t, v] of list) { const b = h('button', s[k] === v ? 'on' : '', t); b.type = 'button'; this.stay(b, k, () => { put(k, v); d.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); }); d.append(b); } return d; };
    const range = (k: 'music' | 'sound' | 'steady' | 'sense', a: number, b: number) => { const i = h('input'); i.type = 'range'; i.min = String(a); i.max = String(b); i.step = '0.01'; i.value = String(s[k]); i.oninput = () => put(k, Number(i.value)); i.setAttribute('aria-label', k); this.stay(i, k, (at) => { if (at !== null) { i.value = String(a + (b - a) * at); put(k, Number(i.value)); } }); return i; };
    row('音乐', range('music', 0, 1)); row('音效', range('sound', 0, 1)); row('准星', range('steady', 0, 1)); row('', Object.assign(h('small', '', '往左跟手，往右稳当')));
    row('扳机', opts('trigger', [['拇指扣下', 'thumb'], ['抬手就连射', 'auto']])); row('扳机轻重', range('sense', 0.6, 1.6)); row('哪只手开枪', opts('side', [['自动认', 'auto'], ['右手', 'Right'], ['左手', 'Left']])); row('画质', opts('quality', [['自动', 'auto'], ['精细', 'high'], ['流畅', 'low']])); row('闪光和震动', opts('calm', [['照常', false], ['减弱', true]])); row('随头转视角', opts('depth', [['开', true], ['关', false]]));
    if (o.cameras.length > 1) { const c = h('select'); for (const { id, name } of o.cameras) { const q = h('option', '', name); q.value = id; q.selected = id === s.camera; c.append(q); } c.onchange = () => put('camera', c.value); this.stay(c, 'camera', (at) => { if (at !== null) { c.selectedIndex = (c.selectedIndex + 1) % c.options.length; put('camera', c.value); } }); row('摄像头', c); }
    this.sec.set.replaceChildren(h('div', 'sheet live', h('h2', 'brush', '设置'), g, o.proof ? h('div', 'proof', o.proof) : '', h('div', 'row', strip('好了', 'close'), o.hands ? strip('重新校枪', 'zero', 'quiet') : ''))); this.show('set'); return this.answer('set').then((v) => { this.show('set', false); return v; });
  }
  credits(text: string, licences: () => Promise<string>): Promise<string> { const d = h('div'); d.innerHTML = text; const more = d.querySelector('details')!; more.addEventListener('toggle', () => { const p = more.querySelector('pre')!; if (!p.textContent) void licences().then((t) => { p.textContent = t; }).catch(() => { p.textContent = '没有取到，请稍后再试'; }); }); this.sec.set.replaceChildren(h('div', 'sheet live', h('h2', 'brush', '跋'), d, h('div', 'row', strip('合上', 'close')))); this.show('set'); return this.answer('set').then((v) => { this.show('set', false); return v; }); }
}
function medallionPath(k: string) { return medallion(k).replace(/^<svg[^>]*><circle[^>]*\/><path[^>]*\/>/, '').replace('</svg>', ''); }
