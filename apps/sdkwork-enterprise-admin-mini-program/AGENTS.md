# Enterprise Admin Mini Program Agent Guidelines

## SDKWORK Soul

Read `../../../sdkwork-specs/SOUL.md` before work. Standards before memory, dictionary before context, evidence before completion, stop on ambiguity.

## SDKWORK Standards

<!-- SDKWORK-PROGRESSIVE-LOADING: v1 -->
Resolve this standards root once and use it as the global authority for the current task:

- `../../../sdkwork-specs/README.md`
- `../../../sdkwork-specs/SOUL.md`
- `../../../sdkwork-specs/AGENTS_SPEC.md`

Read only the relevant README task-matrix row or navigation heading, then load the selected authority sections.
<!-- /SDKWORK-PROGRESSIVE-LOADING: v1 -->


## Scope And Identity

This root is the native WeChat mini-program surface for `sdkwork-enterprise-admin`. `agent.app.config.json` owns local identity and release declarations; the repository root manifest and `specs/components.selected.json` remain application and component-selection authorities.

The runtime is native WeChat (`mini-program` / `weixin-mini-program`, platform `MP_WEIXIN`). The manifest value `APP_UNIAPP` is a closed-set compatibility value and does not authorize uni-app source or dependencies.

## Local Dictionary

- `src/` — thin native bootstrap, route projections, and generated runtime output.
- `packages/sdkwork-enterprise-admin-mp-core/` — runtime config, routes, SDK/session composition, and Drive upload port.
- `packages/sdkwork-enterprise-admin-mp-commons/` — localized message fragments.
- `packages/sdkwork-enterprise-admin-mp-shell/` — page state and upload orchestration over injected ports.
- `packages/sdkwork-enterprise-admin-mp-host/` — the only package permitted to access `wx.*`.
- `config/mini-program/` — ten public runtime source profiles.
- `config/components/` — selected IAM, Appbase, and Drive integration settings.
- `specs/` — application and package component contracts.
- `etc/` — deployment descriptor and profile index.
- `tests/` — surface contract and package tests.

## Application Identity

Read `agent.app.config.json` for application identity, registration, SDK/API inventory, release metadata, or app-owned capabilities. Read `etc/` for concrete environment, Base URL, bind, topology, and deployment values; the app manifest is not runtime configuration authority.

## Local Dictionary Structure

Use `AGENTS.md` as the local routing entrypoint; read `.sdkwork/`, `specs/`, `etc/`, and `docs/` only when the current task reaches the workflow, contract, source configuration, or documentation each location governs. Only independently deployable roots own `etc/`.

## Code Style Rules

Use `../../../sdkwork-specs/CODE_STYLE_SPEC.md` and `../../../sdkwork-specs/NAMING_SPEC.md` for authored changes, then load only the language or framework authority touched by the current task.

## Build, Test, and Verification

<!-- SDKWORK-VERIFICATION-ROUTING: v1 -->
Choose only the narrowest verification selected by the changed surface. This is not a default full-suite command list.
Run workspace-wide checks only when the change crosses that boundary.
`bootstrap-*`, `align-*`, `sync-*`, `--write`, and other mutating repair commands are not verification defaults; use them only for an explicitly scoped repair, migration, bootstrap, or alignment task and inspect the resulting diff.
<!-- /SDKWORK-VERIFICATION-ROUTING: v1 -->

## Agent Execution Rules

<!-- SDKWORK-PROGRESSIVE-LOADING: v1 -->
Use dynamic progressive loading for the current task; treat indexes and cross-references as discovery, not as a startup bundle.
Keep `../../../sdkwork-specs/SOUL.md` and the task-selected standards authoritative; expand context only when evidence exposes a new contract boundary.
Language-specific specs are on-demand: only the touched language loads `../../../sdkwork-specs/RUST_CODE_SPEC.md`, `../../../sdkwork-specs/JAVA_CODE_SPEC.md`, `../../../sdkwork-specs/TYPESCRIPT_CODE_SPEC.md`, or `../../../sdkwork-specs/FRONTEND_CODE_SPEC.md`.
Package command standardization loads `../../../sdkwork-specs/PNPM_SCRIPT_SPEC.md` only when the current task changes package commands or scripts; GitHub packaging work loads `../../../sdkwork-specs/GITHUB_WORKFLOW_SPEC.md` only when it reaches that workflow boundary.
Do not infer a recursive workspace scan or a broad validation suite from the presence of a path alone.
<!-- /SDKWORK-PROGRESSIVE-LOADING: v1 -->

## Spec Resolution Order

