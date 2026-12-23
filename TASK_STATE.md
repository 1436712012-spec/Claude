# 任务进度

更新：2026-12-23（UTC）

**目标**：为自媒体账号做出能涨粉的作品。主推《往里》，旗舰片《同尘》并行。构想见 `docs/inward.md`、`docs/treatment.md`。

## 《往里》第二版 2K 成片：完成（2026-12-23）

- 16 间母版全部 1440×2560，29.5 秒 885 帧全部以 2K 飞行。`check.py`：没有跳帧、突变、平面帧、静止帧，环的接缝正常。
- 成片在 `build/deliver/v2/`：`往里2_{A,B,C}_{2K,1080}.mp4`，封面 4 张，各有 9:16 与 3:4。响度 −14 LUFS，峰值 −0.8 到 −1.0 dBTP。
- 发布说明：`docs/publish-v2.md`；做法：`docs/dive.md`。放映页源码 `screening/`，素材目录 `build/screening2/`。
- 可以再做：互动网页同步第二版的房间；按置顶评论做"第 17 层"。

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
| 横版 4K 母版 | 全片渲完；眼睛一段（60.6 s 起）用 `film/bake/eye_settle.py` 去掉织纹后重拍中 | `build/master_h.reels/`，可续渲 |

## 下一步

0. 所有成片加了左上角"纯代码制作，非扩散模型"（`film/finish/badge.py`），12-23 重新输出中：`build/deliver/v2/`、`tc_v/`、`tc4k/`；之后更新放映页。
1. 《同尘》4K：重拍后 `film/finish/deliver.sh h` 输出到 `build/deliver/tc4k/`，检查后交付。旧版在 `build/master_h.old/`，交付后可删。
2. 《往里》A 版发布后，看两秒留存和评论，决定"第 17 层"。

## 恢复方法

- 《往里》渲染：在 `inward/` 下运行 `python3 inward.py film ../build/inward_reels --size 720x1280 --full 1080x1920 --spp 3 --reel 30`。已完成的段会跳过。进程若中途被杀，先删掉对应的 `.lock` 和 `.part.mkv`。
- 《同尘》4K：`TONGCHEN_BAKE=<缓存目录> TONGCHEN=build/tongchen.v1 REEL=79 film/finish/master.sh 3840x2160 build/master_h.mkv`。缓存重建时，`eye_match.py` 之后运行一次 `eye_settle.py`。
- 字体环境：`eval "$(film/finish/fonts.sh)"`。
- `build/` 不进仓库，换机器需要重新渲染。


## 《往里》第二版：加速（dive/）  2026-12-23
目标（用户原话）：参考 TikTok、YouTube 的优秀动效，加快穿越速度，多一些层级，更美的场景，更有氛围感的材质，更真实的环境，电影级标准，导演手法，加速穿越。

**路线**：旧版用公式着色，材质有上限；新版每个房间用 Cycles 路径追踪拍 6–10 张母版（颜色、距离、入口遮罩、物体编号），再在 OpenGL 里按距离展开成立体，沿一条连续曲线飞过去。
- `dive/kit.py`、`props.py`：材质、几何、灯光、入口、毛发。`dive/scenes/s01..s16`：16 个房间。`dive/route.py`：相似变换嵌套、镜头曲线、节奏表 CUE（拍数、峰值速度、停留点）。
- `dive/plates.py ROOM look|spill|shoot`：预览、门缝光、正式母版；`dive/look.sh "3:-1,.4"` 并排预览；`dive/shoot.sh` 按 `build/dive/queue` 逐个拍（可断点续拍，线程数读 `build/dive/threads`）。
- `dive/fly.py film|at`：合成（运动模糊、景深、雾、光柱、粒子、调色）。`--set draft` 用草稿母版。
- 渲染器装在草稿目录的虚拟环境里：`pip install bpy OpenEXR`，环境变量 `BL` 指向它的 python。

**16 层**：客厅 → 泳池 → 沉没站台 → 末班车 → 雪原 → 书塔 → 红幕剧场 → 雨巷 → 镜海月亮 → 冰洞 → 钟表 → 温室 → 粉色迷宫 → 酒店走廊 → 鲸夜 → 儿童房 → 回到客厅。总长约 30 秒，120 拍/分。

**状态**：16 个房间都已搭好并看过预览；正式母版 720x1280 在后台拍摄（约 2 小时）。
**下一步**：配乐（穿越峰值踩拍、自由落体、骤静）；母版齐后跑全片草稿、逐帧跳变检查、成片、字幕、封面、更新放映页。
