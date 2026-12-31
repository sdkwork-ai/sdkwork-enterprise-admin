# Enterprise Admin aidaxuesheng cloud.production deployment evidence (2026-12-31)

- Date: 2026-12-31 (Asia/Shanghai)
- Application: `sdkwork-enterprise-admin`
- OEM domain: `aidaxuesheng.com` (binding key `aidaxuesheng`, release-enabled)
- Deployment profile: `cloud.production`
- Target: `ubuntu@api.aidaxuesheng.com` (`43.142.122.230`)
- Source commit: `9a54266` on `main`; the aidaxuesheng OEM
  materialization (52 files) was committed and pushed as `a6b3db2`
  before the remote install. No other tracked source changed.
- Explicit scope boundary: `sdkwork-api-cloud-gateway` was not deployed,
  restarted, or reconfigured (container `c893eac9...`, image `0.1.334`,
  `StartedAt 2026-12-31T03:04:47Z` unchanged before/after).

## 1. Source synchronization

Final `pull-all-repos.sh` run over all `sdkwork-space` child
repositories: 114 pulled (at `origin/main`), 1 fast-forwarded
(`sdkwork-im`), 0 skipped, 0 failed. An earlier run in the same
workspace raced a concurrent birdcoder deployment lane (its dirty
materialization was left alone); once that lane committed `9a54266`
and the tree was clean, this deployment proceeded sequentially.

## 2. Verification before packaging

| Command | Result |
| --- | --- |
| `node ../sdkwork-specs/tools/oem-build-context.mjs --root . --oem-domain aidaxuesheng.com` | materialized — 10 topology profiles, 40 client carriers, 40 domain surface configs (52 dirty files) |
| `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm check:oem` | pass — 3 bindings |
| `oem-build-context.mjs --oem-domain aidaxuesheng.com --check` | pass |
| `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm check:client-env` | pass — PC anchor `396339754326560768`, H5 anchor `396340314811404288` |

## 3. Production build

```bash
SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:pc:prod:cloud -- --oem-domain aidaxuesheng.com
SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:h5:prod:cloud -- --oem-domain aidaxuesheng.com
```

- PC: PASS `[admin-dense]` — 5 initial assets, JS 89.3 KiB gzip, CSS
  18.7 KiB gzip, largest initial chunk 67.3 KiB gzip, 141 lazy chunks,
  145 precompressed payloads; entry `assets/index-Be1xXe43.js`.
- H5: PASS `[web-mobile]` — 7 initial assets, JS 104.1 KiB gzip, CSS
  2.6 KiB gzip, largest initial chunk 67.2 KiB gzip, 5 lazy chunks,
  12 precompressed payloads; entry `assets/index-by_iPKe_.js`.
- Zero `.map` files; both outputs carry `.gz`/`.br` sidecars.
- Both `runtime-env.json` declare `cloud.production`, `cross-origin`,
  `https://api.aidaxuesheng.com`, `SDKWORK_OEM=aidaxuesheng`,
  `SDKWORK_BRAND_NAME=AI学伴`, binding digest
  `19469ecd03abfb4c113b75be922887b8b83d74054f19e3771cafc73a761a5bd7`.

## 4. Remote installation

Deployment stamp: `20261231T060338Z` (2026-12-31 14:03 CST).

- `/usr/share/sdkwork/enterprise-admin/web/pc/` — 464 files;
  `/usr/share/sdkwork/enterprise-admin/web/h5/` — 39 files. Previous
  chunks retained under `web/{pc,h5}.legacy/assets/`.
- Pre-deploy backup (bundles + nginx, 510 files):
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261231T060338Z/`.
- Repository nginx site/snippets verified byte-identical to installed
  files, reinstalled; `sudo nginx -t` OK; `systemctl reload nginx`;
  nginx `active`.
- `/etc/nginx/conf.d/api-aidaxuesheng.conf` and the gateway container
  untouched.

## 5. Remote regression (`DEPLOY_REGRESSION_OK`)

Server-side checks used `curl --resolve ...:127.0.0.1`; public-DNS curls
from the workstation also returned 200.

| Check | Result |
| --- | --- |
| `http://` + `https://` admin / h5 | 200 |
| admin desktop / mobile / iPad / `Sec-CH-UA-Mobile: ?1` | PC / H5 / PC / H5 |
| h5 host desktop UA | H5 |
| SPA deep link `/login`, `/healthz`, `/readyz` | 200 |
| Entry assets (HTTP+HTTPS), `/brand/logo.png`, gzip | 200 |
| Security headers | CSP (incl. `api.aidaxuesheng.com` connect-src), HSTS, nosniff, Referrer-Policy, Permissions-Policy |
| CORS preflight (both console origins) | 200 + `access-control-allow-origin` |
| Audience probe PC + H5 bootstrap tokens | `40101` invalid username/password (not `40103`) |
| TLS SNI admin/h5/api | Let's Encrypt `*.aidaxuesheng.com` + apex, YE1, notAfter `2027-03-29T12:49:38Z`, gen `20261229T134814Z-d399ecaf` |

## 6. Manual DNS / certificate values (operator)

No new certificate is required: the existing Let's Encrypt wildcard
covers `admin.`/`h5.`/`api.aidaxuesheng.com`. If it ever needs reissue,
use the DNS-01 manual flow in
`deployments/nginx/aidaxuesheng/README.md` §Certificates
(`_acme-challenge.aidaxuesheng.com` TXT value is printed by the manual
auth hook at `/var/lib/sdkwork/acme-manual/expected.txt` on the host).

```text
admin.aidaxuesheng.com   A    43.142.122.230
h5.aidaxuesheng.com      A    43.142.122.230
api.aidaxuesheng.com     A    43.142.122.230   ; existing, verify unchanged
aidaxuesheng.com         CAA  0 issue "letsencrypt.org"
```
