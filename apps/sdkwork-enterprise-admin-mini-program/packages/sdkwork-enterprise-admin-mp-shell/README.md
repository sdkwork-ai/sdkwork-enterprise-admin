# @sdkwork/enterprise-admin-mp-shell

Page projection and Drive upload orchestration for the Enterprise Admin native WeChat mini program.

The package exposes only `.`. `createMpPageFactory()` consumes injected runtime config, media, navigation, session, and upload ports. It owns login/sign-out interactions, authentication redirects, component filtering, image selection, upload state, retry, and route navigation without calling `wx.*`, constructing SDK clients, or assembling auth headers.

`createDriveUploadPort()` delegates only to `client.uploader.uploadAttachment`. This package owns the stable resource type, resource id, scene, and source constants. It does not implement presigning, object keys, provider upload sessions, upload parts, bucket access, or provider SDK flows. The returned `uploadSessionId` is generated Drive result data.

## Verification

```bash
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell typecheck
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell test
```
