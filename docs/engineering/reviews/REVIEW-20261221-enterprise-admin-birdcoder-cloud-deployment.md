# Enterprise Admin BirdCoder Cloud Deployment — 2026-12-21

Evidence record for the `cloud.production` redeploy of
`sdkwork-enterprise-admin` (PC + H5) to `ubuntu@api.birdcoder.com`
(public IP `49.233.93.219`), following `OEM_DEPLOYMENT_SPEC.md`,
`OEM_SURFACE_CONFIG_SPEC.md`, `SDKWORK_DEPLOY_SPEC.md` §16 and
`CERTIFICATE_SPEC.md`. Operator artifact: `deployments/nginx/README.md`.

## Source state

- Workspace pull: 114 sibling repositories fast-forwarded under
  `/opt/source/sdkwork-space` (`pull-all-repos-20261220-235812.log`):
  110 already up to date on `main`, 4 skipped dirty (`sdkwork-agents`,
  `sdkwork-birdcoder2`, `sdkwork-daxuedazi` plugin/submodule dirt,
  `sdkwork-enterprise-admin` nginx docs). The 3 dirty siblings were
  verified 0 commits behind `origin/main` via fetch, so no update was
  missed; their dirt was not touched.
- `sdkwork-enterprise-admin` nginx operator docs were committed and
  pushed first (`cd34f68`, correcting the recorded BirdCoder binding
  digest to `8e53daff50dcc8bf3c9ce3f985c65e9f743f610d87840a01b7066faaf269367b`),
  then `git pull --ff-only` confirmed up to date.

## Gates and build (exact commands)

```bash
pnpm check:oem            # OK: 3 bindings, all release-enabled + materialized
pnpm check:oem:release    # OK (same authorities)
pnpm build:pc:prod:cloud -- --oem-domain birdcoder.com   # PASS -> apps/sdkwork-enterprise-admin-pc/dist/cloud/prod/
pnpm build:h5:prod:cloud -- --oem-domain birdcoder.com   # PASS -> apps/sdkwork-enterprise-admin-h5/dist/cloud/prod/
```

- Both bundles materialize `https://api.birdcoder.com`
  (`deploymentProfile=cloud`, `environment=production`,
  `browserOriginMode=cross-origin`, `SDKWORK_OEM=birdcoder`, binding
  SHA-256 `8e53daff…367b`) in `runtime-env.json`.
- Credential-entry bootstrap token audiences decode to the BirdCoder
  anchors `390901993998127104` (PC) and `390901995227058176` (H5);
  both are present in the running gateway's
  `SDKWORK_API_CLOUD_GATEWAY_IAM_ALLOWED_AUDIENCES`.
- Build incident (fixed forward, no source edit in this repo): typecheck
  initially failed because stale untracked tsc emit artifacts
  (`index.d.ts`/`index.js` etc.) in
  `sdkwork-agents/apps/.../sdkwork-agents-pc-agent-selector/src/`
  shadowed the new `AgentSelectionDialog` exports. The 16 enumerated
  generated files were removed in the owning `sdkwork-agents-apps`
  submodule; rebuild passed including typecheck.
- After building, the 52 materialized carrier files rewritten for the
  BirdCoder domain (topology `.env`, app `.env*`, `runtime-env.json`,
  flutter/mini-program env JSON, `pnpm-lock.yaml` install churn from a
  sibling importer) were restored to HEAD by exact pathspec; the
  committed carriers remain the catalog-default (`sdkwork`) set.
  `dist/` output was already deployed before the restore.

## Deployment (exact operations)

Server backup `20261221T000940` under
`/usr/share/sdkwork/enterprise-admin/backups/` (previous `web/pc`,
`web/h5`, nginx conf, h5 snippet); previous chunks retained under
`web/{pc,h5}.legacy/assets/`.

