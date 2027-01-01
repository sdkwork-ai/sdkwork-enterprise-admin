# Enterprise Admin production edge — aidaxuesheng.com (nginx)

Operator artifact for the `cloud.production` deployment of
`sdkwork-enterprise-admin` on the `api.aidaxuesheng.com` edge
(`ubuntu@api.aidaxuesheng.com`, public IP `43.142.122.230`).

| Repository path | Installed path |
| --- | --- |
| `deployments/nginx/aidaxuesheng/enterprise-admin.conf` | `/etc/nginx/conf.d/enterprise-admin.conf` |
| `deployments/nginx/aidaxuesheng/00-sdkwork-enterprise-admin-adaptive.conf` | `/etc/nginx/conf.d/00-sdkwork-enterprise-admin-adaptive.conf` |
| `bin/host/publish-cert.sh` | `/usr/local/bin/sdkwork-publish-aidaxuesheng-cert.sh` (certbot deploy-hook target) |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/h5.named-locations.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/edge-performance.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/edge-performance.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.dispatch.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.dispatch.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.named-locations.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/adaptive-web.named-locations.conf` |
| `deployments/nginx/snippets/sdkwork-enterprise-admin/security-headers.conf` | `/etc/nginx/snippets/sdkwork-enterprise-admin/security-headers.conf` |

The map/snippet shapes follow `NGINX_SPEC.md` §7.2 (http-level maps +
`@pc`/`@h5` named locations, no variable includes) and mirror the
`sdkwork-agents` edge already running on this host (`chat.aidaxuesheng.com`),
with enterprise-admin-scoped variable names and install roots. `/healthz`
and `/readyz` answer `200 ok` at the static edge itself: no gateway process
listens on this host (unlike the birdcoder edge's `127.0.0.1:3913` proxy).

## Current deployment — 2027-01-01 (rebuild, stamp `20261231T175429Z`)

- Source: `sdkwork-enterprise-admin` `main` at commit `92b0256` (nginx
  HTTP→HTTPS 301 redirect for the `admin`/`h5` :80 blocks, committed and
  pushed before the build; OEM materialization already current, 0 dirty
  files). All `sdkwork-space` child repositories pulled to `origin/main`:
  112 at `origin/main`, 2 skipped for pre-existing dirty worktrees
  (`sdkwork-birdcoder2`, `sdkwork-daxuedazi`), 0 failed.
  `sdkwork-api-cloud-gateway` was pulled only; it was neither deployed
  nor restarted from this lane (container `8f789ea37761…`, image
  `0.1.337`, `StartedAt 2026-12-31T14:22:41Z` unchanged before/after).
- Edge change: :80 blocks for `admin`/`h5` now `301` to
  `https://$host$request_uri` (URI preserved); only
  `/.well-known/acme-challenge/` stays served over HTTP. Bundles and
  Adaptive Web dispatch serve on :443 only. This supersedes the previous
  HTTP+HTTPS both-served contract.
- Build commands (OEM domain explicit; profile `cloud.production`):

  ```bash
  node ../sdkwork-specs/tools/oem-build-context.mjs --root . --oem-domain aidaxuesheng.com
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:pc:prod:cloud -- --oem-domain aidaxuesheng.com
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:h5:prod:cloud -- --oem-domain aidaxuesheng.com
  ```

  Pre-build gates passed: `pnpm check:oem` (3 bindings),
  `oem-build-context --check` (10 topology profiles, 40 client
  carriers, 40 surface configs), `check:client-env` (PC anchor
  `396339754326560768`, H5 anchor `396340314811404288`).
- Deployed stamp: `20261231T175429Z` (2027-01-01 CST). PC entry
  `assets/index-BPA9mVDz.js`; H5 entry `assets/index-1BcTL-l5.js`; both
  runtime documents declare `cloud.production`, `cross-origin`,
  `https://api.aidaxuesheng.com`, `SDKWORK_OEM=aidaxuesheng`,
  `SDKWORK_BRAND_NAME=AI学伴`, binding digest
  `19469ecd03abfb4c113b75be922887b8b83d74054f19e3771cafc73a761a5bd7`.
  PC 464 files, H5 39 files installed under
  `/usr/share/sdkwork/enterprise-admin/web/{pc,h5}`; previous chunks
  retained under `web/{pc,h5}.legacy/assets/`; full pre-deploy backup
  (bundles + nginx configs/snippets, 510 files) at
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261231T175429Z/`.
  Repository nginx files reinstalled, `nginx -t` OK (pre-existing
  `listen ... http2` deprecation warnings only), nginx reloaded and
  `active`.
- Bundle gates passed: PC PASS (5 initial assets, 89.3 KiB JS gzip,
  18.7 KiB CSS gzip, largest initial chunk 67.3 KiB gzip, 141 lazy
  chunks, 145 precompressed payloads); H5 PASS (7 initial assets,
  103.1 KiB JS gzip, 2.6 KiB CSS gzip, largest initial chunk
  67.2 KiB gzip, 5 lazy chunks, 12 precompressed payloads). Zero `.map`
  files in both outputs.
- Remote + public verification (`2027-01-01`, `DEPLOY_REGRESSION_OK`):
  `https://` returns `200` for `admin.aidaxuesheng.com` and
  `h5.aidaxuesheng.com`; `http://` returns `301` to the same host/URI
  over HTTPS (server `--resolve` checks and public DNS curls alike);
  adaptive dispatch verified desktop→PC (`index-BPA9mVDz.js`),
  mobile→H5 (`index-1BcTL-l5.js`), iPad→PC, `Sec-CH-UA-Mobile: ?1`→H5,
  `h5.*`→H5 for every UA; SPA deep link (`/login`), `/healthz`,
  `/readyz`, `/runtime-env.json`, entry assets, `/brand/logo.png`,
  gzip, and CSP/HSTS/nosniff/referrer/permissions headers passed.
  CORS preflight `200` with `access-control-allow-origin`.
  Credential-entry probe (served bootstrap token in `Access-Token`,
  placeholder account) against
  `POST https://api.aidaxuesheng.com/app/v3/api/auth/sessions` returned
  `40101` (invalid username or password) for both PC and H5 tokens —
  gateway audience validation passed; no `40103`.
