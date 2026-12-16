# Observability Duration Sorting (2026-12-16)

## Request

耗时列支持点击排序：最耗时倒序排列、升序排列，并提供灵活的排序方式设置。

## Why the owning module changed first

`requestLogs.list` published no sort parameter, and sorting a downloaded
page in the browser would only order that page (the globally slowest
requests would not surface) while violating `PAGINATION_SPEC.md` §8
(no client-side slicing/sorting as a substitute for server pagination).
Per the frontend-only boundary, the operation was repaired in the owning
module `sdkwork-log`, its SDK regenerated, and only then wired here.

## Owning module (`sdkwork-log`)

- Contract: `requestLogs.list` gains the standard `sort` query parameter
  (`API_SPEC.md` §14.1.1 / §16.5): comma-separated API field names
  (`createdAt`, `durationMs`, `statusCode`), `-` prefix descending, at
  most 3 fields, no field repeated; unsupported values are rejected.
  Default order stays `-createdAt`, now documented on the operation.
- Core: `RequestLogSort` / `RequestLogSortField` / `RequestLogSortDirection`
  on `RequestLogListQuery` (additive, default-preserving), with the wire
  grammar parser `RequestLogSort::parse_list`.
- Store: sort keys are pushed to SQL `ORDER BY` in both SQLite and
  PostgreSQL from the closed enum (no caller text reaches SQL). Nullable
  fields pin `NULLS LAST` in both directions so an unrecorded duration
  reads neither as slowest nor fastest; a unique tie-breaker
  (`created_at DESC, id DESC`, or `id DESC` when `createdAt` is a key)
  keeps pages stable. Keyset paging remains defined for the default order
  only — with a custom sort the rows are ordered but not seeked.
- Regenerated: `apis/backend-api/log/openapi.json` (materialize test) and
  `@sdkwork/log-backend-sdk` (`pnpm sdk:generate:backend`; generated diff
  is the `sort` parameter only). Generator verification
  (`publish-core check` + `build`) passes.

## Console integration

- Service (`enterpriseAdminObservabilityService.ts`): structured
  `sort: { field, direction }[]` on the list query only (the aggregate
  publishes no order), validated (known fields, `asc`/`desc`, ≤3, no
  repeats) and serialized to the wire clause (`-durationMs` slowest
  first). Empty/omitted sort sends no parameter.
- Page: Time, Status, and Duration headers are buttons cycling
  descending → ascending → default order (activating a new column starts
  descending; the time column starts from its effective default
  descending). `aria-sort` on the header cell carries the effective
  state, the button label names the next action, and sorting resets to
  page 1. Reset-filters also restores the default order.

## Evidence

- `sdkwork-log`: `cargo test -p sdkwork-log-core -p sdkwork-log-store-sqlx`
  (incl. new duration desc/asc + unrecorded-last + status sort + paged
  walk store test), `cargo test -p sdkwork-routes-log-backend-api`
  (incl. new sort parse/reject route tests and the OpenAPI authority
  contract), clippy `-D warnings` on the touched crates — all pass.
- `sdkwork-enterprise-admin`: observability package tests (service sort
  mapping/validation + page header-cycle UI test with server-ordered
  rows) and typecheck pass.

Note: `sdkwork-log`'s `RequestLogStore` query struct gained an additive,
default-preserving field; its human-review rule for store-contract changes
is recorded here for the reviewer.
