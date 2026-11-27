# .sdkwork Workspace

Source-controlled development metadata for the Enterprise Admin H5 application root. This directory is not runtime state, generated SDK output, or user-private data.

- `plugins/` — application-local agent plugin declarations; currently empty.
- `local/`, `tmp/`, `cache/`, `secrets/`, and `manual-backups/` — ignored local-only locations when needed. Never commit their contents.

Agent skills, when added, belong in the application root `skills/` directory rather than `.sdkwork/skills/`.

Follow `../../../sdkwork-specs/SDKWORK_WORKSPACE_SPEC.md`.
