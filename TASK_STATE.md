# 弹指破夜 · 进度

项目目录：`fingershot/`　分支：`claude/sleepy-einstein-q4hax5`　草稿 PR：#5

## 已完成
- 视觉管线：摄像头 → MediaPipe（独立线程，断网守卫）→ 比枪/握拳/双掌/手刀手势；校枪；单元测试
- 渲染：纸雕灯箱、可打穿的夜幕、纸鹤灯、皮影手（21 个关节驱动）、弹幕、后期
- 玩法：五更闯关、四位首领、破晓结尾、三档难度、九种窗花、机器人平衡测试
- 界面：掌灯开场、标题、授权、校枪、教学、战斗、三选一、暂停、设置、灯灭、星图
- 声音：115 段真实乐器录音（2.46 MB）+ 程序合成的纸声；15 首自适应乐曲；拟音全部取当时和声里的音

## 进行中
- 画质调节器在 30/48/50 Hz 屏幕上会无效降画质 → 独立成 `src/render/governor.ts` 并加单元测试
- 模型下载进度条要反映真实字节数

## 待完成
1. 小窗口、竖屏、手势操作菜单、自动暂停的页面级验证
2. `tools/build.mjs`：网页版（多文件）+ 单文件离线版
3. `test/e2e/run.mjs`：假摄像头打完整晚，断言零外部请求
4. 规则层单元测试；`fingershot/README.md`；第三方许可清单
5. 发布 claude.ai 页面（声明 camera 能力）、发送离线版、更新 PR #5 描述

## 下一步具体动作
写 `src/render/governor.ts` 与 `test/unit/governor.test.mjs`，随后 `tools/build.mjs`。

## 常用命令（在 `fingershot/` 下）
- `npm run dev` → http://127.0.0.1:5173
- `npm test`　单元测试
- `node test/gallery/listen.mjs pines 40 1.5` 离线演奏并测响度；`python3 test/gallery/see.py pines` 画成图
- `node test/e2e/camera.mjs`、`node test/e2e/sound.mjs`、`node test/e2e/vision.mjs CPU 12`
