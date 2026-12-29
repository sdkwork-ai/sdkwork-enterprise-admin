# 全站批量启用/停用操作与多选行对齐（2026-12-29）

## 背景

`/models` 列表已具备行多选与 `BulkActionBar`，并把「全部开启 / 全部关闭」移入已选择行。随后检查了所有包含「全部启用 / 停用 / 开启 / 关闭」全局批量操作的页面：

- `/skills`：技能包列表、分类管理
- `/plugins`：插件列表、分类管理
- `/connectors`：服务器列表、分类管理
- `/agents`：智能体列表、分类管理

这些页面此前只有作用于登录范围全量的批量按钮，没有行多选，按钮散落在列表工具栏或页签操作区。

## 实现

### 共享多选操作栏

- `@sdkwork/enterprise-admin-pc-ui` 新增 `BulkSelectionBar`（`BulkSelectionBar.tsx` + `bulkSelectionBar.css`），并导出 `formatBulkSelectionLabel`。
- 一行内依次渲染：`已选择 N 项`、`全部启用`、`全部停用`、`批量启用`、`批量停用`，与 `/models` 的 `BulkActionBar` 视觉和顺序一致。
- 选中数为 0 时只禁用选中项批量操作；全局操作仅受 busy 状态禁用。

### 逐页面改动

以下列表与分类表全部补齐表头全选当前页、行复选框、`BulkSelectionBar`：

- **技能**：`AdminSkillsPage.tsx` 的技能列表与 `SkillsCategoriesPanel` 分类表。技能包批量状态走既有 `updatePackageStatus(id, status)`；分类批量状态走 `updateCategory(id, { status: 0 | 1 })`。
- **插件**：`AdminPluginsPage.tsx` 的插件列表与 `CategoriesPanel` 分类表。插件批量状态走 `updatePlugin(pluginKey, { lifecycleStatus })`；分类批量状态走 `updateCategory(categoryCode, { lifecycleStatus })`。
- **MCP 连接器**：`AdminConnectorsPage.tsx` 的服务器列表（`ServerTable` 增加选择列）与 `CategoriesPanel` 分类表。服务器批量状态走 `updateServer(serverKey, { lifecycleStatus })`；分类批量状态走 `updateCategory(categoryCode, { lifecycleStatus })`。
- **智能体**：`AgentsPage.tsx` 的智能体列表与 `CategoriesPanel` 分类表；全局按钮从页签操作区移除并移入对应多选栏。智能体批量状态走 `setStatus(agentId, status, version)`；分类批量状态通过 `updateCategory(code, command)` 全量回写行字段。

公共行为：

- 选中的批量操作逐项调用既有生成 SDK 单条写操作，成功后清空选择并刷新列表；部分失败提示成功/失败数。
- 筛选、分页或列表 reload 时清空选择；旧的全量批量操作仍打开既有确认弹窗，或直接调用既有范围级 bulk 操作。
- 补齐 `selectAllRows`、`selectRow`、`bulkSelectedCount`、`bulkEnableSelected`、`bulkDisableSelected`、`bulkSelectedResult`、`bulkPartialFailure` 中英文 i18n 键。

## 涉及文件

- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-ui/src/BulkSelectionBar.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-ui/src/bulkSelectionBar.css`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-ui/src/index.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-skills/src/pages/AdminSkillsPage.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-plugins/src/pages/AdminPluginsPage.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-connectors/src/pages/AdminConnectorsPage.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-connectors/src/components/CategoriesPanel.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-connectors/src/components/ServerTable.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-agents/src/pages/AgentsPage.tsx`
- 各包 `src/i18n` 中英文及 keys 文件
- 各包 UI 测试文件

## 验证

- `check-i18n-standard.mjs --root .`：通过（1143 files）。
- `node --test tests/repository-contract.test.mjs`：41 passed。
- `typecheck`：ui、admin-skills、admin-connectors、admin-agents 通过（own=0 external=0）；admin-plugins 仅剩既有 `plugin-backend-sdk` 类型快照不匹配错误（service 文件，非本次修改）。
- UI 回归：`skillsPage.ui.test.tsx`、`pluginsPage.ui.test.tsx`、`connectorsPage.ui.test.tsx`、`agentsCreateFlow.ui.test.tsx`、`agentsMediaToolsAndAudit.ui.test.tsx` 共 180 passed；新增用例验证全部批量按钮位于 `.ea-bulk-selection-bar` 而非工具栏，并验证勾选后批量停用调用对应服务操作。
