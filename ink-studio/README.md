# 墨池 · Ink Studio

A real-time ink-wash painting studio that runs a fluid simulation of water and pigment soaking into
paper fibres on the GPU. Open `index.html` in any recent browser (WebGL2 with float render targets
is required): a brush you can watch paints a plum branch first, then the paper is yours. A finished
sheet can be replayed from its first stroke, mounted as a scroll, hung in a shared gallery, or sent
to someone as a line of text that grows into the same painting on their paper.

## What happens on the paper

Each sheet is a lattice of up to 620,000 cells, stepped 180 times a second on any display. How fine
it is depends on the device: at start the page tries the ink on the fresh sheet, times a few steps
and lays a coarser one if they would not fit in a frame. If frames come late anyway, the sheet is
drawn a little less sharply and then the ink runs slower; the hand never waits.

| Layer | What it models |
| --- | --- |
| **Water** — D2Q9 lattice Boltzmann | Water flows with momentum and viscosity, damped by the porous paper (Darcy-style friction), and partially bounces back where fibres block it. |
| **Wet front** — fibre pinning | Dry cells are walls. A dry cell only wets when the water pushing at it exceeds a threshold set by local fibre density and noise, so fronts creep along fibres and leave feathered edges (毛边). Gravity (倾纸) and breath (吹墨) bias which fronts advance. |
| **Pigment in water** — conservative upwind transport | Pigment amount moves across cell faces with the flow, so nothing is created or lost. Edges evaporate faster, water flows outward to replace it and carries pigment, which darkens the rim the way real washes do. |
| **Fixed pigment** | Pigment settles into fibres (faster on raw paper, slower on sized), a little lifts back when re-wetted, and everything left in a drying cell is deposited. Tide-line stains build where a front stays pinned. |
| **Brush** | A teardrop footprint, belly and tip, swept between poses (see below). Speed lowers pressure; ink load drains with distance, opening dry-brush gaps (飞白) that follow the paper's relief; fast lifts leave tapering tails (出锋). |
| **Light** | Beer–Lambert absorbance over lit paper relief, a specular sheen on standing water that disappears as it dries, gold-leaf flakes that each catch the lamp at their own angle, and seal paste on its own opaque layer: cinnabar, or ground gold on red paper. |

## The brush

The tuft is a belly under the handle and a tip lying on the paper. Friction holds the tip where it is
while the belly moves on; once the hairs are taut the tip is towed along behind, so it swings around
corners a little late and folds when the hand turns back on itself (逆锋).

How the handle leans decides what the stroke looks like. Upright (中锋) the tip runs down the middle
and both edges are full. Laid over (侧锋) it runs along one edge: that side is crisp, the belly side
breaks into flying white. With the tip dipped in dark ink (笔尖蘸浓) a laid stroke carries the whole
range from dark to pale across its width, which is how the trunk and petals of the opening piece are
painted.

Lean comes from the pose dial (drag it, or press <kbd>S</kbd>; hold <kbd>Shift</kbd> for one stroke),
or from the pen itself when it reports tilt. A speckled-bamboo brush is drawn over the sheet in
exactly that pose, for your own hand, for the demonstration and for every replay
(<kbd>B</kbd> puts it away).

## Tools

- **毛笔** brush · **清水** clean water (re-wets, lifts and pushes pigment into blooms)
- **吹墨** drop a pool and blow it into forking veins · **弹墨** flick spatter
- **题字** write a line in 楷 / 行 / 草 (Ma Shan Zheng, Zhi Mang Xing, Liu Jian Mao Cao). Small characters
  are written nearly dry and stay crisp, large ones bleed a little, and more 水分 lets them bloom
- **印章** carve a 1–4 character seal (白文 or 朱文, square or round) with stone-chipped edges
- **倾纸** tilt dial or arrow keys: wet ink runs downhill (dramatic on 熟宣)
- Pigments 墨 胭脂 朱磦 藤黄 花青 赭石 mix subtractively on the paper (花青 over 藤黄 gives grass green); five ink densities 焦 浓 重 淡 清.
- Papers: 生宣, 熟宣, 绢本, 洒金, 仿古 — each with its own fibres, relief and physics constants.

