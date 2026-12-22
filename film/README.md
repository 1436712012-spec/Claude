# 影片源码

三支片子共用一根线、一个渲染器和一套合成乐器。画面和声音全部由代码算出，没有视频模型、图片素材或采样音色。

## 《最长的一夜》

69.6 秒，一根线、一个镜头、一个不断的音，穿过 2026 年冬至的北京夜晚。

| 文件 | 作用 |
|---|---|
| `line.py` | 整部片子唯一的一根线：Hobby 样条，全长 91 个单位，中间没有断点 |
| `show.py` | 编排：时间表、镜头、字幕、天空与人物，以及结尾接回开头 |
| `core/render.cpp` | 自写的软件渲染器：线是真正的光源，照亮雪面，映进水里；地面从平地连续弯成星球 |
| `engine.py` | 编译并调用渲染核心 |
| `music.py` | 配乐：线画到多高，钢琴就弹多高；山谷那段滑音就是北京全年昼长曲线 |
| `make.py` | 渲染成片，可只重渲改动的几秒，两支共用 |
| `cover.py` | 各平台封面，两支共用 |
| `still.py` | 抽单帧检查，两支共用 |

星空用 5044 颗恒星的真实位置，按这一夜北京朝南的方向计算，来源见 `data/README.md`。片中时刻由 `../tools/solstice.py` 计算。

## 《六句话，一句是假的》

60 秒，把上一支片子当着观众的面拆开。五句真话都在画面里当场证明，一句假话由它自己承认。

| 文件 | 作用 |
|---|---|
| `apart.py` | 编排：抽线、笔尖弹琴、雪变成星星、星星排成昼长曲线、逐层拆掉画面、坐标飞回源代码、六个人的名单 |
| `apart_music.py` | 配乐：六个音的动机贯穿全片，第六句的提示音低半音，揭晓时放进小调和弦里才对上；拆掉一层画面，就少一层声音 |

画面里报出的数字都和代码对得上：控制点和代码页由 `line.py` 的函数源码现场解析，昼长逐日计算，星空按北京 2026 年 12 月 24 日零点计算。

## 《删不掉的灯》

24 秒，把一幅画一样一样删光，剩下一盏灯怎么也删不掉，因为第一个被删掉的“路人”还没到家。

| 文件 | 作用 |
|---|---|
| `undo.py` | 编排：每拍删掉一样、灯自己亮回来、删除失败的弹框、骑手近景和回家的大全景；到家后灯自己关上，发问时再亮，接回第一帧 |
| `undo_music.py` | 配乐：画面里每样东西是一件乐器，删哪样停哪件；骑手是主旋律，到家才唱完 |

## 生成

需要 g++、ffmpeg、Python 3.11 以上，以及 numpy、scipy、numba、pillow；字体为霞鹜文楷和思源宋体。

```bash
python3 music.py score.wav
python3 make.py V ../out/zuichang-de-yiye-shu.mp4 --audio score.wav    # 竖版，4 核约 9 分钟
python3 make.py H ../out/zuichang-de-yiye-heng.mp4 --audio score.wav   # 横版
python3 cover.py ../out/covers                                         # 两支的封面，也可以只写名字

python3 apart_music.py apart.wav
python3 make.py V ../out/liu-ju-hua-shu.mp4 --film apart --audio apart.wav
python3 make.py H ../out/liu-ju-hua-heng.mp4 --film apart --audio apart.wav

python3 undo_music.py undo.wav
python3 make.py V ../out/shanbudiao-shu.mp4 --film undo --audio undo.wav          # 竖版，4 核约 4 分钟
```

只改了某几秒：

```bash
python3 make.py V 新片.mp4 --patch 旧片.mp4 --ranges 31.5-42.9,47-51
```

只重渲这几段，在关键帧处替换，其余画面和声音按原码流复制。
