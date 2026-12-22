# 《万灯长明》· 项目进度

《心灵终结 3》玩家自制宣传短片，108.75 秒。目的只有一个：让更多人重新看见这个模组。画面、造型、配乐均为原创，不使用游戏的模型、角色、标志、剧情与原曲；模组名、阵营名和数字如实写出。

## 构想

- 全世界的灯都灭了，只剩一座灯塔还亮着。那座灯塔就是《心灵终结 3》，敌人是「遗忘」。
- 灯塔熄灭后重新点亮，打出灯语「有人看见吗」；盟军、苏联、厄普西隆、焚风四种颜色的灯依次应答「收到」，满屏弹幕飞着飞着化成灯海。打了二十年的四家，今晚站一边。
- 传播点：看完的人想扣「收到」。片尾彩蛋是真实消息：2027 年初，归来。
- 配乐主题的节奏就是片中的灯语：呼叫 `..--..` 正好一小节，回应 `.-.` 正好两拍。前半部呼叫之后两拍空着，灯海亮起后回应才第一次响起。

## 规格

- 画面 1920×804，补黑边到 1920×1080，24 fps，2610 帧。144 BPM，一拍 = 10 帧，剪辑点全部落在拍上。
- 离线渲染：无头 Chromium + WebGL2，每帧累积 4–14 个抖动子帧。每个镜头是时间的纯函数，可任意跳帧、分段、并行。
- 底片不带字；字幕分「文字」和「光」两层另出，改文案不必重渲画面。
- 声音：总谱 → FluidSynth 分轨；音效全部合成；母线冻结后做响度曲线与母带。综合响度约 −13.7 LUFS，真峰值 −1.3 dBTP。

## 目录

- `src/` 画面：`shots.js` 31 个镜头，`film.js` 舰队、蛾群、字幕组件，`gfx.js` 渲染管线，`shaders.js`，`meshes.js`，`art.js`，`covers.js` 封面构图
- `audio/` 声音：`score.py` 总谱，`stems.py` 分轨缓存，`sfx.py` 音效，`events.json` 画面关键时刻，`mix.py` 混音母带，`faders.py` 推子与响度曲线，`dsp.py` 工具箱
- `tools/`：`build.mjs` 打包，`stills.mjs` 静帧，`render.mjs` 底片，`titles.mjs` 字幕层，`events.mjs` 导出关键时刻，`finish.mjs` 合成，`cover.mjs` 封面
- `发布/` 文案与封面
- `out/`（不入库）

## 从头生成

```
node tools/build.mjs                                            # 改 src/ 后必跑
node tools/render.mjs 1920 804 out/final jobs=4 th=1 crf=8      # 底片，断点续渲；4 核约 2 小时
node tools/titles.mjs jobs=2                                    # 字幕层，约 2 分钟
node tools/events.mjs && cd audio && python3 sfx.py && python3 mix.py && cd ..
node tools/finish.mjs                                           # 合成到 out/万灯长明.mp4
node tools/build.mjs covers && node tools/cover.mjs 1920 16 out/cover
```

改了某个镜头后，先删掉 `out/final/seg/` 里对应起始帧的分段再续渲。只改文案：重跑 `titles.mjs` 和 `finish.mjs`。

## 进度

- [x] 定妆、分镜、31 个镜头
- [x] 改为《心灵终结 3》宣传片：四家灯色、新文案、弹幕化灯、2027 彩蛋
- [x] 总谱、音效、混音母带
- [x] 字幕层、合成脚本、发布文案
- [ ] 1080p 底片渲染（进行中）
- [ ] 封面成品
- [ ] 合成成片，逐镜头审片，校对音画同步
- [ ] 交付