```bash
rsync -az --delete apps/sdkwork-enterprise-admin-pc/dist/cloud/prod/ \
  ubuntu@api.birdcoder.com:/usr/share/sdkwork/enterprise-admin/web/pc/
rsync -az --delete apps/sdkwork-enterprise-admin-h5/dist/cloud/prod/ \
  ubuntu@api.birdcoder.com:/usr/share/sdkwork/enterprise-admin/web/h5/
scp deployments/nginx/enterprise-admin.conf -> /etc/nginx/conf.d/enterprise-admin.conf
scp deployments/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf \
  -> /etc/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf
sudo nginx -t && sudo systemctl reload nginx   # ok, md5 f2a4dc20… / 002a4e22…
```

## Regression results (server-side, `--resolve` to 127.0.0.1)

| Hosts | HTTPS | HTTP | Desktop UA | Mobile UA |
| --- | --- | --- | --- | --- |
| `admin.birdcoder.com`, `admin.sdkwork.com`, `admin.birdcoder.cn`, `admin.sdkwork.cn` | 200 (1358 B, PC `index-zT_GxuJi.js`) | 200 | PC bundle | H5 bundle (964 B) |
| `h5.birdcoder.com`, `h5.sdkwork.com`, `h5.birdcoder.cn`, `h5.sdkwork.cn` | 200 (964 B, H5 `index-8EjllLTN.js`) | 200 | H5 bundle | H5 bundle |

- `/healthz` on `admin.birdcoder.com` -> `{"status":"ok"}` (gateway 3913).
- `POST /app/v3/api/auth/sessions` with the deployed PC bootstrap token
  and `{}` -> `40004 username, email, or phone is required` (audience
  accepted; no `40103`).
- Public path re-checked from the server (authoritative resolver):
  all eight names return 200 over both schemes except
  `admin.sdkwork.com` (see manual DNS below).

## Certificates (checked, none missing)

| Coverage key | SAN | Issuer | Expires | Renewal |
| --- | --- | --- | --- | --- |
| `birdcoder.com` | `*.birdcoder.com` | Let's Encrypt YE2 | 2027-03-14 | `sdkwork-certificate-renew@birdcoder.com.timer` active |
| `sdkwork.com` | `*.sdkwork.com` | Let's Encrypt YE1 | 2027-03-14 | `sdkwork-certificate-renew@sdkwork.com.timer` active |
| `birdcoder.cn` | `*.birdcoder.cn` | Let's Encrypt YE2 | 2027-03-14 | `sdkwork-certificate-renew@birdcoder.cn.timer` active |
| `sdkwork.cn` | `*.sdkwork.cn` | Let's Encrypt YE2 | 2027-03-14 | `sdkwork-certificate-renew@sdkwork.cn.timer` active |

Paths follow `CERTIFICATE_SPEC.md`: `/etc/sdkwork/certs/<key>/fullchain.pem`
-> `current/fullchain.pem` (versions/<generation>/). No issuance was
needed; SNI probes present the matching wildcard per hostname.

## Manual step remaining (DNS, operator-owned)

Verified via `dig @1.1.1.1` from the server on 2026-12-21:
`admin.birdcoder.com`, `admin.birdcoder.cn`, `admin.sdkwork.cn`,
`h5.birdcoder.com`, `h5.sdkwork.com`, `h5.birdcoder.cn`,
`h5.sdkwork.cn`, `api.birdcoder.com` -> `49.233.93.219` (correct).

```text
admin.sdkwork.com   CNAME console.noaper.com -> 49.233.195.66   (WRONG HOST)
```

Fix: replace the `admin.sdkwork.com` CNAME with a direct A record:

```text
admin.sdkwork.com   A   49.233.93.219
```

After propagation, `https://admin.sdkwork.com/` and
`http://admin.sdkwork.com/` will serve this edge (already verified
server-side via `--resolve` and wildcard `*.sdkwork.com` coverage).

## Known spec debt (not introduced here)

`NGINX_SPEC.md` §0 transfers the public edge to `sdkwork-webserver`
(stock `/etc/nginx` retired). This host still serves the whole public
edge with stock nginx (app gateway on 3913 behind it), and
`deployments/nginx/` remains the operator artifact for this module.
Migrating the edge to `sdkwork-webserver` (`deployments/webserver/`)
is a separate, host-wide change; this redeploy intentionally kept the
established nginx dialect/host contract (Adaptive Web dispatch,
`NGINX_SPEC.md` §7.1/§7.2) unchanged.
