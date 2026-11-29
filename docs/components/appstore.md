# Appstore Client Downloads

- Owning module: `sdkwork-appstore`
- Integration kind: owning-module backend SDK
- SDK package: `@sdkwork/appstore-backend-sdk`
- API surface: backend-api
- Credential mode: dual-token
- Consuming admin package: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-appstore` (`@sdkwork/enterprise-admin-pc-admin-appstore`)
- Console page: `client-downloads`

Client release distribution: browse client release records and the market channel directory, filter by release id, channel id, and market status, and page through server cursors.

## Operations Used

| SDK operation | Purpose |
| --- | --- |
| `client.market.appstore.marketReleases.list` | Cursor-paginated market release list with `releaseId`, `channelId`, and `marketStatus` filters |
| `client.market.appstore.marketChannels.list` | Market channel directory used to resolve channel ids to channel codes |

## Runtime Wiring

- Client construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts`.
- Service construction: `apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts`.
- Page injection: `apps/sdkwork-enterprise-admin-pc/src/EnterpriseAdminConsole.tsx` (`pageRenderers['client-downloads']`).

## Integration Rules

- The service publishes only `listReleases` and `listChannels`; release artifact inventory and download URL resolution are not exposed by the backend admin API and are not invented.
- The page shows an explicit unavailable note for installer/artifact data instead of a fabricated download button, URL, size, or checksum.
- Market statuses normalize both lowercase codes and serde variant names from the owning module into one canonical union; unknown values reject the payload.
- Server cursors are forwarded unchanged; no client-side business filtering is added.

## Known Owning-Module Gap

`sdkwork-appstore` backend-admin API publishes market release and channel reads only. True installer downloads require either a backend-admin release/artifact read plus download resolution, or an approved app-SDK import for this page; the page stays honest until one is decided.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore test
node --test tests/repository-contract.test.mjs
```

See `../../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md` and the [page SDK matrix](../engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md).
