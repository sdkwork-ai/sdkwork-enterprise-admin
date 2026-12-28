# 默认供应商账号成员关系由账号列表批量返回（2026-12-28）

## 问题

`/models` →「默认供应商账号」进入页面时，先读取 `upstream_account_groups?page=1&page_size=100`，
随后为账号引用的每个分组分别请求
`GET /backend/v3/api/ai/upstream_account_groups/{accountGroupId}/members`。分组数量增长后
请求量按分组数线性放大（N+1），而页面只使用每个账号在分组中的 `supportedModels`、优先级和路由权重。

## 修复

### 拥有模块 `sdkwork-cloudrouter`（API + 后端 + SDK）

- `UpstreamAccount` 新增 `memberships` 字段（`id`、`accountGroupId`、`priority`、`routingWeight`、
  `enabled`、`status`、`supportedModels`），与既有 `groupIds` 同源；`upstreamAccounts.list` /
  `retrieve` / `create` / `update` 统一返回，`list` 按当前页账号 id 一次批量查询。
- Rust 存储层新增 `account_group_member::list_for_accounts`：单条 SQL 按页内账号集合读取有效
  分组隶属关系及成员级配置，用同一结果投影 `group_ids` 与 `memberships`，替代原
  `load_account_group_ids` / 逐组查询；`get_in_transaction` 同步复用，保证写后返回一致。
- 合同链同步更新并重新生成：
  `docs/schema-registry/frontend-field-contracts.yaml` →
  `generated/api/api-contract-manifest.json` →
  `generated/openapi/cloudrouter-backend-openapi.json` →
  `apis/backend-api/cloudrouter/cloudrouter-backend-api.openapi.json` →
  `sdks/cloudrouter-backend-sdk/openapi/*.json` →
  `@sdkwork/cloudrouter-backend-sdk` TypeScript generated output.
- 新增路由序列化单测 `account_response_includes_memberships_for_list_assembly`，并扩展
  `postgres_admin_upstream_store` 验证创建/列表/替换成员关系后 `memberships` 与 `groupIds`
  同步且携带成员级配置。
- 变更记录：`apis/backend-api/cloudrouter/changelogs/CHANGELOG.md`。

### 消费端 `sdkwork-enterprise-admin`（页面 + 服务）

- `enterpriseAdminModelGroupsService` 解析账号内嵌 `memberships`，作为账号行与编辑器的成员关系来源。
- 「默认供应商账号」列表、`DefaultVendorAccountDialog` 与 `AccountsWorkspace` 账号编辑器
  直接消费内嵌成员关系，热路径不再按分组调用 `members.list`；仅旧响应缺少内嵌字段时走
  取消安全的 `mapWithConcurrency` 降级（最多 6 并发）。
- 默认账号查询改为 `keyword: 'default'`、`pageSize: 200`，避免大租户全量账号翻页。

## 验证记录

```bash
# sdkwork-cloudrouter
python -B -m tools.api_contract_manifest
python -B -m tools.cloudrouter_openapi_generator
node tools/sync-cloudrouter-api-standard-extensions.mjs --apply
node scripts/materialize-apis-contracts.mjs --apply
node sdks/cloudrouter-backend-sdk/bin/generate-sdk.mjs --language typescript
python -B -m tools.cloudrouter_sdk_guardian
node sdks/cloudrouter-backend-sdk/bin/verify-sdk.mjs --language typescript
node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .

# sdkwork-enterprise-admin
node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/enterpriseAdminModelGroupsService.test.mjs \
  apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/requestConcurrency.test.mjs
pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run \
  packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx
pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models typecheck
```

结果：

- CloudRouter SDK guardian、SDK verify、API operation patterns、合同物化与标准扩展检查通过。
- 模型管理服务测试 29 项通过；`modelGroupsPage.ui.test.tsx` 36 项通过；`admin-models` 严格类型检查
  `own=0 external=0`。
- UI 用例 `uses account-embedded memberships without per-group member reads` 断言列表与编辑保存
  全程不调用 `listMembers`；旧响应降级路径由 `requestConcurrency` 单测覆盖有界并发与取消。

## 后续更新（2026-12-28，列表查询 N+1 回归）

`LIST_QUERY_SPEC.md` 同步落地后，默认供应商账号页、编辑弹窗与 `AccountsWorkspace` 的旧响应
`mapWithConcurrency`/`listMembers` 降级路径已移除；账号列表与编辑器只消费拥有模块当前契约内嵌的
`memberships`，不再存在按分组扇出的 `members.list` 请求。详见
`REVIEW-20261228-enterprise-admin-list-query-n1-regression.md`。

## 残余风险

- 仅 `sdkwork-cloudrouter` 升级后响应才携带 `memberships`；发布需先部署 backend 或与前端同批发布。
  旧 backend 响应仍会触发有界降级请求（不再无界并发），并随部署收敛消失。
- Rust 侧已新增路由序列化单测与存储层断言并完成 `rustfmt --check`；本轮 WSL `cargo` 进程因
  `/mnt/d` 目标目录锁/IO 阻塞未跑完，需在无锁环境补跑
  `cargo check -p sdkwork-cloudrouter-router-service -p sdkwork-routes-cloudrouter-backend-api --tests`
  与 `cargo test -p sdkwork-routes-cloudrouter-backend-api --lib account_response_includes_memberships_for_list_assembly`。