- Certificate inventory verified on the host (unchanged): Let's Encrypt
  wildcard `*.aidaxuesheng.com` (+ apex SAN), issuer `YE1`, SHA256
  fingerprint `D399ECAF6325DFB04F7D50486C56DD969395E543EDCB4E40FF0330A26C8AA136`,
  notAfter `2027-03-29T12:49:38Z`, shared by `admin`, `h5`, and `api`
  SNI. No new issuance required.
- Scope boundary: `sdkwork-api-cloud-gateway` was explicitly NOT
  deployed, restarted, or reconfigured (container `8f789ea37761…`
  image `0.1.337`, `StartedAt 2026-12-31T14:22:41Z` unchanged
  before/after); only the static PC/H5 bundles and their nginx
  site/snippets were installed/reloaded.
- Evidence: `docs/engineering/reviews/REVIEW-20270101-enterprise-admin-aidaxuesheng-cloud-deployment.md`.
- Manual DNS (operator manages DNS; copy-paste ready):

  ```text
  admin.aidaxuesheng.com   A  43.142.122.230
  h5.aidaxuesheng.com      A  43.142.122.230
  api.aidaxuesheng.com     A  43.142.122.230   ; existing, verify unchanged
  aidaxuesheng.com         CAA  0 issue "letsencrypt.org"
  ```

## Previous deployment — 2026-12-31 (rebuild, stamp `20261231T060338Z`, superseded)

- Source: `sdkwork-enterprise-admin` `main` at commit `9a54266`, rebuilt
  after a full `sdkwork-space` pull (final run: 114 child repositories
  at `origin/main`, 1 fast-forwarded (`sdkwork-im`), 0 skipped,
  0 failed). The aidaxuesheng OEM materialization (52 canonical
  carrier/topology/env files + PC/H5 `public/runtime-env.json`) was
  committed and pushed as `a6b3db2` before the remote install; no
  other tracked source changed. `sdkwork-api-cloud-gateway` was
  pulled only; it was neither deployed nor restarted from this lane.
- Build commands (OEM domain explicit; profile `cloud.production`):

  ```bash
  node ../sdkwork-specs/tools/oem-build-context.mjs --root . --oem-domain aidaxuesheng.com
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:pc:prod:cloud -- --oem-domain aidaxuesheng.com
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:h5:prod:cloud -- --oem-domain aidaxuesheng.com
  ```

  Pre-build gates passed: `pnpm check:oem` (3 bindings),
  `oem-build-context --check` (10 topology profiles, 40 client
  carriers, 40 surface configs), `check:client-env` (PC anchor
  `396339754326560768`, H5 anchor `396340314811404288`).
- Deployed stamp: `20261231T060338Z` (2026-12-31 14:03 CST). PC entry
  `assets/index-Be1xXe43.js` (bootstrap `ba69d076970d`); H5 entry
  `assets/index-by_iPKe_.js` (bootstrap `87448659a6c0`); both runtime
  documents declare `cloud.production`, `cross-origin`,
  `https://api.aidaxuesheng.com`, `SDKWORK_OEM=aidaxuesheng`,
  `SDKWORK_BRAND_NAME=AI学伴`, binding digest
  `19469ecd03abfb4c113b75be922887b8b83d74054f19e3771cafc73a761a5bd7`.
  PC 464 files, H5 39 files installed under
  `/usr/share/sdkwork/enterprise-admin/web/{pc,h5}`; previous chunks
  retained under `web/{pc,h5}.legacy/assets/`; full pre-deploy backup
  (bundles + nginx configs/snippets, 510 files) at
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261231T060338Z/`.
  Repository nginx files verified byte-identical to the installed
  ones, reinstalled, `nginx -t` OK, nginx reloaded and `active`.
- Bundle gates passed: PC PASS (5 initial assets, 89.3 KiB JS gzip,
  18.7 KiB CSS gzip, largest initial chunk 67.3 KiB gzip, 141 lazy
  chunks, 145 precompressed payloads); H5 PASS (7 initial assets,
  104.1 KiB JS gzip, 2.6 KiB CSS gzip, largest initial chunk
  67.2 KiB gzip, 5 lazy chunks, 12 precompressed payloads). Zero `.map`
  files in both outputs.
- Remote + public verification (`2026-12-31`, `DEPLOY_REGRESSION_OK`):
  `http://` and `https://` return `200` for `admin.aidaxuesheng.com`
  and `h5.aidaxuesheng.com` (server `--resolve` checks and public DNS
  curls alike); adaptive dispatch verified desktop→PC
  (`index-Be1xXe43.js`), mobile→H5 (`index-by_iPKe_.js`), iPad→PC,
  `Sec-CH-UA-Mobile: ?1`→H5, `h5.*`→H5 for every UA; SPA deep link
  (`/login`), `/healthz`, `/readyz`, `/runtime-env.json`, entry assets
  over HTTP and HTTPS, `/brand/logo.png`, gzip, and
  CSP/HSTS/nosniff/referrer/permissions headers passed. CORS preflight
  `200` with `access-control-allow-origin` for both console origins.
  Credential-entry probe (served bootstrap token in `Access-Token`,
  placeholder account) against
  `POST https://api.aidaxuesheng.com/app/v3/api/auth/sessions` returned
  `40101` (invalid username or password) for both PC and H5 tokens —
  gateway audience validation passed; no `40103`.
