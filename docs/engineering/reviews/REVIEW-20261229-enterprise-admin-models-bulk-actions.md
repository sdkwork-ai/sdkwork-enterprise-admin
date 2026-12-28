# /models 列表状态筛选与批量操作（2026-12-29）

## 背景

`/models` 下的默认供应商账号、上游供应商、模型目录、账号列表与模型体系列表缺少统一的
状态筛选、多选与批量操作能力。运营需要：

- 增加「状态」过滤条件（全部状态 / 已启用 / 已停用）；
- 支持「全部开启」「全部关闭」一键操作；
- 支持行多选与全选当前页，对选中项执行批量开启、批量关闭与批量删除。

## 实现

### 覆盖页面

- `DefaultVendorAccountsView`（默认供应商账号）
- `SuppliersPanel`（上游供应商，含模型体系页同源供应商状态）
- `ModelCatalogView`（模型目录）
- `AccountsWorkspace`（分组与账号：账号列表与左侧账号分组列表）
- `ModelSystemPanel`（模型体系）

### 状态过滤

- 每个列表的筛选栏增加 `状态` 分组（`全部状态 / 已启用 / 已停用`），与现有账号类型、模型配置、
  关键词等条件组合生效；默认供应商账号的纯函数筛选器 `filterDefaultVendorAccountRows` 新增可选
  `status` 字段（省略保持全部状态，兼容既有调用）。
- 过滤条件参与空态提示、重置按钮与页码收敛；筛选变更清理已选项并回到第一页。

### 多选与批量操作

- 表头复选框全选/取消当前页；每行复选框独立选择；`BulkActionBar` 展示已选数量并提供
  `批量开启`、`批量关闭`（列表支持删除时提供 `批量删除`）。
- 工具栏提供 `全部开启`、`全部关闭`，作用于当前筛选范围内的全部记录；全选账号/供应商/模型
  时读取有界的完整列表（分页大小 200，页数封顶）后再批量写入，避免只处理当前页。
- 批量写入通过 `runBulkStatusChange` / `runBulkOperations`（`src/services/bulkOperations.ts`）
  以最多 4 个并发调用既有生成的 CloudRouter SDK 单项更新/删除操作；仅对状态不同的记录发请求，
  防重入、批量期间禁用相关操作，完成后刷新列表并提示成功数/部分失败数。
- 批量删除经 `BulkDeleteConfirmDialog`（`alertdialog`）确认；账号批量删除沿用单条逻辑，先清空
  分组成员关系再删除，携带各自加载的版本号。

### 前后端契约说明

`@sdkwork/cloudrouter-backend-sdk` 与 `@sdkwork/models-backend-sdk` 当前未发布批量状态/删除
操作，列表接口也未暴露 `status` 查询参数。因此：

- 批量写操作是对既有生成 SDK 单项写操作的受控循环（仅在用户确认/点击后触发，不是列表读取
  时的逐行查询）；后续拥有模块发布 bulk 操作时应直接替换服务层调用。
- 供应商、账号、模型目录在启用状态过滤时读取有界分页集合后在本地过滤分页，确保不会只对当前
  服务端页做状态过滤；默认状态（全部状态）保持原有服务端分页与查询行为。
- 本次未修改后端代码、OpenAPI 或生成 SDK，未引入本地业务持久化或原始 HTTP 调用。

## 涉及文件

- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/DefaultVendorAccountsView.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/AdminModelsPage.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/AccountsWorkspace.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/ModelSystemPanel.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/BulkActions.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/services/bulkOperations.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/models.css`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/i18n/zh-CN/enterprise/models/page.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/i18n/en-US/enterprise/models/page.ts`

## 验证

- `pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models typecheck`：`own=0 external=0`
- `pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models test`：56 passed
- `node --test apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs`：2 passed（中英文键与占位符一致）
- 模型页面 UI 回归：`modelsPage.ui.test.tsx`、`modelGroupsPage.ui.test.tsx` 全部通过。
