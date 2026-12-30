# 三

一部教人求生的短片，5 分 41 秒。假如丧尸爆发，你能活多久？

片子里有六道题，每题三秒。你先答，再看该怎么做。答对几题，就能活到哪一行：三秒、三分钟、三小时、三天、三周、三个月。
最后还有一题，考的是正在看片的人。

丧尸是编的，方法是真的：人群拥挤、着火、停水、停电、被猫狗咬伤、被困，用的都是同一套办法。

## 该怎么办

| 遇到什么 | ① | ② | ③ | 别做什么 |
|---|---|---|---|---|
| 人群挤过来 | 双手抬到胸前，别喊叫 | 人浪停下的那一刻，斜着挪 | 停一停再挪，直到退到边上 | 跟着冲；逆着挤 |
| 楼里着火 | 走楼梯往下 | 楼道全是烟，就退回屋里，关门，湿毛巾堵缝 | 打 119，到窗口求救 | 坐电梯；往楼顶跑 |
| 有人持刀闯入 | 跑得掉先跑；跑不掉，反锁，再用柜子顶住门 | 关灯，手机静音，离开门和窗 | 打 110；不方便说话，发短信到 12110 加区号后三位 | 大声呼救；贴着门听 |
| 要停水 | 每人每天 4 升 | 至少存三天 | 已经停了，就取热水器里的水：断电 → 关进水阀 → 开热水龙头和泄水阀，烧开 1 分钟再喝 | 只存喝的 |
| 被猫狗咬、抓 | 肥皂加流动的水，冲 15 分钟 | 别包扎 | 马上打狂犬疫苗 | 因为没流血就不管 |
| 停电 | 冷藏室 4 小时内吃完 | 冷冻室别开门，满箱约 48 小时 | 罐头和干粮留到最后 | 靠闻来判断 |
| 被困 | 敲管子或墙，三下一组；有哨子吹哨子 | 停一分钟，再来三下 | 天黑用光闪三下，听见有人再喊 | 一直喊 |

每一条的出处列在放映页最下面，也列在 `TASK_STATE.md` 里。

## 放映页

`page/` 是配套的网页，从上到下五步：

1. **看片**：按六秒一段下载，跳到哪一章就只下载哪一章
2. **补考**：七个真实场景，没有丧尸，每题三秒
3. **该怎么办**：七件事，每件三步，配示范画面，不考试也能直接查
4. **取水**：一台画出来的电热水器，四个开关，顺序错了会告诉你为什么
5. **写清单**：填好家里的集合点、楼梯、阀门、联系人，存成图片贴在冰箱上。填的内容只留在自己的设备上

本地打开需要一个网页服务器：`cd page && python3 -m http.server`，影片分段放在 `page/film/`，示范短片放在 `page/clip/`（见下面第 5 步）。

## 怎么做出来的

全片 8185 格由程序逐格计算，没有用现成影像。

- `kino/`：渲染器（延迟着色、运动模糊、景深、体积光）、冲印（宽容度、光晕、颗粒）、字幕和题卡
- `shots/`：布景、灯光、表演、机位，一个镜头一个文件
- `audio/`：剧本、配音、街上的人声、全部音效和配乐
- `tools/`：下载素材、排队渲染、冲印、压制、检查

只用 CPU 就能渲染，四核机器大约需要一个晚上。

```sh
sh tools/fetch.sh ~/three-work && . ~/three-work/env      # 1. 素材和依赖，约 1.2 GB
OUT=$VO python audio/voice.py 71 0 1 && python audio/phrases.py $VO && OUT=$WALLA python audio/crowd.py 0 1   # 2. 配音
python audio/mix.py $RENDER/mix.wav                       # 3. 混音
for s in $(python -c "from kino import film; print(*film.LEN)"); do python tools/farm.py add $s; done; python tools/farm.py run 4   # 4. 底片
python tools/master.py print && python tools/master.py encode h a      # 5. 冲印、压制；再用 split 和 clips 切给放映页
```

`python tools/master.py draft` 随时能拼出一版每秒八格的样片，用来看教学顺不顺，不必等底片全部渲完。

## 素材与许可

- 人物：MakeHuman（mpfb2）基础模型与形变数据，CC0
- 动作：CMU Graphics Lab Motion Capture Database。The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
- 旁白与人声：Kokoro 1.1（Apache-2.0）合成，SenseVoice 逐句听写校对
- 字体：思源宋体、思源黑体、马善政毛笔楷书，OFL
