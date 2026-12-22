# Appstore Client Downloads & Published Applications

- Owning module: `sdkwork-appstore`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/appstore-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-appstore` (`@sdkwork/enterprise-admin-pc-admin-appstore`)
- Console pages: `client-downloads`, `apps` (route `/apps`, displayed as 应用管理 / Application management; the former `/buddy-apps` URL canonicalizes to it)

Client release distribution: the page opens with the latest published client and per-platform installer
cards (the device's matching platform is recommended) so a visitor can download in one step. Earlier
published versions are listed separately; internal ids, checksums, release states, and market
distribution records are disclosed progressively (file details, technical details, and the collapsed
management view). Every installer still comes from the owning module's artifact inventory, and every
download link is a server-issued short-lived grant for a verified artifact.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.releases.appstore.releases.list` | Storefront release list with keyword, status, platform, channel, listing, and cursor filters |
| `client.releases.appstore.releases.retrieve` | One release record |
| `client.releases.appstore.releases.artifacts.list` | Installer artifacts of a release (platform, architecture, format, exact size, SHA-256, status) |
| `client.downloadGrants.appstore.downloadGrants.create` | Server-issued short-lived admin download grant/URL for a verified artifact |
| `client.market.appstore.marketReleases.list` | Market distribution records with `releaseId`, `channelId`, and `marketStatus` filters |
| `client.market.appstore.marketChannels.list` | Market channel directory used to resolve channel ids to channel codes |

## Published Applications Operations Used

The `apps` page (route `/apps`, 应用管理, experts-page IA: client preview / application list / featured
applications / categories / distribution policies / usage statistics) consumes the already-published
listing system of the same owning module:

| SDK operation | Purpose |
| --- | --- |
| `client.listings.appstore.listings.admin.list` | Operator inventory with keyword, status, review-status, publisher, and cursor filters |
| `client.listings.appstore.listings.admin.retrieve` | One operator inventory row for the detail drawer |
| `client.listings.appstore.listings.admin.visibility.update` | Storefront visibility (`visible`/`hidden`/`featured`) |
| `client.listings.appstore.listings.admin.status.update` | Lifecycle transition (`active`/`suspended`/`delisted`); reason required to suspend/delist, idempotency key per submit |
| `client.catalog.appstore.catalog.admin.categories.list` | Operator categories (every non-deleted status) with localizations |
| `client.catalog.appstore.catalog.categories.create` / `.update` | Category create (code may be backend-derived) and update (localized names, parent, sort, status) |
| `client.catalog.appstore.catalog.admin.featured.list` | Featured slots for operators |
| `client.catalog.appstore.catalog.featured.update` | Upsert one featured slot (listing + time window + slot status) |
| `client.catalog.appstore.catalog.admin.collections.list` | Editorial collections with localizations and items |
| `client.catalog.appstore.catalog.collections.create` / `.update` / `.items.update` | Collection create, status/sort update, and member replacement |
| `client.metrics.appstore.metrics.listings.retrieve` | Daily metric snapshots of one listing |
| `client.analytics.appstore.analytics.operator.dashboard.retrieve` | Operator counters (listings, publishers, pending review) |
| `client.releases.appstore.releases.list` / `.artifacts.list` | Releases of one listing and their installer artifacts (detail drawer) |
| `client.downloadGrants.appstore.downloadGrants.create` | Server-issued short-lived download grant/URL for a verified artifact |

Rules: tenant scope is resolved by the owning server from the verified credential (the console never
sends its own tenant/organization id); `downloadCount` is an i64 wire value kept as a decimal string
end-to-end (API_SPEC §13.6) and grouped for display without `Number` conversion;
`iconMediaResourceId` is an opaque media reference shown as text, never built into a URL; the
distribution-policies tab renders the honest unavailable state because Appstore publishes no
tenant/member allowlist-blocklist operation (see the page/SDK matrix §8.2).
Catalog categories are organization-partitioned since the owning module's migration `0015`
(2026-12-22): an ORGANIZATION login lists and edits only its own organization's categories and a
TENANT login lists and edits only the tenant-global (`organization_id = 0`) categories; the console
never sends an organization selector.

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers['client-downloads']`, `pageRenderers['apps']`).

## Integration Rules

- Downloads always go through the owning module's `appstore.downloadGrants.create`; the console never
  constructs a download URL, size, checksum, or expiry itself.
- The grant is tenant/organization scoped, user-attributed, single-use, and short-lived in the owning
  module; the page displays only what the grant response returns and never logs the URL.
- Artifact DTOs intentionally omit internal storage identifiers; unknown or non-published records are
  rejected by the module, not repaired in the console.
- Market statuses normalize both lowercase codes and serde variant names into one canonical union; unknown
  values reject the payload.
- Server cursors are forwarded unchanged; no client-side business filtering is added.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the
[page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
