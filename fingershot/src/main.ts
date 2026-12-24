import css from './ui/style.css';
import { asset, once, text } from './assets';
import { View } from './game/view';
import { Night } from './game/night';
import { UI } from './ui/ui';
import { Tracker } from './vision/tracker';
import { Conductor } from './audio/conductor';

const Q = new URLSearchParams(location.search), manual = Q.has('manual');
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
const canvas = document.getElementById('stage') as HTMLCanvasElement, ui = new UI(document.body);

/** keeps the picture fluent: resolution is the only thing that gives way, and it comes back when there is room */
class Governor {
  scale = 1; private avg = 16; private calm = 0; private ceiling = 1; private hold = 0; mode: 'auto' | 'high' | 'low' = 'auto'; readonly ratio = Math.min(2, window.devicePixelRatio || 1);
  constructor(private view: View) { this.fit(); window.addEventListener('resize', () => this.fit()); }
  private get start() { const px = innerWidth * innerHeight * this.ratio ** 2; return Math.min(1, Math.sqrt(2.1e6 / px)); }
  set(mode: 'auto' | 'high' | 'low') { this.mode = mode; this.ceiling = 1; this.fit(); }
  fit() { const px = innerWidth * innerHeight * this.ratio ** 2, cap = Math.min(1, Math.sqrt(4.6e6 / px)); this.scale = this.mode === 'high' ? cap : this.mode === 'low' ? Math.min(0.62, this.start * 0.62) : this.start; this.put(); }
  private put() { this.view.box.resize(innerWidth, innerHeight, this.ratio, this.scale); }
  watch(ms: number, dt: number) {
    if (this.mode !== 'auto' || ms > 250) return; this.avg += (ms - this.avg) * 0.06; this.hold -= dt; if (this.hold > 0) return;
    if (this.avg > 19.5 && this.scale > 0.4) { this.ceiling = Math.max(0.4, this.scale * 0.97); this.scale = Math.max(0.4, this.scale * (this.avg > 28 ? 0.75 : 0.87)); this.put(); this.hold = 1.1; this.avg = 16; this.calm = 0; }
    else if (this.avg < 17.6 && (this.calm += dt) > 6) { this.calm = 0; if (this.scale < this.ceiling * 0.99) { this.scale = Math.min(this.ceiling, this.scale * 1.1); this.put(); this.hold = 1; } else this.ceiling = Math.min(1, this.ceiling * 1.02); }
  }
}
const nap = () => new Promise((ok) => (manual ? setTimeout(ok) : requestAnimationFrame(ok)));

async function open() {
  ui.show('load'); ui.loading(0.02); const sound = new Conductor(() => once('music')), band = sound.load().catch((e) => console.warn('the band did not come', e)); document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));
  const faces = [['MaShan', 'font-mashan'], ['WenKai', 'font-wenkai']].map(async ([n, f]) => { const face = new FontFace(n, await asset(f)); document.fonts.add(await face.load()); });
  let view: View; try { view = new View(canvas); } catch (e) { console.error(e); ui.show('load', false); await ui.trouble('failed', '这个浏览器没有开启 WebGL 2，画面画不出来。'); return; }
  const governor = new Governor(view); ui.loading(0.08); await nap();
  for (const k of view.prepare(0)) { ui.loading(0.08 + 0.8 * k); await nap(); }
  await Promise.all(faces).catch((e) => console.warn('fonts', e)); view.cutLetters('弹指破夜', 'MaShan, "Xingkai SC", KaiTi, serif'); ui.loading(0.94); await nap();
  const tracker = new Tracker({ worker: () => new Worker(URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }))), loader: async () => { workerCode = await text('worker'); return once('vision-loader'); }, wasm: () => once('vision-wasm'), hand: () => once('hand'), face: () => once('face') }); let workerCode = '';
  const night = new Night(view, ui, sound, tracker, canvas); governor.set(night.settings.quality); night.onSettings = (s, k) => { if (k === 'quality') governor.set(s.quality); if (k === 'camera' && tracker.running) void tracker.openCamera(s.camera).catch((e) => console.warn(e)); };
  if (Q.has('watch')) night.from = Math.max(0, Math.min(4, Number(Q.get('watch')) - 1)); night.straight = Q.has('boss');
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); void ui.trouble('failed', '显卡刚刚重启了一次，刷新页面就好。'); });
  if (manual || Q.has('probe')) Object.assign(window, { __night: night, __view: view, __ui: ui, __tracker: tracker, __sound: sound });
  ui.loading(1); if (!manual) { sound.unlock(); await new Promise((ok) => setTimeout(ok, 260)); if (!sound.awake) { await ui.knock(); sound.unlock(); await new Promise((ok) => setTimeout(ok, 1150)); } await Promise.race([band, new Promise((ok) => setTimeout(ok, 5000))]); } ui.show('load', false); void night.run().catch((e) => { console.error(e); void ui.trouble('failed', String(e?.message ?? e)); });
  if (manual) return;
  let last = performance.now(); const loop = (t: number) => { requestAnimationFrame(loop); const ms = t - last; last = t; if (ms <= 0) return; night.frame(Math.min(0.1, ms / 1000)); governor.watch(ms, ms / 1000); }; requestAnimationFrame(loop);
  // the big files start travelling while the player is still looking at the title
  setTimeout(() => { for (const n of ['vision-loader', 'vision-wasm', 'hand', 'face', 'worker']) void asset(n).catch(() => {}); }, 2500);
}
void open();
