# Enterprise Admin birdcoder cloud.production deployment evidence (2027-01-02)

- Date: 2027-01-02 (Asia/Shanghai; deployment stamp `20270102T074301Z` UTC)
- Application: `sdkwork-enterprise-admin`
- OEM domain: `birdcoder.com` (binding key `birdcoder`, release-enabled)
- Deployment profile: `cloud.production`
- Target: `ubuntu@api.birdcoder.com` (`49.233.93.219`)
- Source commit: `eb8f5d0` on `main` (OEM materialization for
  `birdcoder.com`), incorporating `2a5d4c9` (nginx HTTP→HTTPS 301 redirect
  for the `admin`/`h5` :80 blocks, committed and pushed before the build).
- Explicit scope boundary: `sdkwork-api-cloud-gateway` was not deployed,
  restarted, or reconfigured. Container
  `e0318687e4ac2eeb4424b6399c8d533650454e784f0867ad52e178ae25156bc0`,
  image `registry.sdkwork.com/apps/sdkwork-api-cloud-gateway:0.1.348`,
  `StartedAt 2027-01-02T07:31:53.912200364Z`, unchanged before/after.

## 1. Source state and build environment

- `sdkwork-enterprise-admin` was synchronized on `main`; workspace child
  repositories were synchronized with `origin/main` using the workspace
  pull plus targeted SSH fetch/`merge --ff-only` for remotes configured
  with HTTPS through an unreachable local proxy. Build-relevant siblings
  were current (`sdkwork-iam` `0b33baf9`, `sdkwork-sdk-commons` `c3f13f9`,
  `sdkwork-api-cloud-gateway` `9f6b9ec` pulled only).
- Unrelated detached or dirty sibling working trees
  (`sdkwork-agentstudio`, `sdkwork-birdcoder2-portal`, `sdkwork-codebox`,
  `sdkwork-daxuedazi`, `sdkwork-sdk-commons` detached read-only checkout,
  `sdkwork-tts`, `sdkwork-video-cut`) were not modified.
- Local build-environment fix (no tracked source change): stale untracked
  `node_modules` copies under the `sdkwork-iam` app/backend generated SDK
  roots shadowed the workspace `@sdkwork/sdk-common` with an old `1.0.9`
  whose `withRetry` declaration lacked the new third HTTP-method argument;
  those untracked directories were moved aside and the workspace
  `@sdkwork/sdk-common` `dist` was rebuilt from `c3f13f9`. Both builds
  then typechecked and bundled against the workspace package.

## 2. Verification before packaging

| Command | Result |
| --- | --- |
| `node ../sdkwork-specs/tools/oem-build-context.mjs --root . --oem-domain birdcoder.com --check` | pass — 10 topology profiles, 40 client carriers, 40 domain surface configs |
| `SDKWORK_OEM_DOMAIN=birdcoder.com pnpm check:oem` | pass — 3 bindings, selected birdcoder, 10 resolved profiles (`sdkwork`, `birdcoder`, `aidaxuesheng` release-enabled/materialized) |
| `SDKWORK_OEM_DOMAIN=birdcoder.com pnpm check:oem:release` | pass — require-materialized closure green |
| `SDKWORK_OEM_DOMAIN=birdcoder.com pnpm check:client-env` | pass — 10 topology profiles, 40 client env profiles, 40 public token profiles; PC anchor `390901993998127104`, H5 anchor `390901995227058176` |

## 3. Production build

```bash
SDKWORK_OEM_DOMAIN=birdcoder.com pnpm build:pc:prod:cloud -- --oem-domain birdcoder.com
SDKWORK_OEM_DOMAIN=birdcoder.com pnpm build:h5:prod:cloud -- --oem-domain birdcoder.com
```

- PC: PASS `[admin-dense]` — 5 initial assets, JS 89.3 KiB gzip, CSS
  18.7 KiB gzip, largest initial chunk 67.3 KiB gzip, 140 lazy chunks,
  145 precompressed payloads; entry `assets/index-DXeZGtTa.js`;
  462 files, 9.9 MiB.
- H5: PASS `[web-mobile]` — 7 initial assets, JS 103.3 KiB gzip, CSS
  2.6 KiB gzip, largest initial chunk 67.2 KiB gzip, 5 lazy chunks,
  12 precompressed payloads; entry `assets/index-gXqTLlJO.js`;
  38 files, 768 KiB.
