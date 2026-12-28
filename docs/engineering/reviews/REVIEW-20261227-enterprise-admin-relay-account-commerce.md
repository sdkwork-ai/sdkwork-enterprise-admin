# 企业后台中转站账号商业化：积分充值 / 优惠券兑换 / 购买订阅

日期：2026-12-27

## 背景

`models` 页面「默认供应商账号」中，`sdkwork` 与 `birdcoder` 两个中转站账号（以及后续任意 relay 默认账号）需要支持：

1. **积分充值**：读取中转站实时余额、充值套餐/自定义金额，创建充值订单并打开收银台、轮询支付状态、支付成功后刷新余额；
2. **优惠券兑换**：输入兑换码（可选城市编码），兑换算力额度、会员积分、现金余额或激活会员订阅；
3. **购买订阅**：读取中转站个人订阅套餐，创建订阅订单并打开收银台、轮询订单状态。

后台沿用 Cloud Router 已有的中转站充值绑定：企业后台只持有 Cloud Router 后台会话，由 Cloud Router 后端使用该中转站供应商保存的 API Key 访问中转站 Open API，浏览器不直接访问中转站，也不接触 API Key。

## 后端契约

### 中转站 Open API（`sdkwork-cloudrouter`）

新增 4 个由 API Key 认证、归属于 Key 持有人的接口：

- `POST /v1/recharge/coupons/redeem`
- `GET /v1/recharge/subscriptions/plans`
- `POST /v1/recharge/subscriptions/orders`
- `GET /v1/recharge/subscriptions/orders/{order_id}`

实现复用现有领域能力，不新增业务持久化：

- **优惠券**：复用 `sdkwork-order` 的 `coupon_recharge` 订单、优惠券预览/核销与履约链路（`redeem_coupon_and_fulfill_order`），通过共享 PostgreSQL 池装配 promotion / account ledger / membership fulfillment 适配器；幂等键由调用方传入或服务端生成，重放同一幂等键会返回已有订单并校验兑换码一致。
- **订阅套餐与订单**：复用 `sdkwork-membership` 的 `PostgresCommerceMembershipStore` 个人 Token 套餐目录和 `sdkwork-order` 的 `PostgresCommerceMembershipOrderStore` 创建/查询订单；订单查询补充物料元数据（套餐名、周期、数量、动作），避免轮询时出现占位空字段。
- 为支持共享 `PgPool` 组装，在 `sdkwork-order-integration-promotion`、`sdkwork-order-integration-membership` 增加 `from_postgres_pool` / `postgres_pool` 适配器辅助构造函数，并在 `sdkwork-order-repository-sqlx` 增加按订单号读取会员订单元数据的方法。

### Cloud Router 后台 API

在 `/backend/v3/api/ai/upstream_suppliers/{supplierId}/recharge/...` 下新增对应后台接口：

- `POST .../coupons/redeem`
- `GET .../subscriptions/plans`
- `POST .../subscriptions/orders`
- `GET .../subscriptions/orders/{orderId}`

后台接口通过 `UpstreamRechargeClient` 调用中转站 Open API，沿用供应商充值绑定、凭证解析与错误映射；OpenAPI 契约、路由清单、后台与 Open SDK 均按现有生成链重新生成，未手改生成产物。

## 企业后台 UI

- 在 `admin-models` 的 `DefaultVendorAccountsView` 中，为 relay 行新增「积分充值」「优惠券兑换」「购买订阅」操作，官方直连行不显示。
- 新增 `RelayAccountCommerceDialogs.tsx`：
  - 充值对话框：加载余额/套餐/自定义金额范围/协议，提交后展示订单、收银台链接并轮询状态，支付成功后刷新列表与余额；
  - 优惠券对话框：必填校验、错误提示、兑换结果按权益类型（算力额度/会员积分/现金/订阅）展示；
  - 订阅对话框：套餐卡片、推荐标记、订单状态与收银台、轮询支付；
  - 三个对话框均使用 `EnterpriseAdminModal`，支持加载、空、错误+重试、提交中禁用、关闭。
- `enterpriseAdminModelGroupsService` 新增对应 7 个方法（充值概览/创建/查询、优惠券、套餐、订阅订单创建/查询），全部通过生成 SDK `ai.upstreamSuppliers.recharge.*`，带幂等键与发送前校验；`enterpriseAdminRuntime` 注入 `cloudRouterBackendClient.ai.upstreamSuppliers.recharge`。
- en-US / zh-CN 文案成对新增，键与占位符保持完全一致。

## 验证记录

在 `D:\sdkwork-space\sdkwork-enterprise-admin` <!-- WORKSPACE-PATH:allow --> ：

- `pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models typecheck` → `own=0`
- `pnpm --dir apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models test` → 50 passed
- `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-models/tests/modelGroupsPage.ui.test.tsx` → 29 passed

在 `D:\sdkwork-space\sdkwork-cloudrouter` <!-- WORKSPACE-PATH:allow -->（使用本地 Rust 1.100.1 工具链与 MSVC Build Tools；`AR` 指向 GNU `ar` 以规避 Windows 下 msbuild `lib.exe` 追加归档的 LNK1104 环境问题）：

- `cargo check -p sdkwork-cloudrouter-upstream-recharge -p sdkwork-cloudrouter-open-recharge-repository-sqlx -p sdkwork-routes-cloudrouter-backend-api` → 通过（本仓库改动零警告）
- `cargo test -p sdkwork-cloudrouter-upstream-recharge -p sdkwork-cloudrouter-open-recharge-repository-sqlx` → 6 + 7 + 4 passed（含新增契约与 HTTP 客户端测试）
- `cargo test -p sdkwork-cloudrouter-router-service --test open_recharge_api` → 13 passed（含新增优惠券/订阅路由、归属与校验测试）
- `cargo test -p sdkwork-cloudrouter-router-service --test openapi_billing_matrix` → 15 passed（新增 4 条 Free 操作，总操作 230 / Free 143 / 商业化就绪 224）
- `node scripts/materialize-apis-contracts.mjs --check`、`node tools/generate-cloudrouter-http-route-manifest-rs.mjs --check`、`node tools/sync-cloudrouter-api-standard-extensions.mjs --check`、`python -B -m tools.cloudrouter_gateway_openapi_generator --check`、`node tools/check-cloudrouter-ai-routing-consistency.mjs --root .` → 全部通过
- `python -B -m unittest tests.test_cloudrouter_gateway_openapi_generator` → 98 tests OK
- `pnpm --dir apps/sdkwork-cloudrouter-pc/packages/sdkwork-cloudrouter-pc-admin-upstream exec tsc --noEmit`（跳过 pnpm 依赖重装校验）→ exit 0

在 `D:\sdkwork-space\sdkwork-order` <!-- WORKSPACE-PATH:allow --> ：

- `cargo check -p sdkwork-order-repository-sqlx -p sdkwork-order-integration-promotion -p sdkwork-order-integration-membership` → 通过

备注：本地 `pnpm` 在部分包上会先尝试重装依赖并提示 `ERR_PNPM_IGNORED_BUILDS`，上述检查使用 `npm_config_verify_deps_before_run=false` / 单包 `tsc --noEmit` 与仓库脚本直接验证；根级 `tests/repository-contract.test.mjs` 41 项中 40 项通过，唯一失败为既有环境缺少 `yaml` 模块（部署清单校验），与本次改动无关。
