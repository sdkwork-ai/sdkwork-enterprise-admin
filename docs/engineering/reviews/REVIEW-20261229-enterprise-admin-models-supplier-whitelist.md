# /models 上游供应商模型白名单合并与下载策略预览对齐（2026-12-29）

## 背景

`/models` 页签栏原有「模型体系」独立页签（`ModelSystemPanel`），它做的事只有三件：启停上游供应商、
从 `/v1/models` 拉取模型、保存供应商级 `modelWhitelist`。其中供应商列表、状态开关、协议展示以及
批量启停与「上游供应商」页签完全同源（同一个 `upstreamSuppliers.list` / `upstreamSuppliers.update`），
仅模型白名单编辑是独有能力。同时「客户端下载策略」的预览只读取 `supplier.modelWhitelist`，而
`sdkwork-cloudrouter` app-api 的真实投影在 allow-list 为空时会依次回退到分组/成员声明和模型目录，
预览结果会少于客户端实际拿到的模型。

## 实现

### 合并白名单编辑到「上游供应商」编辑弹窗

- 删除「模型体系」页签（`ModelSystemPanel.tsx`、`GroupsView` 中的 `modelSystem`、页签项与渲染分支），
  页签栏保留：默认供应商账号 / 模型目录 / 上游供应商 / 客户端下载策略 / 分组与账号。
- `SupplierDialog` 编辑模式新增「模型白名单」字段（宽栏，位于协议配置之后）：
  - 草稿格式为每行一个 `厂商编码=模型1,模型2`（留空提交 `[]` 清空白名单，让客户端投影回退到
    分组/成员声明或模型目录）；
  - 「从 /v1/models 加载」按有界分页（每页 200，最多 10 页）读取账号，选中该供应商第一个启用账号，
    调用既有生成的 `upstreamAccounts.discoverModels`，把返回的模型 id 合并进默认厂商对应条目
    （保留其它厂商条目，不自动保存）；
  - 没有启用账号或账号缺少认证方式/Base URL 时给出 `supplierModelWhitelistNoAccount` 错误提示；
  - 提交前用 `parseModelEntryLines` 校验草稿，格式错误给出 `supplierModelWhitelistInvalid` 表单错误，
    不发请求；
  - 保存仍走既有 `upstreamSuppliers.update`（`If-Match` 版本随表单一起提交），仅在编辑模式附带
    `modelWhitelist`；新建模式不变。
- `SupplierDialog` 的错误映射补齐 `EnterpriseAdminModelGroupsServiceError` / 校验错误，供应商保存与
  拉取模型失败都能显示具体原因。
- i18n 清理：`modelSystem*` 页签专用文案移除，仅保留并重命名为 `supplierModelWhitelist*` 与
  `supplierStatusUpdated`（中英文键与占位符保持一致）。

### 客户端下载策略预览对齐服务端回退规则

新增 `src/services/modelProviderPreview.ts`（纯函数，可单测），镜像
`sdkwork-cloudrouter` `app_model_provider_config_store.rs` 的组织级投影：

1. 仅启用（`status=active`）且至少有一个启用账号的供应商会被投影；
2. 模型来源优先级：供应商 allow-list（`modelWhitelist`）→ 启用账号的启用分组成员声明
   （`member.supportedModels` 优先，空则回退 `group.supportedModels`，仅启用分组与启用成员参与）→
   供应商声明的厂商（`defaultVendorCode` + `supportedVendorCodes`，空则 `supplierCode`）在模型目录
   中的全部模型；条目为空模型列表表示整厂商；
3. 供应商 deny-list（`modelBlacklist`）最后过滤；
4. 每个供应商最多 1,000 个模型、文档最多 64 个供应商；
5. `per_upstream` 每个供应商一个 provider（provider id 为 `supplierCode`，空则 `upstream-<id>`），
   `organization_pool` 合并为组织 id 的单一 provider。

`DownloadStrategyPanel` 新增 `modelsService` 入参，与供应商一起以有界分页读取账号、账号分组和模型目录
（每页 200），把结果交给上述纯函数生成预览；模型目录读取失败时同样映射为本地化的错误原因。

已知边界：控制台的列表读取按组织隔离，服务端对组织登录还会把租户级（`organization_id = 0`）基础层
叠在组织供应商之下，该租户级基础层在控制台不可见，预览只按组织级数据计算。

### 涉及文件

- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/SupplierDialog.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/DownloadStrategyPanel.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/AdminModelsPage.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/models.css`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/services/modelProviderPreview.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/i18n/zh-CN/enterprise/models/page.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/i18n/en-US/enterprise/models/page.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelProviderPreview.test.mjs`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx`
- 删除：`apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/ModelSystemPanel.tsx`

## 验证

- `pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models typecheck`：
  `own=0 external=0`
- `pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models test`：
  63 passed（含新增 `modelProviderPreview.test.mjs` 6 项：白名单优先、分组/成员回退、目录回退与
  deny-list、未启用/无启用账号不投影、聚合/分上游策略、1,000 上限）
- 模型页面 UI 回归：`modelsPage.ui.test.tsx`、`modelGroupsPage.ui.test.tsx` 共 65 passed（新增供应商
  编辑弹窗加载 `/v1/models` 并保存白名单、缺少启用账号与草稿格式校验、下载策略分组/目录回退预览，
  并断言「模型体系」页签不再渲染）
- `node --test apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs`：2 passed
- `node --test tests/repository-contract.test.mjs`：41 passed
