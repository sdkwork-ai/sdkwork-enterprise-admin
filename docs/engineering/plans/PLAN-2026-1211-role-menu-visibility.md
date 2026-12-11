# 角色权限与前端菜单显示设计方案（已确认并实施）

- 日期：2026-12-11
- 状态：**已确认，阶段 0/1/2/3 已实施并验收**
- 范围：PC 企业管理控制台的角色权限、页面访问与菜单显示模型
- 关联：上一轮改动——侧栏全量显示、无权项锁定、点击右侧提示无权限（`EnterpriseAdminApp` / `EnterpriseAdminShell`）

## 1. 背景与目标

上一轮已确立体验原则：**无权限时左侧菜单仍完整可见，无权项呈锁定态，点击后在右侧提示无权限**。

本轮目标：在此基础上完善"角色 → 权限 → 前端菜单"的设计，使**不同角色可以呈现不同的菜单**，且这套差异可设计、可配置、可验证，而不是依赖零散的前端硬编码过滤。

非目标：不改变后端（IAM）鉴权语义；不新增本地后端、本地持久化或 mock 数据；不改变会话的服务端解析方式（tenant/organization/scope 由服务端从凭据解析）。

## 2. 现状盘点（证据）

| 环节 | 现状 | 证据位置 |
| --- | --- | --- |
| 会话权限来源 | IAM 会话上下文的 `permissionScope`（扁平权限码数组）→ 前端投影 `{ revision, permissionScopes }`；revision 含权限码集合，权限变化即触发重渲染 | `apps/sdkwork-enterprise-admin-pc/src/auth/EnterpriseAdminAuthRoot.tsx:286-291` |
| 页面所需权限 | 前端核心硬编码字典 `pageAuthorization`：46 个页面逐页声明 `requiredPermission` / `anyOfPermissions` / `allOfPermissions` | `pc-core/src/authorization.ts:14-61` |
| 授权判定 | `isConsolePageAuthorized(projection, pageId)`：精确匹配或 `*` / `.*` / `*.action` 通配；无投影时 fail-closed | `pc-core/src/authorization.ts:63-102` |
| 菜单过滤 | `filterAuthorizedConsoleNavigation` 仍在核心导出并有单测，但侧栏已不再使用（上一轮改为全量 + 锁定）；命令面板与侧栏共用同一全量导航 | `pc-core/src/authorization.ts:104-113`；`EnterpriseAdminShell.tsx` |
| 菜单权威 | `consoleNavigation`：16 个分组、46 个页面；单一控制台模块（home，落地页 overview） | `pc-core/src/navigation.ts` |
| 路由与无权呈现 | 路由停留在当前页面；无权渲染"无权限访问"提示且不实例化页面组件；授权页才记录最近访问 | `EnterpriseAdminApp.tsx`（上一轮改动） |
| 角色管理页 | 已接真实 IAM SDK：角色 CRUD、绑定（allow/deny、tenant/org/department scope、dataScope）、成员、权限授予/撤销（`iam.roles.permissions.create/delete`）、权限目录与资源分组列表；页面操作由 `resolveRoleActionPermissions(permissionScopes)` 门控，含通配符授予保护提示 | `pc-admin-iam/src/pages/RolesPage.tsx`、`RolePermissionsPanel.tsx`、`services/enterpriseAdminIamService.ts` |
| 角色字段 | `IamRole` 含 `code/name/status/roleClass/standard/labels/descriptions`——`standard` 可标记系统标准角色 | `enterpriseAdminIamService.ts:28-37` |
| 个人工作区 | 收藏/最近候选按授权页面过滤，与菜单是两套逻辑 | `pc-admin-iam/.../AdminWorkspacePage.tsx`、`EnterpriseAdminApp.tsx` `availablePages` |

现状本质：**菜单可见性 = 页面权限码 × 会话权限码的函数**。管理员在角色页勾选权限时，看不到对菜单的影响；前端无法表达"该角色看得见菜单但进不去（锁定）"之外的差异，更无法表达"菜单隐藏"或"按角色定制默认落地页"。

