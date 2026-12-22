# 人联宣传片 · 进度

成片目标：172 秒，2.39:1，24 fps。片名《人类联邦 / COMMONWEALTH OF MAN》。

## 已完成
- 调研、核心概念、台词、时间线（`film/docs/导演阐述与分镜.md`、`film/src/cut.py`）
- 渲染管线：ISPC 宇宙渲染器、Blender Cycles 灯光分组底版、关键帧深度重投影、光流补帧、胶片后期
- 全部镜头模块：S01–S13、S14–S21 混剪八镜（`s14_montage.py` + `blender/montage.py`）、S22–S25、片名 S26（`s26_title.py`）

- 声音全部完成：`film/src/audio/{score,sfx,mix}.py`，母带在 `film/out/混音母带.flac`（-14 LUFS，-1.3 dBTP），旁白在 `film/assets/voice/`
- 字幕与片名系统 `titles.py`、最终合成 `finish.py`、质检 `qc.py`、竖屏 `vertical.py`、封面 `cover.py`（已出图）
- 文档：导演阐述与逐镜表、发布手册、技术说明

## 进行中
- 渲染农场 `film/src/farm.py` 按 `film/cache/queue.txt` 逐条出底版与成片帧（`film/cache/final/<镜头>/`）
- 已复看通过并入队：S06 S10 S14 S17 S21

## 待完成
1. 复看 S15 S16 S18 S19 S20 底版、S11 开花段、S12、S22 正式层，通过后把 `vpy shoot.py Sxx`（S11 S12 S15 S16 S18 S19 S20 S22 S23）加进队列
2. `vpy finish.py` 出 1080p 与 4K（`--k 2`），`vpy qc.py` 质检，结果写进 `film/docs/技术说明.md`
3. 竖屏：出 `FIN=vfinal RW=1080 RH=1920 MT=../cache/vplates vpy shoot.py S21` 与 `… S26=../cache/vplates/title.exr vpy shoot.py S26`，再 `vpy vertical.py`
4. 更新 PR 说明并提交

## 恢复方法
- 农场：`cd film/src && (setsid nohup python3 farm.py > /dev/null 2>&1 &)`；已完成的行记在 `film/cache/done.txt`，逐帧可续
- 单镜出片：`python shoot.py S05 [起帧:止帧]`；单帧检查：各镜头模块直接运行 `python s05_worm.py 输出目录 秒数...`
