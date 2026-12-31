# TASK_STATE · 《0.000127》

片长 6 分 34.5 秒，9,468 帧，24 帧。横屏 1920×804，竖屏 1080×1920。剧本、数据口径与计算方法见 `docs/剧本与分镜.md`。
大文件（数据、素材、模型、渲染帧、母版）放在会话暂存区，不入库；丢失时按"重建"一节重新生成。

## 已完成
- 剧本、旁白、史实核查定稿；中英双语字幕
- 三次真实计算：风场追踪（10,000,000 次中 16 次命中）、台球（160 位小数，60 种开球）、2022-12-18 的星空
- 31 个镜头的渲染程序（`src/render`），时间线（`src/edit/timeline.py`），全片 1920×804 渲染
- 配乐、音效、混音（`src/audio`）：24 位 48 kHz，综合响度 -16.5 LUFS，真峰值 -1.2 dB
- 片尾八个音的管弦乐应答（`src/audio/answers.py`）
- 字幕、角标、颗粒层（`src/edit/titles.py`、`finish.cpp`），母版拼接（`master.py`），网页分段（`segment.py`）
- 互动放映页（`web/`）：星空、分段播放、双语字幕、八个琴键与实时计算的洛伦兹轨迹、留念图、十二条关联的出处
- 每个镜头逐一看过；渲染完成后重做并替换过：虹膜的卷缩轮、豆子的降噪、洛伦兹双翼的散开、匹配剪辑里的"一朵云"、猫箱消融的墙壁、台球的近景轨迹
- 母版（1920×804，约 340 MB）、入库版（1280×536，47 MB）、放映页两档分段与单文件回退：`src/edit/encode.sh`
- `check.py` 逐帧扫过母版与入库版全长；放映页用真片在桌面、手机竖屏与横屏上走过

## 竖屏版（1080×1920）
- 已完成：渲染器接受任意画幅（`WxH`），31 个镜头各有竖屏取景（`tall(F)` 分支）；咖啡桌面、红烧肉、窗帘另有竖构图素材；`titles.py ... 1080x1920` 生成竖屏字幕层，`title_v.py` 生成片尾竖排三句话
- 已验证：横屏每镜三处抽帧与交付版比较，差别只有编译器舍入（不超过 0.09% 的像素、个别色阶）；横屏字幕层逐字节相同
- 已完成：竖版封面（`cover-9x16.jpg`，`src/poster/poster.py`）；放映页带上竖屏构图（精细、轻两档，随手机转动换构图；取不到时退回宽银幕），已用替代片段在 13 种状态下测过
- 进行中：全片 9,468 帧渲染（`render_all.py` 最后一个参数前写 `1080x1920`，可中断续跑）
- 接下来：`encode.sh` 的 um、uf、u、uz、v、sv、ut、ur 各步压制，`check.py` 扫全长；竖屏分段上传为页面素材，`page.py ... h m u v ids=<素材表>` 装配放映页，在真实阅览器里走一遍，入库

## 可以继续做的
- 英文旁白版：英文字幕已定稿；换语音后要用 `timeline.py` 重新对齐提示点，再重渲受影响的镜头

## 重建
1. python 环境：uv venv，numpy scipy pillow numcodecs h5py soundfile onnxruntime opencv-python-headless sherpa-onnx mpmath fonttools brotli；Blender 用 bpy==5.3.1
2. `src/assets_*.py`、`src/data_prep/sky.py`、`src/blender/*.py` 生成地球、云图、飓风、星表、咖啡与红烧肉素材；`src/wind/*.py` 依赖 ERA5 0.7° 分块数据
3. `make -C src/render` 编译；`src/edit/timeline.py` 生成剪辑表；`src/edit/render_all.py <程序> <剪辑表> <输出目录>` 渲染
4. `src/audio/make_vo.py`、`orch.py`、`sound.py`、`mix.py`、`answers.py` 生成声音
5. `src/edit/titles.py` 生成字幕层，`finish.cpp` 编译为 `bin/finish`；`FILM_WORK=<工作目录> src/edit/encode.sh <步骤>` 压制母版、入库版与放映页各档
6. `segment.py` 按 `pieces.json` 的时刻切分放映页的影片，`webdata.py`、`fonts.py` 生成其余数据，`page.py` 装成一页。页面自己的文件上限是 256 MiB，宽银幕两档刚好放满，竖屏两档放在页面的素材空间里，用 `ids=` 给出素材编号
