# @sdkwork/enterprise-admin-pc-admin-overview

Cross-domain organization overview composition page for the Enterprise Admin PC surface.
It implements matrix row 1 (`overview`) of
`docs/engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md`.

## Responsibility

- Consume the owning independent modules' generated SDKs through injected structural ports:
  - `@sdkwork/iam-backend-sdk` — `iam.organizations.retrieve`,
    `iam.organizationMemberships.roster.list` (or the membership list projection),
    `iam.enterpriseSeats.list`, `iam.enterpriseOrders.list`, `iam.enterpriseGrants.list`,
    `iam.publisherEnterpriseOrders.list`, `iam.auditEvents.list`.
  - `@sdkwork/agents-backend-sdk` — `ai.agents.list`.
- Compose the professional operations sections through optional structural
  console-service ports (wired by the composition root from the owning packages,
  never imported here):
  - Enterprise team seats — `membership.teamSeatOverview.retrieve` through the
    console team subscription service (`seatsPurchased` / `seatsUsed` /
    `organizationSeatsAvailable`). This is the same organization-scoped Token Plan
    seat source the `seats` page consumes, so seat totals render without an IAM
    application enterprise order. The legacy IAM `enterpriseSeats.list` path
    stays available only when the membership seat port is not wired.
  - AI token usage/cost — usage service over `ai.agents.usage.summary.retrieve`
    (reused from the analytics snapshot summary when available); time-bucket
    usage trends aggregate one bounded `ai.agents.usage.records.list` window
    instead of requesting one summary per bucket.
  - API request totals, status classes, error rate and latency — observability
    service over `log.requestLogs.statusSummary.retrieve`.
  - Catalog counters (total + active) — skills `skillPackages.list`, plugins
    `pluginsAdmin.listPlugins`, connectors `mcpAdmin.listServers`, models `ai.models.list`.
  - Commerce finance (per-currency order/paid/refund/net sums in minor units over a
    bounded 100-row window with an explicit partial flag) — commerce service over
    `orders.admin.list` + `payments.refunds.list`.
  - Entitlements and income-side publisher sales — `enterpriseGrants.list` and
    `publisherEnterpriseOrders.list`. IAM enterprise orders publish seat counts but
    no money amount, so publisher sales are reported as orders/seats sold, never as
    invented revenue currency. When no explicit enterprise order id is injected,
    seat totals derive their order from the first active grant/publisher order.
- Project those live responses into one typed overview model with per-metric source metadata and an
  explicit limitations list.
- Render the `overview` page using the shared global `ea-*` console classes. This package owns no
  stylesheet, no backend, no HTTP client, and no local business persistence.

Unavailable or failed optional metrics are omitted (`null`) and reported as limitation codes; they
are never replaced by a fabricated zero. If a required operation (organization, agents, audit
events) fails, `loadOverview` rejects with a typed `EnterpriseAdminOverviewServiceError` so the page
can render the error and retry state.

## Public entrypoints

| Export | Contents |
| --- | --- |
| `@sdkwork/enterprise-admin-pc-admin-overview` | Service factory, typed model, error classes, limitation codes, i18n helpers |
| `@sdkwork/enterprise-admin-pc-admin-overview/page` | `AdminOverviewPage` and its props |

The package root intentionally does not re-export the React page, so Node `node:test` service tests
can import the root entrypoint without a JSX loader.

## Wiring

The composition root builds the structural APIs object from the already-constructed generated
clients and injects it:

```ts
import {
  createEnterpriseAdminOverviewService,
  type EnterpriseAdminOverviewApis,
} from '@sdkwork/enterprise-admin-pc-admin-overview';
import { AdminOverviewPage } from '@sdkwork/enterprise-admin-pc-admin-overview/page';

const apis: EnterpriseAdminOverviewApis = {
  organization: iamBackendClient.iam.organizations,
  members: iamBackendClient.iam.organizationMemberships.roster,
  seatOverview: teamSubscriptionService,
  seats: iamBackendClient.iam.enterpriseSeats,
  grants: iamBackendClient.iam.enterpriseGrants,
  publisherOrders: iamBackendClient.iam.publisherEnterpriseOrders,
  agents: agentsBackendClient.ai.agents,
  auditEvents: iamBackendClient.iam.auditEvents,
  // Optional extension ports (composition-root console services); omit a key to
  // render that section as unavailable with a limitation instead of a zero.
  usage: usageService,
  requests: observabilityService,
  skills: skillsService,
  plugins: pluginsService,
  connectors: connectorsService,
  models: modelsService,
  commerce: commerceService,
};

const service = createEnterpriseAdminOverviewService(apis, {
  organizationId,          // required; the organization selected by the IAM login session
  tenantId,                // optional: string, null, or a lazy () => string | null
  applicationId,           // optional: enables the enterprise order summary
  orderId,                 // optional: enables the enterprise seat totals
  auditEventLimit,         // optional: latest administrator audit rows, default 8, max 50
});

<AdminOverviewPage
  service={service}
  locale={locale}
  onNavigate={(pageId) => navigate(pageId)}
/>
```

Notes:

- `members` accepts either the roster projection or a `{ list }` slice of
  `iam.organizationMemberships`; only the server-reported `pageInfo.totalItems` is used.
- When the membership `seatOverview` port is wired, seat totals come from
  `membership.teamSeatOverview.retrieve` and need no IAM enterprise order. The legacy
  IAM `seats` path is used only without that port: it needs `tenantId` and an
  enterprise order (the injected `orderId` wins, otherwise the first active
  grant/publisher order reported by the server is used). Without any resolvable
  order the metric is reported as unavailable instead of guessed.
  The legacy application-scoped order summary still needs `applicationId` when injected.
- `tenantId` may be a function so a re-login inside the same composition is honored on the next
  load.
- `onNavigate` is optional; when omitted the quick-link buttons render but do nothing.
- `locale` is an explicit prop (`'zh-CN' | 'en-US'`). The page never reads browser language state.

## Verification

```bash
# from the repository root
pnpm exec tsc --noEmit -p apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-overview/tsconfig.json

# from apps/sdkwork-enterprise-admin-pc
node --test packages/sdkwork-enterprise-admin-pc-admin-overview/tests/*.test.mjs
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-overview/tests/overviewPage.ui.test.tsx

# package-local ports
pnpm --filter @sdkwork/enterprise-admin-pc-admin-overview typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-overview test
```

## Ownership

`specs/component.spec.json` declares `contracts.layerRole: "frontend-composition"` and
`sdkDependencies` for `sdkwork-iam-backend-sdk` (`iam`), `sdkwork-agents-backend-sdk`
(`agents`), `sdkwork-log-backend-sdk` (`log`), `sdkwork-skills-backend-sdk` (`skills`),
`sdkwork-plugins-backend-sdk` (`plugins`), `sdkwork-mcp-backend-sdk` (`mcp`),
`sdkwork-models-backend-sdk` (`models`), `sdkwork-order-backend-sdk` (`order`) and
`sdkwork-payment-backend-sdk` (`payment`), all `backend-api` / `dual-token`. The extended
sections are consumed through structural console-service ports, so this package's runtime
imports stay limited to the IAM and Agents generated SDKs. Page → module → operation
ownership remains normative in the repository review matrix; changing a data source
requires updating that matrix and the component contract together.
