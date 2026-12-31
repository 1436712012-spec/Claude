# 《0.000127》

![封面：两段洛伦兹轨迹组成的翅膀，下面是八个物件写成的片名](cover.jpg)

一部 6 分 34 秒的短片，关于微弱的关联，关于你的决定。

1961 年，洛伦兹重算一段天气时少敲了三位小数，把 0.506127 输成 0.506，两次天气从此毫不相干。
被他舍掉的 0.000127，就是片名。世界总是习惯把一个人四舍五入，而未来，是从被舍掉的那一位开始不同的。

没有摄影机，没有演员，没有素材库，没有生成式画面。每一帧、每一个音都由这里的程序算出来。

## 怎么看

- `0.000127.mp4`：成片，中文旁白与字幕，请戴上耳机
- `subtitles/`：中文与英文字幕
- `poster.jpg`、`cover.jpg`：竖版海报与横版封面，用影片自己的三帧画面合成（`src/poster`）
- `web/`：互动放映页。第一屏的播放键就是影片的第一个画面；片尾有八个琴键，你弹的音和你犹豫的时间会写在 0.000127 后面，洛伦兹方程当场跑两遍，看有你和没有你的两条路从第几圈开始分开

剧本、分镜、三次计算的方法和史实口径都在 [`docs/剧本与分镜.md`](docs/剧本与分镜.md)。

## 里面是真的

| 画面 | 依据 |
|---|---|
| 那只蝴蝶的一下翅膀，算了一千万遍，16 遍在决赛第 123 分钟飘到卢赛尔 | ERA5 逐小时风场，`src/wind`，结果在 `data/hits.npz` |
| 没有摩擦的台球桌，五秒后要算上一个人的引力，不到一分钟要算上宇宙尽头一个电子的引力 | 160 位小数，60 种开球，`src/sim`，片中那一局在 `data/billiards.npz` |
| 咖啡里的漩涡是飓风 Lorenzo，1983 年的云是当天的云 | GOES-16、GridSat-B1 |
| 结尾的夜空是 2022-12-18 决赛第 123 分钟中国上空的天 | HYG 星表，`src/data_prep/sky.py` |

有关联，不等于是原因。片子里每一处关联有多可靠，放映页都写了出处。

## 目录

| 位置 | 内容 |
|---|---|
| `src/render` | 渲染器：HDR 粒子、景深光栅、光线追踪、胶片显影，以及全部 31 个镜头（C++，只用标准库，画面交给 ffmpeg 编码） |
| `src/blender` | 咖啡与红烧肉两个场景的光线追踪（Blender 脚本） |
| `src/audio` | 配乐、音效、旁白与混音 |
| `src/wind` `src/sim` | 风场追踪与台球模拟 |
| `src/edit` | 时间线、可续跑的渲染队列、字幕与颗粒、逐帧质检、母版与各档压制、网页分段 |
| `web` | 互动放映页，播放需要先用 `src/edit/encode.sh` 与 `segment.py` 生成 `web/film/` |

重建步骤见 [`TASK_STATE.md`](TASK_STATE.md)。

## 来源与许可

- 风与海温：ERA5，ECMWF / Copernicus Climate Change Service。本片含有经修改的哥白尼气候变化服务信息，欧盟委员会与 ECMWF 不对其使用负责
- 云图：NOAA GOES-16、GridSat-B1；地球：NASA Blue Marble、Black Marble
- 星表：HYG Database，CC BY-SA
- 乐器采样：Versilian Studios 的 VSCO 2: Community Edition（CC0）、FreePats 的 Upright Piano KW（CC0）
- 旁白：合成语音，Kokoro（Apache-2.0）
- 字体：思源宋体、Cormorant Garamond、Courier Prime（OFL），Special Elite（Apache-2.0）