## Time

Every action is an event stamped with the lattice step it applies at. Undo restores a GPU snapshot
taken at the start of the stroke and truncates the log; **回放** clears the paper and re-runs the
whole log through the same physics, so the painting grows again; **录像** records that replay as a
WebM time-lapse; **存图** saves a PNG.

### Old sheets (旧纸)

Every sheet painted by hand is kept in the browser as its event log and a small picture: soon after
each mark, and at once when it leaves the desk. The sheet on the desk is laid out again on the next
visit; the latest six wait under 旧纸 in the gallery dialog. They live in `localStorage` under
`mochi-sheets`, a list of `{id, code, title, paper, aspect, strokes, at, desk, thumb}`, newest first.
Without browser storage the drawer lasts as long as the page is open.

## Mounting (装裱)

The sheet becomes a **hanging scroll** (立轴: figured silk above and below, a pale inner frame, an
optional 诗堂 title panel, two free ribbons, silk-wrapped rods with turned knobs) or a **handscroll**
(手卷: brocade wrapper with title slip and jade clasp, an 引首 in large characters, the painting, and a
colophon). The date is written the traditional way, as the sexagenary year and the nearest solar term,
worked out from the sun's position.

It behaves like an object: it unrolls under a drag, the roll thins as it pays out while its surface
turns without slipping, a click steps closer, and the ribbons swing. Save a still (up to 16 million
pixels) or a film of the unrolling.

## Sharing

A painting is shared as what was done, never as pixels; whoever opens it runs the same physics from
the first touch.

- **画卷码 / link**: the event log as text. Brush geometry is quantized and split into sixteen
  predicted columns, then deflated: the opening piece, 409 strokes, comes to about 23,000
  characters. Decoding treats the text as hostile: sizes are capped while inflating, every field is
  checked and clamped, unknown papers and fonts are refused.
- **画廊**: a shared wall, available when the page runs as a claude.ai artifact with a database.
  Painters can write only under their own id (at most 16 works each). `gallery/<id>` holds titles and
  small thumbnails, `scrolls/<id>/works/<work>` the logs. The address of a work is `#hua-<work>`.

A scroll re-grows on the sender's lattice when the device can afford it and is rescaled otherwise, so
a phone and a desktop show the same painting at different fineness.

## Source layout

```
src/shell.html        page markup
src/style.css         layout and theme tokens (celadon desk / Duan inkstone)
src/js/00-util.js     PRNG, WebGL program / texture / framebuffer helpers
src/js/10-shaders.js  all GLSL: fluid step, pigment step, brush injection, render, seal
src/js/20-paper.js    procedural papers at display and lattice resolution
src/js/30-sim.js      GPU state, ping-pong passes, snapshots, wet census, rendering
src/js/40-brush.js    pigments, ink shades, belly-and-tip brush, spatter
src/js/50-glyphs.js   seal carving and inscription masks
src/js/60-studio.js   tools, event log, undo, time-lapse replay
src/js/65-share.js    scroll codes: packing, validation, rescaling
src/js/67-mount.js    silk, rods, rolls and knobs; both scroll formats at any point of unrolling
src/js/70-ui.js       interface wiring, saving, recording
src/js/72-brushview.js  the visible brush
src/js/75-hall.js     mounting room, gallery, old sheets, addresses, surviving a republish
src/js/80-demo.js     the procedural opening piece
src/js/90-main.js     boot
build.mjs             assembles index.html, one self-contained page
```

Build with `node build.mjs`; nothing to install. The only outside request is for the Chinese typefaces
(Google Fonts); without them inscriptions fall back to the system's.

URL flags: `?demo=0` skips the opening piece, `?q=low` uses a coarser lattice for slow GPUs, and
`?q=<cells>` sets its size directly instead of trying the ink (at most 620,000 cells otherwise,
300,000 on phones).
