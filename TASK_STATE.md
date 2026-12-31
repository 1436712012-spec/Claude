# TASK_STATE — 《散步六千万年》（片名待定，备选《一步》）

一镜到底：他从左走到右，永不停步；世界换画，人不停。120 BPM，每秒两步，每个落脚和笑点都卡在拍子上。

## 主人的反馈（最高优先级，按时间顺序）
1. 远古少一些，主要是近代每个时代的发展。人不好看。
2. 分割线不喜欢，旧画风（粗黑描边、仿古画媒介）很不喜欢。
3. 先列时代特色、探讨方案，不要直接开工做全片。
4. 分隔重新设计。
5. 黑色剪影不行：「丰富些呀，这什么东西？你参考全网优秀的作品」。

教训：只给主人看画满细节、全彩、完成度高的画面。

## 当前方向：入画（32 秒小样已完成，等主人拍板）
- 一条路穿过人类自己画过的画。古代用公有领域名画真迹，拆层后重新动起来；近代用厚涂油画街景。
- 没有分割线：下一幅画由笔触从右边刷上来，他的衣服跟着换，脸始终清楚（`kit.repaint` 的 `him` 蒙版）。
- 主角：桃心脸、大耳朵、压不住的呆毛，身上永远有一处红色。
- 贯穿的线：香蕉 = 月亮；腰直起来又弯下去；最后钻进手机里的「那年今日」，回到第一幕。
- 小样里的六幕：卢梭丛林 → 勃鲁盖尔麦田 → 北斋大浪 → 梵高麦田与火车 → 1985 年爆米花 → 今晚的低头族。

## 状态
- [x] 引擎：骨骼、表情、镜头、并行渲染、补丁渲染
- [x] 主角重画：`film/src/gallery/{star,wear}.js`，定妆照 `film/docs/主角定妆照.jpg`
- [x] 四幅名画拆层：`film/tools/cut/*.py` → `film/assets/gallery/`
- [x] 油画渲染器 `film/native/gallery.c`，两条原创街景
- [x] 32 秒小样：画面 `film/src/gallery/`，配乐 `film/audio/gallery.py`
- [x] 画作与照片来源：`film/docs/画作与照片来源.md`（CC BY 照片公开时必须署名）
- [x] 全片方案（20 幕，每幕一个笑点）：`film/docs/入画方案.md`
- [x] 两套封面（横 16:9、竖 3:4）：`node tools/cover.js OUT.jpg back|walk wide|tall`
- [ ] 主人定片名：推荐《好不容易直起腰》，备选《走了六千万年》《入画》
- [ ] 主人定三件事：时代取舍；1930 年后是否以中国街头为主；画风选哪条路线
- [ ] 方案确定后的第一步：把 20 幕各画一张关键帧，拼成「画廊墙」给主人逐幅挑
- [ ] 按定下的方案重写分镜（`film/docs/分镜.md` 是旧版）
- [ ] 其余时代逐幕制作
- [ ] 全片配乐、成片渲染、逐段检查、片尾来源字幕

## 常用命令（在 `film/` 下）
- 编译原生库：`sh native/build.sh`
- 看几帧：`node tools/gallery.js out/a.jpg 2.6 20.7 --cols 2 --w 960`（单帧输出 1920 宽；`--only lane` 只画一幕）
- 渲整段：`node tools/render.js out/a.mp4 --film gallery --jobs 4 --crf 17`（约 5 分钟）
- 只重渲改过的几秒：`node tools/render.js out/b.mp4 --film gallery --patch out/a.mp4 --ranges 1.7-3.7,20.5-24.8 --audio out/a.wav`
- 配乐：`python3 audio/gallery.py out/a.wav`
- 长卷与定妆照：`node tools/scroll.js out/scroll.jpg`、`node tools/cast.js out/cast.jpg`
- 重做街景油画：见 `tools/cut/streets.py` 文件头

## 坑
- `ctx.filter = blur()` 不能包住成千上万次小绘制，先画完再模糊一次。
- `G.text` / `G.measure` 的字体名要带前缀，如 `FKuaiLe`，否则会落到像素字体。
- 新画面里用 `look/pen.js` 的 `rib` 画线；`gfx.stroke` 有最小线宽。
- 画布比镜头要走的路短时，`K.strip` 会露出镜像接缝。先接长画布（见 `jungle.js` 的 `graft`、`wheat.js` 的 `field`），再用 `K.trim` 抹掉扫描件的黑边。
- `src/eras/`、`src/scenes/`、`src/look/` 是被否掉的旧画风，只留笑点参考。
