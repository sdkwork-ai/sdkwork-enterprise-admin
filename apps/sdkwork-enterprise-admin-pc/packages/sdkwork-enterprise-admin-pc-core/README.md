# @sdkwork/enterprise-admin-pc-core

Framework-neutral contracts and helpers for the Enterprise Admin PC surface.

## Ownership

- Runtime component status and optional configuration normalization.
- Workspace navigation metadata.
- Drive upload port, progress, and result contracts.
- Upload percentage calculation using `@sdkwork/utils`.

This package does not construct SDK clients, perform HTTP requests, or import React.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-core typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-core test
```

See `specs/component.spec.json` for the machine-readable contract.
