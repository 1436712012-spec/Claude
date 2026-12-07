# 冰海 · 五千尊 — task state

Real-time WebGL short film (120 s, 2.39:1) adapting the end of chapter 3 of *The Wandering Earth*.
Plan: /root/.claude/plans/20-smooth-hamster.md

## Done
- Engine: deterministic film clock (`applyFrame(t)` in src/cinema/shots.js), 13 shots, subtitles, post pipeline
- World: sky (stars, sun star, flash glare, blue atmosphere, ray-marched aurora), ice/land with crack network, control centre
- Actors: instanced suit figures (5000 field, marching column, lining crowd, battery row), 120k shore point-silhouettes, hero rigs (girl, old man, narrator) with faces, cracked/frosting visors
- FX: thrown ice/stone, door fog, dry-ice sublimation, glove + battery, ice block + shards
- Post: ACES, warm-preserving desaturation, thermal look + scan, whiteout, photographic develop, LDR sharpen, POV visor rim
- Audio: WebAudio graph (wind, door, crowd, impacts, heartbeat, breath, batteries, original wordless choir, hard cut, tinnitus, ice booms, pad, aurora shimmer); offline render API
- Visual review passes over all shots (tools/shots.mjs)

## In progress / next
- Live page check (click-to-start, pause, end), audio offline render check
- Publish private Artifact (dist/index.html + dist/app.js)
- MP4 render (tools/render.mjs) + audio mux, then deliver

## Commands
- `node tools/build.mjs` → dist/
- `node tools/shots.mjs out/shots 12,35,94 960` → review frames
