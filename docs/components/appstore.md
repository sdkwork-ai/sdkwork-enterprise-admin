# Appstore Client Downloads

- Owning module: `sdkwork-appstore`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/appstore-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-appstore` (`@sdkwork/enterprise-admin-pc-admin-appstore`)
- Console page: `client-downloads`

Client release distribution: browse storefront releases and installer artifacts, read market distribution
records and channels, and obtain a server-issued short-lived download grant for verified artifacts.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.releases.appstore.releases.list` | Storefront release list with keyword, status, platform, channel, listing, and cursor filters |
| `client.releases.appstore.releases.retrieve` | One release record |
| `client.releases.appstore.releases.artifacts.list` | Installer artifacts of a release (platform, architecture, format, exact size, SHA-256, status) |
| `client.downloadGrants.appstore.downloadGrants.create` | Server-issued short-lived admin download grant/URL for a verified artifact |
| `client.market.appstore.marketReleases.list` | Market distribution records with `releaseId`, `channelId`, and `marketStatus` filters |
| `client.market.appstore.marketChannels.list` | Market channel directory used to resolve channel ids to channel codes |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers['client-downloads']`).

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
