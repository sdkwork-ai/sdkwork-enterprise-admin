# 默认供应商账号表格折叠、显示优化与筛选能力（2026-12-28）

## 背景

`/models` 页面「默认供应商账号」存在两类问题：

1. `1.0 倍率分组` 列把全部官方分组以不换行 chip 平铺，长列表（如 ByteDance 六个分组）
   把表格撑得超出可视区域，页面出现横向滚动；同时 `支持模型` 列的成员块纵向堆叠，
   行高被拉高，行内内容没有截断或提示。
2. 页面缺少查询条件，无法按供应商/账号关键词、账号类型、分组或账号支持模态快速定位。

## 前端改造

### 表格布局与折叠

- 表格使用固定列宽布局（`table-layout: fixed`，7 列宽 `8% / 10% / 17% / 11% / 16% / 7% / 31%`，
  容器内最小宽度 1180px，窄屏仍由 `.ea-table-scroll` 在面板内部滚动，不撑开页面）。
- 操作列按钮间距 8px、内边距 `5px 11px`（「更多」按钮 32px 方形），不再挤在一起；
  筛选栏两组成段式单选补充可见标题（账号类型 / 模型配置）并加大间距；分页控制组间距 12px、页码间距 4px。
- 增加「状态」列（位于支持模型与操作之间），按 `account.status` 展示启用 / 停用状态徽标，
  与行内开启/关闭操作保持同步。
- 所有单元格允许换行 / 断词；`接口地址` 使用 `overflow-wrap: anywhere` 并带 `title` 提示。
- `1.0 倍率分组` 默认只展示前 2 个分组 chip，超出时显示「展开查看更多 +N」按钮；
  点击后在原列内换行展示全部 chip，并可「收起」；按钮带 `aria-expanded`，chip 带完整
  `title` 且单行省略，不再把列撑宽。
- `支持模型` 的每个成员压缩为单行软底标签（分组名 + 模型/继承说明），超长时省略并保留
  完整 `title`，避免行高被多条成员记录拉得过高。
- 行操作按钮收紧尺寸并保持单行不换行（操作列占比 31%；表格最小宽度 1180px，
  窄屏由 `.ea-table-scroll` 在面板内部滚动），表头操作列右对齐；全部颜色使用既有
  `--ea-*` 变量，兼容明暗主题。
- **弹窗/分区垂直节奏**：`默认供应商账号` 相关弹窗（凭证管理、关联资源、编辑、创建、
  成本、模型详情/编辑、账号池、供应商、账号与分组编辑）的滚动体统一使用
  `display: flex; flex-direction: column; gap: 16px`，并清空直接子元素的自带上下外边距，
  使按钮、提示、错误消息、空态与表单之间保持一致的 16px 间距；修复「+ 添加凭证」按钮
  紧贴下方虚线空态/列表的问题。凭证操作按钮间距 8px、内边距 `5px 11px`；
  账号池支持的模型字段改用独立类 `.ea-pool-account-models-field`，不再把纵向表单字段
  放进一行式工具栏内（同步修复 `spacingLayout.contract.test.mjs` 既有违规）。
- 操作列可见按钮为 `关闭/开启`（按当前账号状态切换）、`编辑`、`积分充值`、`购买订阅`
  （后两项仅中转站账号）；`更多操作` 下拉菜单收纳 `验证连接`、`凭证管理`、`关联资源`、
  `修改成本倍率`、`优惠券兑换`（中转站）与 `删除`。按钮使用紧凑单行布局，操作列内不再
  折行；菜单通过 body portal + 固定定位渲染，避免被表格滚动容器裁切。
- 新增账号状态切换（`upstreamAccounts.update` 仅提交 `{ status }`，每行同步防重入锁，
  刷新列表并提示开启/关闭成功）、删除确认弹窗（`upstreamAccounts.delete`，带
  `If-Match` 版本与防重复提交保护）以及对应中英文文案。
- 操作栏对齐后端已发布能力：
  - `验证连接`：`upstreamAccounts.verify`，通过 Toast 展示 HTTP 状态、延迟与后端消息；
  - `凭证管理`：`upstreamAccounts.credentials.list/create/delete/reactivate`，支持列表、
    添加凭证（名称/密钥/优先级/过期时间）、确认停用、确认重新启用（服务端复用原密钥）；
  - `关联资源`：`upstreamAccounts.resources.list/update` + `upstreamResourceCatalog.retrieve`，
    支持按资源组/资源勾选授权，保留既有 deny 规则，保存携带账号 `If-Match` 版本；
  - `修改成本倍率`：`upstreamAccounts.update` 仅提交 `contractCostMultiplier`；弹窗、账号表与
    账号编辑表单统一通过 `costMultiplierFormat` 将成本倍率四舍五入保留 4 位小数展示
    （`1.000000000000` 显示为 `1.0000`），提交前四舍五入到 4 位并去除多余末尾零；
  - 所有新增写操作均有提交中禁用与防重复点击保护，并刷新对应数据。
