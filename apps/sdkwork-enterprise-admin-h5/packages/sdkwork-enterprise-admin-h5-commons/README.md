# @sdkwork/enterprise-admin-h5-commons

Shared localized copy and message lookup for Enterprise Admin H5.

The package exposes only `.`. It has no SDK, HTTP, session, or storage dependency. Shell components resolve user-facing messages through `h5Message` rather than duplicating copy in runtime services.

## Verification

```bash
pnpm typecheck
pnpm test
```
