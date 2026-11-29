# @sdkwork/enterprise-admin-pc-admin-overview

Cross-domain organization overview composition page for the SDKWork Enterprise Admin PC surface.
It implements matrix row 1 (`overview`) of
`docs/engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md`.

## Responsibility

- Consume the owning independent modules' generated SDKs through injected structural ports:
  - `@sdkwork/iam-backend-sdk` — `iam.organizations.retrieve`,
    `iam.organizationMemberships.roster.list` (or the membership list projection),
    `iam.enterpriseSeats.list`, `iam.enterpriseOrders.list`, `iam.auditEvents.list`.
  - `@sdkwork/agents-backend-sdk` — `ai.agents.list`.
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
  seats: iamBackendClient.iam.enterpriseSeats,
  orders: iamBackendClient.iam.enterpriseOrders,
  agents: agentsBackendClient.ai.agents,
  auditEvents: iamBackendClient.iam.auditEvents,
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
- Seat totals need `tenantId` **and** `orderId`; order totals need `tenantId` **and**
  `applicationId`. Without that context the metric is reported as unavailable instead of guessed.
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

`specs/component.spec.json` declares `contracts.layerRole: "frontend-composition"` and two
`sdkDependencies`: `sdkwork-iam-backend-sdk` (`iam`) and `sdkwork-agents-backend-sdk` (`agents`),
both `backend-api` / `dual-token`. Page → module → operation ownership remains normative in the
repository review matrix; changing a data source requires updating that matrix and the component
contract together.