## 3. 问题与差距

1. **无独立可见性策略**：菜单呈现完全由权限推导，管理员无法配置"锁定显示"还是"隐藏"，也无法按分组定制。
2. **权限码字典漂移风险**：页面所需权限码是前端硬编码，与 IAM 权限目录（`permissions.list` 可拉取）没有对齐校验；IAM 侧权限码改名/新增下线不会被发现。只有页面完整性测试（46 页锁），没有权限码存在性测试。
3. **角色页缺菜单影响预览**：授予/撤销权限后无反馈说明影响哪些菜单项，管理员易配错。
4. **会话信息粒度不足**：前端只拿到扁平权限码，拿不到用户所属角色列表——若要"按角色"的菜单策略（如组织管理员为某角色定制菜单），后端需下发角色或策略摘要。
5. **三处呈现逻辑不统一**：侧栏、命令面板、个人工作区各自判断授权，新增三态后需收敛为单一解析入口。

## 4. 设计原则

1. **后端鉴权权威不变**：菜单三态只是呈现层；页面访问仍由页面权限码判定，数据请求仍由各模块服务端鉴权。任何菜单策略不得绕过或放宽页面权限。
2. **单一解析入口**：所有菜单面（侧栏、命令面板、工作区、模块切换）共用核心的访问解析函数，禁止各处再写过滤逻辑。
3. **fail-closed**：无会话/无权限码/策略缺失时，默认锁定可见（沿用上一轮行为），绝不默认放行。
4. **策略可演进**：一期纯前端推导可上线；策略存储归属可后续升级到组织设置或 IAM 角色策略，解析接口保持稳定。
5. **权限码字典可校验**：页面→权限码映射必须能与 IAM 权限目录对账（测试或审计脚本）。

## 5. 方案选项

### 方案 A：纯前端推导增强（零后端改动）

引入三态解析（allowed / locked / hidden），hidden 的判定来自前端内置规则（如某些页面恒隐藏于特定权限组合之下、或按分组默认）。角色差异完全通过 IAM 权限码间接实现。

- 优点：最快落地，零跨仓；与现有会话投影无缝。
- 缺点：管理员无法在 UI 配置可见性；"按角色定制菜单"实质受限于权限码粒度；规则改动需发版。

### 方案 B：菜单策略入 IAM（后端权威）

IAM 新增角色菜单策略资源（role × page/group → visibility），会话下发有效策略摘要，前端纯渲染。

- 优点：真正的"不同角色不同菜单"可配置；平台多租户可统一运营。
- 缺点：跨仓重：`sdkwork-iam` API 设计 + 实现 + 测试 + SDK 重新生成 + 前端集成；周期最长；需新增会话下发字段。

### 方案 C：分期混合（推荐）

- 一期 = 方案 A 的三态模型 + 角色页菜单影响预览 + 权限码对齐校验（纯前端，前端仓内闭环）。
- 二期 = 可见性策略存储升级：优先评估 IAM 角色级策略（方案 B 子集：只存 hidden/locked 覆盖规则，不存 allowed），会话投影扩展携带策略；前端解析接口不变。
- 优点：先交付可用体验与可验证模型，策略权威后续平滑升级；每期可独立验收。
- 缺点：二期前管理员不可在 UI 配置 hidden（只能通过权限间接控制）。

## 6. 推荐方案（C）详细设计

### 6.1 三态访问模型

每个页面对当前账号解析为三态之一：

| 状态 | 含义 | 菜单呈现 | 点击/直达 | 页面组件 |
| --- | --- | --- | --- | --- |
| `allowed` | 有页面所需权限，且策略未隐藏 | 正常 | 正常进入 | 实例化 |
| `locked` | 无页面权限，策略要求锁定可见 | 可见 + 锁图标 + aria-disabled | 右侧"无权限访问"提示 | 不实例化 |
| `hidden` | 策略隐藏（优先于权限判定） | 不显示 | 直达 URL 仍显示无权限提示（不暴露存在性差异） | 不实例化 |

