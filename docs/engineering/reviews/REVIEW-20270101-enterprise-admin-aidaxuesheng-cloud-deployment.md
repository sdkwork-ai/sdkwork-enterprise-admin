# Enterprise Admin aidaxuesheng cloud.production deployment evidence (2027-01-01)

- Date: 2027-01-01 (Asia/Shanghai; deployment stamp `20261231T175429Z` UTC)
- Application: `sdkwork-enterprise-admin`
- OEM domain: `aidaxuesheng.com` (binding key `aidaxuesheng`, release-enabled)
- Deployment profile: `cloud.production`
- Target: `ubuntu@api.aidaxuesheng.com` (`43.142.122.230`)
- Source commit: `92b0256` on `main` (nginx HTTP→HTTPS 301 redirect for the
  `admin`/`h5` :80 blocks, committed and pushed before the build).
  OEM materialization was already current (0 dirty files after
  `oem-build-context.mjs --oem-domain aidaxuesheng.com`).
- Explicit scope boundary: `sdkwork-api-cloud-gateway` was pulled only; it
  was not deployed, restarted, or reconfigured (container
  `8f789ea37761…`, image `0.1.337`,
  `StartedAt 2026-12-31T14:22:41Z` unchanged before/after).

## 1. Source synchronization

All `sdkwork-space` child repositories were pulled to `origin/main`:
112 repositories at `origin/main` (22 fast-forwarded by the first pass),
2 skipped for pre-existing dirty worktrees (`sdkwork-birdcoder2`,
`sdkwork-daxuedazi` — left untouched, unrelated to this deployment),
0 failed on the sequential fetch + `merge --ff-only` pass.

## 2. Verification before packaging

| Command | Result |
| --- | --- |
| `node ../sdkwork-specs/tools/oem-build-context.mjs --root . --oem-domain aidaxuesheng.com` | materialized — 10 topology profiles, 40 client carriers, 40 domain surface configs (0 dirty files) |
| `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm check:oem` | pass — 3 bindings, `aidaxuesheng` release-enabled/materialized |
| `oem-build-context.mjs --oem-domain aidaxuesheng.com --check` | pass |
| `SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm check:client-env` | pass — PC anchor `396339754326560768`, H5 anchor `396340314811404288` |

## 3. Production build

```bash
SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:pc:prod:cloud -- --oem-domain aidaxuesheng.com
SDKWORK_OEM_DOMAIN=aidaxuesheng.com pnpm build:h5:prod:cloud -- --oem-domain aidaxuesheng.com
```

- PC: PASS `[admin-dense]` — 5 initial assets, JS 89.3 KiB gzip, CSS
  18.7 KiB gzip, largest initial chunk 67.3 KiB gzip, 141 lazy chunks,
  145 precompressed payloads; entry `assets/index-BPA9mVDz.js`.
- H5: PASS `[web-mobile]` — 7 initial assets, JS 103.1 KiB gzip, CSS
  2.6 KiB gzip, largest initial chunk 67.2 KiB gzip, 5 lazy chunks,
  12 precompressed payloads; entry `assets/index-1BcTL-l5.js`.
- Zero `.map` files; both outputs carry `.gz`/`.br` sidecars.
- Both `runtime-env.json` declare `cloud.production`, `cross-origin`,
  `https://api.aidaxuesheng.com`, `SDKWORK_OEM=aidaxuesheng`,
  `SDKWORK_BRAND_NAME=AI学伴`, binding digest
  `19469ecd03abfb4c113b75be922887b8b83d74054f19e3771cafc73a761a5bd7`.

## 4. Edge change and remote installation

- nginx (`deployments/nginx/aidaxuesheng/enterprise-admin.conf`, commit
  `92b0256`): the `admin`/`h5` :80 blocks now answer `301` to
  `https://$host$request_uri`; only `/.well-known/acme-challenge/` stays
  served over HTTP. Bundles and Adaptive Web dispatch serve on :443 only.
- Deployment stamp: `20261231T175429Z`.
- `/usr/share/sdkwork/enterprise-admin/web/pc/` — 464 files;
  `/usr/share/sdkwork/enterprise-admin/web/h5/` — 39 files. Previous
  chunks retained under `web/{pc,h5}.legacy/assets/`.
- Pre-deploy backup (bundles + nginx, 510 files):
  `/opt/deploy/sdkwork-enterprise-admin/rollback/web-pre-20261231T175429Z/`.
- Repository nginx site/snippets installed; `sudo nginx -t` OK
  (pre-existing `listen ... http2` deprecation warnings only);
  `systemctl reload nginx`; nginx `active`.
- `/etc/nginx/conf.d/api-aidaxuesheng.conf` and the gateway container
  untouched.

## 5. Remote regression (`DEPLOY_REGRESSION_OK`)

Server-side checks used `curl --resolve ...:127.0.0.1`; public-DNS curls
from the workstation also returned 200 (HTTPS) / 301 (HTTP).

| Check | Result |
| --- | --- |
| `https://` admin / h5 | 200 |
| `http://` admin / h5 | 301 → `https://<host><uri>` (URI preserved) |
| admin desktop / mobile / iPad / `Sec-CH-UA-Mobile: ?1` | PC / H5 / PC / H5 |
| h5 host desktop UA | H5 |
| SPA deep link `/login`, `/healthz`, `/readyz` (HTTPS) | 200 |
| Entry assets, `/brand/logo.png`, gzip (PC + H5) | 200 |
| Security headers | CSP (incl. `api.aidaxuesheng.com` connect-src), HSTS, nosniff, Referrer-Policy, Permissions-Policy |
| CORS preflight (admin origin) | 200 + `access-control-allow-origin` |
| Audience probe PC + H5 bootstrap tokens | `40101` invalid username/password (not `40103`) |
| TLS SNI admin/h5/api | Let's Encrypt `*.aidaxuesheng.com` + apex, YE1, SHA256 `D399ECAF…A136`, notAfter `2027-03-29T12:49:38Z` |

## 6. Manual DNS / certificate values (operator)

No new certificate is required: the existing Let's Encrypt wildcard
covers `admin.`/`h5.`/`api.aidaxuesheng.com`, with the
`sdkwork-certificate-renew@aidaxuesheng.com.timer` renewal timer present.
If it ever needs reissue, use the DNS-01 manual flow in
`deployments/nginx/aidaxuesheng/README.md` §Certificates
(`_acme-challenge.aidaxuesheng.com` TXT value is printed by the manual
auth hook at `/var/lib/sdkwork/acme-manual/expected.txt` on the host).

```text
admin.aidaxuesheng.com   A    43.142.122.230
h5.aidaxuesheng.com      A    43.142.122.230
api.aidaxuesheng.com     A    43.142.122.230   ; existing, verify unchanged
aidaxuesheng.com         CAA  0 issue "letsencrypt.org"
```
