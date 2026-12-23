# P02：页面读取内容包

## 目标

页面优先使用服务端下发的机位内容；没有网络、服务不可用或内容不合格时，依次退回本机缓存与内置内容。用户在任何情况下都能正常看机位和取景。

依赖：P01 已合并。先读：`docs/ARCHITECTURE.md`、`docs/UI.md`（「可信度」一节）、`src/contract/api.ts`。以下路径都在 `apps/photo-spots/` 下。

## 交付范围

- 新增 `src/platform/content.ts`、`test/content.test.ts`
- 修改 `src/data/spots.ts`：只增加「替换内容」的函数，不改现有数据与导出
- 修改 `src/main.ts`：启动时加载、切换页面前应用
- 修改 `src/ui/pages/browse.ts` 的 `cardPage`：只加可信度一行
- 修改 `src/ui/style.css`：只为这一行加样式
- 修改 `vite.config.ts`：开发时把 `/v1` 转发到 `http://127.0.0.1:8787`
- 修改 `e2e/run.mjs`：增加场景 `content`

不要修改：`src/contract/api.ts`、`src/engine/`、其他页面。

## 功能要求

1. **启动不等网络**：先用本机缓存（没有则用内置内容）立刻渲染，同时在后台请求 `GET ./v1/bundle`，带上缓存版本的 `If-None-Match`，5 秒超时。
2. **何时生效**：新内容校验通过后写入缓存，在**下一次切换页面前**替换。不能在用户正看着的页面上突然换掉内容，更不能在取景途中替换。
3. **替换方式**：`src/data/spots.ts` 增加 `applySpots(spots)`，原地替换 `SPOTS` 数组的内容，使所有现有引用继续有效。
4. **校验**：下发内容不可信到「能让取景页崩溃」的程度就不能用。至少检查：`schema === 1`；景点与机位非空、编号唯一；经纬度与角度是有限数并在合理范围；`lens`、`orientation`、`phoneHeight`、`pose`、`windows`、`intent` 属于已知取值；`timeZone` 能被 `Intl.DateTimeFormat` 接受；`buildTarget(card.spec)` 不抛错。任何一项不合格就整包放弃，保留现有内容，`console.warn` 说明是哪个机位的哪个字段。
5. **缓存**：存 IndexedDB（独立的数据库名 `photo-spots-content`，不要和实测记录共用）。读写失败时当作没有缓存，不抛错。缓存的内容读出来同样要校验，因为旧版页面写入的内容可能不符合新版要求。
6. **部署在静态托管时没有服务端**：请求失败、404、返回的不是 JSON，都安静地使用现有内容，页面上不出现任何错误提示。
7. **可信度**：内置内容没有 `evidence` 字段，按 `sketch` 处理。文案与样式见 `docs/UI.md`。

## 必须覆盖的测试场景

单元测试（`content.ts` 的网络与存储通过参数注入，在 Node 中测试）：

- 200：校验、写缓存、标记待生效；304：不改动；网络错误、超时、404、500、返回 HTML：都保留现有内容
- 校验：上面列出的每一类错误各一个用例，且一处不合格时整包不生效
- 缓存内容损坏或 `schema` 不认识时退回内置内容
- `applySpots` 之后 `findCard`、`findSpot`、`SPOTS` 都看到新内容

端到端 `content` 场景（用 Playwright 的 `page.route` 模拟 `/v1/bundle`，不需要真的启动服务）：

- 下发的内容改了一个机位标题：首屏仍是旧标题，切换一次页面后变成新标题；断网刷新后仍是新标题
- 下发不合格内容：页面照常显示内置内容，没有页面错误
- 取景页打开期间内容到达，取景不受影响

## 验收标准

- `npm run verify` 通过；`npm run e2e -- --only content` 与 `--only browse` 通过。
- 不启动服务端时，`npm run dev` 的表现与现在完全一致。
