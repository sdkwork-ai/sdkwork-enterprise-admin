# @sdkwork/enterprise-admin-pc-admin-usage

Backend-admin AI usage service and pages for the Enterprise Admin PC surface (`member-usage`,
`organization-usage`, `application-usage`, `usage-details`, `analytics`, `analytics-details`).

The owning module for usage facts is **`sdkwork-agents`**. Its backend SDK
(`@sdkwork/agents-backend-sdk`) owns the `agents.usage.summary.retrieve` and
`agents.usage.records.list` operations. The owning module for members and departments is
**`sdkwork-iam`**: its backend SDK (`@sdkwork/iam-backend-sdk`) owns the organization roster and
department list. This package only projects and composes whatever those operations report: it never
fabricates, seeds, caches, or locally persists business records.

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

The service is built against structural ports, so the composition root injects the generated
`client.ai.agents.usage` namespace plus the optional sdkwork-iam organization directory slices, and
supplies the current organization context:

```ts
import {
  createEnterpriseAdminUsageService,
  type EnterpriseAdminUsageApis,
} from '@sdkwork/enterprise-admin-pc-admin-usage';

const apis: EnterpriseAdminUsageApis = {
  usage: client.ai.agents.usage,
  // Optional: enables console-side department composition from real IAM assignments.
  directory: {
    members: client.iam.organizationMemberships.roster,
    departments: client.iam.departments,
  },
};

const service = createEnterpriseAdminUsageService(apis, { organizationId });
```

`EnterpriseAdminUsageApis.directory` and the `options` argument are optional. Omitting the directory
(or passing a blank/`"0"` organization id) keeps the honest backend grouping instead of fabricating
department attribution.

### Department composition

`listUsageByDimension('department', query)` composes the department dimension in the console:

1. It reads at most `USAGE_DIRECTORY_MAX_PAGES = 50` pages of
   `USAGE_DIRECTORY_PAGE_SIZE = 200` roster entries and departments through the generated IAM
   operations, once per service lifetime, and caches the resolution in memory only.
2. It maps each usage record's member (`userId`) through the roster to that member's departments and
   adds the record's turns/tokens to every assigned department, so a member in several departments is
   counted in each of them. Summed row totals can therefore exceed the fetched record window total.
3. Usage with no member, a member unknown to the directory, or a member without a department
   assignment goes into the single `unattributed` bucket. Departments without usage are not shown.
4. A `departmentId` filter is applied locally through the directory mapping instead of being
   forwarded to the backend, whose usage facts currently carry no department attribution.
5. The result reports `aggregation: 'client-directory'`, `directory: 'composed'`,
   `recordCount` (the bounded record window size) and `truncated` when the record window bound was
   hit. When the directory is unavailable, the backend grouping is used and the result reports
   `directory: 'unavailable'` so the pages keep the honest limitation copy.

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

`listUsageByDimension` uses server `groups` when the summary response carries them (except for the
composed department dimension above). When it does not, the service aggregates a **bounded** record
window itself: at most `USAGE_AGGREGATION_MAX_PAGES = 5` pages of
`USAGE_AGGREGATION_PAGE_SIZE = 100` records. The bound is reported through
`UsageDimensionResult.truncated`, and the pages render a localized partial-data notice instead of
presenting a partial total as complete. Empty windows return empty rows; nothing is fabricated.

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
  `sessionStorage`; the injected usage and IAM directory ports are the only data sources.
- No imports from `generated/...` transport internals and no `@sdkwork/*-app-sdk` imports.
- The IAM directory resolution is in-memory for the service lifetime only; it is never persisted.
- Only global `ea-*` console CSS classes are used; all copy lives under `src/i18n/`.

## Verification

```bash
pnpm exec tsc --noEmit -p apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-usage/tsconfig.json
cd apps/sdkwork-enterprise-admin-pc
node --test packages/sdkwork-enterprise-admin-pc-admin-usage/tests/*.test.mjs
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-usage/tests/usagePages.ui.test.tsx
```
