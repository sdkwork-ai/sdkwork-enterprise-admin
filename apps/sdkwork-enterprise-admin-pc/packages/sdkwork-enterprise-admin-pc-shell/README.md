# @sdkwork/enterprise-admin-pc-shell

React administration shell for the Enterprise Admin PC surface.

## Ownership

- Responsive shell layout and workspace navigation.
- Lazy-loaded overview, components, and files pages.
- Drive upload interaction state and accessible upload feedback.
- Adapter from the injected Drive app SDK client to the core upload port.

The package receives runtime status, session state, and an optional `DriveUploadPort`. It does not construct SDK clients or read runtime environment variables.

## Verification

```bash
pnpm --filter @sdkwork/enterprise-admin-pc-shell typecheck
pnpm --filter @sdkwork/enterprise-admin-pc-shell test
```

See `specs/component.spec.json` for the machine-readable contract.
