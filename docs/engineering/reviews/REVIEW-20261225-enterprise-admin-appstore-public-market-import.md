# Appstore Public-Market Import (2026-12-25)

Human-owner instruction: applications must offer **从公共市场导入** (Import from public
market) mirroring the plugins/skills/experts implementations, on the application list, featured
slots/collections and categories surfaces.

## Owning module: `sdkwork-appstore`

### Operations (backend OpenAPI + regenerated SDK)

- `appstore.listings.admin.public.list` — `GET /backend/v3/api/listings/public` (`q`, `cursor`, `page_size`).
- `appstore.listings.admin.public.import` — `POST /backend/v3/api/listings/public/{listingId}/import`.
- `appstore.catalog.admin.categories.public.list` — `GET /backend/v3/api/appstore/catalog/categories/public` (`q`, `cursor`, `page_size`, `parent_category_id`, `root_only`).
- `appstore.catalog.categories.public.import` — `POST /backend/v3/api/appstore/catalog/categories/public/{categoryCode}/import`.
- `appstore.catalog.admin.featured.public.list` — `GET /backend/v3/api/appstore/catalog/featured/public` (`q`).
- `appstore.catalog.featured.public.import` — `POST /backend/v3/api/appstore/catalog/featured/public/{slotCode}/import`.
- `appstore.catalog.admin.collections.public.list` — `GET /backend/v3/api/appstore/catalog/collections/public` (`q`, `cursor`, `page_size`).
- `appstore.catalog.collections.public.import` — `POST /backend/v3/api/appstore/catalog/collections/public/{collectionCode}/import`.

### Scope and cloning semantics

- Public reads bind the verified tenant's tenant-global tier (`organization_id = 0`) and are
  declared read-only under the `base-data` allowlist in `specs/organization-global-fallback.json`
  (API_SPEC §10.4.2). Caller organization rows are never part of the public lists.
- Imports bind the caller's resolved organization exactly via `require_organization_scope`; a
  TENANT login (`organization_id = 0`) is rejected with `40304`
  (`OrganizationScopeRequired` → `OrganizationAccessDenied`). Duplicate organization-owned
  listing slug/number/app key, category code, collection code, or slot code returns `409`.
- Listing import clones the application, listing, localizations, media, category bindings
  (auto-cloning the public category ancestor chain), releases, release-note localizations and
  artifacts into new organization-owned rows. Collection and featured-slot imports reuse an
  existing organization listing by slug or auto-clone the required public member listing.
- Migration `0016_appstore_public_market_organization_scope` adds `organization_id` to
  `appstore_catalog_collection`, `..._localization`, `..._item`, and `appstore_catalog_featured_slot`,
  and moves application/listing/release/release-artifact natural keys to
  `(tenant_id, organization_id, ...)`. Postgres baseline and SQLite test baseline stay in parity.

### Console: `@sdkwork/enterprise-admin-pc-admin-appstore`

- `src/components/ApplicationPublicMarketDialog.tsx` — shared enlarged checkbox-table picker
  (kind: listing/category/featuredSlot/collection) with server cursor paging and keyword search,
  select-all/row/multi-select, per-row import and import selected, loading/empty/error-retry, and
  honest conflict / organization-login-required error copy.
- `src/pages/AdminApplicationsPage.tsx` — **从公共市场导入** entries on the application list
  toolbar, featured/collections headers, and categories toolbar; successful imports refresh the
  affected panels and toast.
- `src/services/enterpriseAdminApplicationsService.ts` — injected generated-SDK wrappers for all
  eight operations; `40304` maps to `ORGANIZATION_LOGIN_REQUIRED`, `409` to `CONFLICT`.
- `src/i18n/{zh-CN,en-US}/enterprise/applications/page.ts` — matching keys and placeholders.
- `specs/component.spec.json` — `dependencyApiSurfaces` lists the new operations.
- `docs/engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md` — row 14 and
  decision log updated; page matrix ops are reachable from the Applications service.

## Verification (recorded)

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore typecheck` — own=0.
- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-appstore test` — service tests 40/40; page
  vitest 25/25.
- `cargo test -p sdkwork-appstore-catalog-service -p sdkwork-appstore-listing-service -p sdkwork-routes-appstore-catalog-backend-api -p sdkwork-routes-listing-backend-api -p sdkwork-appstore-repository-sqlx`
  — all suites pass (includes new `public_market_import` 2/2).
- `node ../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .` — pass.
- `node ../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .` — pass.
- `pnpm check:pagination`, `node ../sdkwork-specs/tools/check-api-response-envelope.mjs --root .`,
  `pnpm db:validate`, `pnpm api:materialize:check`, `pnpm sdk:generate:check` — pass.
- Generated SDK family regenerated via `node tools/appstore_sdk_generate.mjs --generate`.