- 服务端口新增 `verifyAccount`、`listAccountCredentials`、`createAccountCredential`、
  `deleteAccountCredential`、`reactivateAccountCredential`、`listAccountResources`、
  `replaceAccountResources`、`getResourceCatalog`，全部对接现有生成的 CloudRouter SDK
  操作（`upstreamAccounts.verify`、`credentials.*`、`resources.*`、
  `upstreamResourceCatalog.retrieve`），带响应形状校验、创建/重激活幂等键与资源更新的
  账号 `If-Match` 版本；组合根注入 `accountResources`。

### 筛选能力

筛选状态在 `DefaultVendorAccountsView` 内管理，筛选逻辑抽成可导出的纯函数
`filterDefaultVendorAccountRows`（`DefaultVendorAccountsView.tsx`）：

- **关键词输入框**：不区分大小写匹配供应商标签/编码、账号名称/编码、接口地址
  （账号级 `defaultBaseUrl` 为空时回退供应商默认地址），带清除按钮。
- **账号类型 radio**：`全部 / 官方 / 中转站`，映射到默认账号行的 `official` / `relay` kind。
- **模型配置 radio**：`全部 / 已配置 / 未配置`，按账号成员关系中是否存在显式
  `supportedModels` 声明（非空即已配置，全部为空则未配置/继承分组）筛选。
- **分组下拉**：选项来自当前默认账号行引用的分组并按名称排序，选择后只保留该分组成员；
  刷新后若已选分组不存在会自动清空选择。
- **模态多选**：固定枚举 `text / audio / image / video / music`，本地化标签；账号模态由
  其所属分组的 `modalities` 并集推导，历史空声明按 `groupType` 兜底映射。多选采用
  **AND 语义**（账号需支持全部所选模态），并在控件 `title` 中给出提示。
- **重置与空态**：筛选栏提供「重置筛选」；筛选后无结果展示专门的空态与重置按钮，
  与真正的「暂无默认供应商账号」空态区分。
- **分页**：在筛选后的默认账号派生集合上提供完整分页工具栏：默认每页 20 条，可切换
  10 / 20 / 50 / 100；包含总数摘要、上一页/下一页、页码（含省略号）、当前页/总页数提示、
  页码跳转输入；筛选条件变更、页大小变更自动回到第 1 页，数据刷新/删除后自动收敛页码。

### 上游供应商选择器与供应商列表对齐

- **根本原因**：`defaultVendorCreateCandidates` 原先会过滤掉「已有 `{vendor}-default` 默认账号」的
  官方厂商。初始化默认供应商（`initializeDefaultAccounts` / 一键初始化）时，后端会为每个活跃官方
  上游供应商同时创建默认账号；之后打开「新建官方直连 → 选择上游供应商」时，`candidates` 全部被
  过滤为空，弹窗便错误地显示「暂无可选上游供应商」，看起来像初始化过的官方供应商查不到数据。
- **对齐修复**：`defaultVendorCreateCandidates` 改为与「上游供应商」列表对齐，返回所有活跃且带
  `defaultVendorCode` 的官方供应商，并附带 `existingRow` 标记其默认账号是否已存在。选择器会展示
  所有已初始化的官方供应商，已有默认账号的条目显示「已有默认账号 / Default account exists」徽标；
  选中这类条目会关闭新建弹窗并直接打开对应默认账号的编辑弹窗，未配置的条目仍按原流程创建默认账号。
  新建弹窗的自动默认选中只从未配置的官方供应商中取；当全部已配置时展示准确提示，引导选择已有供应商
  进入编辑或新增官方上游供应商。

## 性能与高并发回归

- **消除成员关系 N+1/扇出请求**：`sdkwork-cloudrouter` 的账号读模型已经批量加载成员关系并随
  `upstreamAccounts.list/retrieve/create/update` 返回 `memberships`（含 `priority`、
  `routingWeight`、`enabled`、`supportedModels`）。前端服务层此前只解析 `groupIds`，随后对
  每个分组调用 `upstreamAccountGroups.members.list`（默认供应商账号页可达数十个并发请求）。
  现在服务层解析 `EnterpriseAdminAccountMembership[]`，默认供应商表格、编辑弹窗与
  `分组与账号` 账号编辑弹窗直接消费内嵌成员关系，正常路径下成员关系请求数为 0。
- **兼容旧响应**：仅当账号缺少内嵌成员关系时才回退 `listMembers`，回退路径使用
  `mapWithConcurrency` 限制最多 6 个并发（与浏览器同源连接上限一致），并透传
  `AbortSignal`；页面刷新、切换行、关闭弹窗会取消在途请求，避免竞态与陈旧响应覆盖。
- **减少列表拉取量**：默认账号列表请求携带 `keyword: 'default'`（后端按账号编码/名称/
  供应商编码安全搜索），分页大小提升至后端允许的 200；分组与供应商列表也提升至 200，
  减少大租户下的分页往返。
