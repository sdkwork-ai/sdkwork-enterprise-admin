# @sdkwork/enterprise-admin-pc-admin-appstore

Backend-admin console support for two PC pages on the SDKWork Enterprise Admin PC surface:

- `client-downloads` — client release distribution and downloads.
- `apps` (route `/apps`, displayed as 应用管理 / Application management) — the already-published
  Appstore listing system: operator inventory, storefront visibility/lifecycle, featured
  slots, editorial collections, categories, and per-listing metrics, structured after the
  experts page (client preview / application list / featured applications / categories /
  distribution policies / usage statistics).

## Ownership

- Owning module: `sdkwork-appstore` (`@sdkwork/appstore-backend-sdk`, workspace member
  `../sdkwork-appstore/sdks/sdkwork-appstore-backend-sdk/sdkwork-appstore-backend-sdk-typescript`)
- Surface: `backend-admin` (`/backend/v3/api`)
- This package owns the console projections for Appstore data. It never constructs raw HTTP
  clients, request URLs, authentication headers, tenant selectors, or local business
  persistence, and it imports only `@sdkwork/appstore-backend-sdk` and
  `@sdkwork/enterprise-admin-pc-core`.

## SDK operations actually used

Client downloads (`createEnterpriseAdminClientDownloadsService`):

| Operation id | Generated client call | Query parameters |
| --- | --- | --- |
| `appstore.marketReleases.list` | `client.market.appstore.marketReleases.list(params)` | `release_id`, `channel_id`, `market_status`, `cursor`, `page_size` |
| `appstore.marketChannels.list` | `client.market.appstore.marketChannels.list(params)` | `channel_status`, `cursor`, `page_size` |
| `appstore.releases.list` / `.retrieve` / `.artifacts.list` | `client.releases.appstore.releases.*` | `q`, `status`, `platform`, `channel_id`, `listing_id`, cursor pagination |
| `appstore.downloadGrants.create` | `client.downloadGrants.appstore.downloadGrants.create(...)` | Server-issued short-lived single-use grant with signed URL |

Cursor pagination and server-side filters are used as published; the package adds no
client-side business filtering.

Published applications (`createEnterpriseAdminApplicationsService`):

| Operation id | Purpose |
| --- | --- |
| `appstore.listings.admin.list` / `.retrieve` | Operator inventory (keyword/status/review filters, cursor pagination) and one inventory row |
| `appstore.listings.admin.visibility.update` | Storefront visibility (`visible`/`hidden`/`featured`) |
| `appstore.listings.admin.status.update` | Lifecycle transition (`active`/`suspended`/`delisted`); reason required to suspend/delist; idempotency key per submit |
| `appstore.catalog.admin.categories.list`, `appstore.catalog.categories.create` / `.update` | Operator categories with localizations; create/update with parent, sort, status |
| `appstore.catalog.admin.featured.list`, `appstore.catalog.featured.update` | Featured slots and their upsert (listing + time window) |
| `appstore.catalog.admin.collections.list`, `appstore.catalog.collections.create` / `.update` / `.items.update` | Editorial collections, status/sort updates, member replacement |
| `appstore.metrics.listings.retrieve` | Daily metric snapshots of one listing |
| `appstore.analytics.operator.dashboard.retrieve` | Operator counters (listings, publishers, pending review) |
| `appstore.releases.list` (by `listingId`) / `.artifacts.list`, `appstore.downloadGrants.create` | Detail-drawer releases/installers and server-issued download grants |

Integration rules for the applications surface:

- Tenant scope is resolved by the owning server from the verified credential; the service
  never sends the caller's tenant/organization id.
- `downloadCount` is an i64 wire value kept as a decimal string end-to-end (API_SPEC §13.6)
  and grouped for display without `Number` conversion.
- `iconMediaResourceId` is an opaque media reference shown as text in the detail drawer;
  avatar cells render key-hashed initials instead of a fabricated icon URL.
- Downloads always go through `appstore.downloadGrants.create`; the console never builds a
  download URL, size, or checksum.
- The distribution-policies tab renders the honest unavailable state: Appstore publishes no
  tenant/member allowlist-blocklist operation (see the page/SDK matrix §8.2). Per-application
  visibility/lifecycle controls are the published narrowing path.

## Public exports

- `.` — `createEnterpriseAdminClientDownloadsService`, `createEnterpriseAdminApplicationsService`,
  their typed errors and parsers, `clientDownloadsMessagesFor`, `applicationsMessagesFor`, and
  the related types.
- `./page` — `AdminClientDownloadsPage`.
- `./applications` — `AdminApplicationsPage`.

## Wiring contract

```ts
function createEnterpriseAdminClientDownloadsService(
  apis: EnterpriseAdminClientDownloadsApis,
): EnterpriseAdminClientDownloadsService;

function createEnterpriseAdminApplicationsService(
  apis: EnterpriseAdminApplicationsApis,
): EnterpriseAdminApplicationsService;
```

`AdminClientDownloadsPage({ service, locale })` and
`AdminApplicationsPage({ service, locale })` consume the injected services only; layout and
composition stay in the app shell (`enterpriseAdminRuntime.ts` builds both services from the
single `appstoreBackendClient`, `EnterpriseAdminConsole.tsx` injects the page renderers).

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore test
```

From `apps/sdkwork-enterprise-admin-pc`:

```bash
node --test packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/*.test.mjs
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/clientDownloadsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/applicationsPage.ui.test.tsx
```