- Certificate inventory verified on the host (unchanged): Let's Encrypt
  wildcard `*.aidaxuesheng.com` (+ apex SAN), issuer `YE1`, notAfter
  `2027-03-29T12:49:38Z`, generation `20261229T134814Z-d399ecaf`,
  shared by `admin`, `h5`, and `api` SNI. No new issuance required.
- Scope boundary: `sdkwork-api-cloud-gateway` was explicitly NOT
  deployed, restarted, or reconfigured (container `c893eac9…` image
  `0.1.334`, `StartedAt 2026-12-31T03:04:47Z` unchanged before/after);
  only the static PC/H5 bundles and their nginx site/snippets were
  installed/reloaded.
- Manual DNS (operator manages DNS; copy-paste ready):

  ```text
  admin.aidaxuesheng.com   A  43.142.122.230
  h5.aidaxuesheng.com      A  43.142.122.230
  api.aidaxuesheng.com     A  43.142.122.230   ; existing, verify unchanged
  aidaxuesheng.com         CAA 0 issue "letsencrypt.org"
  ```

## Previous deployment — 2026-12-30 (rebuild, stamp `20261230T025552Z`, superseded)

- Source: `sdkwork-enterprise-admin` `main` at commit `4ff8d9e` (pulled
  2026-12-30; `pull-all-repos.sh`: 113 `sdkwork-space` child repositories
  already at `origin/main`, 0 updated, 0 failed, 1 skipped —
  `sdkwork-daxuedazi` retained its pre-existing dirty nested-gitlink
  worktree state and was left untouched). The OEM-materialized
  PC/H5 `public/runtime-env.json` (birdcoder→aidaxuesheng) was committed
  and pushed as `a084190` before the remote install; no other tracked
  source changed. Pull-only updates included
  `sdkwork-api-cloud-gateway`; it was neither deployed nor restarted
  from this lane.
- Build commands (OEM domain explicit; profile `cloud.production`):

  ```bash
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:pc:prod:cloud -- --oem-domain aidaxuesheng.com
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:h5:prod:cloud -- --oem-domain aidaxuesheng.com
  ```

  Pre-build gates passed: `pnpm check:oem` (3 bindings),
  `oem-build-context.mjs --oem-domain aidaxuesheng.com --check`
  (10 topology profiles, 40 client carriers, 40 surface configs),
  `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm check:client-env`
  (PC anchor `396339754326560768`, H5 anchor `396340314811404288`).
- Deployed stamp: `20261230T025552Z` (2026-12-30 10:55 CST). PC entry
  `assets/index-nru2nM2S.js` (bootstrap `ba69d076970d`); H5 entry
  `assets/index-Hk-tWBiS.js` (bootstrap `87448659a6c0`); both runtime
  documents declare `cloud.production`, `cross-origin`,
  `https://api.aidaxuesheng.com`, `SDKWORK_OEM=aidaxuesheng`,
  `SDKWORK_BRAND_NAME=AI学伴`, binding digest
  `19469ecd03abfb4c113b75be922887b8b83d74054f19e3771cafc73a761a5bd7`.
  PC 464 files, H5 39 files installed under
  `/usr/share/sdkwork/enterprise-admin/web/{pc,h5}`; previous chunks
  retained under `web/{pc,h5}.legacy/assets/`; full pre-deploy backup
  (bundles + nginx configs/snippets, 510 files) at
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261230T025552Z/`.
  Repository nginx files verified byte-identical to the installed ones,
  reinstalled, `nginx -t` OK (pre-existing `listen ... http2`
  deprecation warnings only), nginx reloaded and `active`.
- Bundle gates passed: PC PASS (5 initial assets, 89.2 KiB JS gzip,
  17.8 KiB CSS gzip, largest initial chunk 67.3 KiB gzip, 141 lazy
  chunks, 145 precompressed payloads); H5 PASS (7 initial assets,
  104.1 KiB JS gzip, 2.6 KiB CSS gzip, largest initial chunk
  67.2 KiB gzip, 5 lazy chunks, 12 precompressed payloads). Zero `.map`
  files in both outputs.
- Remote + public verification (`2026-12-30`, `DEPLOY_REGRESSION_OK`):
  `http://` and `https://` return `200` for `admin.aidaxuesheng.com`
  and `h5.aidaxuesheng.com` (server `--resolve` checks and public DNS
  curls alike); adaptive dispatch verified desktop→PC
  (`index-nru2nM2S.js`), mobile→H5 (`index-Hk-tWBiS.js`), iPad→PC,
  `Sec-CH-UA-Mobile: ?1`→H5, `h5.*`→H5 for every UA; SPA deep link
  (`/login`), `/healthz`, `/readyz`, `/runtime-env.json`, entry assets
  over HTTP and HTTPS, `/brand/logo.png`, gzip, and
  CSP/HSTS/nosniff/referrer/permissions headers passed. CORS preflight
  `200` with `access-control-allow-origin` for both console origins.
  Credential-entry probe (served bootstrap token in `Access-Token`,
  placeholder account) against
  `POST https://api.aidaxuesheng.com/app/v3/api/auth/sessions` returned
  `40101` (invalid username or password) for both PC and H5 tokens —
  gateway audience validation passed; no `40103`.
