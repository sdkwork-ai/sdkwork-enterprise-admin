# Online Dev Contract

本文是 `sdkwork-enterprise-admin` 的 `pnpm prod` 全运行端契约。规范权威是
[APP_ONLINE_DEV_SPEC.md](../../sdkwork-specs/APP_ONLINE_DEV_SPEC.md)、
[PNPM_SCRIPT_SPEC.md](../../sdkwork-specs/PNPM_SCRIPT_SPEC.md) §3.1、
[APP_RUNTIME_ENV_SPEC.md](../../sdkwork-specs/APP_RUNTIME_ENV_SPEC.md) 与
[BROWSER_RUNTIME_ENV_SPEC.md](../../sdkwork-specs/BROWSER_RUNTIME_ENV_SPEC.md)；浏览器同源细节见
[browser-access-contract.md](browser-access-contract.md)，机器契约是
[topology.spec.json](../specs/topology.spec.json)。

`pnpm prod` 是唯一受治理的“本地客户端连接已部署生产环境”入口。它只启动客户端侧进程，
不启动本地 API、网关、数据库、worker、迁移或 seed，不构建、打包或部署任何生产资产。

## 运行端矩阵

`pnpm prod` 固定解析为 `deploymentProfile = cloud`、`environment = production`、
`profileId = cloud.production`。`--architecture` 选择一个运行端；`all` 选择本仓库实际发布且
可在本机运行的全部运行端（当前为 `pc`、`h5`、`mini-program`、`flutter`）。

| 运行端 | 应用根 | 本地运行器 | edge 注入方式 | 凭据 |
| --- | --- | --- | --- | --- |
| `pc` | `apps/sdkwork-enterprise-admin-pc` | Vite dev server（默认 `127.0.0.1:4173`） | Vite 同源反向代理 `/app/v3/api`、`/backend/v3/api` 到唯一 edge | 私有 production bundle / `SDKWORK_ACCESS_TOKEN`，校验 PC 应用锚点 |
| `h5` | `apps/sdkwork-enterprise-admin-h5` | Vite dev server（默认 `127.0.0.1:4174`） | 与 PC 相同的同源反向代理 | 物化的 H5 `cloud.production` public application token，可用 `SDKWORK_ACCESS_TOKEN_H5` 覆盖 |
| `mini-program` | `apps/sdkwork-enterprise-admin-mini-program` | 微信开发者工具打开构建后的项目 | 生成 `.sdkwork/tmp/online-dev/mini-program/runtime-env.cloud.production.json`，把 `SDKWORK_API_BASE_URL` 固定为唯一 edge | 已提交的 `cloud.production` public application token；不生成 fixture token |
| `flutter` | `apps/sdkwork-enterprise-admin-flutter-mobile` | `flutter run -d <device>` | 编译期 `--dart-define`：`SDKWORK_API_BASE_URL=<edge>/app/v3/api`、`SDKWORK_DEPLOYMENT_PROFILE=cloud`、`SDKWORK_ENVIRONMENT=production`、`SDKWORK_PROFILE_ID=cloud.production`；同一 edge 同时投影到生成 `.sdkwork/tmp/online-dev/flutter/sdkwork.cloud.production.json`，再由 canonical generator 生成类型化 `AppEnvConfig` | 已提交的 `cloud.production` public application token；define 与生成 profile 只注入非敏感 profile/edge |

非浏览器端直接调用 edge；浏览器端的文档 origin 始终是本机同源 `/`，生产域名只作为
Vite 的服务端转发目标，不进入浏览器可见 base（`--browser-api-origin` 是唯一显式例外）。

Flutter 的运行时读取遵循 `APP_RUNTIME_ENV_SPEC.md` §3.1：feature/runtime 代码只读
canonical generator 生成的类型化 `AppEnvConfig`，不逐键调用 `String.fromEnvironment`。
`--dart-define` 是 `APP_ONLINE_DEV_SPEC.md` 要求的命令行编译期契约；生成 profile 与它
使用同一个选中 edge，因此命令证据和实际运行投影一致。

## 命令

```bash
pnpm prod                                         # pc（保持既有默认）
pnpm prod -- --architecture pc
pnpm prod -- --architecture h5
pnpm prod -- --architecture pc,h5
pnpm prod -- --architecture browser
pnpm prod -- --architecture mini-program
pnpm prod -- --architecture flutter --device <device-id>
pnpm prod -- --architecture all --dry-run         # 全运行端计划，不启动任何进程
pnpm prod -- --oem-domain birdcoder.com           # OEM 品牌：浏览器直连该绑定声明的线上 API
```

参数语义：

- `--architecture pc|h5|mini-program|flutter|all`，或逗号分隔列表（如 `pc,h5`），或 `browser` 别名（pc+h5）；未知值在启动前失败并列出支持值。
- `--api-origin <https origin>` 只能确认 `cloud.production` allow-list 中已声明的 edge；
  未声明值或非 HTTPS、带端口/路径/凭据/loopback 的值在启动前失败。它不能把 profile
  指到第二个权威。
