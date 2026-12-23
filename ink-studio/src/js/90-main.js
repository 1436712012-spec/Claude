/* ---------- 90 · boot ---------- */
(function boot() {
  const cv = document.getElementById('cv');
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) { document.getElementById('fail').hidden = false; return; }
  const caps = { floatLinear: !!gl.getExtension('OES_texture_float_linear') };
  const q = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  const budget = q.get('q') === 'low' ? 160000 : coarse ? 300000 : 620000;

  let studio, ui, demo;
  try {
    studio = new Studio(cv, gl, caps);
    ui = new UI(studio, budget);
    ui.newSheet('sheng', 20261202);
  } catch (err) {
    console.error(err);
    document.getElementById('fail').hidden = false;
    return;
  }
  demo = new Demo(studio, ui);
  const hall = new Hall(studio, ui);
  ui.emitDemoStop = () => demo.stop();
  studio.on('interrupt', () => demo.stop());
  window.inkStudio = { studio, ui, demo, hall };

  // brand mark: the app's own seal, carved by the same routine the seal tool uses
  ensureFont(SEAL_FONT, '墨池', 900).then(() => drawSealPreview(document.getElementById('logo'), carveSeal('墨池', 'bai', 'square', 3)));

  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ui.toast('显卡上下文丢失，请刷新页面'); });

  const step = now => { demo.tick(now); studio.tick(now); };
  if (q.get('manual')) window.inkStep = step;           // test harness drives frames itself
  else { const frame = now => { step(now); requestAnimationFrame(frame); }; requestAnimationFrame(frame); }
  // a scroll code in the address (standalone page) opens that painting instead of the demo
  const code = decodeURIComponent(location.hash.slice(1));
  if (code.startsWith(CODE_TAG)) hall.openCode(code);
  else if (q.get('demo') !== '0') demo.start();
})();
