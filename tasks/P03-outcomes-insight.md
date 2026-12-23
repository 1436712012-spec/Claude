# P03：现场结果回传与机位洞察

## 目标

用户在现场拍完后，经同意回传一条只有数字的结果；服务端汇总成机位洞察，显示在机位卡上，提醒后来的人最容易卡在哪一步。

依赖：P01 已合并。先读：`docs/ARCHITECTURE.md`、`docs/UI.md`（「机位洞察」与「回传的征求同意」两节）、`src/contract/api.ts`。以下路径都在 `apps/photo-spots/` 下。

## 交付范围

- 新增 `src/engine/outcome.ts`（纯计算）、`src/platform/outcome-queue.ts`（同意状态、待发队列、发送）、`src/ui/insight.ts`
- 填写 `server/routes/outcomes.ts`；新增 `server/store/outcomes.ts`、`server/migrations/010-outcomes.sql`
- 新增 `test/outcome.test.ts`、`test/server-outcomes.test.ts`
- 修改 `src/ui/pages/guide.ts`：只在每一步分析之后记录当前指令、在连拍或离开时结算
- 修改 `src/ui/state.ts`：`Session` 增加可选字段 `outcome`
- 修改 `src/ui/pages/review.ts`：征求同意的分区
- 修改 `src/ui/pages/browse.ts` 的 `cardPage`：洞察的两处标注
- 修改 `src/ui/style.css`、`e2e/run.mjs`（增加场景 `outcome`）

不要修改：`src/contract/api.ts`、`src/engine/` 的已有文件、取景流水线的行为。

## 功能要求

### 页面端

1. **`OutcomeRecorder`**（纯计算，不碰浏览器接口）：输入每一步的时间戳与当前指令的 `factor`，累计每项占用的秒数。
   - 从第一条指令开始计时。相邻两步间隔超过 2 秒时（切后台、摄像头中断），这段时间不计入任何一项，也不计入总时长。
   - `factor` 为 `ready` 的时间计入总时长，不计入 `stuck`。
   - 输出的秒数取整，`stuck` 去掉为 0 的项；各项之和不超过 `seconds`。
2. **只统计真实现场**：仅 `mode=site` 且机位来自内容库时记录。模拟、就地练习、导入的参考图、真机实测剧本都不记录。
3. **`standOffset`**：取最后一次精度不差于 20 米的定位，换算成相对机位标记点的东、北偏移并取整；超过 `LIMITS.standOffsetM` 或没有定位时为 `null`。结果里不得出现经纬度。
4. **没拍成就离开**：时长不足 10 秒的不算一次尝试，直接丢弃。超过的记为 `left`。
5. **同意**：三种状态 `unset` / `granted` / `denied`，存 `localStorage`。只有 `granted` 时才能写入待发队列；`unset` 时结果只留在内存里，用户在复盘页同意后才入队。`left` 的结果在 `unset` 时直接丢弃，不为它打断用户。
6. **待发队列**：存 `localStorage`，最多 20 条，满了丢最旧的。启动时和网络恢复时发送；成功或收到 4xx（除 429）后移除，网络错误、429、5xx 保留等下次。用户点「停止」时清空队列。
7. **洞察**：机位卡打开后请求，3 秒超时，失败时不显示任何东西。返回时用户可能已离开该页面，不能写到别的页面上。

### 服务端

8. **`POST /v1/outcomes`**：严格校验，返回 202。
   - 请求体上限 `LIMITS.outcomeBytes`。字段与 `OutcomeReport` 完全一致，出现多余字段返回 422 并指出字段名。
   - `id` 是 UUID；机位必须存在；`cardRevision` 是存在过的版本；`stuck` 的键属于 `FactorKey`，值是非负有限数，总和不超过 `seconds + 1`；`shot` 必须有 `score`，`left` 必须没有。
   - 同一 `id` 重复提交返回 202 且 `duplicate: true`，不重复计数。
   - 频率限制：按来源地址每分钟 `LIMITS.outcomesPerMinute` 次，只在内存里计数，不写日志、不落盘；计数表要有上限并清理过期项。
   - 入库时间只保存到日期。
9. **`GET /v1/cards/:cardId/insight`**：
   - 只统计当前发布版本的结果：参数改过以后，旧数据说明不了新机位。
   - 不足 `LIMITS.insightMinTries` 次时 `enough: false`，其余为 `null`，`tries` 照实返回。
   - `medianSeconds` 只统计拍成的。`stuck` 统计全部：各项秒数总和除以全部时长总和，取最大的一项，占比低于 0.2 时为 `null`（没有明显的卡点就不硬说一个）。
   - `standShift` 取拍成者偏移的分量中位数，样本不足 20 或距离小于机位半径一半时为 `null`。
   - 响应头 `Cache-Control: max-age=300`。

## 必须覆盖的测试场景

- 记录器：正常累计、后台间隔被剔除、`ready` 不计入 `stuck`、取整后总和不超过总时长
- 队列：未同意时不写入、满 20 条、各类响应码的去留、停止后清空、重复发送用同一个 `id`
- 服务端：`EXAMPLES.outcome` 通过；每条校验规则各一个反例；多余字段被拒；重复提交只计一次；超过频率返回 429；数据库里查不到来源地址与精确时间
- 洞察：19 次与 20 次的边界；旧版本的结果不计入；没有明显卡点时 `stuck` 为 `null`；中位数在奇偶样本下都正确
- 端到端 `outcome`：现场拍成后在复盘页看到征求同意，点同意后发出的请求体与约定一致、只有白名单字段；点「不用」后没有任何请求；有洞察时机位卡对应的参数格带 `data-stuck`；接口失败时机位卡没有空白块

## 验收标准

- `npm run verify` 通过；`npm run regress` 全部一致，证明取景行为没有变化。
- `npm run e2e` 的 `outcome`、`browse`、`site-pan`、`review-compare` 通过。