- Zero `.map` files in either output; both outputs carry `.gz`/`.br`
  sidecars.
- Both `runtime-env.json` declare `cloud.production`, `cross-origin`,
  `https://api.birdcoder.com`, `SDKWORK_OEM=birdcoder`,
  `SDKWORK_BRAND_NAME=BirdCoder`, binding digest
  `8e53daff50dcc8bf3c9ce3f985c65e9f743f610d87840a01b7066faaf269367b`.

## 4. Edge change and remote installation

- nginx (`deployments/nginx/enterprise-admin.conf`, commit `2a5d4c9`):
  the `admin`/`h5` :80 block for all eight hosts now answers `301` to
  `https://$host$request_uri` (host, path and query preserved). Only the
  ACME HTTP-01 webroot `/.well-known/acme-challenge/` and the shared
  WeChat verification snippet (`/MP_verify_*`) are served without redirect.
  HTTPS (:443) serves the bundles and Adaptive Web dispatch; HSTS and the
  CSP/nosniff/referrer/permissions baseline remain from
  `security-headers.conf` (CSP connect-src includes
  `https://api.birdcoder.com`).
- Deployment stamp: `20270102T074301Z`.
- `/usr/share/sdkwork/enterprise-admin/web/pc/` — 462 files;
  `/usr/share/sdkwork/enterprise-admin/web/h5/` — 38 files. Previous chunks
  retained under `web/{pc,h5}.legacy/assets/` (1595 PC / 79 H5 files before
  this release; current release chunks appended).
- Pre-deploy backup (bundles + nginx configs/snippets, 508 files):
  `/usr/share/sdkwork/enterprise-admin/backups/20270102T074301Z/`.
- Installed nginx files match repository sources byte-for-byte (md5):
  - `enterprise-admin.conf`: `b55ac2b5cc9b65601c5e576f6cce5f90`
  - `00-sdkwork-enterprise-admin-adaptive.conf`: `df0a451264af0d7c800410165c4c6d9c`
  - snippet `adaptive-web.dispatch.conf`: `4269a2daf70f63d38d0d43e080792897`
  - snippet `adaptive-web.named-locations.conf`: `f11f0de7db2cc0def4a29454068c6ebb`
  - snippet `edge-performance.conf`: `ac5efb8c74b88f907172e18b41a8e998`
  - snippet `h5.named-locations.conf`: `91996cf84667d75af5d97720711eaad4`
  - snippet `security-headers.conf`: `c380376137d63015c402ccb43b6a0f64`
- `sudo nginx -t` OK (only the pre-existing `variables_hash` warning);
  nginx reloaded, `systemctl is-active nginx` = `active`.
- `/etc/nginx/snippets/wechat-mp-verify.conf` untouched (md5
  `4c450ffb4f3170f3c6a840d58e048e40`).
- Gateway container state before/after identical (see scope boundary
  above).

## 5. Remote regression (`FAIL_COUNT=0`)

Server-side checks used `curl --resolve <host>:<port>:127.0.0.1`; HTTPS
requests verified the presented certificate chain without `-k`.

| Check | Result |
| --- | --- |
| `http://` admin / h5 (all 8 hosts), `/login/session?next=%2Forders&x=1` | `301` → exact `https://<host>/login/session?next=%2Forders&x=1` |
| `/.well-known/acme-challenge/` + `/MP_verify_*` over HTTP | 404, not redirected |
| `https://` admin / h5 (all 8 hosts) | `200` |
| admin desktop / mobile / iPad / `Sec-CH-UA-Mobile: ?1` (all 4 admin hosts) | PC / H5 / PC / H5 (`index-DXeZGtTa.js` / `index-gXqTLlJO.js`) |
| h5 host desktop + mobile UA (all 4 h5 hosts) | H5 (`index-gXqTLlJO.js`) |
| SPA deep link `/login?next=%2Forders` (sampled admin/h5 hosts) | `200` |
| `/healthz` and `/readyz` (admin + h5) | `200` |
| `/runtime-env.json` | `https://api.birdcoder.com`, `SDKWORK_OEM=birdcoder`, browser cross-origin cloud production |
| Entry assets, `/brand/logo.png` (PC + H5) | `200`; immutable cache on `/assets/` |
| Bogus `/assets/does-not-exist.js` | `404` |
| Legacy chunks from pre-deploy release (`index-D_7Lzk9t.js`, `index-_na5LMBP.js`) | `200` from `web/{pc,h5}.legacy/assets/` |
| Gzip + security headers (admin + h5) | HSTS, CSP with `connect-src ... https://api.birdcoder.com`, nosniff, Referrer-Policy, Permissions-Policy, `content-encoding: gzip` |
| CORS preflight from `https://admin.birdcoder.com` | `200`; `access-control-allow-origin` reflects origin, `access-token` allowed |
| Auth audience probe with deployed PC/H5 bootstrap tokens | placeholder login → `40101` (invalid username/password); empty body → `40004`; no `40103` on either token |

