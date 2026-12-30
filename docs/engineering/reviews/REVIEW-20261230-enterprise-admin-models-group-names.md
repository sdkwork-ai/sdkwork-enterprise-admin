# Enterprise Admin Models — Client Model Group Names (2026-12-30)

Request (human owner): customize and localize every client model group name shown in the
model selector preview (`/models` → Client download strategy → Model selector preview), fix
and optimize the backend database design, and deliver the complete backend → API/SDK →
frontend flow.

## Ownership

- Frontend consumer: `apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models`.
- Owning backend/API/DB module: `../sdkwork-cloudrouter` (`sdkwork-cloudrouter-router-service`
  and its database/schema registry/OpenAPI/SDK chain). This repository remains frontend-only.
- Operations used: generated `cloudrouter-backend-sdk` `ai.modelProviderSettings.retrieve`
  (`GET /backend/v3/api/ai/model_provider_settings`) and
  `ai.modelProviderSettings.update` (`PUT /backend/v3/api/ai/model_provider_settings`); client
  projection consumes `GET /app/v3/api/ai/model_provider_config` (`AppModelProvider`).

## Backend / database design

- New table `ai_model_provider_group_name` (migration `0086_model_provider_group_name`),
  tenant/organization-scoped with standard `tenant_entity` lifecycle columns, one active row
  per `(tenant_id, organization_id, provider_key)`:
  - `provider_key VARCHAR(64) NOT NULL` — normalized supplier/provider code, or reserved
    `organization_pool` for the organization-level pool group.
  - `display_name VARCHAR(128) NOT NULL` — base label.
  - `display_name_i18n JSONB NOT NULL DEFAULT '{}'::jsonb` — locale → localized label map.
  - checks: tenant scope, `provider_key` pattern `^[a-z0-9][a-z0-9_-]{0,63}$`, display name
    length 1-128; unique active `(tenant_id, organization_id, provider_key)`; lookup index
    `(tenant_id, organization_id, status, provider_key)`.
- Baseline, database contract (`schema.yaml`, `table-registry.json`, `database.manifest.json`,
  prefix registry), schema manifest, OpenAPI schema components and Flyway audit stay in sync.
- The client pool group name is decoupled from `ai_upstream_account_group.group_name`; its
  canonical fallback is `Organization model pool` with localized `zh-CN: 组织模型池`, so the
  preview and the actual served client document agree.
- `model_provider_settings` GET returns `downloadStrategy` + `groups[]`; PUT accepts optional
  `groups[]` (omitted preserves current names; an array replaces them transactionally). Inputs
  are normalized/validated: at most 64 groups, unique lowercase provider keys, base name 1-128
  chars, at most 32 locales with ASCII locale keys and 1-128 char non-empty values.
- App `model_provider_config` projects each provider's custom base name and full
  `displayNameI18n` map; per-upstream fallbacks use supplier `display_name` /
  `display_name_i18n`; the document content hash and `updatedAt` include group-name rows so
  ETag-backed clients refresh on rename.

## Frontend

- `enterpriseAdminModelGroupsService` parses/validates `groups[]` and dispatches them through
  the generated SDK request contract; legacy calls without `groups` remain valid.
- `modelProviderPreview` resolves localized names for the active console locale (exact locale,
  then primary language, then base `displayName`, then fallback).
- `DownloadStrategyPanel` renders an editable base name + `en-US` + `zh-CN` localized names for
  the organization pool and active upstream groups, updates the preview live, validates before
  dispatch, preserves untouched/other-locale overrides, and shows save/error feedback.
- `en-US` / `zh-CN` catalogs carry matching keys.

## Verification evidence

- Cloud Router schema/database/OpenAPI/SDK generation chain re-run; TypeScript SDK built.
- Cloud Router router-service API tests: `app_model_provider_setting_api` (new),
  `app_model_provider_config_api`.
- Enterprise Admin models package: `node --test tests/*.test.mjs`, targeted Vitest UI/strategy
  tests including localization/validation, and `pnpm --dir apps/sdkwork-enterprise-admin-pc
  typecheck` (owned sources).