<!-- SDKWORK-PROGRESSIVE-LOADING: v1 -->
Use dynamic progressive loading for the current task: resolve the selected root and task category before reading broad source context.

1. Read this `AGENTS.md` routing material and classify the owned surface.
2. Read `agent.app.config.json`, module `specs/`, repository/application `specs/`, and `.sdkwork/` only when the task reaches the contract each item governs.
3. Locate only the relevant task-matrix row or navigation heading in `../../../sdkwork-specs/README.md`; do not load the full catalog.
4. Read only the task-specific global spec sections selected by that route, then inspect implementation files.
<!-- /SDKWORK-PROGRESSIVE-LOADING: v1 -->

1. Repository root `AGENTS.md` and this file.
2. `agent.app.config.json` for identity or release.
3. `specs/README.md`, `specs/component.spec.json`, and the nearest package contract.
4. Repository specs and selected-component contracts.
5. `../../../sdkwork-specs/README.md` and task-specific global specs.
6. Implementation files.

## Required Specs By Task Type

| Task | Required specs |
| --- | --- |
| Any code change | `CODE_STYLE_SPEC.md`, `NAMING_SPEC.md`, `TYPESCRIPT_CODE_SPEC.md` |
| Mini-program runtime/UI | `MINI_PROGRAM_APP_ARCHITECTURE_SPEC.md`, `APP_MINI_PROGRAM_UI_SPEC.md`, `FRONTEND_CODE_SPEC.md`, `FRONTEND_SPEC.md`, `UI_ARCHITECTURE_SPEC.md` |
| SDK/session/upload | `APP_SDK_INTEGRATION_SPEC.md`, `SDK_SPEC.md`, `IAM_LOGIN_INTEGRATION_SPEC.md`, `DRIVE_SPEC.md` |
| Runtime config/build | `SOURCE_CONFIG_SPEC.md`, `CONFIG_SPEC.md`, `ENVIRONMENT_SPEC.md`, `DEPLOYMENT_SPEC.md`, `PNPM_SCRIPT_SPEC.md` |
| Identity/release | `APP_MANIFEST_SPEC.md`, `CONFIG_SPEC.md`, `DEPLOYMENT_SPEC.md` |

Load only task-specific global specs.

## Architecture And Security Rules

- Keep native `src/` thin. Business behavior belongs in authored packages.
- Only `mp-host` accesses `wx.*`; feature packages consume injected host ports.
- Core owns exactly one TokenManager shared by IAM and Drive.
- Session persistence precedes in-memory and TokenManager mutation; invalid restore fails closed.
- `wx.chooseMedia` returns `tempFilePath`; binary reads must reject string results.
- Mini-program OAuth uses `jsCode`, never browser-style `code`.
- Uploads delegate only to Drive `client.uploader.uploadAttachment`; never implement presigning, object keys, provider sessions, or upload-part APIs.
- Upload attribution must come from the application upload declaration rather than duplicated UI literals.
- Public runtime profiles contain only the public bootstrap token. Session tokens, refresh tokens, and auth headers never enter committed configuration.
- Generated JavaScript and runtime manifests are build output; fix TypeScript sources or generation inputs and rebuild.

## Verification

From this application root:

```bash
pnpm typecheck
pnpm test
pnpm build
```

The default build selects `standalone.development`. Generated output is not committed. Do not claim WeChat DevTools interaction, signing, or release publication without running the owning tool.

## Execution Rules

- Inspect before editing and keep changes scoped to this root unless the task explicitly spans repositories.
- Do not edit sibling apps, generated SDKs, materialized environment output, or lockfiles without authorization.
- Development stays on `main`; no rollback-as-fix, force operations, wildcard deletion, or gate bypass.
- Do not commit unless explicitly requested.
- Stop when required standards are missing or authorities conflict.

## Task-Specific Standards

API work loads `../../../sdkwork-specs/API_SPEC.md` and its validators. List/search work loads `../../../sdkwork-specs/PAGINATION_SPEC.md` and `check-pagination.mjs`. Source configuration work loads `../../../sdkwork-specs/SOURCE_CONFIG_SPEC.md` and `check-source-config-standard.mjs`. Link these authorities instead of copying their normative bodies into `AGENTS.md`.

## Human Review Rules

Require human review for breaking standards, security exceptions, naming migrations, public contract changes, destructive operations, and changes that affect all repositories or application roots.

<!-- SDKWORK-TENANT-IDENTITY-STANDARD: v4 -->
## Tenant And Organization Login Scope Is Server-Resolved (API_SPEC §10.4, IAM_SPEC §5.1)

