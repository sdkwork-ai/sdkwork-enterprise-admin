# Flutter Mobile Surface Specs

Local contracts for `sdkwork-enterprise-admin-flutter-mobile`.

- `component.spec.json` — source-only Flutter application composition, package ports, SDK surfaces, permissions, and verification.
- `upload.declaration.json` — the authored Drive upload identity projected into core constants by `env:generate`.
- `performance.spec.json` — Flutter route lazy-loading, release AOT build flags, and first-screen evidence.
- `../etc/sdkwork.deployment.config.json` — the ten-profile Android runtime materialization index.
- `../config/components/` — selected IAM, Appbase, and Drive integration settings.
- `../packages/*/specs/component.spec.json` — core, commons, and shell package contracts.

The repository-root `agent.app.config.json` and `specs/components.selected.json` remain identity and component-selection authorities. This surface owns no published-platform claim. Flutter uses `assets/` when packaged assets are introduced; no browser `public/` directory is required.

Global standards remain authoritative and resolve from `../../../../sdkwork-specs/`. Local contracts may narrow Flutter behavior but must not weaken or contradict them.