解析优先级：**策略 hidden > 页面权限（allowed/locked）**。分组级规则覆盖组内默认，页面级规则覆盖分组规则。整组子项全 hidden 时组不渲染；组内有 locked 子项时组标题仍显示。

### 6.2 核心解析 API（pc-core）

在 `authorization.ts` 新增，保留 `isConsolePageAuthorized` 兼容既有调用：

```ts
export type ConsolePageAccess = 'allowed' | 'locked' | 'hidden';

export interface ConsoleMenuVisibilityPolicy {
  /** 默认呈现：locked（上一轮行为）或 hidden */
  readonly defaultVisibility: 'locked' | 'hidden';
  /** 页面级覆盖 */
  readonly pages?: Readonly<Partial<Record<ConsolePageId, 'locked' | 'hidden'>>>;
  /** 分组级覆盖 */
  readonly groups?: Readonly<Partial<Record<string, 'locked' | 'hidden'>>>;
}

export function resolveConsolePageAccess(
  projection: ConsoleAuthorizationProjection | null,
  pageId: ConsolePageId,
  policy?: ConsoleMenuVisibilityPolicy,
): ConsolePageAccess;

export function resolveConsoleNavigationVisibility(
  groups: readonly ConsoleNavigationGroup[],
  projection: ConsoleAuthorizationProjection | null,
  policy?: ConsoleMenuVisibilityPolicy,
): readonly { group, children: { entry, access }[] }[];
```

注：现役 `filterAuthorizedConsoleNavigation` 保留导出（个人工作区候选等场景仍在使用其语义），但侧栏/命令面板改用三态解析结果。

### 6.3 策略来源分期

- 一期（前端默认规则）：`ConsoleMenuVisibilityPolicy` 默认值内置于核心（`defaultVisibility: 'locked'`，无页面/分组覆盖）——行为与上一轮一致，仅把判定收敛为三态解析。
- 二期（待确认归属，二选一）：
  - **B1 组织级**：存入企业设置（settings 后端，已有 `enterprise.settings.read` 页面群在消费），组织管理员维护本组织菜单可见性。
  - **B2 角色级**：IAM 新增角色菜单策略资源，会话投影下发有效策略；粒度到角色，平台/组织管理员可分别配置。
  - 策略经会话下发时进入 `ConsoleAuthorizationProjection`（新增可选字段 `menuVisibility`），revision 规则同步更新。

### 6.4 前端接入面清单

| 接入面 | 改动 |
| --- | --- |
| 侧栏（`EnterpriseAdminShell`） | 消费三态：allowed 正常、locked 带锁、hidden 不渲染；组展开/激活逻辑不变 |
| 命令面板（`CommandPalette`） | 同三态：hidden 不出现在结果中，locked 带标记 |
| 路由内容区（`EnterpriseAdminApp`） | allowed→页面；locked/hidden→无权限提示（hidden 直达同样提示，不区分） |
| 模块切换/落地页 | home 模块落地页 overview 无权时呈 locked 停留（沿用现状，不自动跳转） |
| 个人工作区 | 收藏/最近候选＝allowed 页面（现状不变，改用三态解析） |
| 记录访问 | 仅 allowed 记录（现状不变） |

### 6.5 角色页完善（与角色权限配套）

1. **菜单影响预览**（一期）：在角色权限面板旁/下方增加只读预览区——按当前角色已授予权限码，实时推导 46 页三态分布（allowed/locked 计数与分组列表），授予/撤销后即时刷新。纯前端推导，不新增调用。
2. **系统角色保护提示**：对 `standard=true` 的角色，权限变更给出强化确认与不可删说明（若 IAM 后端已有约束则仅前端呈现，二期再核）。
3. **变更反馈闭环**：授予/撤销成功后明确提示受影响管理员会话需刷新（revision 机制已支持重渲染，只需文案说明）。
4. 权限目录体验（按资源分组、通配符风险提示）已有基础，一期不重做，仅补预览联动。

