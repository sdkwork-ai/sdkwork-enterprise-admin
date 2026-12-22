# Documentation

Canon documentation for `sdkwork-enterprise-admin`.

## Canon

- [Product PRD](product/prd/PRD.md)
- [Technical architecture](architecture/tech/TECH_ARCHITECTURE.md)
- [Component integration](components/README.md)
- [Page → Owning Module → SDK matrix](engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md)
- [Page-by-page SDK completeness audit](engineering/reviews/REVIEW-20261129-enterprise-admin-sdk-completeness.md)
- [Table adaptivity review](engineering/reviews/REVIEW-20261213-enterprise-admin-table-adaptive.md)
- [Application registration and access token review](engineering/reviews/REVIEW-20261129-enterprise-admin-app-registration.md)
- [Application access token initialization](runbooks/access-token-initialization.md)
- [Experts backend alignment](runbooks/experts-backend-alignment.md)
- [Browser access contract](browser-access-contract.md)
- [Online dev contract](online-dev-contract.md)
- [Documentation index](INDEX.yaml)
- [Auth mode and surface composition review](engineering/reviews/REVIEW-20261222-enterprise-admin-auth-mode-composition.md)

## Layout

- `product/prd/` — product requirements and problem framing.
- `product/requirements/` — requirement records (`REQ-*`).
- `architecture/tech/` — technical architecture Canon and architecture shards.
- `architecture/decisions/` — architecture decision records (`ADR-*`).
- `components/` — selected component and owning-module SDK integration records.
- `engineering/plans/` — implementation plans and evidence.
- `engineering/reviews/` — review evidence, including the page → owning module → SDK matrix.
- `guides/developer/` — developer onboarding and workflows.
- `guides/operator/` — operations and deployment guides.
- `runbooks/` — incident and recovery runbooks.
- `changelogs/` — release notes and change history.
- `migrations/` — migration plans and compatibility windows.
- `releases/` — release evidence.

## Rules

- Root `README.md` and `AGENTS.md` link to this index and both Canon documents.
- Keep each document focused and linked from its directory index.
- Do not duplicate global `sdkwork-specs` rule bodies here; link the authority instead.
- Record requirements, architecture decisions, and plans with stable ids when they become durable.
- Page data ownership is recorded in the review matrix, not restated per page in this index.

Follow `../../sdkwork-specs/DOCUMENTATION_SPEC.md`.
