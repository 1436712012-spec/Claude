# 项目状态：《最长的一夜》

Opus 5.6 发布当天的爆款短片项目。发布窗口：2026-12-22（冬至，北京时间）中午或 18:00–21:00。
过了 22 日，片中“明天的白天会比今天多 3 秒”就不再成立（23→24 日北京多 7.2 秒），所以要当天发。

## 已定方向

- 片名：《最长的一夜》，69.6 秒，首尾无缝循环
- 机制：一根线、一个镜头、一个不断的音，穿过一年里最长的夜
- 反转：旁白是今晚发布的 AI；所有人围成的圆就是太阳；开头那点光是有人给你留的灯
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

## 下一步

- 主人发布后看数据：B站点击弱就换日出版封面和备用标题
- 如果评论里很多人问制作方法，做第二条“这根线是怎么画出来的”
- 可选：把“看你那里的最长一夜”做成网页应用，参加 B站 AI 创造公开赛 S2（先核对官方规则）

## 重新生成

    cd film
    python3 music.py score.wav
    python3 make.py V ../out/zuichang-de-yiye-shu.mp4 --audio score.wav
    python3 make.py H ../out/zuichang-de-yiye-heng.mp4 --audio score.wav
    python3 cover.py ../out/covers
    # 只改几秒：python3 make.py V 新.mp4 --patch 旧.mp4 --ranges 31.5-42.9

## 已排除

- B站“AI创造公开赛 S2”：搜索到的规则要求可运行、可交互的产品，不收纯 AIGC 作品，本片不能参赛。
