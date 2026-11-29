# @sdkwork/enterprise-admin-pc-admin-connectors

Backend-admin feature package for the Enterprise Admin PC `connectors` page (MCP servers, connectors, and
invocation activity). It is a consumer of the generated `sdkwork-mcp` backend SDK: the page never talks to
HTTP, never builds credentials, and never persists business records locally.

## Ownership

- Owning module: `sdkwork-mcp` (`moduleId: mcp`), API authority `sdkwork-mcp-backend-api`, surface
  `/backend/v3/api`, credential mode `dual-token`.
- Generated SDK: `@sdkwork/mcp-backend-sdk` (workspace member) through its supported package entrypoint.
- Console package: this package owns the MCP console projection, typed commands, localized copy, and
  error normalization only.

## Public entrypoints

| Export | File | Purpose |
| --- | --- | --- |
| `.` | `src/index.ts` | Service factory/types, page component, i18n, view helpers |
| `./page` | `src/pages/AdminConnectorsPage.tsx` | `AdminConnectorsPage({ service, locale })` |

Wiring shape:

```ts
import { createEnterpriseAdminConnectorsService } from '@sdkwork/enterprise-admin-pc-admin-connectors';
import { AdminConnectorsPage } from '@sdkwork/enterprise-admin-pc-admin-connectors/page';
import { createMcpBackendClient } from '@sdkwork/mcp-backend-sdk';

const client = createMcpBackendClient({ /* session-managed config from composition */ });
const service = createEnterpriseAdminConnectorsService({ mcpAdmin: client.mcp.mcpAdmin });

<AdminConnectorsPage service={service} locale={locale} />
```

The composition root must pass the session-managed generated client. This package does not construct
clients, URLs, tokens, or tenant selectors.

## Service surface

`EnterpriseAdminConnectorsService` methods and their generated-SDK operations:

| Service method | SDK operation | Notes |
| --- | --- | --- |
| `listServers({ page, pageSize, keyword?, categoryCode? })` | `mcpAdmin.listServers` | Server-side offset pagination and `q` search |
| `listCategories()` | `mcpAdmin.listCategories` | Collects every page (100 per request, bounded) |
| `createServer(command)` | `mcpAdmin.createServer` | Exact `CreateMcpServerCommand` DTO shape |
| `updateServer(serverKey, command)` | `mcpAdmin.updateServer` | Exact `UpdateMcpServerCommand` DTO shape |
| `deleteServer(serverKey)` | `mcpAdmin.deleteServer` | Path uses the `mcp.*` server key |
| `listConnectors(serverId, query)` | `mcpAdmin.listConnectors` | `serverId` is the numeric server record id |
| `listTools({ serverId, page, pageSize, keyword? })` | `mcpAdmin.listTools` | Paged tool collection of one server; rows carry `tool_key`, `name`, `description`, `enabled`, `lifecycle_status`, `risk_level`, `requires_approval` |
| `upsertConnector(serverId, command)` | `mcpAdmin.upsertConnector` | Full-replacement upsert; exact `UpsertMcpConnectorCommand` DTO shape |
| `deleteConnector(serverId, connectorKey)` | `mcpAdmin.deleteConnector` | |
| `listInvocations(serverId, query)` | `mcpAdmin.listInvocations` | Server-filtered audit view |

Typed failures normalize to `AUTH_REQUIRED | PERMISSION_DENIED | NOT_FOUND | VALIDATION_FAILED | CONFLICT |
NETWORK_FAILED | TIMEOUT | SERVER_FAILED`; the page maps codes to localized copy and never renders raw
exception messages.

## Tool collection reads

The `sdkwork-mcp` backend authority publishes `mcpAdmin.listTools`
(`GET /backend/v3/api/mcp/servers/{serverId}/tools`, offset pagination plus `q`) next to
`mcpAdmin.upsertTool` / `getTool` / `deleteTool`; the generated `@sdkwork/mcp-backend-sdk` exposes it
as `client.mcp.mcpAdmin.listTools(serverId, { page, pageSize, q })`. The server detail drawer renders
that real paged tool list (name, key, description, risk level, enabled state, lifecycle status) with
loading, honest empty, and error + retry states. The drawer never fabricates tools or falls back to
local data.

Connector records also expose only `connector_key`, `transport`, `endpoint_url`, `publish_status`, and
`lifecycle_status`; the remaining write-only configuration is not readable through the current SDK, so the
connector edit dialog is an explicit full-replacement upsert and warns the operator about contract defaults.

## Page behaviour

- Servers / Connectors tablist (keyboard navigable) with live lists, page size 8, server-side search and
  server-side pagination.
- Server create/edit drawer, connector create/edit drawer, detail drawer (server metadata, live connector
  list, live paged tool list, live invocation list), and typed-confirmation delete dialogs.
- Loading, empty, filtered-empty, error + retry, success notice, and auth/permission/validation states.
- All copy is localized through `src/i18n/zh-CN/enterprise/connectors/page.ts` and
  `src/i18n/en-US/enterprise/connectors/page.ts`; no Han characters exist outside the zh-CN catalog.
- Uses the shared `ea-*` console CSS classes from the PC shell; no package stylesheet is emitted.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-connectors typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-connectors test
# from apps/sdkwork-enterprise-admin-pc
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-connectors/tests/connectorsPage.ui.test.tsx
```
