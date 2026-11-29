# @sdkwork/enterprise-admin-h5-core

Framework-neutral runtime contracts for Enterprise Admin H5.

## Public Exports

- `.` — runtime config, routes, Drive files/upload contracts, and shared facade.
- `./sdk` — IAM/Drive client construction with one shared TokenManager.
- `./modules` — module registry contracts.
- `./host` — browser host capability inspection.
- `./session` — session normalization, storage/context ports, and IAM-backed session service.
- `./composition` — SDK, module, and host registries.

## Ownership

Core constructs generated IAM and Drive clients, initializes the canonical credential-entry bootstrap, wraps IAM credential-entry operations, validates current-session restoration, and adapts the generated Drive uploader. The application composition root supplies upload attribution from `specs/upload.declaration.json`.

The Drive files port resolves the account's personal space through the generated `spaces.list` operation, then lists nodes through `client.drive.nodes.list` with `pageSize`, `sortBy=lastModified`, `sortOrder=desc`, and the SDK `cursor`; `pageInfo.nextCursor` becomes the next page token. Entries map only SDK-returned fields (`id`, `nodeName`, `nodeType`, `contentType`, `contentLength`, `updatedAt`, `parentNodeId`) and malformed pages fail closed.

Session restoration is asynchronous and fails closed. Session commits persist normalized state before context propagation and TokenManager updates. Browser storage errors are typed and never silently treated as successful persistence.

## Verification

```bash
pnpm typecheck
pnpm test
```

Tests use Node's built-in runner and direct TypeScript imports where runtime dependencies are erasable; SDK construction wiring is also covered by source-contract checks.
