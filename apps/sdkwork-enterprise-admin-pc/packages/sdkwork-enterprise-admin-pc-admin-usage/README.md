# @sdkwork/enterprise-admin-pc-admin-usage

Backend-admin AI usage service and pages for the Enterprise Admin PC surface (`member-usage`,
`organization-usage`, `application-usage`, `usage-details`, `analytics`, `analytics-details`).

The owning module is **`sdkwork-agents`**. Its backend SDK (`@sdkwork/agents-backend-sdk`) owns the
`agents.usage.summary.retrieve` and `agents.usage.records.list` operations. This package only
projects whatever those operations report: it never fabricates, seeds, caches, or locally persists
business records.

## Public surface

| Entrypoint | Export |
| --- | --- |
| `@sdkwork/enterprise-admin-pc-admin-usage` | `createEnterpriseAdminUsageService`, typed errors, types |
| `./page` | `AdminUsagePage` (`member-usage`) |
| `./organization` | `AdminOrganizationUsagePage` (`organization-usage`) |
| `./application` | `AdminApplicationUsagePage` (`application-usage`) |
| `./usage-details` | `AdminUsageDetailsPage` (`usage-details`) |
| `./analytics` | `AdminAnalyticsPage` (`analytics`) |
| `./analytics-details` | `AdminAnalyticsDetailsPage` (`analytics-details`) |

Every page takes `{ service: EnterpriseAdminUsageService; locale: 'zh-CN' | 'en-US' }`.

## Wiring

The service is built against a structural port, so the composition root can inject either the
extended generated backend client namespace once the `sdkwork-agents` usage extension ships, or a
thin adapter with the same shape:

```ts
import {
  createEnterpriseAdminUsageService,
  type EnterpriseAdminUsageApis,
} from '@sdkwork/enterprise-admin-pc-admin-usage';

// Preferred: the generated namespace satisfies the port directly.
const apis: EnterpriseAdminUsageApis = { usage: client.ai.agents.usage };

// Adapter form when the generated parameter/response naming differs.
const adapter: EnterpriseAdminUsageApis = {
  usage: {
    summary: (params) => client.ai.agents.usage.summary(params),
    records: (params) => client.ai.agents.usage.records(params),
  },
};

const service = createEnterpriseAdminUsageService(adapter);
```

### Canonical backend contract

`usage.summary(params)` returns the `AgentUsageSummary` shape:

```ts
{
  turnCount: string; sessionCount?: string;
  inputTokens: string; outputTokens: string;
  cachedTokens?: string; totalTokens?: string; cost?: string;
  // Present only when the approval-extended operation honours groupBy:
  groups?: Array<{
    key: string; label: string;
    turnCount: string; inputTokens: string; outputTokens: string;
    totalTokens?: string; cost?: string;
  }>;
}
```

`usage.records(params)` returns `{ items, pageInfo?, nextCursor?, total? }`, where `pageInfo`
follows the generated `SdkWorkPageData` envelope and supports both cursor and offset pagination.

Parameters are the generated-SDK camelCase query names over the snake_case wire query:
`from`, `to`, `agentId`, `modelId`, `userId`, `departmentId`, `applicationId`,
`groupBy?: 'user' | 'department' | 'application'`, `cursor`, `page`, `pageSize`.

The approved `sdkwork-agents` extension adds `user_id`, `department_id`, and `application_id`
filters plus grouped totals; until that extension is published in the installed backend SDK, the
composition root must not wire `client.ai.agents.usage` directly and the pages stay in their honest
unavailable/empty state.

## Client-side aggregation fallback

`listUsageByDimension` uses server `groups` when the summary response carries them. When it does
not, the service aggregates a **bounded** record window itself: at most
`USAGE_AGGREGATION_MAX_PAGES = 5` pages of `USAGE_AGGREGATION_PAGE_SIZE = 100` records. The bound is
reported through `UsageDimensionResult.truncated`, and the pages render a localized partial-data
notice instead of presenting a partial total as complete. Empty windows return empty rows; nothing
is fabricated.

`buildAnalytics` performs the same bounded fetch and derives the daily UTC series plus top
agent/model lists on the client, reporting the fetched record count and the truncation flag.

## Error handling

`EnterpriseAdminUsageServiceError` normalizes failures to `AUTH_REQUIRED`, `PERMISSION_DENIED`,
`NOT_FOUND`, `VALIDATION_FAILED`, `CONFLICT`, `NETWORK_FAILED`, `TIMEOUT`, `SERVER_FAILED`. Invalid
client-side queries (bad timestamp, empty window, bad page/pageSize) raise
`EnterpriseAdminUsageValidationError`. Pages localize these codes; raw backend messages are never
shown.

## Constraints

- No `fetch`/`XMLHttpRequest`/`axios`, manually built `Authorization` headers, `localStorage`, or
  `sessionStorage`; the injected usage port is the only data source.
- No imports from `generated/...` transport internals and no `@sdkwork/*-app-sdk` imports.
- Only global `ea-*` console CSS classes are used; all copy lives under `src/i18n/`.

## Verification

```bash
pnpm exec tsc --noEmit -p apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-usage/tsconfig.json
cd apps/sdkwork-enterprise-admin-pc
node --test packages/sdkwork-enterprise-admin-pc-admin-usage/tests/*.test.mjs
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-usage/tests/usagePages.ui.test.tsx
```
