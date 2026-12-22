# Enterprise Admin PC — stale Vite pre-bundle of workspace-linked SDKs

Date: 2026-12-22
Scope: `apps/sdkwork-enterprise-admin-pc/vite.config.ts` (dev-server dependency optimizer).

## Symptom

The connectors page (`AI 资源管理 → 连接器管理`) showed
`数据加载失败，请重试。 / MCP 服务暂时不可用，请稍后重试。` on both the
MCP servers and categories tabs, with **no network request** for
`/backend/v3/api/mcp/*` and `汇总加载失败` on the server summary cards.

## Root cause

`@sdkwork/mcp-backend-sdk` is a workspace link. Its generated client was
normalized on 2026-12-21 (operation namespaces moved from `mcp.mcpAdmin.*` to
`mcp.categories.*` / `mcp.servers.*`) and the console service was updated in
`937d2ad` to call the new namespaces.

Vite pre-bundles every workspace-linked SDK listed in `optimizeDeps.include`
and keys that cache on the lockfile/config only. A pre-bundle written at
2026-12-21 17:50 (before the normalization) stayed in
`apps/sdkwork-enterprise-admin-pc/node_modules/.vite/deps/@sdkwork_mcp-backend-sdk.js`
and still exposed only `McpApi.mcpAdmin` — no `categories`/`servers`.

The current app source therefore evaluated `apis.mcpAdmin.servers.list` against
an SDK object without `servers`, throwing a `TypeError` inside
`requestConnectors` before the SDK reached `fetch`. `toConnectorsServiceError`
maps that unrecognized error to `SERVER_FAILED`, which localizes to the exact
`MCP 服务暂时不可用，请稍后重试。` copy, and no request is dispatched.

The production bundle was not affected by the dev pre-bundle; it already
bundled the normalized SDK (`client.mcp.servers/categories`).

## Fix

`vite.config.ts` now fingerprints the sources of the pre-bundled
`@sdkwork/*` workspace packages (`src`, `generated`, `composed` and each
`package.json` size/mtime). The fingerprint is compared with a marker under
`node_modules/.vite/sdkwork-linked-sdk-sources.fingerprint`; when it changed,
`optimizeDeps.force` is set for the dev server start so Vite re-bundles the
linked SDKs from the current sources. The marker is written in the plugin's
`configureServer` hook (after config resolution) so every config resolution
during that startup keeps forcing the refresh; a later start with an unchanged
fingerprint reuses the cache normally.

## Verification

- `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` → `own=0`.
- Removed the marker and resolved the config twice for `serve` →
  `optimizeDeps.force === true` both times; marker is not written during config
  resolution.
- Started `pnpm exec vite --mode cloud.development` → Vite logged
  `Forced re-optimization of dependencies`; the fresh
  `node_modules/.vite/deps/@sdkwork_mcp-backend-sdk.js` exposes
  `McpApi.categories` and `McpApi.servers` and no `mcpAdmin`; the marker is
  written once the server is created.
- With the matching marker a further config resolution returns
  `optimizeDeps.force === false` (warm cache is reused).
- Connectors service tests: 35 passed (run before the concurrent login-scope
  edits to that package).

## Environment note

The fresh optimizer pass also required the sibling
`../sdkwork-ui/sdkwork-ui-pc-react` `dist/` build output (its package entry is
`./dist/index.js`); it was rebuilt locally to verify the dev-server start. That
is a sibling-repo build artifact, not a change in this repository.
