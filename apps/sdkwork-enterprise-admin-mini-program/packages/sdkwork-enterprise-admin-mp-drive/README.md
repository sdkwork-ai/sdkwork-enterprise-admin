# Enterprise Admin Mini Program Drive

The `drive` capability owns image selection and attachment upload use cases for the WeChat mini program. It receives `MpMediaHost` and `DriveUploadPort` through constructor injection and exposes only `DriveCapability` plus the upload-port factory from its package root.

The application composition root binds attribution from `specs/upload.declaration.json`. The capability adapter calls only the generated SDK uploader through the core-owned client boundary; it does not construct HTTP clients, manage credentials, access `wx.*`, or implement provider lifecycle operations.

## Verification

```bash
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-drive typecheck
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-drive test
```