- **渲染与副作用稳定**：账号/分组查找改为 `Map` O(1) 查找；`AdminModelsPage` 的 toast
  回调使用 `useCallback` 稳定引用，避免父组件重渲染导致成员关系副作用重复执行。
- **后端核对结论**：`list_accounts`/`get_account` 已通过
  `account_group_member::list_for_accounts` 在单页一次批量查询加载成员关系，成员关系表
  具备 `uk/idx` 及活跃成员部分索引；`AccountResponse` 已序列化 `memberships` 并有
  `account_response_includes_memberships_for_list_assembly` 后端单测覆盖。本次无需修改
  后端契约或生成 SDK。

## 前后端契约设计说明

该页面的数据来自现有生成 SDK 的只读快照，后端契约不需要新增接口或字段：

- `upstreamAccounts.list` 已返回账号编码/名称、供应商编码、`defaultBaseUrl` 与 `groupIds`，
  并内嵌 `memberships`、`verify`、`credentials.*`、`resources.*` 能力；
- `upstreamSuppliers.list` 已返回 `supplierType`、`defaultVendorCode`、`defaultBaseUrl` 等；
- `upstreamAccountGroups.list` 已返回分组名称、`saleMultiplier`、`modalities` 与 `groupType`。

默认供应商账号本身是从上述三份完整数据聚合出的派生行（按 `*-default` 账号筛选并关联
供应商/分组），分组下拉和模态过滤又依赖全体分组的聚合信息，因此筛选在前端对完整加载
后的快照执行，保证与表格展示的派生规则完全一致，也无需新增后端过滤参数或重新生成 SDK。
本次未改动后端代码、OpenAPI、生成 SDK 或本地业务持久化；筛选函数为纯函数，便于后续
若数据规模增大时平移到拥有模块的服务端查询契约。

## 涉及文件

- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/DefaultVendorAccountsView.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/AccountsWorkspace.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/AdminModelsPage.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/pages/models.css`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/services/enterpriseAdminModelGroupsService.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/services/requestConcurrency.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/index.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/i18n/zh-CN/enterprise/models/page.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/i18n/en-US/enterprise/models/page.ts`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/enterpriseAdminModelGroupsService.test.mjs`
- `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/tests/requestConcurrency.test.mjs`
- 页面矩阵与完整性台账同步更新。

## 验证记录

```bash
# 类型检查
pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models typecheck
# own=0 external=0

# 模型管理包服务测试
pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models test
# 54 passed（含内嵌成员关系解析、验证/凭证/资源契约、成本倍率 4 位小数格式化）

# 模型页面 UI 回归（含折叠/筛选/操作栏/凭证/资源/验证/成本倍率/并发）
pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run \
  packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelsPage.ui.test.tsx \
  packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx
# 2 files, 56 passed（modelGroupsPage 38 项；含上游供应商选择器已配置徽标与进入编辑回归）

# 中英文 i18n 键与占位符一致性
node --test apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs
# 2 passed

# 布局契约检查
node --test apps/sdkwork-enterprise-admin-pc/tests/spacingLayout.contract.test.mjs
# 11 passed（账号池编辑弹窗的模型字段已改为独立类，既有 .ea-form-field 违规同步修复）

# 仓库契约与页面矩阵检查
node --test tests/repository-contract.test.mjs
# 40 passed / 1 failed：既有环境缺少 yaml 模块（deployment manifest 校验），
# 与本次 UI/筛选改动无关
```

应用级 `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` 在本轮观测到既有
`admin-app-center` / `admin-plugins` SDK 类型错误与本次无关；`admin-models` 包
`typecheck-strict` 为 `own=0 external=0`，模型页面 UI 测试全部通过。

新增回归用例覆盖：

- 4 个分组折叠为前 2 个 → 点击展开显示全部 + `+2` 计数 → 再次收起；
- 分组模态声明与 `groupType` 兜底推导、模态多选 AND 语义；
- 关键词（接口地址）、账号类型 radio、分组下拉、模态多选、
  筛选空态与重置后控件/列表恢复；
- zh-CN 完整筛选标签与「展开查看更多 / 收起」文案；
- 账号内嵌成员关系直接渲染与编辑保存且不触发 `members.list`；默认账号查询携带
  `keyword: 'default'` 与 `pageSize: 200`；
- 操作列：中转站行直接展示开启/关闭、编辑、积分充值、购买订阅，官方行同样展示
  开启/关闭与编辑；`更多操作` 菜单包含验证连接、凭证管理、关联资源、修改成本倍率、
  优惠券兑换（中转站）与删除；状态切换提交 `{ status }`；删除经过确认弹窗并提交
  `If-Match` 版本；凭证添加/停用/重新启用、资源授权保存（保留 deny 规则）、连接验证
  与成本倍率保存均校验后调用对应生成 SDK 操作并提示成功；zh-CN 操作文案校验；
- 并发工具保序、并发上限、失败停止调度、中止后抛出取消原因。