Public DNS curls from the workstation matched the server-side checks for
`admin.birdcoder.com`, `h5.birdcoder.com`, `h5.sdkwork.com`,
`admin.birdcoder.cn`, `h5.birdcoder.cn` (HTTP 301 + HTTPS 200, expected
entries). `admin.sdkwork.com` still resolves elsewhere (below), and the
two `sdkwork.cn` names resolve to this host but currently receive a
Tencent/DNSPod webblock response on the public path (below).

## 6. Certificates and manual DNS / nginx operator values

No new certificate was issued: existing Let's Encrypt wildcard
certificates cover every host and each has an active renewal timer
(`sdkwork-certificate-renew@<key>.timer`, 4 listed):

| Coverage key / path | Wildcard SAN | Issuer | Not after |
| --- | --- | --- | --- |
| `/etc/sdkwork/certs/birdcoder.com/` | `*.birdcoder.com` | Let's Encrypt YE2 | 2027-03-14 06:35:57 UTC |
| `/etc/sdkwork/certs/sdkwork.com/` | `*.sdkwork.com` | Let's Encrypt YE1 | 2027-03-14 06:56:54 UTC |
| `/etc/sdkwork/certs/birdcoder.cn/` | `*.birdcoder.cn` | Let's Encrypt YE2 | 2027-03-14 07:17:05 UTC |
| `/etc/sdkwork/certs/sdkwork.cn/` | `*.sdkwork.cn` | Let's Encrypt YE2 | 2027-03-14 07:40:05 UTC |

SNI probes for all eight hosts plus `api.birdcoder.com` present the
matching wildcard. If a wildcard ever needs reissue, use the DNS-01 flow
in `deployments/nginx/README.md` (`_acme-challenge.<domain>` TXT) into
the canonical coverage-key directory; do not issue a duplicate
per-application certificate (`CERTIFICATE_SPEC.md` §3.5).

Copy-paste DNS records (operator-managed; `admin.sdkwork.com` currently
CNAMEs to `console.noaper.com` → `49.233.195.66` and must be switched to
the A record; `sdkwork.cn` names resolve here but the public path
currently hits the provider's DNSPod webblock/ICP interception, while the
host vhosts are verified working via `--resolve`):

```text
admin.birdcoder.com   A      49.233.93.219
h5.birdcoder.com      A      49.233.93.219
api.birdcoder.com     A      49.233.93.219   ; existing gateway host, verify unchanged
admin.sdkwork.com     A      49.233.93.219   ; replace CNAME console.noaper.com -> 49.233.195.66
h5.sdkwork.com        A      49.233.93.219
admin.birdcoder.cn    A      49.233.93.219
h5.birdcoder.cn       A      49.233.93.219
admin.sdkwork.cn      A      49.233.93.219
h5.sdkwork.cn         A      49.233.93.219
birdcoder.com         CAA    0 issue "letsencrypt.org"
birdcoder.cn          CAA    0 issue "letsencrypt.org"
sdkwork.com           CAA    0 issue "letsencrypt.org"
sdkwork.cn            CAA    0 issue "letsencrypt.org"
```

Nginx values already installed on the host:

```text
/etc/nginx/conf.d/enterprise-admin.conf
/etc/nginx/conf.d/00-sdkwork-enterprise-admin-adaptive.conf
/etc/nginx/snippets/sdkwork-enterprise-admin/{adaptive-web.dispatch,adaptive-web.named-locations,edge-performance,h5.named-locations,security-headers}.conf
/usr/share/sdkwork/enterprise-admin/web/pc/
/usr/share/sdkwork/enterprise-admin/web/h5/
```
