# TASK_STATE — 《散步六千万年》

分镜与设定：`film/docs/分镜.md`。120 BPM，每步 0.5 秒，1 小节 2 秒。总长约 308 秒：史前 42 秒，古代 40 秒，近两百年是主菜。

## 主人的反馈（最高优先级）
1. 远古少一些，主要是近代每个时代的发展。人不好看。
2. 不要分割线。旧画风（粗黑描边、仿古画媒介）很不喜欢。

## 新方向（待主人确认样片）
- 全片同一只手画：动画电影质感，细线、柔光、逆光轮廓、手绘背景、真实透视。时代差异靠光线、天气、色彩、服装、道具来做。
- 转场没有线：下一个世界从他的脚印里晕开，鞋先变，最后才是头。

## 状态
- [x] 引擎：骨骼、表情、狗、猫、镜头、折叠时间
- [x] 新画风模块 `film/src/look/`：脸、身体、衣橱、古猿、自然、城镇、群演、道具、字幕、光照
- [x] 原生光照 `film/native/light.c`（笔触、透视地面、光柱、积云、晕染、湿地面）
- [x] 样片三景：`film/src/scenes/{savanna,street80,phone}.js`
- [x] 并行渲染 `film/tools/render.js`；配乐引擎 `film/audio/{kit,score}.py`
- [ ] 主人确认画风
- [ ] 其余时代全部用新画风重画（`film/src/eras/` 是被否的旧版，只留笑点和时间点）
- [ ] 全片配乐与音效
- [ ] 成片渲染、逐段检查、交付

## 常用命令（在 `film/` 下）
- 编译原生库：`./native/build.sh`
- 看几帧：`FILM_SCALE=1 FILM_ORDER=savanna:12,street80:7 CW=960 COLS=2 node tools/shot.js out/a.jpg 1 5 9`
- 渲片段：`FILM_ORDER=… python3 audio/score.py out/a.wav && FILM_ORDER=… node tools/render.js out/a.mp4 --audio out/a.wav`

## 坑
- `S.part` 画纯矩形曾经慢 800 倍（Skia 嵌套矩形模糊），`styles.js` 的 `outer` 已改成略歪的外框，别改回去。
- `gfx.stroke` 有最小线宽，新画风里用 `look/pen.js` 的 `rib`。
