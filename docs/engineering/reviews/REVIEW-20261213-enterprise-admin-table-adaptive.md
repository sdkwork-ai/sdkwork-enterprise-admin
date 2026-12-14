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

## 4. 高度自适应补充（2026-12-14）

第 1–3 节处理的是**宽度**自适应（横向不溢出、列宽下限）。2026-12-14 补齐**高度**自适应：所有表格/列表主导页面统一对齐组织/角色/分组工作区的固定高度模式，面板撑满内容区剩余高度并在内部滚动，不再按内容高度收缩、四周留黑。

### 4.1 统一机制（shell `styles.css`，`.ea-fill-page`）

- `.ea-app:has(.ea-fill-page) .ea-content` 在宽屏停止 Pane 滚动；页面高度 100%。
- `.ea-table-panel`（及席位页的 `.ea-seat-table-card`）纵向 flex 占满剩余高度：工具条/消息/状态固定，`.ea-table-scroll` 内部滚动（`overflow: auto`，表头 sticky），分页钉在面板底部；面板内单行状态表（加载/错误/空）撑满高度居中。
- 非表格面板（汇总面板、详情面板、席位池面板）在空间不足时自身收缩并内部滚动，不把分页推出 Pane。
- `hidden` 的 tabpanel 保持 `display: none`（`[hidden]` 守卫），堆叠/嵌套结构（`ea-agents-view`、模型 tabpanel、技能/插件/专家/应用的 `*-panel-body` 包裹层与预览卡网格、专家/插件的无面板 toppanel 包裹、席位 tabcard）逐链贯通高度。
- ≤960px：恢复 Pane 滚动，面板按内容高度排列，预览网格解除内部滚动。
- 机器契约：`sdkwork-enterprise-admin-pc-shell/tests/shellScrollLayout.test.mjs` 的 fill-page 与 groups 用例；第 2 节宽度契约（`tableAdaptive.contract.test.mjs`）保持全绿，两套规则不冲突（基础 `.ea-table-scroll` 仍为 `overflow-x: auto`，双轴滚动只在 fill 页内生效）。

### 4.2 逐页面 / 逐组件处理结果（高度）

