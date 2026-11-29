# Browser Access Contract

本文说明 `sdkwork-enterprise-admin` 的浏览器开发入口、API 同源转发与生产环境访问边界。规范权威是 [PNPM_SCRIPT_SPEC.md](../sdkwork-specs/PNPM_SCRIPT_SPEC.md) §3.1、[APP_RUNTIME_ENV_SPEC.md](../sdkwork-specs/APP_RUNTIME_ENV_SPEC.md) 和 [SOURCE_CONFIG_SPEC.md](../sdkwork-specs/SOURCE_CONFIG_SPEC.md)；机器契约是 [topology.spec.json](../specs/topology.spec.json)。

## 开发入口

| 命令 | 档案 | 浏览器地址 | API 转发目标 |
| --- | --- | --- | --- |
| `pnpm dev` | `standalone.development` | `http://127.0.0.1:4173` | 本机应用 API，默认 `http://127.0.0.1:8080` |
| `pnpm dev:cloud` | `cloud.development` | `http://127.0.0.1:4173` | 本机平台网关，默认 `http://127.0.0.1:3900` |
| `pnpm prod` | `cloud.production` | `http://127.0.0.1:4173` | `https://api.birdcoder.com` |

`pnpm prod` 是规范允许的唯一生产开发入口。它只启动 PC Vite 客户端，不启动本地 API、网关、数据库、worker、迁移或 seed 进程，也不构建、打包或部署生产环境。

## 生产 API 测试

启动前准备：

1. `cloud.production` 的 public application access token 已经由 `materialize-client-env.mjs` 物化到 `apps/sdkwork-enterprise-admin-pc/.env.cloud.production`。`pnpm prod` 从用户私有目录 `~/.sdkwork/enterprise-admin/credentials/cloud.production.json` 读取该 token；也可以直接通过进程环境变量 `SDKWORK_ACCESS_TOKEN` 提供。浏览器 credential-entry 不能使用 signed operator token 或本地 fixture token。
2. production 部署应用锚点来自选中的 OEM 绑定 `etc/oem/<key>/oem.json`（`repository` 与
   `surfaces.sdkwork-enterprise-admin-pc`），也可以通过 `SDKWORK_DEPLOY_APPLICATION_ID_SDKWORK_ENTERPRISE_ADMIN_PC` 或
   `SDKWORK_DEPLOY_APPLICATION_ID` 覆盖。私有 bundle 中的 `appId` 与 token claim 必须一致；进程环境变量优先。
   仓库中的 `__SDKWORK_DEPLOY_APPLICATION_ID__` 占位值仍然不能用于启动。
3. 执行 `pnpm prod`，打开 `http://127.0.0.1:4173`，使用正常 IAM 登录流程访问需要用户身份的 API。

启动器通过 canonical IAM lifecycle resolver 解析私有凭据，并校验 production public application token 和应用锚点；它不会注册应用、供应新凭据或生成 fixture token。随后启动器请求 `https://api.birdcoder.com/healthz`。凭据缺失、占位应用锚点、token 类型或档案不匹配、健康检查失败或网络不可达都会终止启动，不会回退到本机 API。

浏览器运行时始终使用同源相对 `/`。Vite 在服务端把 `/app/v3/api` 与 `/backend/v3/api` 原路径转发到 `https://api.birdcoder.com`，不把生产域名写入浏览器可见 API base，也不依赖生产 CORS 放行本机 origin。已部署页面和正式构建仍使用各自拓扑档案中的部署域名；本地 fan-out 目标只用于 `pnpm prod`。

## 停止与验证

- `pnpm stop` 只停止本仓库开发会话登记的进程，不操作线上服务。
- `node --test tests/production-dev.test.mjs` 验证代理目标、凭据、健康检查、拓扑和 Vite 同源转发契约。
- `pnpm check:client-env` 与 `pnpm check:topology-profiles` 验证物化配置和档案矩阵。