### 6.6 权限码对齐校验

- 一期：在核心测试中增加静态断言——`pageAuthorization` 中每个权限码必须存在于一份受控的 IAM 权限目录快照（快照来源：IAM 权限种子/目录导出，随 SDK 版本更新）。
- 审计输出：阶段 0 先产出对齐报告（46 页映射 × IAM 目录），列出不存在/冗余码清单，作为一期修正依据。

### 6.7 后端分工（二期如选 B2 时）

- `sdkwork-iam`：设计角色菜单策略 API（资源、写入权限码如 `iam.roles.menu_policy.write`、审计）、会话上下文下发有效策略、测试；经 canonical generator 重新生成 SDK。
- 本仓前端：升级 SDK 版本、投影扩展、解析接入；策略编辑 UI 放角色页（新面板）。
- 若选 B1（组织级）：走 settings 模块既有设置通道，不新增 IAM 资源。

## 7. 分期路线与验收

| 期 | 内容 | 验收 | 跨仓 |
| --- | --- | --- | --- |
| 0 | 权限码对齐审计：46 页映射 vs IAM 权限目录，产出差距表 | 差距表落到本目录并评审 | 只读核查 |
| 1 | 三态解析模型 + 侧栏/命令面板/工作区收敛 + 角色页菜单影响预览 + 对齐测试 | 核心单测（三态真值表、分组覆盖、通配）全绿；UI 测试（不同权限组合下三态快照、零权限、权限撤销）全绿；`pnpm check/test/build:pc:prod:cloud` 全绿；渲染器在 locked/hidden 下不实例化 | 否 |
| 2 | 可见性策略存储（B1 组织级 或 B2 IAM 角色级，待确认）+ 策略编辑 UI | 策略变更后菜单三态按配置变化；直达 hidden 页仍无权限提示；SDK 契约测试通过 | 是（settings 或 iam） |
| 3 | （可选）按角色默认落地页、菜单排序/常用置顶的角色级定制 | 仅在确认需求后排期 | 视策略归属 |

每期完成后同步更新页面/SDK 矩阵与完备性台账（`docs/engineering/reviews/`）。

## 8. 风险

- **权限码漂移**：一期对齐快照需随 IAM 权限目录演进维护，否则测试误报/漏报。
- **会话投影膨胀**：二期把策略塞进会话需评估体积与缓存失效（revision 已含权限集合，策略变更须触发会话刷新或版本号）。
- **过度可见的信息量**：locked 全量菜单会暴露全部页面名（静态目录文案，无业务数据）；若平台要求完全隐藏，需用 hidden 策略覆盖默认。
- **双通路不一致**：侧栏/命令面板/工作区若有一处未收敛到三态解析，会出现呈现漂移——一期验收需覆盖全部接入面。

## 9. 待确认决策（请逐项确认）

1. **菜单模式**：三态可配置（allowed/locked/hidden，hidden 由策略控制）——确认？或维持"无权一律锁定可见"不做 hidden？
2. **策略存储归属**（二期）：B1 组织级设置（settings）/ B2 IAM 角色级策略 / 暂不做存储仅前端默认规则？
3. **配置粒度**：分组级（16 组）/ 页面级（46 页）/ 两级（组默认 + 页面覆盖，本文推荐两级）？
4. **默认落地**：无权进入默认页 overview 时，停留并提示无权限（现状）是否保留？还是自动落到第一个 allowed 页面（无 allowed 时停留提示）？
5. **hidden 直达行为**：直达被隐藏页面的 URL 显示"无权限访问"（推荐，不暴露差异）还是"页面不存在"？
6. **角色页预览期次**：一期即上菜单影响预览，还是二期随策略编辑一起做？系统标准角色（`standard`）的保护规则是否需后端强制（属 IAM 侧核查项）？

确认后按 §7 分期实施，一期不依赖未决的二期归属，可先行启动（含阶段 0 审计）。

## 10. 实施记录（2026-12-11）

