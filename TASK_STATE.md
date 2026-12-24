# 弹指破夜 · 进度

项目目录：`fingershot/`　分支：`claude/sleepy-einstein-q4hax5`　草稿 PR：#5　玩法与开发说明：`fingershot/README.md`

## 已完成
- 视觉管线：摄像头 → MediaPipe（独立线程，断网守卫）→ 比枪/握拳/双掌/手刀手势；校枪；单手与左撇子
- 渲染：纸雕灯箱、可打穿的夜幕、纸鹤灯、皮影手（21 个关节驱动）、弹幕、后期、画质调节器
- 玩法：五更闯关、四位守关者、三档难度、九种窗花、机器人平衡测试
- 第五更“影子戏”（`src/game/shades.ts`）：四位守关者的剪影逐个登场，弹孔和剪刀手雕开它们的花纹，通体透亮后烧掉、还一苗灯火；推窗之后四只守夜兽回家
- 一夜分几次守（`src/game/parts.ts`）：每进一更存一次进度到浏览器，标题页可选“接着守”或“另起一夜”；续夜时旧星星按开枪顺序亮回来；读不懂的存档会被忽略
- 瞄准跟随视点：头动时远处目标在画面里会平移，判定现在用同一个视点（`World.eye`），看到哪里就打到哪里
- 界面：掌灯开场、标题、授权、认手、校枪、教学、战斗、三选一、暂停、设置、灯灭、星图；全部能只用手操作（指尖灯）；竖窗和小窗有自己的排版
- 摄像头生命周期：等授权时随时能退、拔线会发现并可重试、藏起标签页或长时间没人会自己关
- 声音：115 段真实乐器录音（2.46 MB）+ 程序合成的纸声；15 首自适应乐曲
- 打包：`dist/web/`（30 MB，全部是网页认识的格式）和 `dist/弹指破夜.html`（18 MB 单文件）
- 测试：73 项单元测试；`npm run test:e2e` 十组浏览器测试（菜单、分次守夜、整夜通关、声音、摄像头、识别与隐私、两份成品）

## 已交付
- claude.ai 页面（私有，只有主人能打开）：https://claude.ai/artifact/RJjyQHkRs9ahYxMCeQfL65 ，slug `c4d57463-1648-4e74-af39-281957b3c512`，能力 `camera`、`downloads`、`ui`。更新时先 `npm run build`，再用 `publish_files` 传 `dist/web/`，带上 slug 和当前 version
- 离线版 `dist/弹指破夜.html` 已在对话里发送

## 还没有验证，需要真人真机
- 真实摄像头、真实光线、真手；claude.ai 上的摄像头授权（第一次允许后页面会自动刷新一次）
- 真实显卡上的帧率；音乐听起来的感受（响度和峰值已测，没有人听过）

## 可以继续做的
- 按真人试玩的反馈调手感：扳机灵敏度、准星平滑、光线提示的门槛
- 双人同屏：一人掌灯，一人弹指（识别目前最多认两只手，需要先确认帧率）
- 每晚随机换敌人编排的“无尽夜”，用星图记录每一夜

## 常用命令（在 `fingershot/` 下）
- `npm run dev` → http://localhost:5173；`npm run build`；`npm test`；`npm run test:e2e`
- `node test/play/balance.mjs [still|novice|average|good]` 替身逐更试玩，看时长与难度
- `node test/gallery/listen.mjs pines 40 1.5` 离线演奏并测响度；`python3 test/gallery/see.py pines` 画成图