- Certificate inventory verified on the host (unchanged): Let's Encrypt
  wildcard `*.aidaxuesheng.com` (+ apex SAN), issuer `YE1`, notAfter
  `2027-03-29T12:49:38Z`, generation `20261229T134814Z-d399ecaf`,
  shared by `admin`, `h5`, and `api` SNI;
  `sdkwork-certificate-renew@aidaxuesheng.com.timer` present (next run
  2026-12-31). No new issuance required.
- Scope boundary: `sdkwork-api-cloud-gateway` was explicitly NOT
  deployed, restarted, or reconfigured (container
  `0a2c478b…` image `0.1.314`, `StartedAt 2026-12-29T18:54:10Z`
  unchanged before/after); only the static PC/H5 bundles and their
  nginx site/snippets were installed/reloaded.
- Manual DNS (operator manages DNS; copy-paste ready):

  ```text
  admin.aidaxuesheng.com   A  43.142.122.230
  h5.aidaxuesheng.com      A  43.142.122.230
  api.aidaxuesheng.com     A  43.142.122.230   ; existing, verify unchanged
  aidaxuesheng.com         CAA 0 issue "letsencrypt.org"
  ```

## Previous deployment — 2026-12-30 earlier (superseded)

- Source: `sdkwork-enterprise-admin` `main` at commit `2912e91` (pulled
  2026-12-30; all 114 `sdkwork-space` child repositories fast-forwarded to
  `origin/main`, except `sdkwork-birdcoder2`, whose pre-existing dirty nested
  plugin gitlinks blocked its pull and were left untouched).
  Pull-only updates included `sdkwork-api-cloud-gateway` (`06df98f`) and
  `sdkwork-plugins`; neither was deployed from this lane.
- Build commands (OEM domain explicit; profile `cloud.production`):

  ```bash
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:pc:prod:cloud --oem-domain aidaxuesheng.com
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:h5:prod:cloud --oem-domain aidaxuesheng.com
  ```

  The PC typecheck initially failed on `AiApi.modelProviderSettings`: the
  owning `sdkwork-cloudrouter` generated SDK already declares the operation,
  but its gitignored `dist/` in this workspace predated it. The dist was
  rebuilt through the owning package's canonical build
  (`pnpm --dir ../sdkwork-cloudrouter/sdks/cloudrouter-backend-sdk/cloudrouter-backend-sdk-typescript build`);
  no tracked file in `sdkwork-cloudrouter` changed.
- Deployed stamp: `20261229T194434Z` (2026-12-30 03:44 CST). PC entry
  `assets/index-C8rhFob9.js`; H5 entry `assets/index-Hk-tWBiS.js`; both
  runtime documents declare `cloud.production`, `cross-origin`,
  `https://api.aidaxuesheng.com`, `SDKWORK_OEM=aidaxuesheng`,
  `SDKWORK_BRAND_NAME=AI学伴`, and binding digest
  `19469ecd03abfb4c113b75be922887b8b83d74054f19e3771cafc73a761a5bd7`
  (the `2912e91` OEM anchor sync). PC 464 files, H5 39 files installed under
  `/usr/share/sdkwork/enterprise-admin/web/{pc,h5}`; previous chunks retained
  under `web/{pc,h5}.legacy/assets/`; full pre-deploy backup (bundles +
  nginx configs/snippets) at
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261229T194434Z/`.
  The repository nginx files were reinstalled byte-identical and nginx was
  reloaded (`nginx -t` OK; pre-existing `listen ... http2` deprecation
  warnings only).
- Bundle gates passed: PC build PASS (5 initial assets, 89.2 KiB JS gzip,
  17.8 KiB CSS gzip, largest initial chunk 67.3 KiB gzip, 141 lazy chunks;
  audit tool: 88.7 KiB JS gzip, within `web-desktop` budget); H5 build PASS
  (7 initial assets, 104.1 KiB JS gzip, 2.6 KiB CSS gzip, largest initial
  chunk 67.2 KiB gzip, 5 lazy chunks; audit: 103.5 KiB, within `web-mobile`).
- Remote + public verification (`2026-12-30`): `http://` and `https://`
  return `200` for `admin.aidaxuesheng.com` and `h5.aidaxuesheng.com`;
  adaptive dispatch verified desktop→PC (`index-C8rhFob9.js`),
  mobile→H5 (`index-Hk-tWBiS.js`), iPad→PC, `Sec-CH-UA-Mobile: ?1`→H5,
  `h5.*`→H5 for every UA; SPA deep link (`/login`), `/healthz`, `/readyz`,
  `/runtime-env.json`, CSP/HSTS/nosniff/referrer/permissions headers passed.
  Credential-entry probe (spec transport: `Access-Token` header carrying the
  served bootstrap token, placeholder account) against
  `POST https://api.aidaxuesheng.com/app/v3/api/auth/sessions` returned
  `40101` (invalid username or password) for both PC and H5 tokens —
  audience validation passed; no `40103`. CORS preflight `200` with
  `access-control-allow-origin` for both console origins.