The caller's login scope, tenant, and organization are resolved by the server from the verified
credential. Two login scopes exist; every protected page and endpoint reachable under a scope
MUST behave correctly for it. An application MAY be organization-only by IAM login policy
(`requiredLoginScope`), enforced server-side rather than by a hard-coded client assumption:

| Login scope | Verified token claims | Resolved `organization_id` | Data rule |
| --- | --- | --- | --- |
| `TENANT` | `login_scope = "TENANT"`, organization absent or `0` | sentinel `0` (tenant-global bucket shared by every user of the tenant) | tenant-global rows (`organization_id = 0`) only; never every organization — except an explicitly declared cross-scope analytics read model (API_SPEC §10.4.1) |
| `ORGANIZATION` | `login_scope = "ORGANIZATION"`, positive `organization_id` bound to tenant/user membership | that organization id | only that organization's rows inside the verified tenant by default; tenant-global `0` rows only through an explicitly declared, allowlisted fallback (API_SPEC §10.4.2); never another organization |

- The verified `auth_token` decides whether this is a `TENANT` or an `ORGANIZATION` login; the
  matching `access_token` MUST carry the same `login_scope`, `organization_id`, `tenant_id`,
  subject, and session. Missing, unsupported, or contradictory claims fail `40103`. Never infer scope
  from the route, host, application mode, membership list, a request field, or a deployment default.
- Server: project the resolved scope once into
  `WebRequestContext.tenancy.organization_id` — `0` for a `TENANT` login and the positive claim
  id for an `ORGANIZATION` login. Every read, write, uniqueness check, join/CTE/subquery, aggregate,
  cache/idempotency/rate-limit key, queue partition, object-storage prefix, audit record, and
  database seed/initialization MUST bind both `tenant_id` and this organization scope. A
  NULL-optional predicate, a widening to all organizations, or an implicit fallback to a
  default organization or the tenant-global bucket is a defect. A target organization id in a
  path/body is a resource identifier
  authorized against the resolved scope, never an ambient selector; mismatches fail `40304`.
- A `TENANT` login is tenant-level isolation, not an unscoped admin credential. An operation
  contractually bound to one non-zero organization MUST reject a `TENANT` request with `40304`
  instead of degrading to tenant-level data or selecting an organization.
- The only exception to the tenant-level sentinel is a read-only analytics operation that the
  owning API contract explicitly declares as a cross-scope read model and registers in
  `API_SPEC.md` §10.4.1. For such an operation a `TENANT` login aggregates every organization
  row of its verified tenant while an `ORGANIZATION` login still binds only its own organization;
  the tenant predicate is always bound and no other operation inherits the exception. Any read or
  write not registered there follows the sentinel rule above.
- Tenant-global sharing and fallback: `organization_id = 0` is the tenant-global bucket shared by
  all users of the verified tenant, not a private scope for a `TENANT` login. An `ORGANIZATION`
  login MUST NOT include `0` rows (`IN (:organization_id, 0)`, `= :organization_id OR = 0`,
  or any equivalent predicate) unless the owning module/API contract explicitly declares the
  fallback in an allowlisted domain under `API_SPEC.md` §10.4.2: payment, storage, SMS, email,
  model pricing, base data, system role catalog. The system role catalog fallback covers only
  platform-defined system role definitions read through an organization-scoped binding; role
  bindings, grants, and assignments never fall back. Routing resources (account groups, upstream
  accounts, credentials, membership, quotas) are never fallback domains. Absence of a declaration
  means no fallback.
- Frontend: when the application login policy permits both scopes, the same page/service MUST work
  in both without sending its own tenant or organization as request context. A client MUST NOT
  decode a JWT to obtain scope, hard-code an organization id, pick the first membership, or append
  the caller's own id to make a request pass. An organization-only application relies on the
  server-enforced IAM login policy and MUST NOT emulate a tenant-level view.
  A server-projected `loginScope`/`organizationId` MAY drive display, copy, and cache namespacing
  only; it is not a credential. On `40304` under `TENANT`, render an honest organization-login-
  required/unavailable state — never silently fall back to tenant-level data, choose an
  organization, or render an empty list as success.
- A tenant/organization switch or a `40304` scope response MUST invalidate organization-derived
  caches and state and use only the newly issued token pair. The same rules apply to app-api,
  backend-api, and open-api credential records.
- The only permitted client-supplied tenant and organization ids are **target** ids of a
  `backend-admin` or platform-scoped administration operation (tenant/organization CRUD,
  cross-tenant membership, installation or application provisioning) verified server-side; a
  caller lacking the permission is rejected with `40301`/`40303`, never defaulted to a scope.
