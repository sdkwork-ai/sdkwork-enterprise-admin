# REVIEW-20261216 — /roles 权限设计与权限访问体验

- 日期：2026-12-16
- 范围：`/roles` 角色工作区的权限设计、权限台账与菜单访问页签，以及相关 i18n、样式和 UI 测试。
- 直接改动：
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/src/pages/RoleResourcesPanel.tsx`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/src/pages/RolePermissionsPanel.tsx`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/src/pages/RoleMenuAccessPanel.tsx`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/src/pages/RoleWorkspace.tsx`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/src/pages/RolesPage.tsx`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/src/pages/roleWorkspaceModel.ts`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/src/i18n/{en-US,zh-CN}/enterprise/admin-iam/roles/roles-page.ts`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/styles.css`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.test.mjs`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.ui.test.tsx`
  - `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesMenuPreview.ui.test.tsx`

## 1. 审查发现

| # | 位置 | 问题 | 影响 |
| --- | --- | --- | --- |
| P1 | `RolePermissionsPanel` | 菜单访问预览、角色菜单策略与权限表格被放在同一个纵向 flex 区域，预览和策略占满高度后，`ea-permission-columns` 被压到 0 高度 | 在 1440×1000、1024×850 下，权限台账和权限目录完全不可见；这是功能级缺陷 |
| P2 | `RolePermissionsPanel` + shell CSS | 权限表保留 4 列并设置 `min-width: 480px`，而 1440 下左右分栏各约 390px；操作按钮落到横向滚动区域之外 | 用户看不到“授权/撤销”主操作，必须横向拖动才能操作 |
| P3 | `RoleResourcesPanel` | 权限选择只存在于当前页；翻页即丢未保存选择；无本页全选、无资源内搜索、资源切换会静默丢弃草稿；保存确认只有数量没有明细 | 配置多页权限时容易误操作、丢失草稿，无法作为商业化 IAM 权限设计器交付 |
| P4 | 页面与工作区框架 | `/roles` 未渲染已有标题文案；角色工作区没有当前角色上下文；1024 下仍保持窄角色列和双栏资源区，页签被截断、资源表出现横向滚动 | 信息层级弱，窄桌面宽度下权限设计无法完成 |

复现证据（测试专用、非生产数据）：修复前在同一 harness 的 1440 和 1024 截图中只看到菜单预览与策略，权限表格高度为 0；修复后的截图保留在 `.tmp/visual-audit/screens/` 下的 `roles-perm-*.png`。

## 2. 交付内容

### 2.1 权限配置高度与信息架构

- 权限页签拆成两个平行子视图：`权限授予`（默认）与 `菜单与访问`。菜单访问预览与菜单策略移入独立的 `RoleMenuAccessPanel`，不再抢占权限表格高度。
- 新增角色工作区头部上下文：角色头像首字母、双语名称、编码、状态、系统/自定义类型和已有说明。
- `/roles` 增加页面标题区，使用既有 `eyebrow / title / description` 文案。
- 页签改为轻量分段控制；`权限设计` 明确命名资源型权限编辑器，`权限与菜单` 独立承载权限台账和菜单访问。

### 2.2 权限台账

- 权限表由 4 列压缩为 2 列：权限摘要在主列，资源和动作以紧凑标签附在权限编码下方，操作列固定可见。
- 保留服务端 `keyword` 搜索和分页；不引入客户端全量拉取。
- 菜单访问预览改为带可访问名称的进度条与分组卡片；菜单策略以卡片分组呈现，保留原 `select` 的可访问标签与读/写权限边界。

### 2.3 权限设计器

- 引入规范化草稿 Map：选择以“相对服务端已授权状态的变化”保存，支持跨页累积；再次切回已访问页面时保留草稿。
- 页头复选框支持本页全选，自动区分已选、未选、半选；受通配符治理保护或缺少对应写权限的行保持禁用。
- 当前资源的权限目录新增服务端关键字搜索；更换搜索词自动回到第 1 页，草稿不丢失。
- 切换资源前若存在未保存草稿，先弹出丢弃确认；取消后继续保留草稿，确认后才清空并加载新资源。
- 保存确认对话框展示将授予/将撤销的权限明细（最多 6 条，其余显示数量），不再只显示计数。
- 资源行用 `formatRoleResourceName` 展示可读名称，同时保留权限资源原编码；支持 `IAM Roles`、`MCP Servers` 等缩写。
- 权限行展示“将授予/将撤销”状态徽标，底部固定栏显示草稿脏状态与保存/重置操作。
- 另一个页签提交授权后，外部授权版本变化会刷新服务端状态并清空已过期的本地草稿，避免把过期选择写回 IAM。

