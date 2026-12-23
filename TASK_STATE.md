# 任务进度

更新：2026-12-22（UTC）

**目标**：为自媒体账号做出能涨粉的作品。主推《往里》，旗舰片《同尘》并行。构想见 `docs/inward.md`、`docs/treatment.md`。

## 高清成片（当前主线，2026-12-23）

需求：主人要第二版的高清成片。目标 1440×2560 母版，再缩一份 1080×1920。

- 已定：主人要求全 2K：所有母版都拍 1440×2560（停留位置 16 采样，其余约 10 采样）；泳池加水光、站台加水面光与重新种的海草、雪原加极光、雨巷加星空、温室改清晨金光；兔子、鹿、小熊加干净背景；`fly.py matte()` 用干净背景做差，把毛尖和细须还给主体；镜头光圈减半、锐化加强、颗粒减轻。
- 进行中：`dive/shoot.sh 4` 后台拍摄，队列在 `build/dive/queue`（一行：房间 [采样 [宽]]），逐张可续。后台命令最长 2 小时，停了就用同一条命令重启；先看 `ls build/dive/plates/*`，缺哪间把哪间写回队列。
- 已验收（2K）：除 8、9 外全部。8 与 9 改过布景（锦鲤封口、油纸伞、巷尾牌坊；水面不再映出灯具），正在重拍。
- 正式合成：`FROM=a TO=b ./reel.sh ../build/dive/reel 1440x2560 plates N`，1 秒一段，可续。第 11 到 17 秒要等 8、9 拍完。
- 合成器：`shaders/lens.frag` 按命中比例计算虚焦与拖影，近物不再有阶梯纹；`relight()` 让干净底片与正片同光，轮廓外不再漏白线；深度改用对数；`shut=True` 的房间把布景缝隙补成深色木板，`mend=True` 补掉重合面的黑斑。
- `finish.py` 直接输出 1440×2560，`--small` 同时写 1080×1920；字幕改为画面顶端整体渐暗。用前先载入字体环境。
- 待办：逐间用 `fly.py at` 验收 → `reel.sh build/dive/reel 1440x2560 plates 4` → `check.py` → `finish.py --cut A|B|C` 与 `--cover` → 试映页、`docs/dive.md`、PR 说明。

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
