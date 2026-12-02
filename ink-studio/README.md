# 墨池 · Ink Studio

A real-time ink-wash painting studio that runs a fluid simulation of water and pigment soaking into
paper fibres on the GPU. Open `index.html` in any recent desktop browser (WebGL2 with float render
targets is required) — it paints a plum branch for you first, then the paper is yours.

## What happens on the paper

Each sheet is a lattice of roughly 600k cells, stepped about 180 times a second.

| Layer | What it models |
| --- | --- |
| **Water** — D2Q9 lattice Boltzmann | Water flows with momentum and viscosity, damped by the porous paper (Darcy-style friction), and partially bounces back where fibres block it. |
| **Wet front** — fibre pinning | Dry cells are walls. A dry cell only wets when the water pushing at it exceeds a threshold set by local fibre density and noise, so fronts creep along fibres and leave feathered edges (毛边). Gravity (倾纸) and breath (吹墨) bias which fronts advance. |
| **Pigment in water** — conservative upwind transport | Pigment amount moves across cell faces with the flow, so nothing is created or lost. Edges evaporate faster, water flows outward to replace it and carries pigment, which darkens the rim the way real washes do. |
| **Fixed pigment** | Pigment settles into fibres (faster on raw paper, slower on sized), a little lifts back when re-wetted, and everything left in a drying cell is deposited. Tide-line stains build where a front stays pinned. |
| **Brush** | Capsule segments with a bristle profile across the stroke. Speed lowers pressure; ink load drains with distance, opening dry-brush gaps (飞白) that follow the paper's relief; fast lifts leave tapering tails (出锋). An optional tipped load darkens one side of the brush (笔尖蘸浓). |
| **Light** | Beer–Lambert absorbance over lit paper relief, a specular sheen on standing water that disappears as it dries, gold-leaf flakes that each catch the lamp at their own angle, and seal paste on its own opaque layer. |

## Tools

- **毛笔** brush · **清水** clean water (re-wets, lifts and pushes pigment into blooms)
- **吹墨** drop a pool and blow it into forking veins · **弹墨** flick spatter
- **题字** write a line in 楷 / 行 / 草 (Ma Shan Zheng, Zhi Mang Xing, Liu Jian Mao Cao) that bleeds like ink
- **印章** carve a 1–4 character seal (白文 or 朱文, square or round) with stone-chipped edges
- **倾纸** tilt dial or arrow keys: wet ink runs downhill (dramatic on 熟宣)
- Pigments 墨 胭脂 朱磦 藤黄 花青 赭石 mix subtractively on the paper (花青 over 藤黄 gives grass green); five ink densities 焦 浓 重 淡 清.
- Papers: 生宣, 熟宣, 绢本, 洒金, 仿古 — each with its own fibres, relief and physics constants.

## Time

Every action is an event stamped with the lattice step it applies at. Undo restores a GPU snapshot
taken at the start of the stroke and truncates the log; **回放** clears the paper and re-runs the
whole log through the same physics, so the painting grows again; **录像** records that replay as a
WebM time-lapse; **存图** saves a PNG.

## Source layout

```
src/shell.html        page markup
src/style.css         layout and theme tokens (celadon desk / Duan inkstone)
src/js/00-util.js     PRNG, WebGL program / texture / framebuffer helpers
src/js/10-shaders.js  all GLSL: fluid step, pigment step, brush injection, render, seal
src/js/20-paper.js    procedural papers at display and lattice resolution
src/js/30-sim.js      GPU state, ping-pong passes, snapshots, wet census, rendering
src/js/40-brush.js    pigments, ink shades, brush dynamics, spatter
src/js/50-glyphs.js   seal carving and inscription masks
src/js/60-studio.js   tools, event log, undo, time-lapse replay
src/js/70-ui.js       interface wiring
src/js/80-demo.js     the procedural opening piece
src/js/90-main.js     boot
build.mjs             assembles index.html (standalone) and dist/page.html (artifact body)
```

Build with `node build.mjs`. URL flags: `?demo=0` skips the opening piece, `?q=low` uses a coarser
lattice for slow GPUs.