- Certificate inventory verified on the host (unchanged): Let's Encrypt
  wildcard `*.aidaxuesheng.com` (+ apex SAN), issuer `YE1`, notAfter
  `2027-03-29T12:49:38Z`, generation `20261229T134814Z-d399ecaf`, shared by
  `admin`, `h5`, and `api` SNI; `sdkwork-certificate-renew@aidaxuesheng.com.timer`
  present (renewAfter `2027-02-27`). No new issuance required.
- Scope boundary: `sdkwork-api-cloud-gateway` was explicitly NOT deployed,
  restarted, or reconfigured (container `StartedAt` unchanged,
  image `0.1.314`); only the static PC/H5 bundles and their nginx
  site/snippets were installed/reloaded.
- Known pre-existing gate failure (unchanged by this deployment):
  `check-oem-binding-standard.mjs --all --require-materialized` reports the
  canonical topology profiles recording `SDKWORK_OEM=aidaxuesheng` (from
  `2912e91`) where the default `sdkwork` recording is expected. The
  domain-selected gate passes (`--oem-domain aidaxuesheng.com`: release-enabled,
  materialized; `oem-build-context --check` passes).

## Previous deployment — 2026-12-29 (superseded)

- Source: `sdkwork-enterprise-admin` `main` at commit `aca6266`, pushed to
  `origin/main` before build. All `sdkwork-space` child repositories were
  fetched; `sdkwork-cloudrouter` and the parent workspace pointers were
  fast-forwarded/synchronized and pushed. `sdkwork-daxuedazi` retained its
  pre-existing nested plugin gitlink worktree state.
- Build commands (OEM domain explicit; profile `cloud.production`):

  ```bash
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:pc:prod:cloud --oem-domain aidaxuesheng.com
  SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:h5:prod:cloud --oem-domain aidaxuesheng.com
  ```

- Deployed stamp: `20261228T171547Z` (2026-12-29 01:15 CST). PC entry
  `assets/index-BlGwL006.js`; H5 entry `assets/index-BXsmmWQG.js`; both
  runtime documents declare `cloud.production`, `cross-origin`,
  `https://api.aidaxuesheng.com`, `SDKWORK_OEM=aidaxuesheng`,
  `SDKWORK_BRAND_NAME=AI学伴`, and binding digest
  `31e9762d1e950db65885b5c5a9250948dd4e628a2d22be70c53b765edddec7ce`.
- Installed roots: `/usr/share/sdkwork/enterprise-admin/web/pc/` (305
  files at build time including precompressed sidecars) and
  `/usr/share/sdkwork/enterprise-admin/web/h5/` (39 files).
  Nginx configs/snippets were backed up to
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261228T171547Z/`;
  no previous enterprise-admin static roots existed on the host.
- Bundle gates passed: PC 5 initial assets, 89.1 KiB JS gzip,
  17.7 KiB CSS gzip, largest initial chunk 67.3 KiB gzip, 89 lazy chunks;
  H5 7 initial assets, 103.0 KiB JS gzip, 2.6 KiB CSS gzip, largest initial
  chunk 67.2 KiB gzip, 5 lazy chunks. Both have zero `.map` files and
  verified `.gz`/`.br` sidecars.
- Remote verification `DEPLOY_REGRESSION_OK` (`2026-12-29`):
  `http://` and `https://` return `200` for `admin.aidaxuesheng.com` and
  `h5.aidaxuesheng.com`; adaptive dispatch verified desktop→PC,
  mobile→H5, iPad→PC, `Sec-CH-UA-Mobile: ?1`→H5, `h5.*`→H5; SPA deep links,
  `/healthz`, `/readyz`, all entry assets over HTTP and HTTPS, gzip,
  CSP/HSTS/nosniff/referrer/permissions headers, and `nginx -t` passed.
  `nginx` is active.
- Certificate inventory verified on the host: Let's Encrypt wildcard
  `*.aidaxuesheng.com`, issuer `YE2`, notAfter `2027-03-28 14:25:51 GMT`,
  generation `20261228T152424Z-af70fba4`, stored at
  `/etc/sdkwork/certs/aidaxuesheng.com/`, shared by `admin`, `h5`, and
  `api`; no new certificate issuance was required. The
  `sdkwork-certificate-renew@aidaxuesheng.com.timer` timer is present.
- Scope boundary: `sdkwork-api-cloud-gateway` was explicitly NOT deployed,
  restarted, or reconfigured. The existing `api.aidaxuesheng.com` vhost and
  its certificate were untouched; only the static PC/H5 bundles and their
  nginx site/snippets were installed. API availability depends on the
  separately operated gateway and was not claimed by this deployment.

## Historical release records (superseded)

> The entries below preserve earlier release history. They are superseded by
> the 2026-12-29 record above and must not be read as current host state.