用户已确认推荐方案 C 及 §9 的推荐项（一期预览、三态、两级粒度、停留提示、hidden 直达无权限提示）。

### 阶段 0：权限码对齐审计

审计方法：前端 46 页权限码（25 个 dotted code + `iam:self`）逐码核对 IAM 联邦目录（`sdkwork-iam/iam/modules/*/iam.module.manifest.json`，937 码）与各归属模块后端契约。

结论：22 个码在联邦目录中为 `active`；`log.tenant.read`、`prompts.admin.templates.read` 在归属模块后端契约中声明但尚未联邦入 IAM 目录；**`appstore.releases.read` 不存在于任何后端**——appstore 后端 release 读取实际要求 `appstore.listings.admin.read`（`sdkwork-appstore-release-service` 的 `ADMIN_READ_SCOPE`，联邦目录 active）。已修正前端 `client-downloads` 映射并固化对齐测试（`pc-core/tests/permissionCatalogSnapshot.json` + `authorization.test.mjs`，双向校验：页面码 ⊆ 快照且快照无僵尸码；`iam:self` 为引导会话 scope，豁免）。

### 阶段 1：三态模型 + 统一解析 + 角色页预览

- 核心新增 `ConsolePageAccess`（allowed/locked/hidden）、`ConsoleMenuVisibilityPolicy`、`resolveConsolePageAccess`、`resolveConsoleNavigationVisibility`、`normalizeConsoleMenuVisibilityPolicy`（`pc-core/src/authorization.ts`）；`isConsolePageAuthorized` 与 `filterAuthorizedConsoleNavigation` 保留兼容。
- 侧栏、命令面板、路由内容区、个人工作区候选、最近访问记录全部收敛到三态解析（`EnterpriseAdminApp` / `EnterpriseAdminShell` / `CommandPalette`）；hidden 直达仍显示无权限提示且不实例化页面。
- 角色页权限面板新增菜单访问预览：按角色已授予权限码全量推导 46 页三态（`summarizeRoleMenuAccess`），授予/撤销后自动刷新；无导航标签的独立嵌入不渲染预览。
- 验证：核心单测（含对齐快照、三态真值表、策略归一化）、授权投影 UI 测试（hidden 策略）、角色预览面板测试通过。

### 阶段 2：可配置策略（前端闭环）

- 策略经既有生成 SDK 通道持久化：settings-app `preferences.entries`（namespace `enterprise-admin`，key `menu-visibility`，与工作区偏好同一通道、同一契约面），新服务 `enterpriseAdminMenuVisibilityService` + 钩子 `useConsoleMenuVisibilityPolicy`（个人工作区包）；组合根在 settings-app 客户端可用时创建服务，加载/编辑失败 fail-closed 回默认锁定策略。
- 编辑面：个人工作台新增"菜单显示"面板（默认/分组/页面三级选择：跟随默认、锁定显示、隐藏），中英双语键对齐；保存经同一偏好通道，带回滚语义。
- 语义边界：该策略是当前账号的呈现偏好，**不授予访问**；页面权限仍由服务端会话投影决定。组织级/角色级权威策略存储（IAM 角色策略资源或 settings 后端 schema 扩展）列为阶段 3，需归属模块契约变更 + SDK 再生成后接入，届时解析接口不变、仅替换策略来源。

### 验收证据

- PC 全量 vitest、核心/个人工作区/角色包 node 单测、PC typecheck、根 `pnpm check`、`tests/repository-contract.test.mjs`、`pnpm build:pc:prod:cloud`（具体数字以交付报告为准）。

## 11. 阶段 3 实施记录：IAM 角色级权威策略（2026-12-11）

归属模块 `sdkwork-iam` 落地角色级菜单策略，前端会话投影携带有效策略：

