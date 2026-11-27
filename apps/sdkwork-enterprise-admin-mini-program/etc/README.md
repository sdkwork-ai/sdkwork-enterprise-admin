# Mini Program Source Configuration

- Entrypoint: `sdkwork.deployment.config.json`.
- Parent deployment and topology authorities: `../../../etc/sdkwork.deployment.config.json` and `../../../specs/topology.spec.json`.
- Schema authorities: `../../../sdkwork-specs/SOURCE_CONFIG_SPEC.md`, `CONFIG_SPEC.md`, `ENVIRONMENT_SPEC.md`, and `DEPLOYMENT_SPEC.md`.
- Supported profiles: all ten `standalone|cloud` × `development|test|staging|demo|production` combinations.
- Source profiles: `../config/mini-program/runtime-env.<profileId>.json`; the descriptor indexes them and does not duplicate their values.
- Runtime target: `mini-program`; platform: `MP_WEIXIN`.

The build selects exactly one source profile and writes the public runtime module, self-contained runtime bundle, native JavaScript projections, and build manifest under `../src/runtime/` and beside authored `.ts` projections. These outputs are generated and must not be hand-edited.

Local overrides and developer IDE settings belong in ignored `project.private.config.json` or user-private files. Private session tokens, refresh tokens, app secrets, upload keys, and signing credentials belong in platform/CI secret storage or the user-private credential bundle, never in committed configuration. `SDKWORK_ACCESS_TOKEN` is the public application access token; it is not a user session credential.

From the repository root, validate this surface with:

```bash
node ../sdkwork-specs/tools/check-source-config-standard.mjs --root apps/sdkwork-enterprise-admin-mini-program --enforce-profile-identity
```