- Built locally with the OEM-domain build (new OEM deployment standard):
  `node ../sdkwork-specs/tools/build-browser-client.mjs --root . --architecture pc|h5
  --environment prod --deployment-profile cloud --oem-domain aidaxuesheng.com`,
  after `oem-build-context.mjs --oem-domain aidaxuesheng.com --check` verified
  the domain surface-config set (`cloud.production`, outDir
  `apps/sdkwork-enterprise-admin-{pc,h5}/dist/cloud/prod/`).
- Installed roots: `/usr/share/sdkwork/enterprise-admin/web/pc/` and
  `/usr/share/sdkwork/enterprise-admin/web/h5/`; previous bundles are retained
  under `web/{pc,h5}.legacy/assets/` and a full pre-deploy backup under
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-<stamp>/`.
- Deployment record 2026-12-15 08:09 CST (stamp `20261215-080900`): fresh
  `cloud.production` builds of current `main` with `--oem-domain
  aidaxuesheng.com` (PC entry `assets/index-CzgSnw2t.js`, H5 entry
  `assets/index-C9Bg8ZOb.js`; 173 PC + 16 H5 web files) deployed to the
  roots above; regression `DEPLOY_AND_REGRESSION_OK` (HTTP+HTTPS 200 on
  both hosts, full adaptive dispatch matrix, SPA deep links, strict-TLS
  `/healthz` on admin/h5/api, CORS preflight 200 for both console origins).
  Rollback snapshot:
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261215-080900/`.
  This supersedes stamps `20261215-074000`/`20261215-080112`, which failed
  at boot in IAM runtime validation (`auth.bindingSessions.*` missing).
  Two-layer cause: (1) the sdkwork-iam SDK adapter did not adapt
  `auth.bindingSessions.*` (fixed in sdkwork-iam commit `3b9082a8`), and
  (2) stale gitignored in-place `src/*.js` artifacts (2026-12-14) inside
  the generated SDK trees shadowed the regenerated `src/*.ts` under
  Vite's extension order, so the bundled generated client lacked the
  methods despite the TS source having them. The stale JS artifacts
  (12,628 files across `sdkwork-*/sdks/*-typescript/generated/
  server-openapi/src`) were removed from this workspace (all gitignored;
  no tracked file changed), the bundle was verified to contain
  `bindingSessions`, and a real-generated-client parity smoke (raw and
  adapted clients pass `assertIamAppSdkClient`) was run in sdkwork-iam
  before redeploying. Fresh clones never had the stale artifacts;
  delete `generated/server-openapi/src/**/*.js` whenever a workspace
  shows this symptom after a pull.
- The bundles are the release-enabled `aidaxuesheng` OEM binding
  (`etc/oem/aidaxuesheng/oem.json`, `release.enabled=true`, brand anchors
  registered for this brand: PC `390908567244247040`, H5
  `390908568921968640`); both materialize `https://api.aidaxuesheng.com`
  as the SDK base URL (`runtime-env.json`: `deploymentProfile=cloud`,
  `browserOriginMode=cross-origin`, `SDKWORK_OEM=aidaxuesheng`,
  `SDKWORK_OEM_BINDING_SHA256=918b5465…`). This supersedes the 2026-12-14
  interim default-brand (`sdkwork`) bundles that pointed at
  `https://api.sdkwork.com`.
- Platform gateway prerequisite verified on this host: the deployed platform
  API gateway environment contains both enterprise-admin anchors in its IAM
  allowed-audiences setting, and CORS allows `https://admin.aidaxuesheng.com` /
  `https://h5.aidaxuesheng.com` (OPTIONS preflight verified 2026-12-15).

### OEM promotion status: complete (2026-12-15)

The aidaxuesheng binding is promoted: deploy applications were registered
with this brand's own operator credential, the returned anchors were written
into `etc/oem/aidaxuesheng/oem.json` with `release.enabled=true` (commit
`281fbbd`, OEM deployment standard adoption), the anchors were added to the
gateway `GATEWAY_IAM_ALLOWED_AUDIENCES`, and the domain-named surface-config
set under `etc/oem/aidaxuesheng/config/aidaxuesheng.com/` was generated and
committed with the binding. Builds must use `--oem-domain aidaxuesheng.com`
(OEM_SURFACE_CONFIG_SPEC); the catalog default (`sdkwork`) is never a
release input for this edge. The earlier interim served bundles (default
sdkwork binding, API `https://api.sdkwork.com`) were replaced by stamp
`20261215-074000` above; deployment-time dist patching was never used —
the API origin changes only through the build input (OEM_DEPLOYMENT_SPEC
§5/§8).

## Host / surface contract

| Hosts | Surface |
| --- | --- |
| `admin.aidaxuesheng.com` | PC entry point with Adaptive Web device dispatch (`NGINX_SPEC.md` §7.1): desktop/other → PC bundle, mobile → H5 bundle, iPad → PC |
| `h5.aidaxuesheng.com` | Always the H5 bundle, any User-Agent |
| `api.aidaxuesheng.com` | Existing gateway vhost — untouched by this deployment |

Plain HTTP (:80) permanently redirects (301, host and URI preserved) to HTTPS
on the same name; the only unredirected HTTP path is the ACME HTTP-01 webroot
(`/.well-known/acme-challenge/`). Bundles and Adaptive Web dispatch are served
on HTTPS (:443) only. HTTPS responses carry HSTS plus the CSP/nosniff/referrer/
permissions headers from `snippets/sdkwork-enterprise-admin/security-headers.conf`
(SECURITY_SPEC.md §4).

