# @sdkwork/enterprise-admin-h5-shell

Mobile React shell for Enterprise Admin H5.

The shell owns the login screen, overview/components pages, navigation, session composition, and mobile styles. It mounts `FilesPage` from `@sdkwork/enterprise-admin-h5-drive`, forwarding the injected `DriveUploadPort` and `DriveFilesPort` from core. The Drive page, file-list hook/service, upload hook, and upload service belong to the capability package; legacy shell Drive modules are compatibility re-exports only. The shell does not construct SDK clients, import generated SDK packages, build auth headers, or define Drive upload attribution.

The layout uses a fixed `100dvh` mobile frame with internal page scrolling, safe-area insets, full-bleed file content, and touch targets of at least 44px. Drive list loading, empty, permission-denied, error+retry, load-more, upload progress, success, failure, retry, and bootstrap error states remain explicit.

## Verification

```bash
pnpm typecheck
pnpm test
```
