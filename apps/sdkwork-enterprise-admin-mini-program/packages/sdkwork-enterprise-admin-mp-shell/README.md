# @sdkwork/enterprise-admin-mp-shell

Page projection and presentation for the Enterprise Admin native WeChat mini program.

The package exposes only `.`. `createMpPageFactory()` consumes injected runtime config, navigation, session, Drive capability, and Drive files ports. It owns login/sign-out interactions, authentication redirects, component filtering, files listing/load-more state, upload presentation state, retry, and route navigation without calling `wx.*`, constructing SDK clients, or assembling auth headers.

The files page calls `DriveCapability.uploadImage()` and the injected `DriveFilesPort.list()` port. Image selection, upload-port orchestration, and the generated uploader adapter belong to `@sdkwork/enterprise-admin-mp-drive`; the files port is provided by core and bound by the composition root. Listing renders only SDK-returned rows, keeps the cursor page token in page state, fails closed with localized retry, and refreshes after a successful upload. No file business records are persisted locally. The service module remains a thin public re-export for existing shell consumers and contains no Drive business implementation.

## Verification

```bash
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell typecheck
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell test
```
