# TASK_STATE · 《0.000127》

大文件（数据、素材、模型、渲染帧）放在会话暂存区，不入库；丢失时按"重建"一节的脚本重新生成。

## 已完成
- 剧本与分镜定稿：docs/剧本与分镜.md（八章对应片名八个字符；简谱动机 5 0 6 | 1 2 7）
- 史实核查（口径见剧本末尾表格）
- 渲染核心：src/render/film.h（HDR、散景溅射、相机、胶片显影）、raster.h（多重采样景深光栅器）、scene.h（镜头注册 + 旁白线索点）、still.cpp（任意镜头任意时刻出静帧）
- 风场倒推：最强来源为 2022-11-08 12:00 UTC，南非 27.0°S 30.0°E（当地 14:00）
- 三小时间隔的真实云图 324 张（2022-11-08 → 12-18）；1972 年海温距平 14 个月
- 镜头（C++）：origin 播放键→宇宙→虹膜，typing 1961 稿纸，coffee 咖啡→真实飓风 Lorenzo，butterfly 绿霓德凤蝶与涡环，ocean 1972 海温，rain 九百斗笠→汉，petrov 1983 之眼，dawn 日出，rock 小行星，flames 2^20 簇火→1，napkin 餐巾合同
- 配音选型：Kokoro v1.1 中文 67 号（自然度 4.41/4.64），备选 88 号

## 进行中
- forward.py：1000 万气团正向推演（每 96 小时存档，可续跑），产出 N
- burrow 洞中先祖：压暗、只留眼里火光

## 待完成
- 其余镜头：尘入风场、鱼群、巴西圆形灌溉田、盒中猫、球场 88,966 盏灯、千条球路、风抵卢赛尔、收束、窗帘与猫、圆形蒙太奇、洛伦兹吸引子蝴蝶、片名
- Blender：咖啡杯俯拍底图、大豆、红烧肉
- 配音定稿、配乐、音效、混音
- 全片渲染、字幕、角标数字、母版、互动放映页

## 重建
1. python 环境：uv venv + numpy scipy pillow numcodecs h5py soundfile onnxruntime opencv-python-headless sherpa-onnx；Blender 用 bpy==5.3.1
2. src/assets_earth.py、assets_clouds.py、assets_lorenzo.py 生成地球、云图、飓风素材
3. src/wind/*.py 依赖 ERA5 0.7° 分块数据（getwind.py 下载）
