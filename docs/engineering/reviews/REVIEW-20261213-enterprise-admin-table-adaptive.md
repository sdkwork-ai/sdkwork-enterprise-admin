# Enterprise Admin 表格列表自适应评审（2026-12-13）

- Scope: `apps/sdkwork-enterprise-admin-pc`（PC 控制台）所有页面与组件中的 `.ea-table` 表格列表。
- Authority: `../sdkwork-specs/APP_PC_REACT_UI_SPEC.md` §5（PC 交互与设计：文本必须在响应式 PC/平板宽度内不重叠）、`../sdkwork-specs/FRONTEND_CODE_SPEC.md`。
- 机器契约: `apps/sdkwork-enterprise-admin-pc/tests/tableAdaptive.contract.test.mjs`。

## 1. 统一的自适应模型

表格自适应只有一条规则链，全部页面与组件共用：

1. **滚动容器归属面板**：每个 `<table class="ea-table ...">` 都直接渲染在 `<div class="ea-table-scroll">` 内。滚动容器 `min-width: 0; max-width: 100%; overflow-x: auto`，因此宽表在面板内部滚动，不会把整页撑出横向溢出（`.ea-content` 保持 `overflow-x: hidden`）。
2. **列宽下限（family width）**：每张多列表格声明一个表格族类，并在所属 CSS 中给出列可读下限。低于该宽度时滚动容器滚动，而不是把列挤成不可读。统一密度刻度：

   | 列数 | 3 | 4 | 5 | 6 | 7 | 8 | 9+ |
   | --- | --- | --- | --- | --- | --- | --- | --- |
   | 下限 | 520px | 620px | 700px | 780px | 860px | 940px | 1040px |

3. **断点密度**：shell `styles.css` 的表格基线在 1180 / 920 / 720 / 520px 逐级收紧内边距与字号；≤720px 时取消列宽下限（`min-width: 0`），让天然窄的表贴合面板，真正宽的表继续在容器内滚动。
4. **单元格级换行**：需要换行的文本列使用 `.ea-cell-wrap` / `.ea-cell-truncate` / `.ea-cell-clamp`，不再给整张表设置 `white-space: normal` 而让列宽失控。
5. **例外（有理由）**：分栏工作区内的权限/资源表按栏宽声明（430/480/720px），因为栏本身已窄于任何刻度；图表无障碍数据表（`.ea-sr-only`）不是滚动区域。

## 2. 逐页面 / 逐组件处理结果

