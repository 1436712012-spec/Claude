# 3D 小片

用 Python 在 Blender（bpy）里建模、摆姿势、渲染，声音和字幕也由代码生成。

| 文件 | 作用 |
|---|---|
| `kit.py` | 建模、材质、打光、镜头、逐帧烘焙、渲染 |
| `pelican.py` | 《我会飞》 |
| `fishball.py` | 《夹不住》 |
| `alarm.py` | 《再睡五分钟》，先跑一次物理模拟 |
| `sound.py` | 配乐、音效、混音 |
| `compose.py` | 放大到 1080×1920，加字幕和声音 |

## 准备

    uv venv -p 3.13 env && uv pip install -p env/bin/python bpy==5.3.1 pillow scipy soundfile sherpa-onnx

配音模型是 sherpa-onnx 发布页 `tts-models` 里的 `kokoro-multi-lang-v1_1`（Apache-2.0）。音色和语速：

| 文件 | 台词 | 音色 | 时长 |
|---|---|---|---|
| `a1.wav` `a2.wav` | 其实， / 我会飞。 | 72 | 0.45 / 0.8 秒 |
| `b.wav` | 夹不住！ | 54 | 0.85 秒 |
| `c1.wav` `c2.wav` | 再睡， / 五分钟。 | 102 | 0.7 / 1.0 秒 |

## 渲染

    python pelican.py 帧目录 1/2 1.0 2 &     # 两个进程各渲一半，最后一个数是线程数
    python pelican.py 帧目录 2/2 1.0 2
    python pelican.py 预览目录 4.0,6.3 0.5   # 只看这几秒，半尺寸
    SIM=clocks.npy python alarm.py sim       # 闹钟瀑布的物理模拟，alarm.py 渲染前跑一次
    python sound.py a a.wav 配音目录
    python compose.py a 帧目录 a.wav 成片.mp4

576×1024、每帧 8 次采样加降噪，4 核 CPU 上一支 9 秒约 15–20 分钟。`fishball.py` 和 `alarm.py` 用法相同。

`alarm.py` 的小样是用 504×896 渲的（缩放 0.875），另外两支是 576×1024。