- When the client cannot resolve a tenant projection it MUST still send the request with its
  credential and let the server resolve or reject it. A client-side throw before dispatch is a
  defect.

Authority (load only the section the current task reaches):
`../../../sdkwork-specs/API_SPEC.md` §10.4-10.6 (including §10.4.1 and §10.4.2), `../../../sdkwork-specs/IAM_SPEC.md` §5.1,
`../../../sdkwork-specs/DATABASE_SPEC.md` §16, `../../../sdkwork-specs/FRONTEND_SPEC.md` §6.

Verification (from the repository root):

```bash
node ../../../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .
node ../../../sdkwork-specs/tools/check-tenant-isolation-sql.mjs --root .
node ../../../sdkwork-specs/tools/sync-agent-tenant-identity-standard.mjs --root . --check
```

The first fails when a protected contract declares a current-tenant selector, the second when an
executable SQL predicate makes tenant/organization scope optional or nullable, and the third when
this block is out of date.
<!-- /SDKWORK-TENANT-IDENTITY-STANDARD: v4 -->

<!-- SDKWORK-OEM-DEPLOYMENT-STANDARD: v1 -->
## OEM Deployment And Release (Progressive Loading)

An OEM/white-label build selects exactly one binding from `etc/oem/oem.catalog.json` and
`etc/oem/<key>/oem.json` by its registrable domain. `--oem-domain <domain>` and
`SDKWORK_OEM_DOMAIN` are the only OEM selection inputs on every user-facing entrypoint
(authoring, development, build, registration, gates, and deployment). The binding key and the
recorded `SDKWORK_OEM` value are provenance, never selectors; there is no `--oem <key>` alias.
Load the following authority sections only when the current task touches OEM binding, domain
selection, release/packaging, access-token generation, operator credentials, or deployment.
Do not eagerly load them for unrelated work.

1. `../../../sdkwork-specs/OEM_DEPLOYMENT_SPEC.md` §2-§9 — catalog/binding, selection, lifecycle origins,
   surface anchors and set validation.
2. `../../../sdkwork-specs/OEM_SURFACE_CONFIG_SPEC.md` §2-§7 — explicit `--oem-domain`, domain-named
   surface-config sets, build context and artifact readback.
3. `../../../sdkwork-specs/APP_ACCESS_TOKEN_SPEC.md` §2.1, §8 — OEM token matrix and runtime API refresh.
4. `../../../sdkwork-specs/IAM_APPLICATION_BOOTSTRAP_SPEC.md` §5.2 — domain-isolated local operator profile.
5. `../../../sdkwork-specs/PACKAGING_SPEC.md` §4.0, `../../../sdkwork-specs/RELEASE_SPEC.md` §4, and
   `../../../sdkwork-specs/GITHUB_WORKFLOW_SPEC.md` §4 — access-token env hook, artifact identity, and
   release preflight.
6. `../../../sdkwork-specs/SDKWORK_DEPLOY_SPEC.md` §16 — OEM deployment and remote access.
7. `../../../sdkwork-specs/OEM_BRANDING_SPEC.md` — only when installed/desktop brand identity is touched.

Rules (the linked specs remain authoritative):

- Every OEM-resolving entrypoint MUST accept `--oem-domain <domain>` or
  `SDKWORK_OEM_DOMAIN` and MUST NOT accept a binding key as a selection (no `--oem <key>`
  compatibility alias and no selection from a recorded `SDKWORK_OEM` value). Release, package,
  and public-token generation MUST pass the domain explicitly; the catalog default is never a
  release input.
- Before building, packaging, creating an image/installer, or deploying, materialize/verify the
  selected domain's build context:
  `node ../../../sdkwork-specs/tools/oem-build-context.mjs --root . --oem-domain <domain>`
  (add `--check` in a read-only gate). This writes the canonical carriers and the
  domain-named OEM env set `etc/oem/<key>/config/<domain>/<domain>.<surfaceId>.<profileId>.<env|json>`.
- The OEM env file is the build input. It carries the selected binding's API base URL, application
  entry base URL, and public application token. Build, package, and deploy MUST use the file for
  the same domain; never build from the canonical default-brand env and rewrite its base URL or
  token after compilation. That pairs another brand's token with the customer IAM and fails with
  `40103 invalid or expired IAM access token`.
- Build and package wrappers MUST accept/forward `--oem-domain <domain>` (or export
  `SDKWORK_OEM_DOMAIN` to every child tool), including `sdkwork-app build`, browser/app builds,
  `bin/apps-build.sh`, `bin/apps-package.sh`, `bin/apps-pkg-installer.sh`, and
  `bin/docker-image.sh build`. A missing domain for an OEM-hosting module fails before output and
  names the OEM env path to use.
