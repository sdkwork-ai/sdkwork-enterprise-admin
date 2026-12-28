# Mini Program Surface Specs

Local contracts for `sdkwork-enterprise-admin-mini-program`.

- `component.spec.json` — native WeChat application identity, package ports, SDK surfaces, permission composition, runtime configuration, and verification.
- `upload.declaration.json` — authored Drive upload identity bound to the mini program uploader at the composition root.
- `performance.spec.json` — mini program root-package budget, lazy boundaries, and first-screen evidence.
- `../config/components/appbase.json` — selected Appbase mini-program runtime integration.
- `../config/components/drive.json` — selected Drive app SDK integration.
- `../config/components/iam.json` — selected IAM app SDK integration with the WeChat storage projection.
- `../etc/sdkwork.deployment.config.json` — parent topology delegation and ten-profile source index.
- `../packages/sdkwork-enterprise-admin-mp-*/specs/component.spec.json` — commons, core, drive, host, and shell package contracts.

Global standards under `../../../sdkwork-specs/` remain authoritative. Local contracts may narrow native WeChat behavior but must not weaken or contradict them. The canonical architecture is `MINI_PROGRAM_APP_ARCHITECTURE_SPEC.md`; there is no `APP_MINI_PROGRAM_ARCHITECTURE_SPEC.md`.
