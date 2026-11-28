# deployments

Infrastructure descriptors, packaging handoff files, installers, rollout/rollback assets, and deployment documentation.

`deploy.yaml` declares the production static-web layouts for `standalone.production` and `cloud.production`, with `cloud.production` as the read-only default. Browser artifacts are built under `apps/*/dist/<deployment-profile>/<environment-alias>/`; the default `pnpm build` produces the PC `cloud.production` artifact.

Use the canonical deploy facade for validation and planning:

```bash
pnpm deploy:validate
pnpm deploy:validate:standalone
pnpm deploy:validate:cloud
pnpm deploy:plan
pnpm deploy:plan:standalone
pnpm deploy:plan:cloud
```

`deploy:apply:*` and `deploy:rollback:*` consume an already validated immutable artifact. They require explicit profile, environment, artifact id, SHA-256 digest, artifact evidence, approval reference, and rollback target; they never rebuild. Release packaging remains deferred by the application manifest until signed release artifacts are declared.

Follow `../sdkwork-specs/DEPLOYMENT_SPEC.md`, `../sdkwork-specs/SDKWORK_DEPLOY_SPEC.md`, and `../sdkwork-specs/PNPM_SCRIPT_SPEC.md`.
