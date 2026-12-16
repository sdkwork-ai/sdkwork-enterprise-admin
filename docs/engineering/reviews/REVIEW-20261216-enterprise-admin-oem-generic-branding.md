# OEM Generic Branding Review (2026-12-16)

## Objective

Remove every unnecessary hard-coded `SDKWork` brand occurrence from the
enterprise-admin console and replace it with the generic product name
(`Enterprise Admin` / `企业管理控制台`) or the selected OEM binding brand.
Authority: `sdkwork-specs/OEM_DEPLOYMENT_SPEC.md` (binding owns brand copy,
§2.2.2/§5), `sdkwork-specs/OEM_BRANDING_SPEC.md` §6 (display copy must not
hard-code one brand; resolvers fall back to a neutral shipped name) and
`sdkwork-specs/OEM_SURFACE_CONFIG_SPEC.md` (binding is the only OEM value
authority).

## Classification

Changed to generic or binding-driven:

- Brand fallbacks with no injected binding: PC `DEFAULT_CONSOLE_BRAND`
  (`Enterprise Admin`, exported and consumed by the composition root instead
  of a literal), PC shell subtitle de-duplication for the generic fallback,
  H5 `H5_DEFAULT_BRAND_NAME` (`Enterprise Admin`).
- Display copy: PC/H5 app and shell i18n titles, sidebar footer product name
  (`sdkworkEnterprise` key renamed to `productName`), document titles,
  dashboard/overview plan and eyebrow labels, components registry title,
  settings client-name default and its localized sample map, H5/MP/Flutter
  message catalogs (Flutter `shell_localizations.dart` regenerated with
  `scripts/generate-i18n.mjs`, not hand-edited).
- Document heads and static titles: PC/H5 `index.html`, mini-program
  `app.json`/`sitemap.json`.
- Error messages naming the product (PC Vite proxy, H5/MP runtime config,
  H5 root element) — env-var names inside those messages are unchanged.
- Manifests: root and PC/H5/Flutter/MP `agent.app.config.json`
  `name`/`displayName`/`description`/release-note copy; hard-coded
  `vendor: "SDKWork"` removed (vendor comes from the binding at runtime).
- Contracts: every `specs/component.spec.json` `displayName`.
- Package metadata and docs: root/PC/H5 `package.json` descriptions, Flutter
  `pubspec.yaml` description, package README headings/intros, root README,
  PRD, technical architecture, capability doc, `etc/README.md`, nginx
  comments (including the `aidaxuesheng` edge configs, which previously
  named the wrong brand), inert API assembly display names.

Retained intentionally (necessary technical/platform identifiers, per
`OEM_BRANDING_SPEC.md` §8 and `OEM_DEPLOYMENT_SPEC.md` §1/§5):

- Application-family identity: `sdkwork-enterprise-admin` app key, surface
  ids, package names (`@sdkwork/*`, `sdkwork-enterprise-admin-*`), topology
  and container identifiers, store/CDN URLs. Renaming these is a migration,
  not a branding edit.
- Normative env/wire vocabulary: `SDKWORK_OEM*`, `VITE_SDKWORK_*`,
  `SDKWORK_ACCESS_TOKEN`, `SDKWORK_DEPLOY_APPLICATION_ID*`, binding
  `kind` strings, `../sdkwork-specs` links, `.sdkwork/` directory.
- The default `sdkwork` OEM binding itself (`etc/oem/sdkwork/oem.json`,
  catalog label): `SDKWork` is that binding's own brand, and the materialized
  topology/client env generated from it is unchanged.
- Platform references in standards/agent-entrypoint text, the `LICENSE`
  copyright, dated engineering reviews, and the canonical Flutter TLS file
  (`lib/bootstrap/sdkwork_tls_trust.dart`), which must stay byte-identical
  (`pnpm check:flutter-tls`).
- Generated SDK type names imported from owning modules (e.g.
  `SdkworkAppClient`) — upstream contract vocabulary, renamed only there.

## Gate

`tests/oem-generic-branding.test.mjs` (runs under root `pnpm test`) fails
when production display sources contain a hard-coded `SDKWork` brand literal
or a standalone `SDKWORK` token, or when any application manifest /
component contract display field names a brand. Env-var literals such as
`VITE_SDKWORK_API_BASE_URL` remain allowed.

## Verification (2026-12-16, on pre-existing dirty tree, layered edits only)

- `node --test tests/oem-generic-branding.test.mjs tests/oem-branding.test.mjs` plus H5 commons/core and PC shell brand tests — 16 passed.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-shell/tests/accountMenu.ui.test.tsx packages/sdkwork-enterprise-admin-pc-shell/tests/localeSwitch.ui.test.tsx` — 11 passed.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` — own-scope 0 errors (21 projects).
- `pnpm --dir apps/sdkwork-enterprise-admin-h5 typecheck` — own-scope 0 errors (5 projects).
- `pnpm --dir apps/sdkwork-enterprise-admin-mini-program test` — 84 passed.
- `node scripts/generate-i18n.mjs --check` (Flutter root) — exit 0; `flutter test packages/sdkwork_enterprise_admin_flutter_mobile_shell/test` — 16 passed; `dart format --set-exit-if-changed` on changed Dart files — 0 changed.
- `node --test tests/repository-contract.test.mjs` — 40 passed.
- `pnpm check:oem` — ok (3 bindings, 10 resolved profiles); `pnpm check:manifest` — ok; `pnpm api:assembly:validate` — passed (0 route crates); `pnpm check:flutter-tls` — passed.

Residual: Flutter and mini-program titles are generic literals (their
runtime configs do not yet project `SDKWORK_BRAND_NAME` into the shell);
PC/H5 already resolve the binding brand. Wiring brand projection into
Flutter/MP shells is a follow-up feature, not required for the generic
(oem-neutral) state.
