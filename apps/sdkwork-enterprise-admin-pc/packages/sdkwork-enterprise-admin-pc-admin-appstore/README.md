# @sdkwork/enterprise-admin-pc-admin-appstore

Backend-admin console support for the `client-downloads` page on the SDKWork Enterprise Admin PC
surface.

## Ownership

- Owning module: `sdkwork-appstore` (`@sdkwork/appstore-backend-sdk`, workspace member
  `../sdkwork-appstore/sdks/sdkwork-appstore-backend-sdk/sdkwork-appstore-backend-sdk-typescript`)
- Surface: `backend-admin` (`/backend/v3/api`)
- This package owns the console projection for Appstore client release distribution records. It
  never constructs raw HTTP clients, request URLs, authentication headers, or local business
  persistence, and it imports only `@sdkwork/appstore-backend-sdk` and
  `@sdkwork/enterprise-admin-pc-core`.

## SDK operations actually used

Both operations are read-only and verified against the generated client
(`generated/server-openapi/src/sdk.ts`, `src/api/market.ts`):

| Operation id | Generated client call | Query parameters |
| --- | --- | --- |
| `appstore.marketReleases.list` | `client.market.appstore.marketReleases.list(params)` | `release_id`, `channel_id`, `market_status`, `cursor`, `page_size` |
| `appstore.marketChannels.list` | `client.market.appstore.marketChannels.list(params)` | `channel_status`, `cursor`, `page_size` |

`marketReleases.list` returns `SdkWorkPageData` (`items` are the owning module's `MarketRelease`
projections; `pageInfo` is `PageInfo`). `marketChannels.list` returns `SdkWorkPageData` (`items` are
`MarketChannel` records). Cursor pagination and server-side filters are used as published; this
package adds no client-side business filtering.

## Owning-module read gap (recorded, not worked around)

The Appstore **backend admin API** (`apis/backend-api/store/openapi.yaml`) publishes no client
release/artifact read capability. Its release-related operations are limited to
`appstore.marketReleases.list` / `appstore.marketReleases.sync` and `appstore.marketChannels.*`;
`appstore.listings.admin.*` only lists/retrieves listing metadata.

The following operations the `client-downloads` page needs exist only in the Appstore **app API**
(`apis/app-api/store/openapi.yaml`, consumed through `@sdkwork/appstore-app-sdk`), not in the
backend admin SDK this package is required to consume:

- `appstore.releases.retrieve` — retrieve one client release for a listing.
- `appstore.listings.releases.list` / `appstore.listings.releases.history.list` — list releases of a
  listing.
- `appstore.releases.artifacts.create` — attach artifact metadata.
- `appstore.downloadGrants.create` / `appstore.downloadGrants.consume` — issue and consume a
  download grant.

No backend-admin operation lists release artifacts (`platform`, `architecture`, `package_format`,
`file_size_bytes`, `checksum_sha256`) and none resolves a download URL. This package therefore
**does not fabricate downloads**: the page renders the real `appstore.marketReleases.list` records,
and every artifact/download surface renders an explicit localized "unavailable" state with the
reason. `resolveDownloadUrl`, `listArtifacts` and `retrieveRelease(id)` are intentionally not
implemented, because no owning-module read operation backs them. Repairing the gap belongs to the
`sdkwork-appstore` module (extend its backend API authority, implement and test it, regenerate the
SDK) followed by a dependency bump and wiring change in this repository.

## Public exports

- `.` — `createEnterpriseAdminClientDownloadsService`, `EnterpriseAdminClientDownloadsServiceError`,
  `EnterpriseAdminClientDownloadsValidationError`, `parseClientRelease`, `parseClientChannel`,
  `clientDownloadsMessagesFor`, and the related types.
- `./page` — `AdminClientDownloadsPage`.

## Wiring contract

```ts
interface EnterpriseAdminClientDownloadsApis {
  readonly marketReleases: Pick<SdkworkBackendClient['market']['appstore']['marketReleases'], 'list'>;
  readonly marketChannels: Pick<SdkworkBackendClient['market']['appstore']['marketChannels'], 'list'>;
}

function createEnterpriseAdminClientDownloadsService(
  apis: EnterpriseAdminClientDownloadsApis,
): EnterpriseAdminClientDownloadsService;
```

`AdminClientDownloadsPage({ service, locale })` consumes the injected service only; layout and
composition stay in the app shell.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore test
```

From `apps/sdkwork-enterprise-admin-pc`:

```bash
node --test packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/*.test.mjs
pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-appstore/tests/clientDownloadsPage.ui.test.tsx
```