## Certificates

Path contract (`CERTIFICATE_SPEC.md` §2/§3.2):
`/etc/sdkwork/certs/aidaxuesheng.com/{fullchain,privkey}.pem`, where the
coverage key `aidaxuesheng.com` is the wildcard suffix of
`*.aidaxuesheng.com`. The directory holds one active generation pointer
(`current -> versions/<gen>/` with `cert.pem`, `chain.pem`, `fullchain.pem`,
`privkey.pem`).

Current inventory verified 2026-12-30: Let's Encrypt wildcard
`*.aidaxuesheng.com` + apex (issuer `YE1`, ECDSA P-256), notAfter
`2027-03-29T12:49:38Z`, generation `20261229T134814Z-d399ecaf`,
fingerprint `d399ecaf6325dfb04f7d50486c56dd969395e543edcb4e40ff0330a26c8aa136`,
renewAfter `2027-02-27T12:49:38Z`, serial
`06b15621b9c5a55b5ddce259868bdfb4f651`. The SAN set is
`DNS:*.aidaxuesheng.com, DNS:aidaxuesheng.com`. The host
systemd timer `sdkwork-certificate-renew@aidaxuesheng.com.timer` is present.

Historical state (superseded): state deployed 2026-12-14 (wildcard unification): the shared Let's
Encrypt wildcard certificate `*.aidaxuesheng.com` (plus the apex SAN
`aidaxuesheng.com`; certbot name `aidaxuesheng-com-wildcard`, issuer
YE2, ECDSA P-256, expires 2027-03-14) was issued via DNS-01 and
published into the canonical layout as generation
`20261214T070619Z-406e753e` by `bin/host/publish-cert.sh` (installed on the host
as `/usr/local/bin/sdkwork-publish-aidaxuesheng-cert.sh`). Per
CERTIFICATE_SPEC §3.5 the wildcard is stored once under coverage key
`aidaxuesheng.com` and reused by every vhost on this edge:
`api.aidaxuesheng.com` (platform API gateway), `admin`/`h5`
(sdkwork-enterprise-admin), `chat` (sdkwork-agents), `platform`
(sdkwork-cloudrouter) and the apex site. The previous SAN generation
(`20261213T195105Z-7c610b0e`) and the self-signed bootstrap generation
are retained as the two previous generations under `versions/`; the
former per-app certificates (`agents-chat-aidaxuesheng`,
`platform.aidaxuesheng.com`) are archived, unreferenced, under
`/etc/sdkwork/certs/_legacy/` (20261214). Inventory directories are
`0750 root:sdkwork` and `privkey.pem` is `0640 root:sdkwork` (§2.3;
group `sdkwork` created on the host, `www-data` is a member). A certbot
deploy hook at
`/etc/letsencrypt/renewal-hooks/deploy/sdkwork-aidaxuesheng-wildcard.sh`
republishes + reloads on renewal; back up of the pre-unification nginx
configuration is at `/opt/deploy/cert-unification-20261214T070611Z/`.
Verified 2026-12-14: `cert-verify --require-wildcard` passes and every
host above presents the same wildcard fingerprint over SNI.

### Manual step 1 — DNS (operator manages DNS; copy-paste ready)

```text
admin.aidaxuesheng.com   A  43.142.122.230
h5.aidaxuesheng.com      A  43.142.122.230
; already correct: api.aidaxuesheng.com A 43.142.122.230
; wildcard TXT (step 3, DNS-01): _acme-challenge.aidaxuesheng.com TXT <values printed by certbot --manual>
; DELETE the stale _acme-challenge TXT left by the abandoned 2026-12-14
; manual session (value gY-N-eXuUl6a9oCF_xACQPMgNxjXzzwe3CeB16ktbcw) once
; no renewal is in flight — the wildcard is already issued and published.
; ADD CAA so only Let's Encrypt may issue (CERTIFICATE_SPEC.md §5.1):
aidaxuesheng.com  CAA 0 issue "letsencrypt.org"
```

### Manual step 2 — interim Let's Encrypt SAN pair (HTTP-01, after step 1) — DONE 2026-12-14

Issued and published with `bin/host/publish-cert.sh` on the host (renewal hook
installed); the commands below are kept as the reissue reference. The
publisher supersedes the hand-copy steps: it writes a new
`versions/<gen>/`, updates `meta.json`, flips `current`, tests and
reloads nginx.

Run on the server (webroot `/var/www/html` is reserved in both server
blocks):

```bash
sudo certbot certonly --webroot -w /var/www/html \
  -d admin.aidaxuesheng.com -d h5.aidaxuesheng.com \
  --cert-name enterprise-admin-aidaxuesheng-com \
  --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
```

Then publish into the canonical coverage-key layout (replaces the
self-signed generation atomically):

