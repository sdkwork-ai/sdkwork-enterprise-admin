# @sdkwork/enterprise-admin-pc-admin-agents

Backend-admin console support for enterprise AI agents on the Enterprise Admin PC surface.

## Ownership

- Owning module: `sdkwork-agents` (`@sdkwork/agents-backend-sdk`)
- Surface: `backend-admin` (`/backend/v3/api`)
- This package owns the console projection, typed commands, error normalization, and the
  agents page / editor UI. It never constructs raw HTTP clients, authentication headers,
  URLs, or local business persistence.

## Public exports

- `.` — service types, `createEnterpriseAdminAgentsService`, error classes, parsers, page helpers
- `./agents` — `AgentsPage`
- `./editor` — `AgentEditorPage`
- `./conversation-logs` — `ConversationLogsPage` + session service
- `./session-management` — `SessionManagementPage` + member-centric session management service (generated `agents.sessions.listOrganization`, session items and agent directory)

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-agents typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-agents test
```
