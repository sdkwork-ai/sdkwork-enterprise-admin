# Enterprise Admin Mini Program Agent Guidelines

## SDKWORK Soul

Read `../../../sdkwork-specs/SOUL.md` before work. Standards before memory, dictionary before context, evidence before completion, stop on ambiguity.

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

## Spec Resolution Order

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