- **存储**：迁移 `0069_iam_role_menu_policy`（+ 基线 DDL 同步）新增 `iam_role_menu_policy`：每行 `(tenant, role, target_kind default|group|page, target_id, visibility locked|hidden)`，FK 到 `iam_role`，含 CHECK 约束。
- **管理 API**（backend-api）：`GET/PUT /backend/v3/api/iam/roles/{roleId}/menu_policy`（`roles.menuPolicy.retrieve/update`），权限码 `iam.role_menu_policies.read/update`（种子 + iam-kernel 目录登记，org_admin 的 `iam.*` 通配自动覆盖）；替换式 PUT 带标准角色只读保护与审计记录；OpenAPI 权威、manifest、route 注册、权限映射四处一致。
- **会话下发**：`rbac_scope::resolve_session_menu_visibility` 按与权限范围相同的绑定解析路径合并各角色策略（hidden 主导）；`IamAppContext.menu_visibility` 随会话上下文以 `menuVisibility` 下发，前端归一化进授权投影并纳入 revision。
- **前端合并**：`mergeConsoleMenuVisibilityPolicies`——角色 hidden 为硬规则不可被个人偏好解开，其余个人偏好（隐藏锁定项）优先；默认拒绝需任一层 hide。
- **角色页编辑器**：权限面板新增角色菜单策略编辑（默认/分组/页面三级，dirty 才可保存），保存后菜单预览即时按新策略重算；标准角色只读、开关由 `iam.role_menu_policies.*` 权限位控制。
- **SDK**：经 canonical generator 重新生成 `iam-backend-sdk` TypeScript 客户端（含 `roles.menuPolicy`），publish check/build 通过；app-api 上下文为自由字段，无需契约变更。

已知既有问题（非本阶段引入）：`iam_backend_route_standard` 有 2 条失败，源于并行工作线（applicationLoginPolicies / enterpriseCertifications / invite 路由，提交 dfa837a2、dfda4e69）未同步测试期望面与 OpenAPI 权限声明；本阶段两条新操作已在 manifest、OpenAPI 与期望面三处一致。`db:drift:check` 需真实 Postgres，当前环境无库未跑（迁移与基线已同步新增表）。

## 12. 阶段 4 实施记录：组织级角色与资源配置 + 超管组织管理页（2026-12-11）

在阶段 3 的角色级菜单策略之上，补齐"每个组织自定义角色 + 组织与资源关系配置 + 资源初始化"的完整能力：

- **组织作用域角色（IAM）**：迁移 `0069` 之外新增 `0070_iam_role_organization_scope`——`iam_role.organization_id NOT NULL DEFAULT '0'`，唯一键改为 `(tenant_id, organization_id, code)`。租户级标准角色（`'0'`）不变；组织专属角色仅在所属组织内可见/可管理，跨组织绑定被拒绝。会话权限/标准角色码/菜单策略三处解析统一加组织谓词（`r.organization_id='0' OR r.organization_id=b.organization_id`）。
- **角色 CRUD 作用域**：创建时组织会话强制落入本组织、租户会话可指定组织（校验组织存在）；列表按会话作用域过滤（租户会话可按 `organization_id` 点查）；更新/删除/授权/菜单策略均做可见性（404）与可管理性（403）双检，标准角色保护不变。
- **组织资源初始化**：`POST /organizations/{id}/initialize_resources`（权限 `iam.organizations.update`）幂等克隆五种组织标准角色模板（权限授予、菜单策略、SoD 互斥关系一并复制，副本 `standard=0` 可由组织管理员自由编辑），**组织创建事务内自动执行**，端点用于补初始化/修复。响应返回 created/existing 角色码。
- **企业端（本应用）**：角色模型携带 `organizationId`，列表对组织专属角色显示"本组织"徽章；创建角色自动落入当前组织（后端强制），无需前端选组织。
- **超管后台（cloudrouter）**：IAM PC 组织包新增 `SdkworkIamOrganizationDetailWorkspace` 组织管理页（完整定义、超级管理员、资源初始化入口、结构/应用/角色能力入口），cloudrouter 新增路由 `iam/organizations/:organizationId` 并在组织列表提供行入口（`onOpenDetail`）；`@sdkwork/iam-service` 增 `organizations.initializeResources`。
- **SDK**：backend SDK 重新生成含 `organizations.initializeResources`，publish check/build 通过。

