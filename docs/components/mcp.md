# MCP And Connectors

- Owning module: `sdkwork-mcp`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/mcp-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-connectors` (`@sdkwork/enterprise-admin-pc-admin-connectors`)
- Console page: `connectors`

MCP servers and connectors: browse and search servers, create/edit/delete servers, manage connector transports, and inspect invocation records.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.mcp.mcpAdmin.listServers` | Paginated server list with keyword and category filters |
| `client.mcp.mcpAdmin.createServer` | Create an MCP server |
| `client.mcp.mcpAdmin.updateServer` | Update name, transport, visibility, category, lifecycle status, tags, role codes, or icon |
| `client.mcp.mcpAdmin.deleteServer` | Delete an MCP server |
| `client.mcp.mcpAdmin.listConnectors` | Paginated connectors for a server |
| `client.mcp.mcpAdmin.upsertConnector` | Create or update a connector transport |
| `client.mcp.mcpAdmin.deleteConnector` | Delete a connector |
| `client.mcp.mcpAdmin.listCategories` | Category directory used by filters |
| `client.mcp.mcpAdmin.listInvocations` | Read invocation records for a server |
| `client.mcp.mcpAdmin.listTools` | Paginated tool list for a server, shown in the server detail drawer; admin `include_disabled` option |
| `client.mcp.mcpAdmin.listResources` | Paginated resource list for a server |
| `client.mcp.mcpAdmin.listPrompts` | Paginated prompt list for a server |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers.connectors`).

## Integration Rules

- Transport, visibility, lifecycle, publish-status, and auth-type values are normalized against the owning module's published code sets; unsupported values fail validation instead of being guessed.
- Connector command shaping (stdio requires `command_ref`; remote transports require `endpoint_url`) is validated before the generated call.
- Server and connector fields map to the owning DTO's snake_case wire shape; no field is synthesized.
- MCP categories are exact-scope resources in the owning module (2026-12-22): an ORGANIZATION login lists and edits only its own organization's categories, a TENANT login lists and edits only the tenant-global (`organization_id = 0`) categories. The console does not receive or render shared/read-only category rows.

## Tool, Resource, And Prompt Listing

Server detail reads the owning module's `mcpAdmin.listTools/listResources/listPrompts` collections with
server-side pagination and search. All three backend-admin list operations accept the admin-only
`include_disabled` switch (SDK param `includeDisabled`) so operators can audit disabled tools, resources, and
prompts; the app-api listings remain enabled-only and never expose the parameter. One shared "Include disabled
items" toggle in the server detail drawer drives the three collections with the same refetch semantics, and
each list renders enabled/disabled badges plus mode-specific honest empty copy.

Remaining gap: the console exposes no capability-count summary for tools, resources, or prompts, so disabled
rows are visible only through these paginated drawer lists. Any future count must reuse the same
`include_disabled` scope instead of presenting an enabled-only number as complete.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-connectors typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-connectors test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the [page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