```bash
GEN=$(date -u +%Y%m%dT%H%M%SZ)
sudo install -d -m 0755 /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com/cert.pem    /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/cert.pem
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com/chain.pem   /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/chain.pem
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com/fullchain.pem /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/fullchain.pem
sudo cp -aL /etc/letsencrypt/live/enterprise-admin-aidaxuesheng-com/privkey.pem /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/privkey.pem
sudo chmod 0644 /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/{cert,chain,fullchain}.pem
sudo chmod 0640 /etc/sdkwork/certs/aidaxuesheng.com/versions/$GEN/privkey.pem
cd /etc/sdkwork/certs/aidaxuesheng.com
sudo ln -sfn versions/$GEN current
for f in cert.pem chain.pem fullchain.pem privkey.pem; do sudo ln -sfn current/$f $f; done
sudo nginx -t && sudo systemctl reload nginx
```

### Manual step 3 — wildcard certificate (default, DNS-01)

Wildcard issuance requires DNS-01. With `--manual` certbot prints the exact
`_acme-challenge.aidaxuesheng.com` TXT values to publish by hand (step 1):

**Issued 2026-12-14** via the manual auth hook
`/usr/local/bin/sdkwork-acme-manual-auth.sh` (no interactive prompt):
the hook records the expected `_acme-challenge.aidaxuesheng.com` TXT
value in `/var/lib/sdkwork/acme-manual/expected.txt` and
`/var/log/sdkwork-acme-manual.log`, then polls the authoritative
DNSPod nameservers until the value is visible before certbot triggers
validation. The wildcard authorization was satisfied by the TXT value
published by the operator; issuance wrote
`/etc/letsencrypt/live/aidaxuesheng-com-wildcard/` and
`bin/host/publish-cert.sh` published it as generation
`20261214T070619Z-406e753e` (see above). Publishing the wildcard
generation replaces the SAN pair for `admin`/`h5` and covers every
other one-label host on this edge (§3.5) — coordinate flips across
deployments, then delete the `_acme-challenge` TXT records.

Renewal (manual DNS-01, ~30 days before expiry — `renewAfter` in
`meta.json`): the certbot timer re-runs the auth hook, which waits up
to 60 min per authorization for the operator to publish the **new**
TXT value it logs (watch `/var/log/sdkwork-acme-manual.log` /
`/var/lib/sdkwork/acme-manual/expected.txt`, verify with
`dig @1.1.1.1 TXT _acme-challenge.aidaxuesheng.com`). On success the
deploy hook above republishes a new generation and reloads nginx;
remove the TXT records afterwards. The former SAN-lineage deploy hook
(`sdkwork-aidaxuesheng-com.sh`) is disabled (backed up under
`/opt/deploy/cert-unification-20261214T070611Z/inventory/`) so the old
lineage can no longer flip `current` back to the non-wildcard SAN
certificate. Fully automatic renewal requires
provisioning DNSPod API credentials under
`/etc/sdkwork/certs/_acme/dns/` and switching the lineage to a
`dns-tencentcloud` authenticator (CERTIFICATE_SPEC §5.2). A CAA record
authorizing Let's Encrypt (`aidaxuesheng.com CAA 0 issue
"letsencrypt.org"`) should also be added at DNSPod (§5.1).

```bash
# Manual reissue reference (the auth hook waits for the operator-published
# TXT; the deploy hook republishes into the canonical inventory):
sudo certbot certonly --manual --preferred-challenges dns \
  --manual-auth-hook /usr/local/bin/sdkwork-acme-manual-auth.sh \
  --manual-cleanup-hook /usr/local/bin/sdkwork-acme-manual-cleanup.sh \
  -d '*.aidaxuesheng.com' -d aidaxuesheng.com \
  --cert-name aidaxuesheng-com-wildcard \
  --non-interactive --agree-tos
# publish the TXT value logged by the hook, wait for propagation; the
# renewal-hooks/deploy publisher then writes a new generation under
# /etc/sdkwork/certs/aidaxuesheng.com/versions/<gen>/ and reloads nginx.
# No nginx change is needed.
```

With a DNS provider plugin (e.g. Tencent DNSPod), install it first and use
`--authenticator <plugin>` with the provider credentials instead of
`--manual`; add `--deploy-hook "systemctl reload nginx"` for renewal-reload.

## Verify

```bash
# from anywhere (public DNS path, after manual DNS):
curl -sI https://admin.aidaxuesheng.com/        # PC bundle (desktop)
curl -sI https://h5.aidaxuesheng.com/           # H5 bundle
curl -sI http://admin.aidaxuesheng.com/         # 301 -> https://admin.aidaxuesheng.com/

# on the server (bypassing public DNS):
curl -sk --resolve admin.aidaxuesheng.com:443:127.0.0.1 https://admin.aidaxuesheng.com/runtime-env.json
curl -sk --resolve admin.aidaxuesheng.com:443:127.0.0.1 https://admin.aidaxuesheng.com/healthz

# presented certificate per hostname:
for h in admin.aidaxuesheng.com h5.aidaxuesheng.com; do
  echo | openssl s_client -connect 127.0.0.1:443 -servername $h 2>/dev/null \
    | openssl x509 -noout -issuer -enddate -ext subjectAltName
done
```

## Rollback

```bash
TS=<deploy-timestamp>
sudo mv /etc/nginx/conf.d/enterprise-admin.conf /etc/nginx/conf.d/enterprise-admin.conf.retired-$TS
sudo rsync -a --delete /opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-$TS/pc/ \
  /usr/share/sdkwork/enterprise-admin/web/pc/
sudo rsync -a --delete /opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-$TS/h5/ \
  /usr/share/sdkwork/enterprise-admin/web/h5/
sudo nginx -t && sudo systemctl reload nginx
```
