# TASK_STATE · 《0.000127》

大文件（数据、素材、模型、渲染帧）放在会话暂存区，不入库；丢失时按"重建"一节的脚本重新生成。

## 已完成
- 剧本与分镜定稿：docs/剧本与分镜.md（八章对应片名八个字符；简谱动机 5 0 6 | 1 2 7）
- 史实核查（口径见剧本末尾表格）
- 渲染核心 src/render/film.h：HDR、散景溅射、相机、胶片显影
- 蝴蝶 butterfly.h、地球 globe.h、虹膜 iris.h + iris_tex.cpp、飓风 storm.h（真实 GOES-16 影像）
- 风场追踪器 src/wind：倒推显示 2022-11-08 正午（决赛前 40 天）是十一月最强来源时刻
- 100 个中文声线试镜（Kokoro v1.1）：女 16 / 22 / 28，男 88 / 80 / 92 领先

## 进行中
- 精细倒推 backward2.py → 确定蝴蝶的确切地点 → forward 1000 万气团

## 待完成
- 其余镜头：1961 稿纸、咖啡杯、鱼群、豆子、红烧肉、斗笠、汉字、小行星、火焰树、盒中猫、餐巾、球场、窗帘与猫、终章
- 配音定稿、配乐、音效、混音
- 全片渲染、字幕、母版、互动放映页、草稿 PR

## 重建
1. python 环境：uv venv + numpy scipy pillow numcodecs h5py soundfile onnxruntime opencv-python-headless sherpa-onnx；Blender 用 bpy==5.3.1
2. src/assets_earth.py、assets_clouds.py、assets_lorenzo.py 生成地球、云图、飓风素材
3. src/wind/*.py 依赖 ERA5 0.7° 分块数据（getwind.py 下载）
