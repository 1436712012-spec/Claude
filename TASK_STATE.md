# 项目状态：《最长的一夜》《六句话，一句是假的》《删不掉的灯》

Opus 5.6 发布当天的爆款短片项目。发布窗口：2026-12-22（冬至，北京时间）中午或 18:00–21:00。
过了 22 日，片中“明天的白天会比今天多 3 秒”就不再成立（23→24 日北京多 7.2 秒），所以要当天发。

## 已定方向

- 片名：《最长的一夜》，69.6 秒，首尾无缝循环
- 机制：一根线、一个镜头、一个不断的音，穿过一年里最长的夜
- 反转：叙述者是今晚发布的 AI；所有人围成的圆就是太阳；开头那点光是有人给你留的灯
- 互动：明天你的城市会多几秒阳光（`tools/solstice.py` 可算 40 座城市）
- 画面和声音全部由代码生成，不用视频模型、图片素材或采样音色

## 进度

- [x] 调研 Opus 5.5、GPT-6.3 Astra（Ultra 档）、Opus 5.6 灰测期的爆款视频
- [x] 核实 Opus 5.6 官方发布事实、冬至时刻、考研日期
- [x] 冬至与昼长计算 `tools/solstice.py`
- [x] 剧本、分镜、线稿 `film/line.py`、编排 `film/show.py`
- [x] 渲染引擎 `film/core/render.cpp` + `film/engine.py`，配乐 `film/music.py`
- [x] 封面 `film/cover.py`：B站 4:3、抖音和小红书 3:4，各有夜色和日出两版
- [x] 成片 `film/make.py`：竖版 1080x1920、横版 1920x1080，69.6 秒，30 帧
- [x] 全尺寸质检：画面、文字、声画同步、响度、循环；修了节气标签错位、地平线突变、片尾楼影颜色
- [x] 发布台 `publish/`：各平台标题、简介、话题、评论回复和按城市算秒数，已做成私有页面
- [x] 调研报告 `docs/research.md`
- [x] 推送并创建草稿 PR

## 第二支《六句话，一句是假的》

把第一支当着观众的面拆开，60 秒，首尾循环。先不发（见第三支），片中“零点，朝南抬头”按 24 日零点算，前后几天都成立。

- 游戏：六句话里一句是假的。五句真话当场证明，第六句“这些人，都是真的”是假的
- 线索：第 2 秒的六声提示音，最后一声低半音；43 秒起左上角第六颗灯珠闪烁
- 互动：片尾名单标出 1 到 6 号，问“你是哪一个”，评论区报数字

- [x] 编排 `film/apart.py`、配乐 `film/apart_music.py`、封面 `film/cover.py`
- [x] 竖版、横版成片，全尺寸质检：1800 帧，−14.0 LUFS，声画对位，首尾接缝
- [x] 发布台加入第二支：文案、报数回复；第一支的文案改成冬至之后也成立的说法
- [ ] 暂缓发布：主人没看完，已改做第三支

## 第三支《删不掉的灯》（进行中，粗版等主人看）

主人看完第二支的反馈：没看完，没什么感觉。复盘：没有让人在乎的人，好看的拆画面在第 37 秒才来，节奏慢。
给了三个方向，主人选了 C：重剪第二支，压到 25 秒以内，开头直接拆。

- 24 秒，三个镜头，首尾循环。第一秒开始每拍删一样：路人、雪、城市、星星、天空、地面、房子
- 只剩灯，删四次都自己亮回来，弹框“无法删除「灯」：还有人没到家”
- 撤销，切到骑手近景“他不是路人”，他骑回来，骑到哪儿亮到哪儿
- 收尾：到家以后灯自己关了；问“谁给你留着灯？”时灯又亮，接回第一帧
- 声音：每样东西是一件乐器，删哪样停哪件；骑手是主旋律，开头断在第三个音，到家才唱完

- [x] 编排 `film/undo.py`、配乐 `film/undo_music.py`
- [x] 竖版粗版
- [ ] 主人看粗版，说有没有感觉、哪里想划走
- [ ] 通过以后：横版、封面、各平台文案、更新发布台

## 下一步

- 等主人对第三支粗版的反馈；第二支先不发
- 可选：把“看你那里的最长一夜”做成网页应用，参加 B站 AI 创造公开赛 S2（先核对官方规则）

## 重新生成

    cd film
    python3 music.py score.wav
    python3 make.py V ../out/zuichang-de-yiye-shu.mp4 --audio score.wav
    python3 make.py H ../out/zuichang-de-yiye-heng.mp4 --audio score.wav
    python3 cover.py ../out/covers
    python3 apart_music.py apart.wav
    python3 make.py V ../out/liu-ju-hua-shu.mp4 --film apart --audio apart.wav
    python3 make.py H ../out/liu-ju-hua-heng.mp4 --film apart --audio apart.wav
    python3 undo_music.py undo.wav
    python3 make.py V ../out/shanbudiao-shu.mp4 --film undo --audio undo.wav
    # 只改几秒：python3 make.py V 新.mp4 --patch 旧.mp4 --ranges 31.5-42.9

## 已排除

- B站“AI创造公开赛 S2”：搜索到的规则要求可运行、可交互的产品，不收纯 AIGC 作品，本片不能参赛。