### 2.4 响应式与可访问性

- `.ea-role-workspace` 启用命名容器查询：容器 ≤900px 时资源表解除自身强制宽度；≤760px 时资源/权限双栏改为堆叠，菜单访问双栏也改为堆叠。
- 角色工作区在 ≤1100px 切换为上下排布，避免 1024px 窄屏出现角色列、工作区、双栏内容和页签四重挤压。
- 页签与子页签支持方向键、Home、End；资源切换确认和保存确认沿用 `AccessibleDialog` 的焦点捕获、焦点恢复与背景 inert 行为。
- 所有新增文案同时补齐 zh-CN / en-US；中文文案只出现在 zh-CN catalog。

## 3. 验证证据

| 命令 / 手段 | 结果 |
| --- | --- |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam typecheck` | `own=0 external=2`，本次改动零类型错误 |
| `$env:SDKWORK_OEM_DOMAIN='sdkwork.com'; pnpm --dir apps/sdkwork-enterprise-admin-pc build` | PASS，构建输出到 `dist/cloud/prod/`，RolesPage chunk 已生成 |
| `node --test apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/tests/rolesWorkspace.test.mjs` | 13/13 通过；新增资源可读名称测试 |
| `pnpm --filter @sdkwork/enterprise-admin-pc-admin-iam exec vitest run tests/rolesWorkspace.ui.test.tsx tests/rolesMenuPreview.ui.test.tsx --maxWorkers=1` | 61/61 通过；新增跨页草稿/全选/明细复核、服务端权限搜索、资源切换保护、权限/菜单子视图测试 |
| Headless Edge + Vite 视觉验证（1440 浅色 zh-CN、1024 深色 en-US、760 浅色 zh-CN、390 浅色 zh-CN；权限设计默认/草稿/复核弹层、权限台账、菜单访问） | 全部 `bodyOverflow=false`、`exposed=0`、`clipped=0`、`tiny=0` |
| `node --test --test-name-pattern="every multi-column table|table family widths" apps/sdkwork-enterprise-admin-pc/tests/tableAdaptive.contract.test.mjs` | 本页相关的“多列表格声明族宽度”通过；另一个 `ea-org-member-table 1080px` 失败来自并发中的其他工作区改动，不属于本次 `/roles` 修改 |

已保留的回归保护：

- 权限设计必须保留跨页草稿、当前页全选、服务端搜索、资源切换确认和保存明细；
- 菜单访问必须是权限页签内的独立子视图，默认必须先显示权限授予；
- 标准角色、已停用角色、缺少写权限和未授权通配符仍按原有边界只读/禁用；
- 菜单访问和权限列表只使用既有 SDK 操作；矩阵无需新增操作。

## 4. 残余风险与说明

- 本次视觉证据来自测试专用 Vite harness 与 SDK 形状 fake service，不包含生产账号、真实 IAM 权限或登录状态；上线前仍需在有权限的预发环境进行一次真实角色编辑冒烟。
- 当前工作区同时存在大量与本任务无关的并发修改。完整 PC 合同测试里出现的 `ea-org-member-table 1080px` 与 `font-size: 10px` 失败位于其他文件/其他改动面，未在本次 `/roles` 修改中引入，不应混入本次交付。
- 完整 PC surface `typecheck` 当前仍被并发中的其他工作区改动阻断：`OrganizationPort` 新增 `listDepartmentTemplates` 但若干 shell 测试桩尚未补齐，`EnterpriseAdminIamApis` 新增 `roleTemplates` 但 runtime composition 尚未提供。`admin-iam` 包自身 typecheck 仍为 `own=0`，本次改动未新增这些集成缺口；上述错误来自职责之外的文件。
- `.tmp/visual-audit/` 截图与 harness 是忽略目录中的本地验证产物，不是生产代码或业务数据。
