# REVIEW-20261229 — Knowledge Base Avatar And Creator Column

Surface: Enterprise Admin PC `/knowledge-bases`.
Owning backend: `sdkwork-knowledgebase` (`knowledge.spaces.list`, `knowledge.spaces.create`).

## Requirement

- Knowledge bases render a persisted knowledge-base avatar/icon (`知识库头像`).
- The list adds a Creator (`创建者`) column that shows the creator's member name.

## Owning-module changes (`sdkwork-knowledgebase`)

- `kb_space.icon VARCHAR(64)` persists the short avatar/icon glyph. Folded into
  the PostgreSQL baseline with idempotent migration
  `database/migrations/postgres/0013_knowledge_space_icon.up.sql` and the SQLite
  fixture mirror migration.
- `KnowledgeSpace.icon`, `CreateKnowledgeSpaceRequest.icon`, and
  `UpdateKnowledgeSpaceRequest.icon` are part of the authored contract.
  `KnowledgeSpace.createdBy` is serialized as a decimal string per the int64 wire
  standard so the console can resolve the creator identity.
- Service validation accepts a bounded icon/emoji token and rejects `data:` URLs,
  `://` media URLs, and slash-prefixed paths (`TECH_ARCHITECTURE.md` media
  boundary).
- Repositories project and persist `icon` in every space query; group-managed
  spaces and legacy rows decode `icon` as `NULL`.
- `sdkwork-knowledgebase-backend-sdk` and `sdkwork-knowledgebase-app-sdk`
  OpenAPI authorities and generated TypeScript/Rust transports were regenerated
  through `tools/knowledgebase_sdk_generate.mjs`; `apis/**` authority mirrors
  were materialized through `tools/materialize-apis-authority.mjs`.

## Console changes

- `KnowledgeSpaceSummary` projects `icon` and `createdBy`; `createSpace` sends
  the selected trimmed `icon`.
- `KnowledgeBasesPage` adds the Avatar and Creator columns. The create drawer
  offers the shared predefined emoji/avatar options, sends the chosen icon, and
  refreshes the list after creation.
- The Knowledgebase PC app bridge (`sdkwork-knowledgebase-pc`) now reads the
  server-projected `KnowledgeSpace.icon` when building its sidebar entry and
  writes the selected icon through `knowledge.spaces.create`/`spaces.update`,
  with the existing local registry icon retained only as a legacy fallback.
- Creator member names are resolved in one bounded batch for the loaded page
  through the injected `KnowledgeMemberDirectory` port
  (`enterpriseAdminRuntime`): the organization roster exact-user-id batch for
  organization sessions, then the IAM tenant user directory for tenant sessions
  or roster degradation. No member request is issued per row. Directory failure
  renders the localized unknown-member label while the list stays usable.

## Verification

- `cargo test -p sdkwork-knowledgebase-contract --test space_contract` — 9 passed.
- `cargo test -p sdkwork-intelligence-knowledgebase-service --test space_access` — 11 passed.
- `cargo check` on contract/service/repository/app-api/backend-api crates and tests — passed.
- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-knowledge typecheck` — 0 errors.
- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-knowledge test` — 16 passed.
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx` — 33 passed.
- `pnpm --dir apps/sdkwork-enterprise-admin-pc typecheck` — own=0 across 25 projects.
- `pnpm exec vitest run tests/enterpriseAdminRuntime.ui.test.ts` — 1 passed.
- `node --test tests/repository-contract.test.mjs` — 41 passed; `node --test apps/sdkwork-enterprise-admin-pc/tests/i18n.test.mjs` — 2 passed.
- `sqlite_fixture_parity`: column parity passed; the pre-existing functional-index
  parity assertion (`sqlite_indexes_cover_postgres_functional_indexes`) still
  lists the reference indexes from earlier baseline work and is untouched by this
  change (the new migration adds no index).
