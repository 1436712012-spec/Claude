# P05：机位草稿与发布接口

## 目标

实现机位的编辑接口：取草稿、保存、放弃、发布。编辑页面由 Claude 另行设计，本任务只做服务端。

依赖：P01 已合并。先读：`docs/ARCHITECTURE.md`、`src/contract/api.ts` 的「编辑」与 `ENDPOINTS`。以下路径都在 `apps/photo-spots/` 下。

## 交付范围

- 填写 `server/routes/admin.ts`
- 新增 `server/store/drafts.ts`、`server/validate-card.ts`、`server/migrations/020-drafts.sql`
- 新增 `test/server-admin.test.ts`

不要修改：其他路由文件、`src/`、P01 建立的 `http.ts` 与 `store/content.ts`。确实缺少能力时在 PR 的「需要 Claude 决策」里说明。

## 功能要求

1. 所有接口经过 `requireAdmin`，鉴权先于任何其他检查，未授权的人不能借错误信息得知某个机位是否存在。
2. **取草稿**：有草稿返回草稿；没有则由最新已发布版本生成（不写库）。
3. **保存**：请求体为 `CardDraft` 去掉 `updatedAt`，上限 `LIMITS.draftBytes`。
   - `baseRevision` 必须等于当前已发布版本号，否则 409，`message` 写明当前版本号。
   - `baseRevision` 为 0 表示新建机位：`cardId` 不能已存在，`spotId` 必须存在。
   - 路径中的 `cardId`、请求体的 `cardId` 与 `card.id` 三者一致，否则 422。
4. **发布**：在一个事务里重新检查版本、写入新版本（版本号加一）、删除草稿。没有草稿时 409。发布后 `GET /v1/bundle` 立刻返回新内容与新的 `version`。
5. **放弃**：删除草稿，返回 204；没有草稿也返回 204。
6. **机位校验**（`validate-card.ts`）：不合规返回 422，`field` 用点号路径指出位置，例如 `spec.subject.distance`。
   - 拒绝未知字段；文本长度有上限（标题 40 字，其余 400 字）；数组最多 12 项。
   - `heading` 0–360，`pitch` −45–60，`lens`、`orientation`、`phoneHeight`、`pose`、`intent`、`windows` 为已知取值；`windows` 非空不重复。
   - `subject.distance` 0.5–60，`stand.radiusM` 3–100，站位点离景点中心不超过 3 公里。
   - `buildTarget(spec)` 不抛错，且人物目标框至少有一部分在画面内。
   - `evidence.level` 为 `verified` 时必须有合法且不晚于今天的 `verifiedAt`；为 `sketch` 时必须是 `null`。
   - `source.link` 只允许 `https:`。
7. 不提供删除已发布机位的接口。

## 必须覆盖的测试场景

- 每个接口在没有令牌、令牌错误时返回 401，且对存在与不存在的机位响应完全相同
- 完整流程：取草稿 → 改标题 → 保存 → 发布 → 内容包里标题与 `version` 都变了，其他机位不变
- 两个人基于同一版本编辑：第二个人发布前被 409 拦下，第一个人的内容没有丢失
- 新建机位、编号重复、景点不存在
- 校验规则各一个反例，`field` 指向正确的位置
- 发布过程中途抛错时没有留下半个版本（在测试里让写入新版本后的那一步失败）
- 内置的 9 张机位全部能通过校验

## 验收标准

- `npm run verify` 通过。
- 历史版本仍保留在数据库里，可以查到。