验收：IAM 受影响 crate 测试通过（bootstrap、context、app-api、backend-api lib、web-adapter、权限映射）；企业端 vitest/typecheck/check/build 全绿。既有问题不变：路由标准测试仍有并行线 2 条失败（本阶段三条新操作三处一致）；`db:drift:check` 需真实 Postgres 未跑；cloudrouter 侧深度测试受 order SDK 模块缺失的环境问题阻断（与本次改动无关）。

## 13. 全能力回归记录（2026-12-11）

按"角色管理 / 资源管理 / 角色-资源关系 / 菜单显示 / 权限"五域回归审计后补齐：

- **绑定表单组织约束**：企业端绑定抽屉对组织专属角色锁定组织作用域（租户作用域选项禁用、作用域 ID 固定为角色所属组织），与后端拒绝规则一致，避免提交后才报错。
- **SQLite 物化对齐**：module-registry 的 SQLite 角色 upsert 同步补 `organization_id` 列与新唯一键，与 Postgres 路径一致。
- **初始化模板可靠性**：初始化端点执行前先幂等物化租户标准模板角色，新租户首次初始化不再依赖登录引导。
- **控制器单测**：`initializeOrganizationResources` 补控制器层测试（解析 created/existing 结果）。

审计结论（有据）：权限目录的创建/编辑属平台级（后端 `ensure_platform_catalog_access` 门控），由 cloudrouter 的 IAM 权限工作区承担，组织端只做授予/撤销与资源分组浏览——分工有意保持；cloudrouter 应用工厂（部署应用/安装/发布/审核）各页均为真实 SDK 服务接线，错误态为降级提示而非桩数据；企业端 46 页完整性由 pageRegistryCoverage 测试锁定，3 个 NO-OWNER 页面维持诚实不可用态。

收口结果：IAM 后端集成测试文件 25 项已逐项在真实开发库验证全过（全文件并行跑与并行会话争抢共享库/构建锁会互相阻塞，逐项串行执行为准）；路由标准 18/18、backend lib 107/107。cloudrouter 深度运行时测试仍被 order SDK 发布链的在途重构阻断（生成 dist 缺失、sdk-common 子路径待其发布流程收口），与本次交付面无关。

## 14. 商业化收口回归（2026-12-11）

- **部署闭环**：`pnpm db:migrate` 应用 0070/0071/0072，`db:drift:check` 通过、状态 clean（此前漂移检查因无连接池超时未跑，本轮已实测通过）。
- **基线漂移修复**：`server_ips` 列仅在迁移 0037 中、基线缺失且开发库缺列——已补基线列 + 幂等修复迁移 0071，OAuth JSONB 测试转绿。
- **生命周期触发器修复**：租户级（`'0'`）成员禁用误撤销用户级绑定——迁移 0072 + 基线同步收紧为仅组织作用域成员撤销用户绑定，生命周期集成测试转绿。
- **绑定更新 SQL 缺陷**：两处 UPDATE 拼了带别名片段却未给表起别名（`missing FROM-clause entry for table "b"`）——已补别名，PATCH 契约测试转绿。
- **路由标准测试转绿**：期望面补齐并行线新增操作；`enterpriseCertifications.*` 补权限映射与 OpenAPI 声明，18/18 通过。
- **集成夹具对齐**：外租户夹具补租户行/组织行（新 FK 约束），重复码夹具入组织作用域，deny 后恢复绑定以适配按请求重解析的会话语义，角色 CRUD/绑定过滤/生命周期/补丁契约四组真实 DB 用例通过。
- 剩余失败（2 条）根因在并行会话进行中的工作与共享开发库状态：种子校验在 repair 路径触发、order SDK 生成物与本机 sdk-common 版本不匹配阻断 cloudrouter 深度测试；均与本次交付面无关，证据见交付报告。
