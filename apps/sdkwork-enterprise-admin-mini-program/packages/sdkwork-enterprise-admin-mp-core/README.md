# @sdkwork/enterprise-admin-mp-core

Framework-neutral runtime contracts for the Enterprise Admin native WeChat mini program.

## Public Exports

- `.` — runtime config, route contributions, Drive files/upload contracts, and shared facade.
- `./sdk` — generated IAM/Drive client construction with one shared TokenManager.
- `./modules` — module registry contract.
- `./host` — storage, page, navigation, media, and WeChat-code port interfaces.
- `./session` — session normalization and IAM-backed session service.
- `./composition` — SDK, module, and composition registries.

## Ownership

Core is the only authored package that constructs generated SDK clients or creates a TokenManager. `createMpSdkClients()` passes the same instance to IAM and Drive. The session service receives that instance, persists normalized sessions before mutating runtime state, and restores the public application token on failed restore or logout.

Cached restore normalizes persisted WeChat storage; it does not perform or claim network current-session validation. Core defines the Drive upload and files ports and their result types but does not implement uploads, listing transport, or platform APIs. `createDriveFilesPort()` resolves the account's personal space through the generated `spaces.list` operation, then lists nodes through `client.drive.nodes.list` with `pageSize`, `sortBy=lastModified`, `sortOrder=desc`, and the SDK `cursor`; `pageInfo.nextCursor` becomes the next page token. Entries map only SDK-returned fields and malformed pages fail closed. `@sdkwork/enterprise-admin-mp-drive` owns the generated uploader adapter and Drive use cases. Route contributions describe the four root-package page projections without API URLs or SDK method names.

## Verification

```bash
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-core typecheck
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-core test
```
