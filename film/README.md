# 《最长的一夜》

69.6 秒，一根线、一个镜头、一个不断的音，穿过 2026 年冬至的北京夜晚。画面和声音全部由代码算出，没有视频模型、图片素材或采样音色。

## 怎么做的

| 文件 | 作用 |
|---|---|
| `line.py` | 整部片子唯一的一根线：Hobby 样条，全长 91 个单位，中间没有断点 |
| `show.py` | 编排：时间表、镜头、字幕、天空与人物，以及结尾接回开头 |
| `core/render.cpp` | 自写的软件渲染器：线是真正的光源，照亮雪面，映进水里；地面从平地连续弯成星球 |
| `engine.py` | 编译并调用渲染核心 |
| `music.py` | 配乐：线画到多高，钢琴就弹多高；山谷那段滑音就是北京全年昼长曲线 |
| `make.py` | 渲染成片，可只重渲改动的几秒 |
| `cover.py` | 各平台封面 |
| `still.py` | 抽单帧检查 |

星空用 5044 颗恒星的真实位置，按这一夜北京朝南的方向计算，来源见 `data/README.md`。片中时刻由 `../tools/solstice.py` 计算。

## 生成

需要 g++、ffmpeg、Python 3.11 以上，以及 numpy、scipy、numba、pillow；字体为霞鹜文楷和思源宋体。

```bash
python3 music.py score.wav
python3 make.py V ../out/zuichang-de-yiye-shu.mp4 --audio score.wav    # 竖版，4 核约 9 分钟
python3 make.py H ../out/zuichang-de-yiye-heng.mp4 --audio score.wav   # 横版
python3 cover.py ../out/covers
```

只改了某几秒：

```bash
python3 make.py V 新片.mp4 --patch 旧片.mp4 --ranges 31.5-42.9,47-51
```

只重渲这几段，在关键帧处替换，其余画面和声音按原码流复制。