| 包 | 页面 / 组件 | 表格族 | 列数 | 下限 |
| --- | --- | --- | --- | --- |
| shell | `CollectionPage` | `ea-collection-table` | 6+ | 860 |
| shell | `OrganizationMembersPage` | `ea-org-member-table` | 6 | 860 |
| shell | `RoleMembersPanel`（分栏） | `ea-role-member-table` | 7 | 720 |
| shell | `RolePermissionsPanel`（分栏） | `ea-permission-table` | 4 | 480 |
| shell | `RoleResourcesPanel`（分栏） | `ea-resource-table` / `ea-resource-permission-table` | 3 / 4 | 430 / 480 |
| shell | `SeatMemberTable` | `ea-seat-table` | 6 | 940 |
| shell | `SeatPolicyPanel` | `ea-seat-policy-table` | 6 | 620 |
| shell | `SeatBlacklistPanel` | `ea-seat-blacklist-table` | 5 | 520 |
| admin-overview | `AdminOverviewPage` 资源总览 | `ea-overview-assets-table` | 3 | 520 |
| admin-overview | `AdminOverviewPage` 财务币种 | `ea-overview-finance-table` | 6 | 780 |
| admin-overview | `AdminOverviewPage` 最近审计 | `ea-overview-audit-table` | 4 | 620 |
| admin-overview | `AdminOverviewPage` 其余键值表（用量/请求/智能体状态/权益/订单/发布者） | 两列键值表，随面板宽度自适应，无需下限 |
| admin-overview | `OverviewTrendChart` | `.ea-sr-only` 无障碍数据表，不进入滚动容器 |
| admin-agents | `AgentsPage` 智能体列表 | `ea-agents-table` | 8 | 940 |
| admin-agents | `AgentsPage` 媒体工具 | `ea-agents-media-tools-table` | 7 | 860 |
| admin-agents | `AgentsPage` 分类 | `ea-agents-categories-table` | 7 | 860 |
| admin-agents | `ConversationLogsPage` | `ea-conversation-logs-table` | 7 | 940 |
| admin-agents | `PlaybooksPage` 任务 / 运行记录 | `ea-playbooks-tasks-table` / `ea-playbooks-runs-table` | 6 / 5 | 780 / 700 |
| admin-appstore | `AdminApplicationsPage` 应用 / 精选位 / 合集 / 分类 / 指标 / 产物 | `ea-applications-*-table` | 9 / 5 / 6 / 7 / 7 / 6 | 1040 / 700 / 780 / 860 / 860 / 780 |
| admin-appstore | `AdminClientDownloadsPage` 版本 / 产物 / 市场分发 | `ea-client-downloads-*-table` | 7 / 9 / 8 | 860 / 1040 / 940 |
| admin-commerce | `CommercePage` 订单 / 支付尝试 / 退款 / 退款申请 / 团队订阅 / 会员计划 / 活动 / 优惠 | `ea-commerce-*-table` | 8 / 9 / 9 / 9 / 8 / 5 / 8 / 7 | 940 / 1040 / 1040 / 1040 / 940 / 700 / 940 / 860 |
| admin-connectors | `ServerTable` / `ConnectorTable` / `CategoriesPanel` / `FeaturedShelvesDialog` | `ea-connectors-servers-table` / `-catalog-` / `-categories-` / `-featured-shelves-` | 6 / 5 / 7 / 4 | 780 / 700 / 860 / 620 |
| admin-connectors | `ServerDetailDrawer` 工具 / 资源 / 提示词 / 调用历史 | `ea-connectors-tool/resource/prompt/invocation-table` | 7 / 6 / 5 / 4 | 860 / 780 / 700 / 620 |
| admin-experts | `AdminExpertsPage` 专家 / 团队 / 货架 / 分类 / 用量 / 部门分布 | `ea-experts-*-table` | 7 / 4 / 4 / 7 / 5 / 3 | 860 / 620 / 620 / 860 / 700 / 520 |
| admin-iam | `AuditLogsPage` | `ea-audit-logs-table` | 7 | 860 |
| admin-iam | `OpenPlatformPage` 客户端 / 密钥 / 安装 | `ea-iam-clients-table` / `-keys-` / `-installations-` | 7 / 5 / 8 | 860 / 700 / 940 |
| admin-iam | `OrdersPage` / `SubscriptionPage` | `ea-orders-table` / `ea-subscription-table` | 7 / 7 | 860 / 860 |
| admin-knowledge | `KnowledgeBasesPage` / `MemoriesPage` | `ea-knowledge-bases-table` / `ea-memories-table` | 5 / 7 | 700 / 860 |
| admin-models | `AdminModelsPage` 模型 / 供应商 / 账号池 | `ea-models-table` / `-suppliers-` / `-pool-` | 6 / 7 / 4 | 780 / 860 / 620 |
| admin-observability | `AdminObservabilityPage` 请求日志 | `ea-observability-requests-table` | 8 | 940 |
| admin-plugins | `AdminPluginsPage` 插件 / 货架 / 分类 / 使用 | `ea-plugins-table` / `-shelves-` / `-categories-` / `-usage-` | 6 / 4 / 7 / 5 | 780 / 620 / 860 / 700 |
| admin-prompts | `AdminInstructionsPage` 指令 / 版本 | `ea-instructions-table` / `ea-instruction-versions-table` | 5 / 5 | 700 / 700 |
| admin-skills | `AdminSkillsPage` 技能 / 精选 / 分类 / 能力 / 货架 | `ea-skills-table` / `-featured-` / `-categories-` / `-capabilities-` / `-shelves-` | 6 / 7 / 9 / 4 / 4 | 780 / 860 / 1040 / 620 / 620 |
| admin-usage | `AdminAnalyticsPage` 日序列 / 分组 / `UsageDimensionWorkspace` / `AdminUsageDetailsPage` | `ea-usage-series-table` / `-dimension-` / `-details-` | 3 / 4 / 8 | 520 / 620 / 940 |

总计 84 处 `<table>`：84 处位于滚动容器内（含 `CommercePage` 由表格组件自身持有的 8 个滚动容器）；76 处声明了表格族宽度；7 处为两列键值表，随面板自适应而不设下限；1 处为图表无障碍数据表（`.ea-sr-only`，不是滚动区域）。

## 3. 验证

```bash
pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck   # own=0
pnpm --dir apps/sdkwork-enterprise-admin-pc test        # tableAdaptive.contract + 现有页面测试
pnpm --dir apps/sdkwork-enterprise-admin-pc build       # 构建产物
pnpm check                                              # typecheck + standards gates
```

契约测试逐条守护第 1 节的五条规则：滚动容器归属、多列表格的族宽度、shell 滚动容器与断点基线、密度刻度、分栏例外。

### 实测（headless Chromium，真实 CSS + 真实表格标记）

以 9 列表（应用商店）、7 列表（审计日志）、分栏资源表（430px 下限）、两列键值表、9 列分类表同时渲染，逐宽度测量 `documentElement` 与 `.ea-content` 的横向溢出，以及每个滚动容器的 `scrollWidth`/`clientWidth`：

| 视口 | 页面横向溢出 | 内容区横向溢出 | 宽表行为 | 窄表行为 |
| --- | --- | --- | --- | --- |
| 1440 | 0 | 0 | 全部贴合面板宽度，无滚动 | 贴合 |
| 1024 | 0 | 0 | 在面板内出现横向滚动条 | 贴合 |
| 760 | 0 | 0 | 在面板内滚动；工具条换行 | 分栏表按 430px 下限滚动 |
| 720 / 640 / 512 | 0 | 0 | 列宽下限解除后按内容宽度滚动 | 2–4 列表贴合面板（412–598px），不再强制滚动 |

结论：任何宽度下页面与内容区都没有横向溢出；宽表只在自身面板内滚动，窄表在 ≤720px 回到内容宽度贴合面板，文本无重叠（截图见 `.tmp/table-preview/shot-*.png`，仅本地验证产物，不入库）。
