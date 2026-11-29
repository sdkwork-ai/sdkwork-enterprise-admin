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
| `client.mcp.mcpAdmin.listInvocations` | Read invocation records for a server |`n| `client.mcp.mcpAdmin.listTools` | Paginated tool list for a server, shown in the server detail drawer |`n| `client.mcp.mcpAdmin.listResources` | Paginated resource list for a server |`n| `client.mcp.mcpAdmin.listPrompts` | Paginated prompt list for a server |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers.connectors`).

## Integration Rules

- Transport, visibility, lifecycle, publish-status, and auth-type values are normalized against the owning module's published code sets; unsupported values fail validation instead of being guessed.
- Connector command shaping (stdio requires `command_ref`; remote transports require `endpoint_url`) is validated before the generated call.
- Server and connector fields map to the owning DTO's snake_case wire shape; no field is synthesized.

## Known Owning-Module Gap

`sdkwork-mcp` publishes no `mcpAdmin.listTools` collection read, so a connector detail view shows an honest unavailable note instead of a tool list. The gap is tracked in section 8.2 of the matrix.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-connectors typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-connectors test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the [page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
