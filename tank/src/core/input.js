import { clamp } from './math.js';

/**
 * Keyboard + mouse + touch input.
 *  - `virtual` lets the demo bot drive the tank.
 *  - `auto` lets the Gunner drive cannon + machine gun (full-auto mode).
 *  - Touch: left stick (move / flick up = jump), right-side drag = manual aim, buttons for jump / overdrive / pause.
 *    The stick is fixed where it is drawn: a finger landing on its ring steers at once, so pressing an arrow drives
 *    without any drag. A finger landing elsewhere on the left side brings a floating stick to that spot.
 */
export class Input {
  constructor(target) {
    this.keys = new Set();
    this.edge = new Set();
    this.mx = innerWidth / 2; this.my = innerHeight / 2; this.mouseT = -1e9;
    this.lmb = false; this.rmb = false;
    this.virtual = null; this.auto = null;
    this.anyPress = false;
    this.onPause = null; this.onPointer = null;
    this.touch = {
      enabled: (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window,
      stick: { id: -1, bx: 0, by: 0, x: 0, y: 0, axis: 0, up: false, low: 0 },
      aim: { id: -1, x: 0, y: 0, active: false, off: 70 },
      btn: { jump: -1, od: -1, pause: -1 },
    };
    this.W = innerWidth; this.H = innerHeight; this.layout();
    const kd = (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.edge.add(e.code);
      this.keys.add(e.code);
      this.anyPress = true;
    };
    addEventListener('keydown', kd);
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.lmb = this.rmb = false; this.releaseTouches(); });
    target.addEventListener('mousemove', (e) => { this.mx = e.clientX; this.my = e.clientY; this.mouseT = performance.now(); });
    target.addEventListener('mousedown', (e) => {
      this.mx = e.clientX; this.my = e.clientY; this.mouseT = performance.now();
      if (e.button === 0) this.lmb = true;
      if (e.button === 2) this.rmb = true;
      this.anyPress = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.lmb = false;
      if (e.button === 2) this.rmb = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    // touch via pointer events (multi-touch aware)
    addEventListener('pointerdown', (e) => this._pd(e), { passive: false });
    addEventListener('pointermove', (e) => this._pm(e), { passive: false });
    addEventListener('pointerup', (e) => this._pu(e));
    addEventListener('pointercancel', (e) => this._pu(e));
    // The browser's own list of fingers is the truth: system gestures and the switch to full screen can swallow a
    // pointerup, which would leave a dead finger holding the stick. Cancelling touchstart also stops the long-press
    // callout, double-tap zoom and page scrolling from stealing the drag (menus keep their normal behaviour).
    this.ptrs = new Map();
    for (const ev of ['touchstart', 'touchend', 'touchcancel']) addEventListener(ev, (e) => this._sync(e), { passive: false });
    addEventListener('resize', () => { this.W = innerWidth; this.H = innerHeight; this.layout(); });
  }

  layout() {
    const W = this.W, H = this.H, r = clamp(Math.min(W, H) * 0.105, 32, 58);
    this.r = r;
    this.btns = {
      jump: { x: W - r * 1.7, y: H - r * 1.8, r },
      od: { x: W - r * 3.9, y: H - r * 1.35, r: r * 0.86 },
      pause: { x: W - r * 0.95, y: r * 0.95, r: r * 0.58 },
    };
    this.stickR = clamp(Math.min(W, H) * 0.16, 46, 84);
    this.stickHome = { x: this.stickR * 1.55, y: H - this.stickR * 1.45 };
  }
  hitBtn(x, y) {
    for (const k of Object.keys(this.btns)) {
      const b = this.btns[k];
      if (Math.hypot(x - b.x, y - b.y) <= b.r * 1.15) return k;
    }
    return null;
  }

  _pd(e) {
    if (this.onPointer) this.onPointer(e);
    if (e.pointerType === 'mouse') return;
    this.touch.enabled = true;
    e.preventDefault();
    this.anyPress = true;
    const x = e.clientX, y = e.clientY, T = this.touch;
    if (e.pointerType === 'touch') this.ptrs.set(e.pointerId, { x, y });
    const b = this.hitBtn(x, y);
    if (b) {
      T.btn[b] = e.pointerId;
      if (b === 'jump') this.edge.add('Space');
      else if (b === 'od') this.edge.add('KeyE');
      else if (b === 'pause' && this.onPause) this.onPause();
      return;
    }
    this._claim(e.pointerId, x, y);
  }
  /** give a new finger its job: steering on the left, aiming everywhere else */
  _claim(id, x, y) {
    const T = this.touch, s = T.stick;
    if (x < this.W * 0.42 && s.id < 0) {
      const h = this.stickHome, onRing = Math.hypot(x - h.x, y - h.y) < this.stickR * 1.35;
      s.id = id; s.up = false;
      s.bx = onRing ? h.x : x; s.by = onRing ? h.y : y;
      this._steer(x, y, false);
    } else if (T.aim.id < 0) {
      T.aim.id = id; T.aim.x = x; T.aim.y = y; T.aim.active = true;
    }
  }
  _steer(x, y, moved) {
    const s = this.touch.stick, R = this.stickR;
    let dx = x - s.bx, dy = y - s.by;
    const l = Math.hypot(dx, dy);
    if (l > R) { // drag the base along so the thumb never leaves it
      s.bx += dx / l * (l - R); s.by += dy / l * (l - R); dx = x - s.bx; dy = y - s.by;
    }
    s.x = s.bx + dx; s.y = s.by + dy;
    const a = dx / R;
    s.axis = Math.abs(a) < 0.13 ? 0 : clamp((Math.abs(a) - 0.13) / 0.42, 0, 1) * Math.sign(a);
    // jump = a flick upwards from the lowest recent point, wherever on the ring the thumb came down
    if (!moved || y > s.low) s.low = y;
    else if (s.low - y > R) s.low = y + R;
    const up = (s.low - y) / R > 0.75;
    if (up && !s.up) this.edge.add('Space');
    s.up = up;
  }
  /** forget fingers the browser no longer lists, then hand their jobs to the ones still down */
  _sync(e) {
    if (e.type === 'touchstart' && e.cancelable && !(e.target instanceof Element && e.target.closest('#panel'))) e.preventDefault();
    const list = [...e.touches], T = this.touch;
    if (this.ptrs.size > list.length) {
      for (const [id, p] of this.ptrs) if (!list.some((t) => Math.hypot(t.clientX - p.x, t.clientY - p.y) < 48)) this._release(id);
      for (const id of this.ptrs.keys()) { if (this.ptrs.size <= list.length) break; this._release(id); } // same spot: the older one is the ghost
    }
    if (T.stick.id < 0 && T.aim.id >= 0 && e.type === 'touchstart') {
      const p = this.ptrs.get(T.aim.id);
      if (p && p.x < this.W * 0.42) { const id = T.aim.id; T.aim.id = -1; T.aim.active = false; this._claim(id, p.x, p.y); }
    }
  }
  _pm(e) {
    if (e.pointerType === 'mouse') return;
    const T = this.touch, p = this.ptrs.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (e.pointerId === T.stick.id) {
      e.preventDefault();
      this._steer(e.clientX, e.clientY, true);
    } else if (e.pointerId === T.aim.id) {
      e.preventDefault();
      T.aim.x = e.clientX; T.aim.y = e.clientY;
    }
  }
  _pu(e) { this._release(e.pointerId); }
  _release(id) {
    const T = this.touch;
    this.ptrs.delete(id);
    if (id === T.stick.id) { T.stick.id = -1; T.stick.axis = 0; T.stick.up = false; }
    if (id === T.aim.id) { T.aim.id = -1; T.aim.active = false; }
    for (const k of Object.keys(T.btn)) if (T.btn[k] === id) T.btn[k] = -1;
  }
  releaseTouches() {
    const T = this.touch;
    this.ptrs.clear();
    T.stick.id = -1; T.stick.axis = 0; T.aim.id = -1; T.aim.active = false;
    for (const k of Object.keys(T.btn)) T.btn[k] = -1;
  }

  held(code) { return this.keys.has(code); }
  pressed(code) { return this.edge.has(code); }
  get axis() {
    if (this.virtual) return (this.virtual.right ? 1 : 0) - (this.virtual.left ? 1 : 0);
    if (this.touch.stick.id >= 0) return this.touch.stick.axis;
    return ((this.held('KeyD') || this.held('ArrowRight')) ? 1 : 0) - ((this.held('KeyA') || this.held('ArrowLeft')) ? 1 : 0);
  }
  get left() { return this.axis < -0.2; }
  get right() { return this.axis > 0.2; }
  get fire() { return this.virtual ? this.virtual.fire : (this.auto && !this.auto.aimOnly) ? this.auto.fire : (this.lmb || !!this.touchFire); }
  get mg() { return this.virtual ? this.virtual.mg : (this.auto && !this.auto.aimOnly) ? this.auto.mg : (this.rmb || this.held('KeyF') || !!this.touchFire); }
  get jump() { return this.virtual ? this.virtual.jump : this.pressed('Space') || this.pressed('KeyW'); }
  get missile() { return this.virtual ? this.virtual.missile : this.pressed('KeyQ'); }
  get overdrive() { return this.virtual ? this.virtual.overdrive : this.pressed('KeyE'); }
  get skill() { return this.virtual ? this.virtual.skill : this.pressed('KeyR'); }
  get aimX() { return this.virtual ? this.virtual.aimX : this.auto ? this.auto.aimX : (this.touch.aim.active ? this.touch.aim.x : this.mx); }
  get aimY() { return this.virtual ? this.virtual.aimY : this.auto ? this.auto.aimY : (this.touch.aim.active ? this.touch.aim.y - this.touch.aim.off : this.my); }
  endFrame() {
    this.edge.clear(); this.anyPress = false;
    if (this.virtual) { this.virtual.jump = this.virtual.missile = this.virtual.overdrive = this.virtual.skill = false; }
  }
}
