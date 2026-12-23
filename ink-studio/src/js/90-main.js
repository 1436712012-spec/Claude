/* ---------- 90 · boot ---------- */
(function boot() {
  const cv = document.getElementById('cv');
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) { document.getElementById('fail').hidden = false; return; }
  const caps = { floatLinear: !!gl.getExtension('OES_texture_float_linear') };
  const q = new URLSearchParams(location.search);
  const coarse = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  const asked = q.get('q') === 'low' ? 160000 : +q.get('q'), most = asked || (coarse ? 300000 : 620000);   // lattice cells

  let studio, ui, demo;
  try {
    studio = new Studio(cv, gl, caps);
    ui = new UI(studio, most);
    ui.newSheet('sheng', 20261202);
    // Try the ink on the fresh sheet: three steps should fit in two thirds of a frame, or the lattice gets coarser.
    if (!asked && !q.get('manual')) {
      const cells = 3.5e6 / studio.sim.measure();
      if (cells < most) {
        ui.budget = [460000, 340000, 250000, 180000].find(c => c < most && c <= cells) || 140000;
        ui.newSheet('sheng', 20261202);
      }
    }
  } catch (err) {
    console.error(err);
    document.getElementById('fail').hidden = false;
    return;
  }
  demo = new Demo(studio, ui);
  const hall = new Hall(studio, ui);
  ui.emitDemoStop = () => demo.stop();
  ui.again = () => ui.askNewSheet('sheng', () => demo.again());
  studio.on('interrupt', () => demo.stop());
  window.inkStudio = { studio, ui, demo, hall };

  // brand mark: the app's own seal, carved by the same routine the seal tool uses
  ensureFont(SEAL_FONT, '墨池', 900).then(() => drawSealPreview(document.getElementById('logo'), carveSeal('墨池', 'bai', 'square', 3)));

  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ui.toast('显卡上下文丢失，请刷新页面'); });

  const step = now => { demo.tick(now); studio.tick(now); ui.view.tick(now); };
  if (q.get('manual')) window.inkStep = step;           // test harness drives frames itself
  else { const frame = now => { step(now); requestAnimationFrame(frame); }; requestAnimationFrame(frame); }
  // Lay out the painting a republish interrupted, or what the address names, or the sheet last left on
  // the desk, or else start the demonstration.
  const start = async saved => {
    if (saved && saved.head && await hall.restore(saved)) return;
    if (await hall.route(true)) return;
    if (await hall.reopen()) return;
    if (q.get('demo') !== '0') demo.start();
  };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => hall.snapshot());
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})();
