# @sdkwork/enterprise-admin-h5-drive

Enterprise Admin H5 Drive capability (`drive`).

This package owns the files page, upload state hook, and upload service. The service receives the core `DriveUploadPort`, delegates uploads to that injected port, forwards progress/options, and maps failures to safe localized copy. The application composition root remains the only owner of SDK construction and declaration-derived upload attribution.

Consume only the package root export. The shell mounts `FilesPage` and keeps navigation, layout, and session composition; it does not own Drive business behavior. No raw HTTP, auth headers, presign/object-key logic, provider lifecycle, or generated SDK imports belong here.

## Verification

```bash
pnpm typecheck
pnpm test
```
