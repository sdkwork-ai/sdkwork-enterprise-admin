# @sdkwork/enterprise-admin-h5-shell

Mobile React shell for Enterprise Admin H5.

The shell owns the login screen, overview/components/files pages, upload state hook, navigation, and mobile styles. It consumes `H5SessionService` and `DriveUploadPort` from core; it does not construct SDK clients, import generated SDK packages, build auth headers, or define Drive upload attribution.

The layout uses a fixed `100dvh` mobile frame with internal page scrolling, safe-area insets, full-bleed file content, and touch targets of at least 44px. Login, upload progress, success, failure, retry, and bootstrap error states remain explicit.

## Verification

```bash
pnpm typecheck
pnpm test
```
