#!/usr/bin/env bash
# 从零重出全部画面。在 film/src 下运行；vpy 指装好 bpy 等依赖的 Python。已存在的帧会自动跳过，可随时中断续跑。
# 4 核 CPU 上，三维底版合计数小时，出帧约一小时。
set -e; cd "$(dirname "$0")"; C=../cache; P=$C/plates; mkdir -p $P $C/vplates $C/sprites

# ---- 三维底版与序列（Blender Cycles）
vpy blender/s24_flower.py $C/s24_flower 1920 8 5:192
vpy blender/s04_fleet.py $C/s04_fleet 1920 8 0:193:2
vpy blender/ark_sprite.py $C/sprites 640 32
vpy blender/s07_crash.py $P/s07_wide.exr wide 2400 96;   NOPPL=1 vpy blender/s07_crash.py $P/s07_wideb.exr wide 2400 64
vpy blender/s07_crash.py $P/s07_close.exr close 2400 97; NOPPL=1 vpy blender/s07_crash.py $P/s07_closeb.exr close 2400 65
vpy blender/s06_panel.py $P/s06.exr 2400 128
vpy blender/nest.py $P/s09.exr lamp_final 2400 128 0.02
vpy blender/mum_assets.py sprites $C/bloom 420 12
vpy blender/mum_assets.py title $P/title.exr 2200 56
vpy blender/s10_walk.py $C/s100 kid 1920 72
vpy blender/s10_walk.py $C/s100 0 1920 12 0:139:6
vpy blender/s10_walk.py $C/s101 1 1920 12 0:127:6
for m in S21:96 S14:56 S17:48 S15:72 S20:48 S16:48 S18:40 S19:56; do vpy blender/montage.py ${m%:*} $P/${m%:*}.exr 2400 ${m#*:}; done
vpy blender/fleet22.py $C/s22 1440 8 0:267:2 31:101:2          # 掠顶最快的一段逐帧真渲染
vpy blender/nest.py $C/s11 seq 1440 10 0:150:6 150:289:2 201:245:2   # 花瓣张开最快的一段逐帧真渲染

# ---- 出帧
for s in S01 S02 S04 S05 S06 S07 S08 S09 S10 S11 S12 S13 S14 S15 S16 S17 S18 S19 S20 S21 S22 S23 S24 S25 S26; do vpy shoot.py $s; done

# ---- 竖屏版专用构图
export RW=1080 RH=1920
VERT=1 vpy blender/montage.py S21 $C/vplates/S21.exr 1350 80
VERT=1 vpy blender/mum_assets.py title $C/vplates/title.exr 1300 48
FIN=vfinal MT=$C/vplates vpy shoot.py S21
FIN=vfinal S26=$C/vplates/title.exr vpy shoot.py S26