- `--browser-api-origin <https origin>` 只对浏览器端生效，属于显式跨域例外；必须也是
  allow-list 成员，启动时打印告警。只选非浏览器端时传它会失败。
- `--port <port>` 只对浏览器端生效；与多个运行端同时选择时失败。
- `--device <id>` 选择 `flutter run` 的设备；未指定且没有唯一可用设备时失败。
- `--dry-run` 打印 profile、edge、allow-list、每个运行端的 runner/端口/注入键/命令，
  不解析凭据、不访问网络、不启动子进程。

## OEM 域启动

需要启动非默认品牌时，用显式的 OEM 选择启动 `prod`：

```bash
pnpm prod -- --oem-domain birdcoder.com
# 也可用 SDKWORK_OEM_DOMAIN 环境变量；binding key 与记录在产物里的 SDKWORK_OEM 都不是选择输入。
```

- 选择走规范的 `sdkwork-specs/tools/oem-binding.mjs` 解析器；未知域、键与域冲突、
  `release.enabled=false` 的 staged binding，都在启动任何进程前失败。
- 启动器读取并校验该域命名的 surface config
  `etc/oem/<key>/config/<domain>/<domain>.sdkwork-enterprise-admin-pc.cloud.production.env`
  的 manifest、binding 摘要、文件哈希、API 域名、应用锚点与公开应用凭据；页面加载其品牌
  （`VITE_SDKWORK_BRAND_NAME` 等）和公开 `SDKWORK_ACCESS_TOKEN`，不使用其它品牌的默认配置。
- 浏览器 SDK base URL 固定为绑定 `environments.production.apiBaseUrl`（例如
  `https://api.birdcoder.com`），页面 origin 仅是本机 `http://127.0.0.1:<port>`；API 请求在
  Network 面板中应直接发往该线上域名。该线上网关必须预先放行本机 renderer origin 的 CORS；
  启动器不会扩大线上 CORS allow-list。
- OEM 启动目前只支持 `--architecture pc`，其它运行端在选择 OEM 时 fail-closed。
- 此路径不要求 PC 的私有 production operator bundle：它使用已物化的、已验证的公开应用凭据
  （`token_class=application`），与 H5 的 `cloud.production` 引导方式一致；真正登录仍是 IAM
  交互流程，公开凭据不会授予业务访问权限。

## Edge 与失败关闭

- `cloud.production` 的 edge 权威是
  `SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGET`（主 edge）与
  `SDKWORK_ENTERPRISE_ADMIN_WEB_DEV_API_PROXY_TARGETS`（allow-list），声明在
  `etc/topology/overrides/cloud.production.env` 并由 topology materializer 解析。
- 一次 online dev session 只有一个选中 edge；`all` 的每个运行端都使用同一个 edge，
  禁止混用。
- 启动前请求 `<edge>/healthz`；不可达或非 2xx 直接失败，不回退到本机 API。
- 微信开发者工具 CLI 缺失、Flutter SDK 缺失、Flutter 设备缺失、平台 runner 缺失，
  都以明确指引失败关闭（fail-closed），不会假装已启动。
- 启动器只写本仓库私有状态：`.sdkwork/tmp/online-dev/**` 与
  `.sdkwork/tmp/dev-session.json`。已提交的 `cloud.production` profile 不被按会话修改。

## 凭据与安全

- 不内嵌 fixture、生成或本地 bootstrap access token。生产生命周期只接受私有 secret
  来源的已供应凭据，或正常 IAM 交互登录；仓库中已提交的 public application token 是
  物化 profile 的公开 bootstrap 上下文，不是用户会话凭据。
- 启动客户端不会注册应用、供应凭据或 seed 数据。
- 不会扩大已部署环境的 CORS allow-list；浏览器跨域例外只打印告警，网关仍需自行放行
  本机 renderer origin。
- `pnpm prod` 不等于 release、deploy 或 packaging 证据。

## Session 与停止

- 启动器把本次 session 写入 `.sdkwork/tmp/dev-session.json`（`profileId`、`edge`、
  `surfaces`、子进程 pid/端口/runner）。
- `pnpm stop` 只终止该 session 登记的本地进程并删除登记文件，不操作任何已部署服务。
- 微信开发者工具是交互式 IDE：启动器只生成运行环境、构建项目并打印导入/“不校验合法域名”
  操作提示，不在后台托管 IDE 进程。

## 验证

```bash
node --test tests/production-dev.test.mjs
pnpm prod -- --architecture all --dry-run
node ../sdkwork-specs/tools/check-online-dev-standard.mjs --root .
```

没有本机微信开发者工具或 Flutter 平台 runner 时，用 `--dry-run` 与契约测试证明计划、
注入键和失败关闭分支；这不能替代真机验证，报告中必须注明未真机验证。
