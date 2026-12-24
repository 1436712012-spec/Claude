/** The director: one evening from the title to the morning. */
import { View } from './view';
import { DIFFICULTIES, type Happening, type Perk, World } from './world';
import { GUARDIAN, PROGRAMME, STAGES } from './stages';
import { Beacon, LESSONS, curtainOfRice, drizzle, type Lesson } from './lessons';
import { HandsPad, MousePad, type Pad } from './input';
import { pack, restore, unpack, type Kept } from './parts';
import { BLESSINGS, DEFAULTS, UI, type Settings } from '../ui/ui';
import { starMap } from '../ui/starmap';
import { CREDITS } from '../ui/credits';
import type { Sound } from '../audio/sound';
import { CameraError, type CameraProblem, type Tracker } from '../vision/tracker';
import { clamp } from '../render/gfx';
import { errand, fill, hosted, save } from '../platform';
import { asset } from '../assets';

class Cut extends Error {}
const store = { get<T>(k: string, d: T): T { try { const v = localStorage.getItem('poye.' + k); return v ? JSON.parse(v) as T : d; } catch { return d; } }, set(k: string, v: unknown) { try { localStorage.setItem('poye.' + k, JSON.stringify(v)); } catch { /* private window */ } } };

export class Night {
  w = new World(); settings: Settings = { ...DEFAULTS, ...store.get<Partial<Settings>>('settings', {}) };
  mouse: MousePad; hands: HandsPad; pad: Pad; paused = false; playing = false; relit = 0;
  /** where the light points while nobody is holding it */
  private ghost: { aim: [number, number] | null; lamp: boolean } = { aim: null, lamp: false }; private hour = 0; private pointer: [number, number] = [0, 0]; private back = 0; private pausedBy: 'away' | 'key' | 'asleep' = 'key'; private atTitle = false; private watchers = new Set<() => void>(); private cut!: (e: Error) => void; private leash!: Promise<never>; private hurry = 1; private zeroing = false;
  onSettings: (s: Settings, k: keyof Settings) => void = () => {};

