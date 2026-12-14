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

<!-- SDKWORK-TENANT-IDENTITY-STANDARD: v1 -->
## Tenant Identity Is Server-Resolved (API_SPEC §10, FRONTEND_SPEC §6)

The caller's tenant and organization are resolved by the server from the verified credential.
A client does not choose them.

- A client MUST NOT supply `tenantId`, `organizationId`, `tenant_id`, `organization_id`,
  `X-Tenant-Id`, or an equivalent value to identify **the caller's own** tenant or organization.
  Ordinary business traffic is authenticated by `Authorization` and `Access-Token` alone; the
  server resolves ambient scope from those credentials. Passing the caller's own tenant id is a
  defect even when the server would verify it, because it creates a second tenant authority that
  disagrees across surfaces — a desktop WebView and a browser tab hold separate token stores — and
  then fails closed for reasons unrelated to the request.
- A client MUST NOT decode a JWT to obtain `tenant_id`, `organization_id`, `user_id`, or any
  authorization-bearing claim and send it as request context. A tenant value the server
  *projected* into a session response MAY be read for display, but it is not a credential.
- The only permitted client-supplied tenant and organization ids are **target** ids of an
  administration operation: tenant or organization CRUD, cross-tenant membership, installation or
  application provisioning, or an organization-scoped business resource the caller is explicitly
  authorized to act in. Those operations are `backend-admin` or platform scoped, declare a
  platform/cross-tenant permission, and are verified server-side; a caller lacking the permission
  is rejected with `40301`/`40303`, never silently defaulted to a scope.
- When a client cannot resolve a tenant projection, it MUST still send the request with its
  credential and let the server resolve scope or reject it. A client-side throw before dispatch is
  a defect: it makes routing, account-group selection, and mock accounts unreachable and surfaces
  as "the request was never sent".

Authority: `../../../sdkwork-specs/API_SPEC.md` section 10, `../../../sdkwork-specs/FRONTEND_SPEC.md` section 6.

Verification (from the repository root):

```bash
node ../../../sdkwork-specs/tools/check-api-operation-patterns.mjs --workspace .
node ../../../sdkwork-specs/tools/sync-agent-tenant-identity-standard.mjs --root . --check
```

The first fails when a protected contract declares a current-tenant selector; the second fails
when this block is out of date.
<!-- /SDKWORK-TENANT-IDENTITY-STANDARD: v1 -->

<!-- SDKWORK-OEM-DEPLOYMENT-STANDARD: v1 -->
## OEM Deployment And Release (Progressive Loading)

An OEM/white-label build selects exactly one binding from `etc/oem/oem.catalog.json` and
`etc/oem/<key>/oem.json`. Load the following authority sections only when the current task
touches OEM binding, domain selection, release/packaging, access-token generation, operator
credentials, or deployment. Do not eagerly load them for unrelated work.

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

- Release, package, and public-token generation MUST pass `--oem-domain <domain>` or
  `SDKWORK_OEM_DOMAIN`; the catalog default is never a release input.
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
