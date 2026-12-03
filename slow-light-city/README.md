# 慢光之城 · Slow Light City

A top-down stealth game in a city where light travels only 7 tiles per second.
Everything on screen is drawn from the light that has reached you, so distant things appear as they were in the past.

Open `index.html` in a browser. No build step and no dependencies.

## Mechanics (all derived from one light-cone solver)
- **Delayed images**: every moving thing keeps a history; observers solve `c·(t − tₑ) = |O − P(tₑ)|` for each emission time.
- **Afterimages**: watchers chase the version of you that their light shows them.
- **Light echoes**: a flash seen through fog is an ellipse whose foci are the source and you.
- **Mirrors**: method of images, so a reflected image is older than a direct one.
- **Spiral lighthouse**: a rotating beam at finite c is an Archimedean spiral. You see it distorted, and getting caught means waiting for your reflection to travel back.
- **Superluminal jump**: jumping toward a watcher at 4c shows them two of you, one moving backwards in time.
- **Doppler colour**: images approaching you shift toward blue and receding ones toward red.
- **Alarms** spread at c, so you can outrun news of your own discovery.

## Watcher's-eye replay
After a level, rewatch the run through any watcher's eyes. The log is solved against the same light-cone equation, so you see exactly which out-of-date version of you each watcher was looking at.

Files: `core.js` (optics, solver, audio), `levels.js`, `game.js` (simulation), `render.js`, `replay.js`, `ui.js`.
