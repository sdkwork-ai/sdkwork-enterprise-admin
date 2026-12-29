# REVIEW-20261229 — Knowledge Base Detail Dialog (Knowledgebase Alignment)

Surface: Enterprise Admin PC `/knowledge-bases`.
Owning backend: `sdkwork-knowledgebase`.

## Requirement

- Clicking a knowledge base opens a modal showing knowledge base details.
- Reference the `sdkwork-knowledgebase` workspace page and complete the real
  integration so the dialog is not a static or fabricated shell.

## Owning-module additions (`sdkwork-knowledgebase`)

The backend-admin surface previously exposed only `spaces.list`,
`spaces.members.list`, and `spaces.create`. The detail dialog needed read
operations that already existed only on the app-api surface:

- `spaces.retrieve` — `GET /backend/v3/api/knowledge/spaces/{spaceId}` returns
  one space in the caller organization lane.
- `spaces.browser.list` — `GET /backend/v3/api/knowledge/spaces/{spaceId}/browser`
  returns one bounded cursor page of the files / OKF bundle / outputs browser
  view (`KnowledgeBrowserListData`).
- `documents.content.list` — `GET /backend/v3/api/knowledge/documents/{documentId}/content`
  returns authoritative markdown content for the read-only document preview.
- New operations share the existing `knowledge.spaces.read` /
  `knowledge.platform.manage` read tier and organization-lane scoping
  (`state.for_organization`, scoped runtime stores). They are mounted on the
  backend router, declared in the route manifest, authorized by
  `KNOWLEDGE_SPACE_READ_OPERATIONS`, and projected into OpenAPI, permissions
  metadata, `apis/**` authority mirrors, and regenerated TypeScript/Rust SDKs
  for `@sdkwork/knowledgebase-backend-sdk` (59 backend operations).
- `sdkwork-routes-knowledgebase-backend-api` compile-checked; the OpenAPI
  mount/contract test (`backend_openapi_routes`) passes 7/7.

## Console integration

- `knowledgeService` adds typed projections for space retrieve, browser pages,
  document content, space members, and provider bindings; `EnterpriseAdminKnowledgeApis`
  picks only those generated SDK namespaces.
- `KnowledgeSpaceDetailDialog` (opened from a clickable list row or name button)
  renders the `sdkwork-knowledgebase`-aligned three-panel view:
  - left: Files / OKF bundle / Outputs tabs, folder breadcrumb/navigation,
    bounded cursor load-more, loading/error/empty ("This knowledge base is
    empty") states;
  - center: "No file selected" placeholder aligned with the knowledgebase page,
    or selected node metadata plus authoritative document content rendered as
    escaped preformatted text, with content loading/empty/unavailable/error+retry
    states;
  - right: live basic information (avatar, name, scope, status, creator,
    description, OKF state), engine bindings (`spaces.providerBindings.list`),
    and member roles (`spaces.members.list`) with creator/member names resolved
    through the existing batched `KnowledgeMemberDirectory` port.
- Modal accessibility: `role="dialog"`, `aria-modal`, Escape and overlay close,
  body scroll lock, close focus, labelled tablist/sections.
- Responsive CSS keeps the three-panel layout at desktop widths and collapses the
  metadata panel/sidebar at narrower breakpoints.

## Verification

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-knowledge typecheck` — 0 errors.
- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-knowledge test` — 17 passed.
- `pnpm exec vitest run packages/sdkwork-enterprise-admin-pc-admin-knowledge/tests/knowledgePages.ui.test.tsx` — 36 passed.
- `cargo check -p sdkwork-routes-knowledgebase-backend-api -p sdkwork-routes-knowledgebase-app-api --tests` — passed.
- `cargo test -p sdkwork-routes-knowledgebase-backend-api --test backend_openapi_routes` — 7 passed.
- `node tools/align-knowledgebase-openapi-standard.mjs --check`, permissions/auth/route-manifest/materialize checks — passed.
