# TASK_STATE · 《0.000127》

片长 6 分 34.5 秒，9,468 帧，1920×804，24 帧。剧本、数据口径与计算方法见 `docs/剧本与分镜.md`。
大文件（数据、素材、模型、渲染帧、母版）放在会话暂存区，不入库；丢失时按"重建"一节重新生成。

## 已完成
- 剧本、旁白、史实核查定稿；中英双语字幕
- 三次真实计算：风场追踪（10,000,000 次中 16 次命中）、台球（160 位小数，60 种开球）、2022-12-18 的星空
- 31 个镜头的渲染程序（`src/render`），时间线（`src/edit/timeline.py`），全片 1920×804 渲染
- 配乐、音效、混音（`src/audio`）：24 位 48 kHz，综合响度 -16.5 LUFS，真峰值 -1.2 dB
- 片尾八个音的管弦乐应答（`src/audio/answers.py`）
- 字幕、角标、颗粒层（`src/edit/titles.py`、`finish.cpp`），母版拼接（`master.py`），网页分段（`segment.py`）
- 互动放映页（`web/`）：星空、分段播放、双语字幕、八个琴键与实时计算的洛伦兹轨迹、留念图、十二条关联的出处
- 每个镜头逐一看过；渲染完成后重做并替换过：虹膜的卷缩轮、豆子的降噪、洛伦兹双翼的散开、匹配剪辑里的"一朵云"

## 进行中
- 台球镜头（第 27 镜）渲染：`src/edit/render_all.py`，每 24 帧存一段，可随时中断续跑

## 待完成
- 母版（带字幕与颗粒）、入库版、网页用的两档分段
- 放映页发布与检查

## 重建
1. python 环境：uv venv，numpy scipy pillow numcodecs h5py soundfile onnxruntime opencv-python-headless sherpa-onnx mpmath fonttools brotli；Blender 用 bpy==5.3.1
2. `src/assets_*.py`、`src/data_prep/sky.py`、`src/blender/*.py` 生成地球、云图、飓风、星表、咖啡与红烧肉素材；`src/wind/*.py` 依赖 ERA5 0.7° 分块数据
3. `make -C src/render` 编译；`src/edit/timeline.py` 生成剪辑表；`src/edit/render_all.py <程序> <剪辑表> <输出目录>` 渲染
4. `src/audio/make_vo.py`、`orch.py`、`sound.py`、`mix.py`、`answers.py` 生成声音
5. `src/edit/titles.py`、`finish.cpp`、`master.py` 合成；`segment.py`、`webdata.py`、`fonts.py` 生成放映页所需文件