| 包 | 页面 / 组件 | 处理 |
| --- | --- | --- |
| shell | `OrganizationMembersPage`、`RolesPage` 及角色各面板 | 已有 `.ea-org-page` 固定高度，本轮对齐基准，不变 |
| shell | `CollectionPage`（经 `ConsolePage` 路由的通用集合页） | 根加 `ea-fill-page` |
| admin-models | 模型目录 / 供应商视图 | 根条件加 `ea-fill-page`（嵌套 `ea-page-stack` 与 tabpanel 链贯通）；分组视图此前已用 `ea-models-groups-page` |
| admin-agents | `AgentsPage`（智能体/媒体工具/分类三视图）、`ConversationLogsPage`、`PlaybooksPage`（任务与运行记录分摊高度） | 根加 `ea-fill-page`；智能体视图包裹层 `.ea-agents-view` 与 `[hidden]` 守卫 |
| admin-agents | `AgentEditorPage` | 表单编辑页，保持 Pane 滚动；审计列表补 `max-height: 480px` 内部滚动；提示词/预览面板已有 sticky 最大高度 |
| admin-appstore | `AdminApplicationsPage`（预览/列表/精选/合集/分类/策略/统计）、`AdminClientDownloadsPage`（版本与市场分发分摊高度） | 根加 `ea-fill-page`；子面板 `ea-applications-panel-body` 与预览网格贯通 |
| admin-commerce | `CommercePage`（8 个页签表格 + 会员计划/优惠嵌套分节 + 订单详情面板） | 根加 `ea-fill-page`；嵌套分节 flex 收缩内部滚动，详情面板不足时自身滚动 |
| admin-connectors | `AdminConnectorsPage`（服务器/连接器/分类）、`ServerTable`/`ConnectorTable`/`CategoriesPanel` | 根加 `ea-fill-page`（表格组件为 fragment，滚动区直接成为面板 flex 子项） |
| admin-connectors | `ServerDetailDrawer`、`FeaturedShelvesDialog` | 抽屉/对话框限定高度内滚动（`ea-drawer-body`），已自适应 |
| admin-experts | `AdminExpertsPage`（预览、专家/团队嵌套页签、精选、分类、策略、统计） | 根加 `ea-fill-page`；无面板包裹节与 `ea-experts-panel-body`、预览网格贯通 |
| admin-iam | `AuditLogsPage`、`OpenPlatformPage`（三页签）、`OrdersPage`、`SubscriptionPage`（汇总面板收缩滚动 + 授权表撑满） | 根加 `ea-fill-page` |
| admin-iam | `SeatsPage`（池面板、席位概览、成员/策略页签、黑名单视图） | 根加 `ea-fill-page`；`ea-seat-tabcard` 与页签区贯通，三张 `ea-seat-table-card` 表撑满内部滚动 |
| admin-iam | `SeatMemberPicker`、`SeatConsumptionPanel` | 对话框/抽屉限定高度已有的内部滚动与指标面板，不变 |
| admin-knowledge | `KnowledgeBasesPage`、`MemoriesPage` | 根加 `ea-fill-page`（直接状态子项撑满、加载更多分页钉底） |
| admin-knowledge | `MemoryDetailPage` | 详情表单页，无表格，保持 Pane 滚动 |
| admin-observability | `AdminObservabilityPage` | 根加 `ea-fill-page`（指标区固定、请求表撑满） |
| admin-plugins | `AdminPluginsPage`（预览、插件嵌套页签、精选、分类、策略、统计） | 根加 `ea-fill-page`；无面板包裹节与 `ea-plugins-panel-body`、预览网格贯通 |
| admin-prompts | `AdminInstructionsPage` | 根加 `ea-fill-page`；版本表在抽屉内已有滚动 |
| admin-skills | `AdminSkillsPage`（列表、预览、精选、分类、策略、成员自定义） | 根加 `ea-fill-page`；`ea-skills-panel-body` 与预览网格贯通；能力/货架表在对话框内已有滚动 |
| admin-usage | `UsageDimensionWorkspace`（用量/组织用量/应用用量/分析详情共用）、`AdminUsageDetailsPage` | 工作区根加 `ea-fill-page` |
| admin-usage | `AdminAnalyticsPage` | 例外：指标 + 日序列 + 双排行榜的堆叠仪表盘，锁定高度会裁剪下方分节；其表格按第 2 节宽度规则在面板内横向滚动，Pane 滚动到达，保持不变 |
| admin-overview | `AdminOverviewPage` | 例外：多区块仪表盘（指标/排行/多张汇总表），同上；全部表格已按第 2 节宽度规则处理 |
| console-personalization | `AdminWorkspacePage` | 例外：首页网格 + 菜单可见性设置长页，面板行内已等高拉伸、网格窄屏堆叠，Pane 滚动到达；无数据表格 |
| shell | `FilesPage`/`DriveUploadPanel`、`ComponentsPage`、`DashboardPages`（不可用页与运行配置）、`OverviewPage`（不可用页）、`AppearancePage`、`SettingsPage`、`ConsolePage`、`UnavailablePage` | 无数据表格/列表（上传控件、配置卡片、设置表单、组件展示），无高度问题，不处理 |
| 全部包 | 抽屉/对话框内的表格与列表（账号池编辑、货架/能力管理、席位成员选择器、命令面板等） | 限定高度容器内滚动（`ea-drawer-body`/`ea-modal-body`、选择器列表 `max-height`），已自适应，不变 |

### 4.3 验证（2026-12-14）

```bash
node --test tests/shellScrollLayout.test.mjs        # shell 包：fill/groups 契约 8/8
node --test tests/tableAdaptive.contract.test.mjs   # PC 根：宽度契约 5/5（不回归）
pnpm exec vitest run <受影响页面 *.ui.test.tsx>      # 27 个文件 409 项全过
pnpm typecheck                                       # PC 面：通过
node --test tests/repository-contract.test.mjs      # 仓库契约 40/40
```

### 4.4 回归复查（2026-12-14 后续）

```bash
pnpm --dir apps/sdkwork-enterprise-admin-pc test   # node 套件 611/611；vitest 516/518
pnpm exec tsc -p tsconfig.json --noEmit            # PC 应用全量类型：仅 1 处错误（见下）
```

- 完整套件两项失败均与本次满高改动无关：`agentsCreateFlow` 分类页签在全量并行负载下数据未加载完即被同步查询命中，单独复跑通过（时序波动）；`expertsPage` 团队角色对话框的在途改动（`ExpertTeamRolesDialog` 新增必填 `service`、页面调用 `service.retrieveVisibilityPolicy`）与测试假对象/调用处未同步，同时是全量类型检查仅剩的 1 处错误（`AdminExpertsPage.tsx:914` 缺 `service` 属性）。两处均为工作区未提交在途改动引入，需由该功能完成后补齐接线与测试假对象；此前连接器抽屉的同类错误已在在途改动中修复。
