import css from './ui/style.css';
import { asset, once, received } from './assets';
import { View } from './game/view';
import { Night } from './game/night';
import { UI } from './ui/ui';
import { errand } from './platform';
import { Governor } from './render/governor';
import { Tracker } from './vision/tracker';
import { Conductor } from './audio/conductor';

const Q = new URLSearchParams(location.search), manual = Q.has('manual');
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
const canvas = document.getElementById('stage') as HTMLCanvasElement, ui = new UI(document.body);

const nap = () => new Promise((ok) => (manual ? setTimeout(ok) : requestAnimationFrame(ok)));

async function open() {
  ui.show('load'); ui.loading(0.02); const sound = new Conductor(() => once('music')), band = sound.load().catch((e) => console.warn('the band did not come', e)); document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));
  const faces = [['MaShan', 'font-mashan'], ['WenKai', 'font-wenkai']].map(async ([n, f]) => { const face = new FontFace(n, await asset(f)); document.fonts.add(await face.load()); });
  let view: View; try { view = new View(canvas); } catch (e) { console.error(e); ui.show('load', false); await ui.trouble('failed', '这个浏览器没有开启 WebGL 2，画面画不出来。'); return; }
  const ratio = Math.min(2, window.devicePixelRatio || 1), governor = new Governor(() => innerWidth * innerHeight * ratio ** 2, (scale) => view.box.resize(innerWidth, innerHeight, ratio, scale)); addEventListener('resize', () => governor.fit()); ui.loading(0.08); await nap();
  for (const k of view.prepare(0)) { ui.loading(0.08 + 0.8 * k); await nap(); }
  await Promise.all(faces).catch((e) => console.warn('fonts', e)); view.cutLetters('弹指破夜', 'MaShan, "Xingkai SC", KaiTi, serif'); ui.loading(0.94); await nap();
  const tracker = new Tracker({ worker: () => asset('worker'), loader: () => asset('vision-loader'), wasm: () => once('vision-wasm'), hand: () => once('hand'), face: () => once('face'), received: () => received(['vision-loader', 'vision-wasm', 'hand', 'face']) });
  const night = new Night(view, ui, sound, tracker, canvas); governor.set(night.settings.quality); night.onSettings = (s, k) => { if (k === 'quality') governor.set(s.quality); if (k === 'camera' && tracker.running) void tracker.openCamera(s.camera).catch((e) => console.warn(e)); };
  if (Q.has('watch')) night.from = Math.max(0, Math.min(4, Number(Q.get('watch')) - 1)); night.straight = Q.has('boss');
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); void ui.trouble('failed', '显卡刚刚重启了一次，刷新页面就好。'); });
  if (manual || Q.has('probe')) Object.assign(window, { __night: night, __view: view, __ui: ui, __tracker: tracker, __sound: sound });
  ui.loading(1); if (!manual) { sound.unlock(); await new Promise((ok) => setTimeout(ok, 260)); if (!sound.awake) { await ui.knock(errand.pending ? '看得见了，点一下接着走' : undefined); sound.unlock(); await new Promise((ok) => setTimeout(ok, 1150)); } await Promise.race([band, new Promise((ok) => setTimeout(ok, 5000))]); } ui.show('load', false); void night.run().catch((e) => { console.error(e); void ui.trouble('failed', String(e?.message ?? e)); });
  if (manual) return;
  let last = performance.now(); const loop = (t: number) => { requestAnimationFrame(loop); const ms = t - last; last = t; if (ms <= 0) return; night.frame(Math.min(0.1, ms / 1000)); governor.watch(ms); }; requestAnimationFrame(loop);
  // the big files start travelling while the player is still looking at the title
  setTimeout(() => { for (const n of ['vision-loader', 'vision-wasm', 'hand', 'face', 'worker']) void asset(n).catch(() => {}); }, 2500);
}
void open();
