# /models 客户端下载策略模型预览：有效分组与可用模型对齐（2026-12-30）

## 背景

`客户端下载策略` 的「模型选择器预览」存在两个问题：

1. 预览列表只渲染前 6 个模型并用 `+N` 隐藏其余模型，476 个模型时只显示 6 个 + `+470`；
2. 预览仅按启用供应商 + 启用账号判断供应商，账号没有有效 API Key 凭证、或账号不在有效账号分组中时仍会投影模型；没有任何有效分组的模型声明时还会回退到供应商声明的全部厂商目录，导致未配置 API Key 的默认账号也展示大量不可用模型。

## 实现

### 预览只展示真实可路由的模型

`src/services/modelProviderPreview.ts` 的投影规则调整为：

- 供应商必须启用，且存在至少一个「可路由账号」：账号启用、认证方式非空、
  `hasActiveCredential !== false`，且账号最近一次测试通过（`testPassed`，旧响应回退
  `healthStatus === 1`）；
- 账号必须通过启用状态的成员关系（`enabled && status === 1`）加入启用状态的分组；
  没有任何可路由账号的分组不贡献模型；分组有账号但没有任何账号测试通过时同样不展示，
  也不再为无有效分组的供应商回退到厂商目录；
- 有效分组的模型来源：成员级 `supportedModels`（配置时优先）→ 分组
  `modelWhitelist`（为空时兼容旧 `supportedModels`）；声明为空表示分组不限模型，
  此时使用供应商 allow-list，若也未配置则展开供应商声明厂商的模型目录；
- 分组黑名单、供应商 allow-list / deny-list 对最终模型集合做过滤；整个厂商条目
  （`models: []`）按真实目录展开；仍保留每供应商 1,000 个模型、文档 64 个供应商上限；
- 没有任何模型的供应商不再出现在预览中；`organization_pool` 仍按组织 ID 合并，
  `per_upstream` 仍按供应商拆分。

### 账号读模型补充有效凭证标记

`EnterpriseAdminUpstreamAccount` 增加可选 `hasActiveCredential`、`testPassed`、`lastTestedAt`
字段，解析自后端账号读模型（缺省时按历史启用账号/`healthStatus === 1` 行为兼容旧响应与测试替身；
`authMethodCode` 为空始终剔除）。账号列表增加「测试状态」与「上次测试时间」两列。
`DownloadStrategyPanel` 无需额外请求，继续以有界分页读取供应商、账号、分组和模型目录。

### 定期账号测试与监测

`sdkwork-cloudrouter` PostgreSQL 运行时新增账号测试监测 worker（默认启用，15 分钟间隔、批量 20、
单个测试超时 10 秒，可通过 `SDKWORK_CLOUDROUTER_ACCOUNT_TEST_MONITOR_ENABLED/INTERVAL_SECONDS/
BATCH_SIZE/TIMEOUT_MS` 调整）：按 `health_state.last_verified_at` 找出过期或未测试的启用账号，
调用既有 `AdminUpstreamAccountVerifier::verify_account` 执行连通性测试，并把结果写入
`ai_upstream_account_health_state.health_status / last_verified_at`，从而持续更新账号读模型的
`testPassed` / `lastTestedAt`。

### 预览完整显示所有模型

`DownloadStrategyPanel` 移除 `slice(0, 6)` 与 `+N` 占位行，改为在既有
`.ea-model-selector-menu` 滚动容器中完整渲染每个 provider 的全部模型；移除不再使用的
`.ea-model-selector-more` 样式。

### 依赖模块（sdkwork-cloudrouter）

为避免前端按账号逐条查询凭证（N+1），在所属独立模块补充账号读模型字段：

- `AdminUpstreamAccountItem` / `AccountResponse` 增加 `hasActiveCredential`、`testPassed`、
  `lastTestedAt`；
- `admin_upstream_store/account.rs` 在既有账号列表/详情 SQL 中以 `EXISTS` 子查询同批计算
  `hasActiveCredential`（`status = 1`、`is_active`、未过期、`secret_ciphertext` 非空），并从
  `ai_upstream_account_health_state` 投影 `test_passed = health_status = 1` 与
  `last_tested_at = last_verified_at`；
- 契约 `cloudrouter-backend-contract-overrides.json` 通过 `schemaProperties` 声明
  `UpstreamAccount.hasActiveCredential / testPassed / lastTestedAt`，重新生成 OpenAPI 与
  TypeScript SDK 类型；
- `sdkwork-cloudrouter-edge-runtime/src/runtime.rs` 新增后台账号测试监测 worker。

## 涉及文件

- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/services/modelProviderPreview.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/services/enterpriseAdminModelGroupsService.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/DownloadStrategyPanel.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/models.css`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelProviderPreview.test.mjs`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/enterpriseAdminModelGroupsService.test.mjs`
- `D:\sdkwork-space\sdkwork-cloudrouter\services\sdkwork-cloudrouter-router-service\src\ports\admin_upstream_store.rs`
- `D:\sdkwork-space\sdkwork-cloudrouter\services\sdkwork-cloudrouter-router-service\src\infrastructure\sql\postgres\admin_upstream_store\account.rs`
- `D:\sdkwork-space\sdkwork-cloudrouter\crates\sdkwork-routes-cloudrouter-backend-api\src\upstream\account.rs`
- `D:\sdkwork-space\sdkwork-cloudrouter\apis\backend-api\cloudrouter\cloudrouter-backend-contract-overrides.json`
- 重新生成的 `cloudrouter-backend-sdk` OpenAPI/TypeScript 类型

## 验证

- `node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelProviderPreview.test.mjs`
- `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx`
- `node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/enterpriseAdminModelGroupsService.test.mjs`
- `pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models typecheck`
