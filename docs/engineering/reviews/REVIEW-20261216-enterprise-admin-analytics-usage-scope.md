# REVIEW-20261216: /analytics AI 用量统计的登录作用域

Date: 2026-12-16
Owner: `sdkwork-enterprise-admin`
Owning module: `sdkwork-agents`

## 需求

`/analytics` 的数据统计必须准确。其总量来自
`GET /backend/v3/api/ai/usage/summary`（操作 `agents.usage.summary.retrieve`）。同一页面还要按
成员、部门、应用查看明细（`/analytics-details`），因此统计与明细都必须按服务端解析的登录作用域返回：

- `TENANT` 登录（解析出的组织 scope 为 `0`）：统计该租户内**所有组织**的 AI 用量；
- `ORGANIZATION` 登录（正数组织 scope）：只统计**本组织**的 AI 用量；
- 两者都必须绑定已验证的 `tenant_id`，租户之间不得互相可见。

## 根因

`/analytics` 通过 `sdkwork-enterprise-admin-pc-admin-usage` 的 `buildAnalytics` 读取
`agents.usage.summary.retrieve` 与 `agents.usage.records.list`，明细页再调用同一个 summary 的
`group_by` 或读取 records。`sdkwork-agents` 的 usage 读模型此前在 Postgres SQL 和内存仓库里都无条件写死
`organization_id = 调用方解析出的 scope`，而 `TENANT` 登录解析出的 scope 是 `0`，只能匹配
`organization_id = 0` 的哨兵行。真实业务组织产生的 turn 用量因此对租户管理员完全不可见（汇总为 0、记录为空）。

## 修复（在拥有方 `sdkwork-agents` 中完成）

- usage 读模型作用域：`tenant_id` 永远必须命中；`scope == 0` 表示 TENANT 登录、覆盖租户内全部组织；
  正数 scope 表示 ORGANIZATION 登录、只命中该组织。
- 覆盖 `SQL_SUMMARIZE_AGENT_USAGE`、三个 `SQL_SUMMARIZE_AGENT_USAGE_GROUPS_BY_*`、
  `SQL_LIST_AGENT_USAGE_RECORDS` 与内存仓库的 `usage_turn_matches`；由此 summary（含 `group_by`）、
  records、export 与游标 fingerprint 对同一登录 scope 返回同一批数据。
- 租户级 `sessionCount` 改为按 `(organization_id, session_id)` 去重（SQL
  `COUNT(DISTINCT (organization_id, session_id))`，内存 `BTreeSet<(u64, String)>`）。原因是会话唯一键是
  `(tenant_id, organization_id, session_id)`，跨组织汇总时同一 session id 出现在两个组织必须计为两次。
- 同步更新 OpenAPI（backend 与 app 两个 surface）的 summary/records/exports 描述，并通过
  `node sdks/workspace-agent-sdkgen.mjs --mode apply` 重新生成 SDK 产物（仅描述与生成元数据变化）。
- 写路径、组织目录、会话、任务等其它 API 的 scope 语义未改动。

## 控制台影响

- 控制台不需要也不得自己传入 tenant/organization 作为统计范围；作用域完全由服务端从已验证凭据解析。
- `buildAnalytics` 的汇总指标来自服务端 summary，修复后两种登录 scope 下的总量都准确。
- `/analytics` 的每日趋势与智能体/模型排行仍由控制台基于有界 records 窗口（最多 5×100 条）聚合，
  超出窗口时页面显示 `truncated` 提示；如要服务端化，需要在拥有方为 summary 增加按模型/日期分组能力。
- 部门维度：`ORGANIZATION` 登录下控制台仍用 IAM 目录做有界组合（含 `unattributed` 披露）；
  `TENANT` 登录使用后端 `group_by=department`（按 turn 创建时的部门快照）。生产 `TurnDepartmentResolver`
  尚未接线是 owning module 的既有缺口，见矩阵 §8.2。

> 说明：`REVIEW-20261216-enterprise-admin-tenant-organization-isolation.md` 记录的通用租户标准是
> TENANT 只读 `organization_id = 0` 的租户级行；本次按产品负责人在会话中的明确指令，
> **仅对 usage 统计读模型**采用“TENANT = 租户内全部组织数据”的语义，并在 OpenAPI 与 owning module
> 文档中显式声明。其它接口继续遵循通用隔离规则。

## 验证

在拥有方 `sdkwork-agents`：

- `cargo test -p sdkwork-intelligence-agents-service --lib usage` → 17 passed（含新增的跨组织作用域测试，
  覆盖 summary、分组、records、export、跨租户隔离与跨组织同名 session 计数）。
- `cargo test -p sdkwork-intelligence-agents-service --lib --features postgres-sync usage_read_models` → 1 passed。
- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` → passed。
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` → 仅剩 2 条既有 DB091
  （`sql.rs` 的 `SQL_LIST_AGENT` / `SQL_COUNT_AGENT`，本次未触碰）。

本次未修改控制台生产代码或生成 SDK 方法签名，因此不重跑控制台全量测试；受影响页面仍为
`/analytics` 与 `/analytics-details`（矩阵行 30/31，状态不变）。
