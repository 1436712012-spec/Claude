# P06：攻略检索（YouTube 官方接口）

## 目标

景点页显示几条真实的拍摄攻略视频，点击跳到原网页。只用官方接口，只存标题、作者与链接。用真实结果替换导入页里的模拟数据。

依赖：P01 已合并。先读：`docs/ARCHITECTURE.md`、`docs/UI.md`（「攻略」一节）、`src/contract/api.ts`。以下路径都在 `apps/photo-spots/` 下。

## 开始前核对官方文档

实现前请重新阅读下列页面，以当时的内容为准，并在 PR 的「依据」里写明核对日期：

- 接口参数：<https://developers.google.com/youtube/v3/docs/search/list>
- 配额：<https://developers.google.com/youtube/v3/determine_quota_cost>
- 开发者政策：<https://developers.google.com/youtube/terms/developer-policies>
- 品牌规范：从开发者政策页进入

2026 年 12 月检索到的情况：`search.list` 自 2026 年 6 月 1 日起使用独立的配额，接口文档写的是每天 100 次；标题、作者等信息最多保存 30 天，到期必须刷新或删除；应用需要告知用户使用了 YouTube API Services，并在隐私说明中链接 Google 隐私权政策。

## 交付范围

- 填写 `server/routes/guides.ts`；新增 `server/youtube.ts`、`server/store/guides.ts`、`server/migrations/030-guides.sql`
- 新增 `test/server-guides.test.ts`
- 新增 `src/ui/guides.ts`；修改 `src/ui/pages/browse.ts` 的 `spotPage`（只加这个分区）
- 修改 `src/ui/pages/import.ts`：删除模拟攻略列表及其数据
- 修改 `src/ui/style.css`、`e2e/run.mjs`（增加场景 `guides`）

不要修改：`src/contract/api.ts`、`src/engine/`。

## 功能要求

1. **只按景点检索**：接口不接受自由文本，检索词由服务端根据景点的英文名与中文名生成。这样每个景点每天最多一次外部请求，配额可控，也不会被当成公开的检索代理。
2. **密钥**：环境变量 `YOUTUBE_API_KEY`。没有配置时返回 502 `upstream`，页面不显示这个分区。密钥不得出现在日志、错误信息与响应里（包括请求失败时打印的地址）。
3. **缓存**：结果存数据库，`LIMITS.guidesCacheSeconds` 内直接返回。过期后请求新的；请求失败时返回旧结果，但不超过 30 天。每次启动时与每天一次删除超过 30 天的记录。
4. **并发**：同一景点同时来多个请求时只发一次外部请求。外部请求 8 秒超时。连续失败时至少间隔 10 分钟再试，不能每次页面访问都去撞一次。
5. **内容清洗**：标题里的 HTML 实体要解码后作为纯文本返回。`url` 由视频编号拼出，编号必须匹配 `^[A-Za-z0-9_-]{6,20}$`。`thumbnailUrl` 只接受 `https:`，且主机属于官方缩略图域名，否则为 `null`。最多返回 6 条。
6. **页面**：按 `docs/UI.md` 实现。标题用文本节点写入，不用 `innerHTML`。链接带 `target="_blank" rel="noopener"`。图片 `loading="lazy"`，加载失败时隐藏图片、保留文字。按品牌规范标注来源，并在分区末尾用小字说明数据来自 YouTube API Services，附 YouTube 服务条款与 Google 隐私权政策链接。
7. **导入页**：删除模拟数据后，粘贴链接与上传截图的功能不变。

## 必须覆盖的测试场景

外部接口用注入的假 `fetch`，测试里不访问网络。

- 首次请求、缓存命中、过期刷新、刷新失败返回旧结果、超过 30 天不返回并被删除
- 两个并发请求只产生一次外部调用；失败后 10 分钟内不重试
- 没有密钥、外部返回 403（配额用尽）、超时、返回结构不符合预期：都返回 502，响应与日志里搜不到密钥
- 标题含 HTML 实体与标签、视频编号异常、缩略图域名异常
- 不存在的景点返回 404
- 端到端 `guides`（用 `page.route` 模拟）：有结果时显示，标题里的标签显示为文字；接口失败时没有这个分区，也没有空白

## 验收标准

- `npm run verify` 通过；`npm run e2e` 的 `guides`、`browse`、`site-pan` 通过。
- 仓库里搜不到原来的模拟攻略数据。
