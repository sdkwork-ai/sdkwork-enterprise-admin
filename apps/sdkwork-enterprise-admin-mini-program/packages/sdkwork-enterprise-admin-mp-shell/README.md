# @sdkwork/enterprise-admin-mp-shell

Page projection and presentation for the Enterprise Admin native WeChat mini program.

The package exposes only `.`. `createMpPageFactory()` consumes injected runtime config, navigation, session, and Drive capability ports. It owns login/sign-out interactions, authentication redirects, component filtering, upload presentation state, retry, and route navigation without calling `wx.*`, constructing SDK clients, or assembling auth headers.

The files page calls `DriveCapability.uploadImage()`. Image selection, upload-port orchestration, and the generated uploader adapter belong to `@sdkwork/enterprise-admin-mp-drive`; the composition root binds attribution from the authored upload declaration. The service module remains a thin public re-export for existing shell consumers and contains no Drive business implementation.

## Verification

```bash
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell typecheck
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell test
```