- The GitHub packaging entrypoint MUST pass the `oem_domain` input to the reusable
  `sdkwork-package.yml` workflow (falling back to the repository variable
  `SDKWORK_OEM_DOMAIN`). A reusable workflow run for a module with `etc/oem/oem.catalog.json`
  and no domain fails at the release-token preflight.
- Public application tokens are generated locally but require the OEM domain. A signed runtime
  token refresh MUST call the selected binding's `environments.<environment>.iamBaseUrl` at
  `appAccessTokens.create`; a missing local operator fails closed.
- Local operator profiles live only at `~/.sdkwork/iam-bootstrap/<domain>/<profile>.json`;
  issued credential bundles live only at
  `~/.sdkwork/oem/<domain>/<application-code>/credentials/<profile-id>.json`. Never read the
  flat/legacy profile or a sibling domain's credential.
- Packaging of every application architecture/OS runs `../../../sdkwork-specs/tools/release-access-token-hook.mjs`
  (or the reusable workflow's release-token preflight) before build, with anchor enforcement;
  a missing, stale, foreign or placeholder token env file blocks the run.
- Remote deployment for a selected OEM domain uses key-based non-interactive
  `ssh ubuntu@api.<brand.primaryDomain>` (production API role host; tier hosts use
  `api-<tier>.<brand.primaryDomain>`). Never deploy to another OEM's host, prompt for a password,
  or fall back when the key/operator is missing.
- Deployment entrypoints (`bin/apps-deploy.sh`, `bin/docker-deploy.sh`, and the bundle
  `deploy.sh`) MUST require `--oem-domain <domain>` for an OEM-hosting module, verify the built
  artifact/runtime document records that OEM key, binding digest, API origin, and application
  origin (and, for browser artifacts, that the dist embeds the selected OEM env token), and print
  the OEM env configuration paths they verified. A deployment without a domain or with an
  artifact from a sibling/default OEM fails before SSH or mutation.
- The server's default invite-free login (`login_required=false`) never substitutes for the
  domain-local operator credential.

Do not hand-edit this block; edit the owning sync tool or authority spec and rerun:
`node ../../../sdkwork-specs/tools/sync-agent-oem-standard.mjs --root . --apply`.
<!-- /SDKWORK-OEM-DEPLOYMENT-STANDARD: v1 -->

<!-- SDKWORK-SINGLE-WORKSPACE-SCHEMA-STANDARD: v1 -->
## Single Workspace Schema Contract

Authority: `../../../sdkwork-specs/DATABASE_SPEC.md` §3.3 and
`../../../sdkwork-specs/DATABASE_FRAMEWORK_SPEC.md` §4.1.1, §7.4.

One deployed SDKWork workspace has one authoritative PostgreSQL database and exactly one active
business schema, whose name equals the database name. All bundled modules in that workspace share
that one schema.

- Request code, repositories, services, handlers, and workers MUST consume the current schema
  directly. They MUST NOT probe `pg_attribute`, `information_schema`, `to_regclass`, migration
  history, or equivalent metadata to choose between old and new schema generations.
- Cross-schema compatibility branches, legacy/mirror schemas, and per-request schema fallback are
  forbidden. `public` is not an alternate application schema; production keeps
  `SDKWORK_DATABASE_SCHEMA_FALLBACK_PUBLIC=false`.
- Repository SQL that references a new column, table, index, constraint, function, or type MUST
  land with the reviewed forward migration, the matching baseline end state, and the materialized
  database contract in the same change.
- Existing deployments converge only through ordered forward migrations. Fresh installs use the
  committed baseline, which MUST express the same end state as the migration chain.
- A missing or stale schema object is a migration/deployment defect. Startup and readiness MUST
  fail closed before serving traffic; request paths MUST NOT turn it into per-request 500/503
  errors or silently skip the missing SQL.
- Repository and migration tests MUST provision their schema from committed baseline and
  migration assets. Ad hoc production-column patches inside tests are forbidden because they hide
  missing migrations.
- Cross-application data access MUST use the owner's HTTP, SDK, RPC, or event contract rather
  than reading another application's database or schema.

Verification (from the repository root):

```bash
node ../../../sdkwork-specs/tools/sync-agent-single-schema-standard.mjs --root . --check
```
<!-- /SDKWORK-SINGLE-WORKSPACE-SCHEMA-STANDARD: v1 -->
