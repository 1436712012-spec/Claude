# 任务进度

更新：2026-12-22（UTC）

**目标**：为自媒体账号做出能涨粉的作品。主推《往里》，旗舰片《同尘》并行。构想见 `docs/inward.md`、`docs/treatment.md`。

## 《往里》：无限放大的梦（优先）

| 项目 | 状态 | 位置 |
|---|---|---|
| 八层场景、嵌套引擎 | 完成 | `inward/inward.py`、`inward/layers.json`、`inward/shaders/` |
| 60 秒配乐，逐层转调，首尾相接 | 完成 | `inward/score.py` → `build/inward.wav` |
| 正式渲染，1800 帧，60 段 | 完成，跳帧与循环接缝已查 | `build/inward_reels/` |
| 字幕与三个开头版本、三张封面 | 完成；混音已按手机喇叭重做 | `inward/finish.py` → `build/deliver/wangli_*` |
| 互动网页 | 完成 | `inward/web/`，单文件版 `build/deliver/inward_play.html` |

## 《同尘》：1677 万粒光

| 项目 | 状态 | 位置 |
|---|---|---|
| 粒子引擎、七个场景、配乐 | 完成 | `film/engine/`、`film/audio/` |
| 竖版 A、B、C，1080×1920，79 秒 | 完成 | `build/deliver/tongchen_*_9x16.mp4` |
| 横版 4K 母版 | 第 1 段完成，共 30 段；手机版压完后续渲 | `build/master_h.reels/`，可续渲 |

## 下一步

1. 交付 1080p 手机保存版（`build/deliver/往里_*.mp4`、`同尘_*.mp4`）。放映页源码在 `screening/`。
2. 恢复《同尘》4K 渲染，再运行 `film/finish/deliver.sh h`。
3. 发布包：封面、标题、文案、排期（`build/deliver/发布包.md`，不进公开仓库）。

## 恢复方法

- 《往里》渲染：在 `inward/` 下运行 `python3 inward.py film ../build/inward_reels --size 720x1280 --full 1080x1920 --spp 3 --reel 30`。已完成的段会跳过。进程若中途被杀，先删掉对应的 `.lock` 和 `.part.mkv`。
- 《同尘》4K：`TONGCHEN_BAKE=<缓存目录> TONGCHEN=build/tongchen.v1 REEL=79 film/finish/master.sh 3840x2160 build/master_h.mkv`。
- 字体环境：`eval "$(film/finish/fonts.sh)"`。
- `build/` 不进仓库，换机器需要重新渲染。
