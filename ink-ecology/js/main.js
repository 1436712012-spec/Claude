/* 墨迹生态 · main — boot, theme, resize, and the fixed-step loop. */
(function (G) {
  'use strict';
  const Ink = G.Ink;
  const store = Ink.store;
  const canvas = document.getElementById('stage');

  const app = {
    speed: 1,
    world: null,
    renderer: new Ink.Renderer(canvas),
    audio: new Ink.Audio(),
    ui: null,
    themePref: store.get('theme', null), // null = follow the system
  };
  G.inkApp = app;

  const mq = G.matchMedia ? G.matchMedia('(prefers-color-scheme: dark)') : null;
  function resolvedTheme() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    return mq && mq.matches ? 'dark' : 'light';
  }
  app.setTheme = function (name, explicit) {
    if (explicit) {
      document.documentElement.setAttribute('data-theme', name);
      store.set('theme', name);
    }
    app.renderer.setTheme(name);
    if (app.ui) app.ui.onTheme();
  };
  if (app.themePref) document.documentElement.setAttribute('data-theme', app.themePref);
  if (mq && mq.addEventListener) mq.addEventListener('change', () => app.setTheme(resolvedTheme()));

  function size() {
    const r = canvas.getBoundingClientRect();
    return { w: Math.max(320, Math.round(r.width)), h: Math.max(320, Math.round(r.height)) };
  }
  const dpr = () => Math.min(2, G.devicePixelRatio || 1);

  const s0 = size();
  app.world = new Ink.World(s0.w, s0.h);
  app.renderer.theme = Ink.THEMES[resolvedTheme()];
  app.renderer.resize(s0.w, s0.h, dpr());
  app.world.seedPlants(Math.round(app.world.plantCap() * 0.5));
  // let the moss settle a little before anyone arrives
  for (let i = 0; i < 90; i++) app.world.growPlants(1 / 3);

  // swap in a whole new world (resume from a saved sheet)
  app.loadWorld = function (W) {
    app.world = W;
    const s = size();
    if (W.w !== s.w || W.h !== s.h) W.resize(s.w, s.h);
    app.renderer.resize(s.w, s.h, dpr());
    app.renderer.clearTrail();
    app.renderer.fx.length = 0;
  };

  app.ui = new Ink.UI(app);
  app.audio.on = false;
  app.ui.init();
  app.ui.onTheme();

  let resizeT = 0;
  G.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      const s = size();
      app.world.resize(s.w, s.h);
      app.renderer.resize(s.w, s.h, dpr());
      app.ui.drawRiver();
    }, 120);
  });

  // fonts arrive late: repaint text that lives on canvases
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { app.ui.drawRiver(); });

  const STEP = Ink.worldCfg.dt;
  let last = performance.now(), acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    let simDt = 0;
    if (app.speed > 0) {
      acc += dt * app.speed;
      let steps = 0;
      const maxSteps = 14;
      while (acc >= STEP && steps < maxSteps) {
        app.world.step(STEP);
        acc -= STEP;
        simDt += STEP;
        steps++;
      }
      if (steps === maxSteps) acc = 0; // fall behind gracefully instead of spiralling
    } else {
      // keep birth animations moving while paused
      app.world.flushPending();
      for (const c of app.world.creatures) if (c.birth > 0) c.birth = Math.max(0, c.birth - dt / 0.9);
    }
    const evs = app.world.events;
    if (evs.length) {
      for (const e of evs) { app.renderer.onEvent(e, app.world); app.ui.onEvent(e); }
      evs.length = 0;
    }
    app.ui.frame(dt, simDt);
    app.renderer.draw(app.world, dt, app.ui);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})(window);
