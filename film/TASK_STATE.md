# 人联宣传片 · 进度

成片目标：约 169 秒，2.39:1，24 fps。片名《人类联邦 / COMMONWEALTH OF MAN》。

## 已完成
- 调研、核心概念、台词、时间线（`film/docs/导演阐述与分镜.md`、`film/src/cut.py`）
- 渲染管线：ISPC 宇宙渲染器、Blender Cycles 灯光分组底版、关键帧深度重投影、光流补帧、胶片后期
- 全部镜头模块：S01–S13、S14–S21 混剪八镜（`s14_montage.py` + `blender/montage.py`）、S22–S25、片名 S26（`s26_title.py`）

## 进行中
- 渲染农场 `film/src/farm.py` 按 `film/cache/queue.txt` 逐条出底版与成片帧（`film/cache/final/<镜头>/`）
- 声音：旁白终版、原创配乐、音效、混音

## 待完成
1. 复看 S06、S10、S11、S12、S22 的正式层与混剪八镜的 2400 宽底版，再把对应 `vpy shoot.py Sxx` 加进队列
2. 声音四件：旁白 → 配乐 → 音效 → 混音母带（约 -14 LUFS，另出无旁白版）
3. 字幕与合成：中文大字 + 英文小字、灯数计数器、船名标注、年份滚动
4. 质检、1080p 与 4K 成片、竖屏预告、封面、发布文案、文档与 PR 说明

## 恢复方法
- 农场：`cd film/src && (setsid nohup python3 farm.py > /dev/null 2>&1 &)`；已完成的行记在 `film/cache/done.txt`，逐帧可续
- 单镜出片：`python shoot.py S05 [起帧:止帧]`；单帧检查：各镜头模块直接运行 `python s05_worm.py 输出目录 秒数...`