  constructor(public view: View, public ui: UI, public sound: Sound, public tracker: Tracker, canvas: HTMLCanvasElement) {
    const H = { get w() { return view.box.half.w; }, get h() { return view.box.half.h; } };
    this.mouse = new MousePad(canvas, (x, y) => view.box.toPlane(x, y), H); this.hands = new HandsPad(tracker, H); this.pad = this.mouse; view.listen(this.w); this.w.on((h) => { sound.hear(h); this.hear(h); }); this.apply(); this.rope();
    ui.onAim = () => sound.touch('aim'); ui.onShoot = () => { sound.unlock(); sound.touch('choose'); if (this.pad.kind === 'hands') view.nudge(); };
    ui.onStay = (v) => { if (v === 'fill') fill(); if (v === 'onward' || v === 'anew') { this.onward = v === 'onward'; ui.way(this.onward); } if (v.startsWith('level')) { this.settings.level = Number(v.slice(5)); ui.level(this.settings.level); this.save(); const w = this.w; w.lives = w.maxLives = DIFFICULTIES[this.settings.level].lives; w.tell({ type: 'life' }); } };
    window.addEventListener('keydown', (e: KeyboardEvent) => { if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey) fill(); if (e.code === 'Escape' || e.code === 'KeyP') { if (this.paused) this.resume?.('go'); else if (this.playing && !ui.isOn('out')) void this.rest('key'); } });
    let nap = 0; document.addEventListener('visibilitychange', () => { clearTimeout(nap);
      if (document.hidden) { if (this.playing && !this.paused && !ui.isOn('out')) void this.rest('key'); nap = window.setTimeout(() => tracker.closeCamera(), Night.NAP * 1000); }
      else if (this.wanted && !tracker.running && !(this.paused && this.pausedBy === 'asleep')) void this.mend(null); });
    tracker.onLost = () => { if (this.wanted) void this.mend('lost'); };
  }
  private rope() { this.leash = new Promise<never>((_, no) => { this.cut = no; }); this.leash.catch(() => {}); }
  private save() { store.set('settings', this.settings); }
  apply() { const s = this.settings, P = this.hands.pilot; P.setSteadiness(s.steady); P.setSensitivity(s.sense); P.mode = s.trigger; if (s.side !== 'auto' && P.gunSide !== s.side) { P.gunSide = s.side; P.recentre(); } this.sound.volume(s.music, s.sound); this.view.comfort = s.calm ? 0.3 : 1; }

  /* ----------------------------------------------------------- waiting */
  private on<T>(p: Promise<T>): Promise<T> { return Promise.race([p, this.leash]); }
  /** game seconds of the evening, standing still while paused */
  until(ok: () => boolean, most = Infinity): Promise<boolean> { const t0 = this.hour; return this.on(new Promise<boolean>((done) => { const f = () => { if (ok()) { this.watchers.delete(f); done(true); } else if (this.hour - t0 > most) { this.watchers.delete(f); done(false); } }; this.watchers.add(f); })); }
  wait(s: number) { return this.until(() => false, s); }
  private home() { this.watchers.clear(); const c = this.cut; this.rope(); c(new Cut()); }

  /* ------------------------------------------------------------ camera */
  // The camera is open exactly as long as somebody may be standing in front of it: it closes behind a hidden tab, in an
  // empty room, and when the mouse takes over.
  private mending: Promise<void> | null = null; private wanted = false; static NAP = 20; static ALONE = 180;
  private mend(why: CameraProblem | 'lost' | null) { return (this.mending ??= this.reopen(why).finally(() => { this.mending = null; })); }
  private async reopen(why: CameraProblem | 'lost' | null) {
    const { ui, tracker } = this; if (why && this.playing && !this.paused && !ui.isOn('out')) void this.rest('key');
    for (;;) {
      if (why && await ui.trouble(why) === 'mouse') { this.toMouse(); if (this.paused) this.resume?.('again'); else if (!this.playing && !this.atTitle) this.home(); return; }
      try { await tracker.openCamera(this.settings.camera || undefined); this.hands.settle(); this.hands.away = 0; return; } catch (e) { why = e instanceof CameraError ? e.problem : 'failed'; }
    }
  }
  private toMouse() { this.wanted = false; this.tracker.giveUp(); this.pad = this.mouse; this.mouse.settle(); if (this.atTitle) { this.view.showSight = 0; this.ghost.lamp = true; } }
  /** nobody has been here for a while */
  private doze() { if (this.paused) { this.tracker.closeCamera(); this.pausedBy = 'asleep'; this.resume?.('again'); } else { this.toMouse(); if (!this.playing && !this.atTitle) this.home(); } }

  /* ------------------------------------------------------------- frame */
  frame(real: number, draw = true) {
    const { w, view, ui, pad } = this; real *= this.hurry; this.mouse.update(real); if (pad !== this.mouse) pad.update(real); const c = pad.control; view.hand.mirror = pad.kind === 'hands' && this.hands.pilot.gunSide === 'Left' ? -1 : 1; view.handBase[0] = 5.6 * view.hand.mirror;
    if (this.ghost.aim) { c.aim = this.ghost.aim; c.aimSeen = true; c.held = false; c.shots = []; } if (this.ghost.lamp) { const t = view.now * 0.5; c.lamp = [-5.05 + Math.sin(t) * 0.9, -0.85 + Math.sin(t * 1.7) * 0.4]; c.lampSeen = true; c.fist = c.push = c.blade = false; }
    const menus = ['title', 'lens', 'trouble', 'perks', 'pause', 'out', 'dawn', 'set', 'tutor'].some((s) => ui.isOn(s)); document.body.classList.toggle('playing', !menus && !ui.isOn('load'));
    if (this.paused || w.over) { const k = 1 - Math.exp(-real / 0.03); this.pointer = [this.pointer[0] + (c.aim[0] - this.pointer[0]) * k, this.pointer[1] + (c.aim[1] - this.pointer[1]) * k]; w.sight = this.pointer; } else this.pointer = [...w.sight];
    // while a lesson is on the painted crosshair stays, and the finger only shows on top of the button that skips it
    const panel = menus && pad.kind === 'hands' && !this.zeroing; if (panel) { const [x, y] = view.box.toCss(this.pointer[0], this.pointer[1]), over = ui.aim(c.aimSeen ? x : -1, y, real, this.settings.trigger === 'auto', ui.isOn('tutor')); view.pointing = c.aimSeen && (over || !ui.isOn('tutor')); if (over) { if (c.shots.length) ui.shoot(); c.shots = []; c.held = false; } } else { ui.lower(); view.pointing = false; }
    if (!this.paused) { this.hour += real; w.step(real, c); }
    view.frozen = this.paused; if (this.settings.depth && !this.paused) { const e = pad.kind === 'hands' ? this.hands.eye : null; view.eyeWant = e ? { x: clamp(e[0] * 5.5, -1.3, 1.3), y: clamp(e[1] * 4, -0.7, 0.7) } : { x: w.crane.x * 0.045, y: w.crane.y * 0.04 }; } else view.eyeWant = { x: 0, y: 0 };
    view.step(real, w, c, pad.look); if (draw) view.render(w, c, pad.look); this.sound.update(real, w); if (this.playing) ui.update(real, w, pad.kind === 'hands' ? this.hands.pilot : null, this.tracker.stats.light);
    if (pad.kind === 'hands' && this.tracker.running && pad.away > (this.atTitle ? 0.25 : 1) * Night.ALONE) this.doze();
    // lowering the hands stops the game, except where nothing can happen anyway: reading the cards takes a while
    if (this.playing && pad.kind === 'hands') { if (!this.paused && !menus && pad.away > 1.3) void this.rest('away'); else if (this.paused && this.pausedBy === 'away') { this.back = pad.away === 0 ? this.back + real : 0; if (this.back > 0.8) this.resume?.('go'); } }
    for (const f of [...this.watchers]) f();
  }

  private hear(h: Happening) {
    const u = this.ui; switch (h.type) {
      case 'boss': u.setBoss(h.name, h.sub); this.sound.scene('boss', this.w.stage); break; case 'bossdown': u.setBoss(null); break; case 'full': if (this.playing && !u.isOn('tutor') && !store.get('pushed', false)) u.call(this.pad.kind === 'hands' ? '光满了，双掌一推' : '光满了，按 E 推窗'); break;
      case 'window': store.set('pushed', true); break; case 'warn': if (h.text === 'below') u.call('水下有东西'); else if (h.text === 'peng') u.call('化而为鸟'); else if (h.text === 'moon') u.call('天狗食月'); else if (h.text === 'night') { u.setBoss('夜', '把影子打亮'); u.call('朝影子打，打出光来', 3.6); } else if (h.text.startsWith('shade')) u.call(['', '二更的影子', '三更的影子', '四更的影子'][+h.text.slice(5)], 1.8); else if (h.text === 'home') u.call('天亮了，都回家吧', 5); else if (h.text === 'push') { u.setBoss(null); u.call(this.pad.kind === 'hands' ? '双掌推窗' : '按 E 推窗', 12); } break;
      case 'chain': if (h.n === 8) u.call('连破'); break;
    }
  }

  /* ------------------------------------------------------------- pause */
  private resume: ((v: string) => void) | null = null;
  async rest(why: 'away' | 'key') {
    if (this.paused) return; this.paused = true; this.pausedBy = why; this.back = 0; this.sound.pause(true); this.pad.settle(); this.ui.show('card', false); let v = '';
    while (v !== 'go' && v !== 'home' && v !== 'zero') { const pick = this.ui.pause(this.pad.kind === 'hands', this.pausedBy, this.safeAt); v = await Promise.race([pick, new Promise<string>((ok) => { this.resume = ok; })]);
      if (v === 'go' && this.pad.kind === 'hands' && !this.tracker.running) { await this.mend(null); this.pausedBy = 'away'; v = this.pad === this.mouse ? 'go' : 'again'; }
      if (v === 'settings') { this.ui.show('pause', false); if (await this.openSettings() === 'zero' && this.pad.kind === 'hands') v = 'zero'; } }
    this.resume = null; this.ui.show('pause', false); this.pad.settle(); this.w.flow = 0.05; this.sound.pause(false); this.paused = false; if (v === 'home') this.home(); if (v === 'zero') { const was = this.w.crane.inv; this.w.crane.inv = 99; await this.zero(true).catch(() => {}); this.w.crane.inv = Math.max(was, 1.5); }
  }
  async openSettings() {
    let cameras: { id: string; name: string }[] = []; try { cameras = (await this.tracker.cameras()).filter((d) => d.deviceId).map((d, i) => ({ id: d.deviceId, name: d.label || `摄像头 ${i + 1}` })); } catch { /* none */ } const b = this.tracker.blocked;
    const v = await this.ui.settings(this.settings, { cameras, hands: this.pad.kind === 'hands', proof: this.pad.kind === 'hands' ? `手势识别每秒 ${this.tracker.stats.fps.toFixed(0)} 次，每次 ${this.tracker.stats.ms.toFixed(0)} 毫秒，都在这台电脑里完成。识别库自带的统计回传已拦下 ${b.count} 次。` : '', change: (s, k) => { this.save(); this.apply(); this.onSettings(s, k); } }); return v;
  }

  /* ----------------------------------------------------------- evening */
  async run() { for (;;) { try { await this.evening(); } catch (e) { if (!(e instanceof Cut)) throw e; } this.playing = this.paused = this.zeroing = false; this.hands.onShot = null; this.ui.setBoss(null); this.view.scoutTo = 0; this.w.wipe(); } }

  /** a night that was left half way, and whether the player goes on with it. One started somewhere in the middle, for a look, is not written down. */
  private kept: Kept | null = null; private onward = false; private written = false;
  /** the watch from which this night could be taken up again, for whoever thinks of leaving */
  private get safeAt() { return this.playing && this.written && this.w.stage ? STAGES[this.w.stage].watch : ''; }

  private async evening() {
    this.kept = this.from ? null : unpack(store.get<unknown>('night', null), this.w.stats); this.onward = !!this.kept && !(this.errand && errand.anew);
    let how = this.errand ? 'camera' : await this.title(); this.errand = false; if (how === 'camera') { if (!(await this.lightUp())) how = 'mouse'; } if (how === 'mouse') this.toMouse(); this.atTitle = false;
    this.ui.only(); this.w.reset(DIFFICULTIES[this.settings.level]); this.relit = 0; this.view.hushAway(); this.view.sheathed = false; this.view.showSight = 1; this.view.showCrane = 1; this.ghost = { aim: null, lamp: false };
    if (this.pad.kind === 'hands') await this.zero(); await this.learn(); await this.watches(); await this.dawn();
  }

  private async title(): Promise<string> {
    const { view, ui, w, sound } = this; this.atTitle = true; if (!this.tracker.running) this.pad = this.mouse; ui.only(); w.reset(DIFFICULTIES[this.settings.level]); w.noFire = true; view.sheathed = false; view.showSight = 0; view.showCrane = 1; this.ghost = { aim: [View.LETTERS[0], View.LETTER_Y], lamp: true }; if (view.stage !== 0) { view.travel(0); await this.until(() => !view.travelling, 8); } view.hush(); sound.scene('hush');
    // four shots open the four letters; whoever clicks, and whoever has a slow computer, gets them all at once
    let rush = false; const hurry = () => { rush = true; }, t0 = performance.now(), beat = (s: number) => this.until(() => rush || (!this.byHand && performance.now() - t0 > 7000), s); addEventListener('pointerdown', hurry); addEventListener('keydown', hurry);
    try { await beat(0.9); for (let i = 0; i < 4; i++) { this.ghost.aim = [View.LETTERS[i], View.LETTER_Y]; await beat(i ? 0.34 : 0.5); view.strike(i, rush); sound.touch('letter', i); await beat(0.42); } } finally { removeEventListener('pointerdown', hurry); removeEventListener('keydown', hurry); } w.noFire = false; sound.scene('title');
    // whoever played with bare hands goes on with bare hands
    const bare = this.pad.kind === 'hands'; this.ghost = { aim: null, lamp: !bare }; view.showSight = bare ? 1 : 0;
    for (;;) {
      const v = await this.on(ui.title({ way: this.kept && { watch: this.kept.watch, name: `${STAGES[this.kept.watch].watch} ${STAGES[this.kept.watch].name}`, onward: this.onward }, best: store.get('best', 0), level: this.settings.level, levels: [{ name: '静夜', line: '慢一些，七盏灯' }, { name: '长夜', line: '刚刚好，五盏灯' }, { name: '无明', line: '又快又密，三盏灯' }], camera: !!navigator.mediaDevices?.getUserMedia, bare: this.pad.kind === 'hands' }));
      if (v === 'settings') { await this.on(this.openSettings()); continue; } if (v === 'credits') { await this.on(ui.credits(CREDITS, async () => new TextDecoder().decode(await asset('licences')))); continue; } sound.unlock(); return v;
    }
  }
  private errand = errand.pending;
  /** a test turns the clock by hand: real time means nothing then */
  byHand = false;

  /** permission, model, and both hands in view; false when the player would rather have the mouse */
  private async lightUp(): Promise<boolean> {
    const { ui, tracker, hands, view } = this; this.atTitle = false; ui.only(); this.sound.scene('lens'); view.showSight = 0; view.showCrane = 0; view.sheathed = true;
    let one = false, left = false, asked = this.hour, loaded = 0, seen = tracker.running; const gone = new Promise<'gone'>((ok) => void ui.answer('lens').then((v) => { if (v === 'one') one = true; else { left = true; ok('gone'); } }));
    const mouse = () => { this.watchers.delete(tick); errand.end(); this.toMouse(); view.showCrane = 1; view.sheathed = false; ui.show('lens', false); return false; };
    // some browsers hide the question behind a small icon, and then it looks as if nothing happened
    const tick = () => { ui.lensProgress(Math.min(0.99, loaded), !seen ? '请在浏览器的提示里允许使用摄像头' : loaded < 0.5 ? '正在取来识别手势的模型' : '正在教灯认识你的手'); if (!seen && this.hour - asked > 7) ui.lensTip('没看到提示？点一下地址栏里的小图标，把摄像头改成“允许”'); };
    tracker.onProgress = (v) => { loaded = v; }; ui.lens(tracker.running ? tracker.video : null); this.watchers.add(tick);
    for (;;) {
      try {
        const load = tracker.load('auto'); load.catch(() => {});
        if (!tracker.running) { errand.begin(!this.kept || this.onward); const opened = tracker.openCamera(this.settings.camera || undefined); opened.catch(() => {}); await this.on(Promise.race([opened, gone])); errand.end(); }
        if (left) return mouse(); this.wanted = seen = true; ui.lens(tracker.video); await this.on(Promise.race([load, gone])); if (left) return mouse(); break;
      } catch (e) {
        if (e instanceof Cut) { this.watchers.delete(tick); throw e; } const p = e instanceof CameraError ? e.problem : 'failed'; if (!(e instanceof CameraError)) console.error(e);
        const v = await this.on(ui.trouble(p, p === 'failed' ? String((e as Error).message).slice(0, 160) : hosted && p === 'denied' ? '刚刚点过允许的话，页面会自己刷新一次，再点一下就能接着走。手机上的 Claude 应用用不了摄像头。' : '')); if (v === 'mouse' || left) return mouse(); seen = false; asked = this.hour; ui.lens(null);
      }
    }
    this.watchers.delete(tick); ui.lensProgress(1, ''); this.pad = hands; let hold = 0, single = 0, offered = false, last = this.hour; if (this.settings.side === 'auto') hands.pilot.gunSide = 'Right';
    await this.until(() => { const dt = this.hour - last; last = this.hour; const P = hands.pilot; if (this.settings.side === 'auto') P.autoRole(dt); const g = P.gun.seen && P.gun.pose === 'gun', l = P.lamp.seen && P.lamp.pose === 'palm'; hold = clamp(hold + (g && l ? dt / 0.9 : -dt * 1.5), 0, 1); single = g && !P.lamp.seen ? single + dt : Math.max(0, single - dt); if (single > 3.5 && !offered) { offered = true; ui.lensChoices(['只用一只手', 'one'], ['改用鼠标', 'mouse']); } ui.lensUpdate(P, tracker.stats.light, hold); return hold >= 1 || one || left; });
    if (left) return mouse(); this.sound.touch('mark'); hands.pilot.recentre(); await this.wait(0.35); view.showCrane = 1; view.sheathed = false; ui.show('lens', false); store.set('camera', true); return true;
  }

  /** five lanterns teach the game this player's reach */
  private async zero(again = false) {
    const { ui, w, hands, view } = this, P = hands.pilot; this.zeroing = true; if (!again) this.sound.scene('lesson'); const was = view.showSight; view.showSight = 0; w.noFire = true; P.calibration.reset(); let skip = false, dwelt = 0; const quit = () => (skip ||= this.pad !== hands); void ui.answer('tutor').then((v) => { if (v === 'skip') skip = true; });
    const spots: [number, number][] = [[0.5, 0.42], [0.2, 0.28], [0.8, 0.62], [0.8, 0.28], [0.22, 0.62]];
    for (let i = 0; i < spots.length && !quit(); i++) {
      ui.tutor(i, 5, '校枪', this.settings.trigger === 'auto' ? '指着灯笼，停一小会儿' : '眼睛看着灯笼，食指指着它，拇指往下一扣'); const [x, y] = hands.plane(spots[i]), b = w.spawn(new Beacon(w, x, y, 0, 1.9, false)); let got: [number, number] | null = null, still = 0, last = this.hour, t = 0; await this.wait(i ? 0.45 : 0.9);
      hands.onShot = (p) => { got = [...p]; }; await this.until(() => { const dt = this.hour - last; last = this.hour; t += dt; const G = P.tracks[P.gunSide], ready = G.seen && G.pose === 'gun'; still = ready && G.speed < 0.07 ? still + dt : Math.max(0, still - dt * 2); if ((this.settings.trigger === 'auto' && still > 0.75) || (t > 9 && still > 1.1)) { got = [...G.point] as [number, number]; dwelt++; } if (t > 6 && this.settings.trigger !== 'auto') ui.tutor(i, 5, '校枪', '拇指先抬高，再快快扣下去；扣不响，指着灯笼停一会儿也行'); return !!got || quit(); }); hands.onShot = null;
      if (got) { P.calibration.add(got, spots[i]); view.hand.kick = 1.2; w.tell({ type: 'shot', from: 0, to: b.pos, aim: [x, y], beads: 1, auto: false, hit: null, depth: 26 }); b.take(); } else w.kill(b); await this.wait(0.3);
    }
    if (P.calibration.samples.length >= 3) { const keep = { o: [...P.gunReach.origin] as [number, number], g: [...P.gunReach.gain] as [number, number] }, { error } = P.calibration.apply(P.gunReach);
      // shots that point nowhere near the lanterns say nothing about the player's reach: keep the standard one, centred on the hand
      if (error > 0.2) { const S = P.calibration.samples, m = (f: (q: (typeof S)[0]) => number) => S.reduce((a, q) => a + f(q), 0) / S.length; P.gunReach.set(keep.o, [1 / P.gunReach.width, -1 / P.gunReach.height]); P.gunReach.centre([m((q) => q.p[0]), m((q) => q.p[1])], [0.5, 0.45]); }
      if (dwelt >= 3 && this.settings.trigger === 'thumb') { this.settings.trigger = 'auto'; this.save(); this.apply(); ui.call('扳机换成抬手就连射，设置里可以改回来', 4); } else ui.call('准星归你了'); } else P.recentre();
    this.zeroing = false; w.noFire = false; view.showSight = was || 1; ui.show('tutor', false); hands.settle(); await this.wait(again ? 0.2 : 0.9);
  }

  private async learn() {
    const { ui, w } = this, kind = this.pad.kind, done = store.get<string[]>('learned', []); if (done.includes(kind)) return; this.sound.scene('lesson'); w.safe = true; let skip = false; const hear = () => void ui.answer('tutor').then((v) => { if (v === 'skip') skip = true; else hear(); }); hear();
    // zeroing has already taught hands to shoot; without a hammer there is nothing to charge
    const list = LESSONS.filter((l) => kind === 'mouse' || (l.id !== 'shoot' && !(l.id === 'charge' && this.settings.trigger === 'auto'))), step = (i: number, l: Lesson) => ui.tutor(i, list.length, l.head, l[kind]); const ok = (f: () => boolean, most = 60) => this.until(() => skip || f(), most);
    for (let i = 0; i < list.length && !skip; i++) {
      const l = list[i]; step(i, l); await this.wait(0.4);
      if (l.id === 'lamp') for (const [x, y] of [[-4.6, 0.9], [2.4, -2.2]]) { const g = (w.guide = { x, y, r: 0.95, k: 0 }); let last = this.hour; await ok(() => { const dt = this.hour - last; last = this.hour; g.k = clamp(g.k + (Math.hypot(w.crane.x - x, w.crane.y - y) < 1 ? dt / 0.55 : -dt), 0, 1); return g.k >= 1; }); w.guide = null; if (!skip) { w.tell({ type: 'gather' }); this.sound.touch('mark'); } await this.wait(0.25); }
      if (l.id === 'shoot') { const b = [-3, 0.4, 3.6].map((x, k) => w.spawn(new Beacon(w, x, 1.7 - (k % 2) * 0.8))); await ok(() => b.every((q) => q.dying || q.gone)); }
      if (l.id === 'charge') { const b = [w.spawn(new Beacon(w, 0.4, 1.4, 3, 2.3))]; await ok(() => b.every((q) => q.dying || q.gone)); if (!skip) { await this.wait(0.5); b.push(w.spawn(new Beacon(w, -3.2, 0.9, 3, 2.3))); await ok(() => b.every((q) => q.dying || q.gone)); } }
      if (l.id === 'fist') { w.energy = 1; w.loom.start(drizzle(w)); const n = w.stats.bursts; await ok(() => { if (!w.focusing && w.energy < 0.5) w.energy = 0.5; return w.stats.bursts > n; }); await this.wait(1.0); w.loom.stop(); w.bullets.clear(); }
      if (l.id === 'sword') { w.edge = 1; w.loom.start(curtainOfRice(w)); let cut = 0; const f = (h: Happening) => { if (h.type === 'cut') cut++; }; w.on(f); await ok(() => cut >= 12); await this.wait(0.7); w.loom.stop(); w.bullets.clear(); }
      if (l.id === 'push') { const n = w.stats.windows; await ok(() => { w.energy = 1; return w.stats.windows > n; }); await this.wait(0.6); } if (!skip) { step(i + 1, l); this.sound.touch('mark'); await this.wait(0.35); }
    }
    w.wipe(); ui.show('tutor', false); store.set('learned', [...new Set([...done, kind])]); w.energy = 0.35; w.safe = false;
  }

  /** for tests and for the curious: ?watch=3&boss, or #watch-3-boss */
  from = 0; straight = false;
  private async watches() {
    const { ui, w, view, sound } = this, kept = this.onward && !this.from ? this.kept : null, first = kept?.watch ?? this.from; w.reset(DIFFICULTIES[this.settings.level]); this.playing = true; this.written = !!kept || !this.from; if (kept) { restore(w, kept); this.relit = kept.relit; }
    for (let n = first; n < 5; n++) {
      if (n && this.written) store.set('night', pack(w, n, this.relit)); w.stage = n; if (view.stage !== n) { view.travel(n); await this.until(() => view.stage === n, 12); } ui.show('hud'); ui.window(this.pad.kind === 'hands'); ui.stage(n, STAGES[n]); ui.card(STAGES[n]); void this.wait(3.7).then(() => ui.show('card', false)).catch(() => {}); sound.scene('stage', n); sound.touch('card', n); if (kept && n === first) this.rekindle(); await this.wait(2.4);
      const before = { ...w.stats }; w.run((this.straight ? GUARDIAN : PROGRAMME)[n](w)); for (;;) { await this.until(() => w.idle || w.over); if (!w.over) break; await this.dark(); } ui.setBoss(null); if (n === 4) break;
      this.straight = false; sound.scene('rest', n); await this.wait(1.0); const S = w.stats, sh = Math.max(1, S.shots - before.shots); const own = w.perks, all = (Object.keys(BLESSINGS) as Perk[]).filter((k) => !own.has(k)); const choice: Perk[] = []; while (choice.length < 3 && all.length) choice.push(all.splice(Math.floor(Math.random() * all.length), 1)[0]); if (w.lives <= 2 && !choice.includes('wick') && !own.has('wick')) choice[2] = 'wick';
      view.prefetch(n + 1); view.scoutTo = 1; const k = await this.on(ui.perks(STAGES[n], [['破', String(S.kills - before.kills)], ['擦光', String(S.grazes - before.grazes)], ['命中', `${Math.round(100 * (S.hits - before.hits) / sh)}%`], ['灯', `${w.lives}/${w.maxLives}`]], choice)); if (k === 'wick') { w.maxLives += 2; w.lives = w.maxLives; } else w.lives = Math.min(w.maxLives, w.lives + 1); w.perks.add(k); view.scoutTo = 0; w.tell({ type: 'life' }); await this.wait(0.9);
    }
  }
  /** the holes of the earlier watches come back into the sky, in the order they were shot */
  private rekindle() { const old = [...this.w.stars], t0 = this.hour; let k = 0; void this.until(() => { for (const to = Math.min(old.length, Math.ceil((this.hour - t0) / 2.6 * old.length)); k < to; k++) this.w.tell({ type: 'star', ...old[k] }); return k >= old.length; }).catch(() => {}); }
  private async dark() { const { w, ui, sound } = this; sound.scene('out'); ui.setBoss(null); await this.wait(1.5); const v = await this.on(ui.out(w.score, this.safeAt)); if (v === 'home') { this.keep(); this.home(); await this.wait(1); return; } this.relit++; w.relight(); sound.scene(w.boss ? 'boss' : 'stage', w.stage); if (w.boss) ui.setBoss((w.boss as any).title ?? '', (w.boss as any).sub ?? ''); this.pad.settle(); }
  private keep() { store.set('best', Math.max(store.get('best', 0), this.w.score)); }
  private async dawn() {
    const { ui, w, view, sound } = this; this.keep(); if (this.written) store.set('night', null); this.playing = false; sound.scene('dawn'); ui.show('hud', false); view.showSight = 0; view.sheathed = true; await this.wait(2.5); const map = starMap(w, this.relit);
    for (;;) { const v = await this.on(ui.dawn(map)); if (v === 'save') { const b = await new Promise<Blob | null>((ok) => map.toBlob(ok, 'image/png')); ui.dawnNote(b && await save(b, `弹指破夜-${w.stars.length}星.png`) ? '收好了，这是你一个人的星空' : '这里存不了文件，截一张图留着吧'); } else break; } ui.show('dawn', false);
  }
}

